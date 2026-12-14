// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { idleForm } from "@/contracts/core";
import { contactMessagesInStore } from "@/mock/services/admin";
import { getStore, resetStore } from "@/mock/store";
import { contactAction } from "./actions";

const LIVE_SLUG = "electrical-design-engineer-savanna-grid";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

const GOOD = { name: "Amina Otieno", email: "amina@example.com", topic: "general", message: "Hello, I have a question about alerts." };

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/contact" });
});
afterEach(() => vi.unstubAllEnvs());

describe("contactAction", () => {
  it("contact action returns field errors then ok message", async () => {
    const bad = await contactAction(idleForm(), form({ name: "A", email: "not-an-email", message: "short" }));
    expect(bad.status).toBe("error");
    expect(Object.keys(bad.errors).sort()).toEqual(["email", "message", "name"]);
    // Values come back so the form keeps what was typed.
    expect(bad.values).toMatchObject({ name: "A", email: "not-an-email", message: "short" });
    expect(contactMessagesInStore(getStore())).toHaveLength(0);

    const ok = await contactAction(bad, form(GOOD));
    expect(ok.status).toBe("ok");
    expect(ok.message).toMatch(/thank/i);
    expect(ok.errors).toEqual({});
    expect(ok.values).toEqual({});
    expect(contactMessagesInStore(getStore())).toEqual([
      { name: "Amina Otieno", email: "amina@example.com", topic: "general", job: null, message: GOOD.message, userId: null },
    ]);
  });

  it("enforces the length limits", async () => {
    const long = await contactAction(idleForm(), form({ ...GOOD, name: "x".repeat(81), message: "y".repeat(2001) }));
    expect(Object.keys(long.errors).sort()).toEqual(["message", "name"]);
    const edge = await contactAction(idleForm(), form({ ...GOOD, name: "Al", message: "y".repeat(2000) }));
    expect(edge.status).toBe("ok");
  });

  it("trims before checking, so blanks do not pass", async () => {
    const r = await contactAction(idleForm(), form({ ...GOOD, name: "   ", message: "          a" }));
    expect(Object.keys(r.errors).sort()).toEqual(["message", "name"]);
  });

  it("an unknown topic falls back to general; a report keeps a valid job slug", async () => {
    await contactAction(idleForm(), form({ ...GOOD, topic: "<script>" }));
    await contactAction(idleForm(), form({ ...GOOD, topic: "report", job: LIVE_SLUG }));
    const [first, second] = contactMessagesInStore(getStore());
    expect(first).toMatchObject({ topic: "general", job: null });
    expect(second).toMatchObject({ topic: "report", job: LIVE_SLUG });
  });

  it.each(["../../etc/passwd", "<script>alert(1)</script>", "x".repeat(300), "no-such-role"])("drops a bad or unknown job %j", async (job) => {
    const r = await contactAction(idleForm(), form({ ...GOOD, topic: "report", job }));
    expect(r.status).toBe("ok");
    expect(contactMessagesInStore(getStore())[0]!.job).toBeNull();
  });

  it("a job is only kept on a report", async () => {
    await contactAction(idleForm(), form({ ...GOOD, topic: "general", job: LIVE_SLUG }));
    expect(contactMessagesInStore(getStore())[0]!.job).toBeNull();
  });

  it("records the signed-in user", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    await contactAction(idleForm(), form(GOOD));
    expect(contactMessagesInStore(getStore())[0]!.userId).toBe("u-eng-wanjiru");
  });

  it("works signed out and with an expired session (no login redirect for a public form)", async () => {
    setMockCookies({ ec_session: "Fe26.2**expired-or-tampered" });
    expect((await contactAction(idleForm(), form(GOOD))).status).toBe("ok");
  });

  it("ignores non-string fields", async () => {
    const fd = form({ ...GOOD });
    fd.set("name", new Blob(["x"]) as unknown as string);
    const r = await contactAction(idleForm(), fd);
    expect(r.errors).toHaveProperty("name");
  });

  it("a failing backend gives a form error, not a crash", async () => {
    setMockCookies({ dev_scenario: "server_error" });
    const r = await contactAction(idleForm(), form(GOOD));
    expect(r.status).toBe("error");
    expect(r.formErrors[0]).toMatch(/could not send/i);
    expect(r.values).toMatchObject({ name: GOOD.name });
  });
});
