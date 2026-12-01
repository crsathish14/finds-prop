// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  unsave: vi.fn(),
  saveProject: vi.fn(),
  unsaveProject: vi.fn(),
}));
const notes = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("../actions", () => ({
  readSavedHomes: actions.read,
  saveHomeAction: actions.save,
  unsaveHomeAction: actions.unsave,
  saveProjectAction: actions.saveProject,
  unsaveProjectAction: actions.unsaveProject,
}));
vi.mock("@/lib/notify", () => ({ notify: notes }));

const state = await import("../saved-state");

const SIGNED_IN = {
  ok: true,
  data: { signedIn: true, shortIds: ["aaaaaaaa"], projectSlugs: ["kadal-vista"] },
};
const SIGNED_OUT = { ok: true, data: { signedIn: false, shortIds: [], projectSlugs: [] } };
const OK = { ok: true, data: { saved: true } };
const REFUSED = { ok: false, code: "FORBIDDEN" };

beforeEach(() => {
  state.resetSavedForTests();
  actions.read.mockReset();
  actions.save.mockReset();
  actions.unsave.mockReset();
  actions.saveProject.mockReset();
  actions.unsaveProject.mockReset();
  notes.success.mockReset();
  notes.error.mockReset();
  window.sessionStorage.clear();
});

describe("saved-state: the visitor's saved homes in the browser (S5-T01)", () => {
  it("reads who is signed in and which homes they saved, once", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    await state.ensureSavedLoaded("saved");
    await state.ensureSavedLoaded("saved");
    expect(actions.read).toHaveBeenCalledTimes(1);
    const snapshot = state.getSavedSnapshot();
    expect(snapshot.ready).toBe(true);
    expect(snapshot.signedIn).toBe(true);
    expect(snapshot.saved.has("aaaaaaaa")).toBe(true);
  });

  it("a signed-in tap saves at once and keeps it when the server agrees", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.save.mockResolvedValue(OK);
    const outcome = await state.toggleSaved("bbbbbbbb", "/auth", vi.fn());
    expect(outcome).toBe("saved");
    expect(actions.save).toHaveBeenCalledWith({ shortId: "bbbbbbbb" });
    expect(state.getSavedSnapshot().saved.has("bbbbbbbb")).toBe(true);
  });

  it("a second tap on a saved home removes it", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.unsave.mockResolvedValue({ ok: true, data: { saved: false } });
    const outcome = await state.toggleSaved("aaaaaaaa", "/auth", vi.fn());
    expect(outcome).toBe("removed");
    expect(actions.unsave).toHaveBeenCalledWith({ shortId: "aaaaaaaa" });
    expect(state.getSavedSnapshot().saved.has("aaaaaaaa")).toBe(false);
  });

  it("puts the set back when the server refuses the change", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.save.mockResolvedValue(REFUSED);
    const outcome = await state.toggleSaved("bbbbbbbb", "/auth", vi.fn());
    expect(outcome).toBe("failed");
    expect(state.getSavedSnapshot().saved.has("bbbbbbbb")).toBe(false);
  });

  it("sends a signed-out visitor to sign in, and remembers the home for this tab", async () => {
    actions.read.mockResolvedValue(SIGNED_OUT);
    const go = vi.fn();
    const outcome = await state.toggleSaved("bbbbbbbb", "/auth?gate=save", go);
    expect(outcome).toBe("signed-out");
    expect(go).toHaveBeenCalledWith("/auth?gate=save");
    expect(actions.save).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBe("bbbbbbbb");
  });

  it("saves the remembered home once after the visitor comes back signed in, with a word", async () => {
    window.sessionStorage.setItem("findsprop:pending-save:v1", "bbbbbbbb");
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.save.mockResolvedValue(OK);
    await state.ensureSavedLoaded("Saved to your dashboard");
    expect(actions.save).toHaveBeenCalledWith({ shortId: "bbbbbbbb" });
    expect(notes.success).toHaveBeenCalledWith("Saved to your dashboard");
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBeNull();
  });

  it("does not save a remembered home for a visitor who is still signed out", async () => {
    window.sessionStorage.setItem("findsprop:pending-save:v1", "bbbbbbbb");
    actions.read.mockResolvedValue(SIGNED_OUT);
    await state.ensureSavedLoaded("x");
    expect(actions.save).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBe("bbbbbbbb");
  });

  it("reads again after a failed read, rather than keeping the failure", async () => {
    actions.read.mockResolvedValueOnce({ ok: false, code: "UPSTREAM_FAILED" });
    actions.read.mockResolvedValueOnce(SIGNED_OUT);
    expect(await state.ensureSavedLoaded("x")).toBe(false);
    expect(await state.ensureSavedLoaded("x")).toBe(true);
    expect(actions.read).toHaveBeenCalledTimes(2);
  });

  it("a tap before the read has finished waits for it, then acts", async () => {
    actions.read.mockResolvedValue(SIGNED_OUT);
    const go = vi.fn();
    const outcome = await state.toggleSaved("cccccccc", "/auth", go);
    expect(outcome).toBe("signed-out");
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("treats a session that ended after the page opened as signed out: remembers the home and sends the visitor to sign in", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.save.mockResolvedValue({ ok: false, code: "UNAUTHENTICATED" });
    const go = vi.fn();
    const outcome = await state.toggleSaved("bbbbbbbb", "/auth?gate=save", go);
    expect(outcome).toBe("signed-out");
    expect(go).toHaveBeenCalledWith("/auth?gate=save");
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBe("bbbbbbbb");
    expect(state.getSavedSnapshot().signedIn).toBe(false);
    expect(state.getSavedSnapshot().saved.has("bbbbbbbb")).toBe(false);
  });

  it("does the same when the account has no verified phone", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.save.mockResolvedValue({ ok: false, code: "FORBIDDEN", reason: "PHONE_NOT_VERIFIED" });
    const go = vi.fn();
    expect(await state.toggleSaved("bbbbbbbb", "/auth?gate=save", go)).toBe("signed-out");
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("sends the visitor to sign in when the session ended on a removal, with nothing to save afterwards", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.unsave.mockResolvedValue({ ok: false, code: "UNAUTHENTICATED" });
    const go = vi.fn();
    expect(await state.toggleSaved("aaaaaaaa", "/auth?gate=save", go)).toBe("signed-out");
    expect(go).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBeNull();
  });
});

describe("saved-state: saved projects share the set (ADR-227)", () => {
  it("reads the saved projects with the homes, each under its project key", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    await state.ensureSavedLoaded("saved");
    const { saved } = state.getSavedSnapshot();
    expect(saved.has(state.projectKey("kadal-vista"))).toBe(true);
    expect(saved.has("kadal-vista")).toBe(false);
  });

  it("saves a project through the project action, never the home action", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.saveProject.mockResolvedValue(OK);
    const outcome = await state.toggleSaved(state.projectKey("green-park"), "/auth", vi.fn());
    expect(outcome).toBe("saved");
    expect(actions.saveProject).toHaveBeenCalledWith({ slug: "green-park" });
    expect(actions.save).not.toHaveBeenCalled();
    expect(state.getSavedSnapshot().saved.has(state.projectKey("green-park"))).toBe(true);
  });

  it("removes a saved project through the project action", async () => {
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.unsaveProject.mockResolvedValue({ ok: true, data: { saved: false } });
    const outcome = await state.toggleSaved(state.projectKey("kadal-vista"), "/auth", vi.fn());
    expect(outcome).toBe("removed");
    expect(actions.unsaveProject).toHaveBeenCalledWith({ slug: "kadal-vista" });
    expect(actions.unsave).not.toHaveBeenCalled();
  });

  it("remembers a project for a signed-out visitor and saves it after sign-in", async () => {
    actions.read.mockResolvedValueOnce(SIGNED_OUT);
    const go = vi.fn();
    expect(await state.toggleSaved(state.projectKey("green-park"), "/auth", go)).toBe("signed-out");
    expect(window.sessionStorage.getItem("findsprop:pending-save:v1")).toBe("project:green-park");
    state.resetSavedForTests();
    window.sessionStorage.setItem("findsprop:pending-save:v1", "project:green-park");
    actions.read.mockResolvedValue(SIGNED_IN);
    actions.saveProject.mockResolvedValue(OK);
    await state.ensureSavedLoaded("Saved to your dashboard");
    expect(actions.saveProject).toHaveBeenCalledWith({ slug: "green-park" });
    expect(notes.success).toHaveBeenCalledWith("Saved to your dashboard");
  });
});

describe("saved-state: reading again after the chat saved in words (ADR-228)", () => {
  it("reads nothing before the first read, then picks up what changed", async () => {
    await state.reloadSaved();
    expect(actions.read).not.toHaveBeenCalled();
    actions.read.mockResolvedValueOnce(SIGNED_IN);
    await state.ensureSavedLoaded("x");
    actions.read.mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, shortIds: [], projectSlugs: ["green-park"] },
    });
    await state.reloadSaved();
    const { saved } = state.getSavedSnapshot();
    expect(saved.has("aaaaaaaa")).toBe(false);
    expect(saved.has(state.projectKey("green-park"))).toBe(true);
  });

  it("keeps what the hearts show when the read fails", async () => {
    actions.read.mockResolvedValueOnce(SIGNED_IN);
    await state.ensureSavedLoaded("x");
    actions.read.mockResolvedValueOnce({ ok: false, code: "UPSTREAM_FAILED" });
    await state.reloadSaved();
    expect(state.getSavedSnapshot().saved.has("aaaaaaaa")).toBe(true);
  });
});
