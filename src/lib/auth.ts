import { betterAuth } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import { after } from "next/server";
import { createAllowlist } from "./allowlist";
import { env } from "./env";
import { upstashKV, type KV } from "./kv";
import { readRows } from "./sheet";

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const LINK_SECONDS = 15 * 60;
const LINK_ERROR_PAGE = "/signin?error=link";

/**
 * Sign-in without a database: sessions, link tokens and rate limits live in
 * the KV; Better Auth's user rows stay in each instance's memory, and the
 * session carries its own copy of the user.
 */
export function makeAuth(o: {
  kv: KV;
  isAllowed(email: string): Promise<boolean>;
  sendLink(email: string, url: string): Promise<void>;
}) {
  const key = (name: string) => `auth:${name}`;

  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    secondaryStorage: {
      get: (name) => o.kv.get(key(name)),
      set: (name, value, ttl) => o.kv.set(key(name), value, ttl),
      delete: (name) => o.kv.delete(key(name)),
      getAndDelete: (name) => o.kv.getAndDelete(key(name)),
      increment: (name, ttl) => o.kv.increment(key(name), ttl),
    },
    verification: { storeInDatabase: false, storeIdentifier: "hashed" },
    // A fixed 30 days: pages cannot renew the cookie while rendering.
    session: { expiresIn: SESSION_SECONDS, disableSessionRefresh: true },
    // Google's tokens are never used, so they are not put in a cookie.
    account: { storeAccountCookie: false },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
      },
    },
    plugins: [
      magicLink({
        expiresIn: LINK_SECONDS,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          if (!(await o.isAllowed(email))) return;
          // A failure must not change the reply, which would tell a listed
          // address from an unlisted one. Mail errors can quote the address.
          try {
            await o.sendLink(email.toLowerCase(), url);
          } catch (error) {
            console.error(
              "auth: could not send the link",
              error instanceof Error ? error.name : typeof error,
            );
          }
        },
      }),
    ],
    hooks: {
      // A used or expired link lands on our page, whatever URL it asked for.
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/magic-link/verify") return;
        const failure = ctx.context.returned;
        if (!isAPIError(failure)) return;
        const location = new Headers(failure.headers).get("location");
        if (location && new URL(location).searchParams.has("error")) {
          throw ctx.redirect(LINK_ERROR_PAGE);
        }
      }),
    },
    onAPIError: { errorURL: "/signin" },
    logger: {
      // The extra arguments carry request data, so only the message is kept.
      log: (level, message) =>
        console[level](`auth: ${message.replace(/\S+@\S+/g, "[email]")}`),
    },
  });
}

let allowlist: ReturnType<typeof createAllowlist> | undefined;
let auth: ReturnType<typeof makeAuth> | undefined;
let kv: KV | undefined;

// Built on first use, so that `next build` needs no environment.
const getKV = () => (kv ??= upstashKV());

export function isAllowed(email: string): Promise<boolean> {
  allowlist ??= createAllowlist({ readRows, kv: getKV() });
  return allowlist.isAllowed(email);
}

async function mail(to: string, url: string): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env("RESEND_API_KEY")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: "Бхакти архив <archive@kalpataru.eu>",
      to,
      subject: "Вход в Бхакти архив",
      text: `Отворете връзката, за да влезете в Бхакти архив:\n\n${url}\n\nВръзката важи 15 минути и може да се използва само веднъж.\nАко не сте я поискали, не правете нищо.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.error("auth: Resend refused the mail", response.status);
  }
}

export function getAuth() {
  if (auth) return auth;
  for (const name of [
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "RESEND_API_KEY",
  ]) {
    env(name);
  }
  auth = makeAuth({
    kv: getKV(),
    isAllowed,
    // Sent after the reply, so its timing is the same for any address.
    sendLink: async (email, url) =>
      after(() =>
        mail(email, url).catch((error: Error) =>
          console.error("auth: could not send the link", error.name),
        ),
      ),
  });
  return auth;
}
