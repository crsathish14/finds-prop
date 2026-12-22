import { describe, expect, it } from "vitest";
import { createDefineAction, type ActionDeps } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import type { SessionView } from "@/server/auth/session";
import { createLogger } from "@/server/logger";
import {
  createDraftConfig,
  createMyDraftConfig,
  deleteDraftConfig,
  deleteMyDraftConfig,
  saveDraftAdminConfig,
  saveDraftStepConfig,
  saveMyDraftStepConfig,
  submitMyProjectConfig,
  submitProjectConfig,
} from "../action-config";

const PROJECT = "00000000-0000-4000-a000-000000000001";
const KEY = "00000000-0000-4000-8000-000000000001";

const admin: SessionView = {
  userId: "00000000-0000-4000-8000-0000000000ad",
  roles: ["customer", "super_admin"],
  phoneVerified: false,
  builderId: null,
};
const customer: SessionView = { ...admin, roles: ["customer"], phoneVerified: true };
const builder: SessionView = {
  ...admin,
  roles: ["customer", "builder"],
  builderId: "00000000-0000-4000-8000-0000000000b1",
};

function harness(session: SessionView | null, rateLimited = false) {
  const calls: string[] = [];
  const deps: ActionDeps = {
    newRequestId: () => "req-1",
    getSession: () => Promise.resolve(session),
    rateLimit: ({ scope }) => {
      calls.push(`rateLimit:${scope}`);
      return rateLimited
        ? Promise.reject(new ActionError("RATE_LIMITED", "too many", { retryAfter: 600 }))
        : Promise.resolve();
    },
    beginIdempotent: ({ scope, key }) => {
      calls.push(`claim:${scope}:${key}`);
      return Promise.resolve({ replay: false as const });
    },
    completeIdempotent: () => Promise.resolve(),
    releaseIdempotent: () => Promise.resolve(),
    invalidate: () => undefined,
    audit: () => Promise.resolve(),
    log: createLogger({}, { write: () => undefined }),
  };
  const define = createDefineAction(deps);
  const handler = async () => {
    calls.push("handler");
    return { projectId: PROJECT };
  };
  return {
    calls,
    admin: [
      define({ ...createDraftConfig, handler }),
      define({ ...saveDraftStepConfig, handler }),
      define({ ...deleteDraftConfig, handler }),
      define({ ...submitProjectConfig, handler }),
    ],
    builder: [
      define({ ...createMyDraftConfig, handler }),
      define({ ...saveMyDraftStepConfig, handler }),
      define({ ...deleteMyDraftConfig, handler }),
      define({ ...submitMyProjectConfig, handler }),
    ],
  };
}

const place = { name: "Kadal Vista", city: "Chennai", locality: "OMR Navalur" };
/** Good input for create (the admin's also names the builder), save, delete and submit, in that order. */
const inputs = [
  { ...place, idempotencyKey: KEY, builderId: PROJECT },
  { step: "price", projectId: PROJECT },
  { projectId: PROJECT },
  { projectId: PROJECT },
];

describe("UT-draft-actions: who may use the stepped flow's actions (ADR-254)", () => {
  it("counts every call with the project saves and claims only the create", async () => {
    for (const [who, session] of [
      ["admin", admin],
      ["builder", builder],
    ] as const) {
      const set = harness(session);
      for (const [index, action] of set[who].entries()) {
        expect((await action(inputs[index])).ok).toBe(true);
      }
      expect(set.calls.filter((call) => call === "rateLimit:project_save")).toHaveLength(4);
      expect(set.calls.filter((call) => call.startsWith("claim:"))).toEqual([
        `claim:${who === "admin" ? "createDraft" : "createMyDraft"}:${KEY}`,
      ]);
    }
  });

  it.each([
    ["a visitor", "admin", null, "UNAUTHENTICATED"],
    ["a customer", "admin", customer, "FORBIDDEN"],
    ["a builder", "admin", builder, "FORBIDDEN"],
    ["a visitor", "builder", null, "UNAUTHENTICATED"],
    ["a customer", "builder", customer, "FORBIDDEN"],
    ["the admin", "builder", admin, "FORBIDDEN"],
  ] as const)(
    "refuses %s the %s actions before anything runs",
    async (_who, set, session, code) => {
      const under = harness(session);
      for (const [index, action] of under[set].entries()) {
        expect(await action(inputs[index])).toMatchObject({ ok: false, code });
      }
      expect(under.calls).toEqual([]);
    },
  );

  it("does not run the handler past the rate limit, and claims nothing", async () => {
    const under = harness(builder, true);
    expect(await under.builder[0]?.(inputs[0])).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
    });
    expect(under.calls).toEqual(["rateLimit:project_save"]);
  });
});

describe("UT-draft-actions: the Admin step's action is the admin's alone (ADR-256)", () => {
  const run = async (session: SessionView | null) => {
    const calls: string[] = [];
    const deps: ActionDeps = {
      newRequestId: () => "req-1",
      getSession: () => Promise.resolve(session),
      rateLimit: ({ scope }) => {
        calls.push(`rateLimit:${scope}`);
        return Promise.resolve();
      },
      beginIdempotent: () => Promise.resolve({ replay: false as const }),
      completeIdempotent: () => Promise.resolve(),
      releaseIdempotent: () => Promise.resolve(),
      invalidate: () => undefined,
      audit: () => Promise.resolve(),
      log: createLogger({}, { write: () => undefined }),
    };
    const action = createDefineAction(deps)({
      ...saveDraftAdminConfig,
      handler: () => {
        calls.push("handler");
        return Promise.resolve({ projectId: PROJECT });
      },
    });
    return { calls, result: await action({ projectId: PROJECT, seoTitle: "Kadal Vista" }) };
  };

  it("runs for the admin, counted with the project saves", async () => {
    const { calls, result } = await run(admin);
    expect(result.ok).toBe(true);
    expect(calls).toEqual(["rateLimit:project_save", "handler"]);
  });

  it.each([
    ["a visitor", null, "UNAUTHENTICATED"],
    ["a customer", customer, "FORBIDDEN"],
    ["a builder", builder, "FORBIDDEN"],
  ] as const)("refuses %s before anything runs", async (_who, session, code) => {
    const { calls, result } = await run(session);
    expect(result).toMatchObject({ ok: false, code });
    expect(calls).toEqual([]);
  });
});
