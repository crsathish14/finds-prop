import { beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { data: unknown[]; error: null | { code: string } };

const db = vi.hoisted(() => ({
  homes: { data: [], error: null } as Answer,
  projects: { data: [], error: null } as Answer,
  recent: { data: [], error: null } as Answer,
  rpcs: [] as { name: string; limit: number }[],
  filters: [] as string[],
  logged: [] as unknown[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth", () => ({ getAccountSummary: async () => ({}) }));
vi.mock("@/server/logger", () => ({
  logger: {
    error: (...args: unknown[]) => db.logged.push(args),
    warn: (...args: unknown[]) => db.logged.push(args),
  },
}));

/** A filter chain for the "already sent" read, recording each filter. */
function recentChain(select: string) {
  db.filters.push(`select:${select}`);
  const node = {
    eq: (column: string, value: string) => {
      db.filters.push(`eq:${column}:${value}`);
      return node;
    },
    gt: (column: string, value: string) => {
      db.filters.push(`gt:${column}:${value}`);
      return node;
    },
    limit: async () => db.recent,
  };
  return node;
}

vi.mock("@/server/supabase/server", () => ({
  createServerSupabase: async () => ({
    rpc: (name: string) => ({
      limit: async (limit: number) => {
        db.rpcs.push({ name, limit });
        return db.projects;
      },
    }),
    from: () => ({
      select: (select: string) =>
        select.includes("!inner")
          ? recentChain(select)
          : { eq: () => ({ order: () => ({ limit: async () => db.homes }) }) },
    }),
  }),
}));

const { getSentEnquiries, hasRecentHomeEnquiry, SENT_LIMIT } = await import("../queries");
const { mergeSent } = await import("../view");

const home = (overrides: Record<string, unknown> = {}) => ({
  id: "enquiry-1",
  created_at: "2026-11-06T10:00:00Z",
  status: "new",
  message: "Is it available?",
  properties: { short_id: "k3x9a2bd", slug: "sea-view-2-bhk", title: "Sea view 2 BHK" },
  ...overrides,
});
const lead = (overrides: Record<string, unknown> = {}) => ({
  id: "lead-1",
  kind: "enquiry",
  visit_date: null,
  status: "contacted",
  message: "Is a 3 BHK left?",
  created_at: "2026-11-06T11:00:00Z",
  project_slug: "kadal-vista",
  project_name: "Kadal Vista",
  ...overrides,
});

beforeEach(() => {
  db.homes = { data: [], error: null };
  db.projects = { data: [], error: null };
  db.recent = { data: [], error: null };
  db.rpcs = [];
  db.filters = [];
  db.logged = [];
});

describe("UT-sent-project-leads: project enquiries and site visits in My enquiries (ADR-225)", () => {
  it("reads the customer's own project leads through my_project_leads, as many as the home list", async () => {
    await getSentEnquiries("user-1");
    expect(db.rpcs).toEqual([{ name: "my_project_leads", limit: SENT_LIMIT }]);
  });

  it("lists homes and projects together, newest first, with the project's page and what was asked", async () => {
    db.homes = { data: [home()], error: null };
    db.projects = {
      data: [
        lead(),
        lead({
          id: "lead-2",
          kind: "site_visit",
          visit_date: "2026-12-05",
          status: "new",
          message: null,
          created_at: "2026-11-05T09:00:00Z",
        }),
      ],
      error: null,
    };
    const { enquiries } = await getSentEnquiries("user-1");
    expect(enquiries).toEqual([
      {
        id: "lead-1",
        sentAt: "2026-11-06T11:00:00Z",
        status: "contacted",
        message: "Is a 3 BHK left?",
        home: { href: "/projects/kadal-vista", title: "Kadal Vista" },
        request: { kind: "enquiry" },
      },
      expect.objectContaining({ id: "enquiry-1" }),
      {
        id: "lead-2",
        sentAt: "2026-11-05T09:00:00Z",
        status: "new",
        message: null,
        home: { href: "/projects/kadal-vista", title: "Kadal Vista" },
        request: { kind: "site_visit", visitDate: "2026-12-05" },
      },
    ]);
  });

  it("keeps a lead on a project nobody can see any more, with no link", async () => {
    db.projects = { data: [lead({ project_slug: null, project_name: null })], error: null };
    expect((await getSentEnquiries("user-1")).enquiries[0]?.home).toBeNull();
  });

  it("leaves out a row that does not fit, and a site visit with no date", async () => {
    db.projects = {
      data: [
        lead({ kind: "brochure" }),
        lead({ id: "lead-3", kind: "site_visit" }),
        lead({ id: "lead-4" }),
      ],
      error: null,
    };
    expect((await getSentEnquiries("user-1")).enquiries.map((row) => row.id)).toEqual(["lead-4"]);
  });

  it("keeps the newest of both lists when together they are more than the list shows", async () => {
    db.homes = {
      data: Array.from({ length: SENT_LIMIT }, (_, index) =>
        home({
          id: `home-${index}`,
          created_at: new Date(Date.UTC(2026, 10, 6, 10, 0, index)).toISOString(),
        }),
      ),
      error: null,
    };
    db.projects = {
      data: [lead({ id: "lead-new", created_at: "2026-11-06T11:30:00Z" })],
      error: null,
    };
    const { enquiries } = await getSentEnquiries("user-1");
    expect(enquiries).toHaveLength(SENT_LIMIT);
    expect(enquiries[0]?.id).toBe("lead-new");
    expect(enquiries.map((row) => row.id)).not.toContain("home-0");
  });

  it("throws on a failed project read and logs only the code", async () => {
    db.projects = { data: [], error: { code: "42501" } };
    await expect(getSentEnquiries("user-1")).rejects.toMatchObject({ code: "42501" });
    expect(db.logged).toEqual([["sent project leads could not be read", { errorCode: "42501" }]]);
  });
});

describe("UT-sent-merge: one list, newest first (ADR-225)", () => {
  const row = (id: string, sentAt: string) => ({
    id,
    sentAt,
    status: "new" as const,
    message: null,
    home: null,
  });

  it("orders by time, then by id for the same moment, and cuts at the limit", () => {
    const merged = mergeSent(
      [row("b", "2026-11-06T10:00:00Z"), row("d", "2026-11-04T10:00:00Z")],
      [row("c", "2026-11-06T10:00:00Z"), row("a", "2026-11-07T10:00:00Z")],
      3,
    );
    expect(merged.map((item) => item.id)).toEqual(["a", "c", "b"]);
  });

  it("puts a time that is not a date last", () => {
    const merged = mergeSent([row("x", "not a date")], [row("y", "2026-11-06T10:00:00Z")], 5);
    expect(merged.map((item) => item.id)).toEqual(["y", "x"]);
  });
});

describe("UT-home-enquiry-already-sent: the home page's earlier-enquiry read (ADR-225)", () => {
  it("asks for the visitor's own enquiry about this home in the last 24 hours", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-06T12:00:00Z"));
    db.recent = { data: [{ id: "enquiry-1" }], error: null };
    expect(await hasRecentHomeEnquiry("user-1", "k3x9a2bd")).toBe(true);
    expect(db.filters).toEqual([
      "select:id, properties!inner(short_id)",
      "eq:user_id:user-1",
      "eq:properties.short_id:k3x9a2bd",
      "gt:created_at:2026-11-05T12:00:00.000Z",
    ]);
    vi.useRealTimers();
  });

  it("is false with none, and false (logged by code) when the read fails", async () => {
    expect(await hasRecentHomeEnquiry("user-1", "k3x9a2bd")).toBe(false);
    db.recent = { data: [], error: { code: "57014" } };
    expect(await hasRecentHomeEnquiry("user-1", "k3x9a2bd")).toBe(false);
    expect(JSON.stringify(db.logged)).toContain("57014");
  });
});
