import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAuth } from "@/lib/auth";
import { requireMember } from "@/lib/member";
import { memoryKV, type KV } from "@/lib/kv";

const ORIGIN = "http://localhost:3000";
const LISTED = "listed@example.org";

process.env.BETTER_AUTH_SECRET = "test-secret-0123456789-abcdefghij-KLMNOP";
process.env.BETTER_AUTH_URL = ORIGIN;
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

// requireMember takes its auth and allowlist from the production singletons
// and the cookie from the request; all three are replaced here.
const world = vi.hoisted(() => ({
  auth: undefined as unknown,
  allowed: new Set<string>(),
  headers: new Headers(),
}));
vi.mock("next/headers", () => ({ headers: async () => world.headers }));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getAuth: () => world.auth,
  isAllowed: async (email: string) => world.allowed.has(email),
}));

function setup(kv: KV = memoryKV()) {
  const sendLink = vi.fn<(email: string, url: string) => Promise<void>>(
    async () => {},
  );
  const auth = makeAuth({
    kv,
    isAllowed: async (email) => world.allowed.has(email),
    sendLink,
  });
  return { auth, sendLink };
}

type Auth = ReturnType<typeof makeAuth>;

const askForLink = (auth: Auth, email: string) =>
  auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ email, callbackURL: "/" }),
    }),
  );

const open = (auth: Auth, url: string) => auth.handler(new Request(url));

const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** Signs in by emailed link and returns the session cookie. */
async function signIn(auth: Auth, sendLink: ReturnType<typeof setup>["sendLink"]) {
  await askForLink(auth, LISTED);
  return cookieFrom(await open(auth, sendLink.mock.lastCall![1]));
}

const redirectOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "no redirect",
    (error: { digest?: string }) => error.digest?.split(";")[2],
  );

beforeEach(() => {
  world.allowed = new Set([LISTED]);
  world.headers = new Headers();
});

describe("emailed link", () => {
  it("sends a link to a listed email", async () => {
    const { auth, sendLink } = setup();
    const response = await askForLink(auth, LISTED);
    expect(response.status).toBe(200);
    expect(sendLink).toHaveBeenCalledTimes(1);
    expect(sendLink).toHaveBeenCalledWith(
      LISTED,
      expect.stringContaining(`${ORIGIN}/api/auth/magic-link/verify?token=`),
    );
  });

  it("sends nothing to an unlisted one, same reply", async () => {
    const { auth, sendLink } = setup();
    const listed = await askForLink(auth, LISTED);
    sendLink.mockClear();
    const unlisted = await askForLink(auth, "stranger@example.org");
    expect(sendLink).not.toHaveBeenCalled();
    expect(unlisted.status).toBe(listed.status);
    expect(await unlisted.text()).toBe(await listed.text());
    expect([...unlisted.headers]).toEqual([...listed.headers]);
  });

  it("gives the same reply when the mail fails, without logging the address", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { auth, sendLink } = setup();
    sendLink.mockRejectedValue(new Error(`no mail for ${LISTED}`));
    const response = await askForLink(auth, LISTED);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: true });
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(LISTED);
    log.mockRestore();
  });

  it("a link works on a second instance sharing kv", async () => {
    const kv = memoryKV();
    const first = setup(kv);
    const second = setup(kv);
    await askForLink(first.auth, LISTED);
    const response = await open(second.auth, first.sendLink.mock.lastCall![1]);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/`);
    const cookie = cookieFrom(response);
    expect(cookie).toContain("session_token=");

    // And the session is readable by an instance that never saw the sign-in.
    const session = await setup(kv).auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(session?.user).toMatchObject({ email: LISTED, emailVerified: true });
  });

  it("a link works once", async () => {
    const { auth, sendLink } = setup();
    await askForLink(auth, LISTED);
    const url = sendLink.mock.lastCall![1];
    await open(auth, url);
    const second = await open(auth, url);
    expect(second.status).toBe(302);
    expect(second.headers.get("location")).toBe("/signin?error=link");
    expect(cookieFrom(second)).not.toContain("session_token=");
  });

  it("a link expires after 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { auth, sendLink } = setup();
    await askForLink(auth, LISTED);
    vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1000);
    const response = await open(auth, sendLink.mock.lastCall![1]);
    expect(response.headers.get("location")).toBe("/signin?error=link");
    vi.useRealTimers();
  });

  it("keeps neither the token nor the link in kv", async () => {
    const kv = memoryKV();
    const stored: string[] = [];
    const { auth, sendLink } = setup({
      ...kv,
      set: (key, value, ttl) => {
        stored.push(key, value);
        return kv.set(key, value, ttl);
      },
    });
    await askForLink(auth, LISTED);
    const token = new URL(sendLink.mock.lastCall![1]).searchParams.get("token")!;
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.join("\n")).not.toContain(token);
  });
});

describe("Google", () => {
  it("starts at Google with the return address of this site", async () => {
    const response = await setup().auth.handler(
      new Request(`${ORIGIN}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      }),
    );
    const url = new URL(((await response.json()) as { url: string }).url);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(
      `${ORIGIN}/api/auth/callback/google`,
    );
  });
});

describe("requireMember", () => {
  it("returns the listed member", async () => {
    const { auth, sendLink } = setup();
    world.auth = auth;
    world.headers.set("cookie", await signIn(auth, sendLink));
    await expect(requireMember()).resolves.toEqual({ email: LISTED });
  });

  it("redirects to /signin without a session", async () => {
    world.auth = setup().auth;
    expect(await redirectOf(requireMember())).toBe("/signin");
  });

  it("rejects a removed email with a live session", async () => {
    const { auth, sendLink } = setup();
    world.auth = auth;
    world.headers.set("cookie", await signIn(auth, sendLink));
    world.allowed.clear();
    expect(await redirectOf(requireMember())).toBe("/denied");
  });

  it("rejects an unverified Google email", async () => {
    const { auth } = setup();
    world.auth = auth;
    const context = await auth.$context;
    // What Google's callback leaves behind for an unverified address.
    const { user } = await context.internalAdapter.createOAuthUser(
      { email: LISTED, name: "x", emailVerified: false },
      { providerId: "google", accountId: "1" },
    );
    const session = await context.internalAdapter.createSession(user.id);
    const { name } = context.authCookies.sessionToken;
    const { serializeSignedCookie } = await import("better-call");
    const cookie = await serializeSignedCookie(name, session.token, context.secret);
    world.headers.set("cookie", cookie.split(";")[0]);
    expect(await redirectOf(requireMember())).toBe("/denied");
  });
});
