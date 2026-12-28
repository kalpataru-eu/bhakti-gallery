import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LinkPage from "@/app/signin/link/page";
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

/** What the browser asks for when "Влез" is pressed on the mailed page. */
async function buttonTarget(url: string) {
  const token = new URL(url).searchParams.get("token")!;
  const html = renderToStaticMarkup(
    await LinkPage({ searchParams: Promise.resolve({ token }) }),
  );
  expect(html).toContain('<button type="submit">Влез</button>');
  const target = new URL(/action="([^"]+)"/.exec(html)![1], url);
  for (const [, name, value] of html.matchAll(/name="([^"]+)" value="([^"]*)"/g)) {
    target.searchParams.set(name, value);
  }
  expect(html).toContain('method="get"');
  return target.toString();
}

const press = async (auth: Auth, url: string) =>
  open(auth, await buttonTarget(url));

const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** Signs in by emailed link and returns the session cookie. */
async function signIn(auth: Auth, sendLink: ReturnType<typeof setup>["sendLink"]) {
  await askForLink(auth, LISTED);
  return cookieFrom(await press(auth, sendLink.mock.lastCall![1]));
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
      expect.stringContaining(`${ORIGIN}/signin/link?token=`),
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
    const response = await press(second.auth, first.sendLink.mock.lastCall![1]);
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
    await press(auth, url);
    const second = await press(auth, url);
    expect(second.status).toBe(302);
    expect(second.headers.get("location")).toBe("/signin?error=link");
    expect(cookieFrom(second)).not.toContain("session_token=");
  });

  it("a link expires after 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { auth, sendLink } = setup();
    await askForLink(auth, LISTED);
    vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1000);
    const response = await press(auth, sendLink.mock.lastCall![1]);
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

describe("the mailed page", () => {
  it("does not spend the link when a scanner only opens it", async () => {
    const kv = memoryKV();
    const getAndDelete = vi.spyOn(kv, "getAndDelete");
    const { auth, sendLink } = setup(kv);
    await askForLink(auth, LISTED);
    const url = sendLink.mock.lastCall![1];
    await buttonTarget(url);
    await buttonTarget(url);
    expect(getAndDelete).not.toHaveBeenCalled();
    const response = await press(auth, url);
    expect(cookieFrom(response)).toContain("session_token=");
  });

  it("without a token shows the used-link message", async () => {
    expect(
      await redirectOf(LinkPage({ searchParams: Promise.resolve({}) })),
    ).toBe("/signin?error=link");
  });
});

describe("mail limits", () => {
  const askTimes = async (auth: Auth, email: string, times: number) => {
    for (let i = 0; i < times; i++) await askForLink(auth, email);
  };

  it("sends an address 3 links in 15 minutes, same reply after", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { auth, sendLink } = setup();
    const first = await (await askForLink(auth, LISTED)).text();
    await askForLink(auth, LISTED.toUpperCase());
    await askTimes(auth, LISTED, 2);
    const fourth = await askForLink(auth, LISTED);
    expect(sendLink).toHaveBeenCalledTimes(3);
    expect(fourth.status).toBe(200);
    expect(await fourth.text()).toBe(first);

    vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1000);
    await askForLink(auth, LISTED);
    expect(sendLink).toHaveBeenCalledTimes(4);
    vi.useRealTimers();
  });

  it("stops at 100 mails a day, across instances", async () => {
    const emails = Array.from({ length: 101 }, (_, i) => `m${i}@example.org`);
    world.allowed = new Set(emails);
    const kv = memoryKV();
    const one = setup(kv);
    const two = setup(kv);
    // Strangers must not use up the members' quota.
    for (let i = 0; i < 5; i++) await askForLink(one.auth, `s${i}@example.org`);
    for (const email of emails.slice(0, 50)) await askForLink(one.auth, email);
    for (const email of emails.slice(50)) await askForLink(two.auth, email);
    expect(one.sendLink).toHaveBeenCalledTimes(50);
    expect(two.sendLink).toHaveBeenCalledTimes(50);
  });

  it("replies before a deferred send, having asked nothing", async () => {
    const tasks: (() => Promise<void>)[] = [];
    const isAllowed = vi.fn(async () => true);
    const sendLink = vi.fn(async () => {});
    const auth = makeAuth({
      kv: memoryKV(),
      isAllowed,
      sendLink,
      defer: (task) => void tasks.push(task),
    });
    expect((await askForLink(auth, LISTED)).status).toBe(200);
    expect(isAllowed).not.toHaveBeenCalled();
    await tasks[0]();
    expect(sendLink).toHaveBeenCalledTimes(1);
  });
});

describe("what the handler serves", () => {
  const post = (auth: Auth, path: string, body: object) =>
    auth.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify(body),
      }),
    );

  it("answers 404 on every endpoint the app does not use", async () => {
    const { auth, sendLink } = setup();
    const cookie = await signIn(auth, sendLink);
    const used = [
      "/sign-in/social",
      "/callback/:id",
      "/sign-in/magic-link",
      "/magic-link/verify",
      "/sign-out",
    ];
    const unused = Object.values(auth.api as Record<string, { path?: string }>)
      .map((endpoint) => endpoint.path)
      .filter((path): path is string => !!path && !used.includes(path))
      .map((path) => path.replace(/:\w+/g, "x"));
    expect(unused).toEqual(
      expect.arrayContaining(["/update-user", "/revoke-sessions", "/get-session"]),
    );
    for (const path of unused) {
      const response = await auth.handler(
        new Request(`${ORIGIN}/api/auth${path}`, {
          method: "POST",
          headers: { cookie, origin: ORIGIN },
        }),
      );
      expect([path, response.status]).toEqual([path, 404]);
    }
  });

  it("signs out for good", async () => {
    const { auth, sendLink } = setup();
    const cookie = await signIn(auth, sendLink);
    const session = () => auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(await session()).not.toBeNull();
    // Better Auth refuses other origins too, but skips that check under test.
    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth/sign-out`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie, origin: ORIGIN },
        body: "{}",
      }),
    );
    expect(response.status).toBe(200);
    // The old cookie, had someone kept it, opens nothing.
    expect(await session()).toBeNull();
  });

  it("refuses an oversized body", async () => {
    const { auth, sendLink } = setup();
    const response = await post(auth, "/sign-in/magic-link", {
      email: LISTED,
      metadata: { filler: "x".repeat(5000) },
    });
    expect(response.status).toBe(413);
    expect(sendLink).not.toHaveBeenCalled();
  });

  it("refuses a long name", async () => {
    const { auth, sendLink } = setup();
    const response = await post(auth, "/sign-in/magic-link", {
      email: LISTED,
      name: "x".repeat(101),
    });
    expect(response.status).toBe(400);
    expect(sendLink).not.toHaveBeenCalled();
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
