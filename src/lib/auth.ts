import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { betterAuth } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  isAPIError,
} from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import { after } from "next/server";
import { createAllowlist } from "./allowlist";
import { query } from "./db";
import { env } from "./env";
import { upstashKV, type KV } from "./kv";
import { createMembers, type Change } from "./members";
import { fetchStudents, readRows } from "./sheet";

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const LINK_SECONDS = 15 * 60;
const LINK_ERROR_PAGE = "/signin?error=link";
const MAILS_PER_ADDRESS = 3; // in LINK_SECONDS
const MAILS_PER_DAY = 100; // Resend's free daily quota
const MAX_BODY_BYTES = 4096;
const MAX_NAME_LENGTH = 100;
// Every other Better Auth endpoint answers 404. An allow list rather than
// `disabledPaths`, which cannot match routes such as /reset-password/:token.
const SERVED_PATHS = new Set(
  [
    "/sign-in/social",
    "/callback/google",
    "/sign-in/magic-link",
    "/magic-link/verify",
    "/sign-out",
  ].map((path) => `/api/auth${path}`),
);

/**
 * Sign-in without a database: sessions, link tokens and rate limits live in
 * the KV; Better Auth's user rows stay in each instance's memory, and the
 * session carries its own copy of the user.
 */
export function makeAuth(o: {
  kv: KV;
  isAllowed(email: string): Promise<boolean>;
  sendLink(email: string, url: string): Promise<void>;
  /** Runs the whole send; production does it after the reply has left. */
  defer?(task: () => Promise<void>): void | Promise<void>;
  /** A second address of a developer's copy, for trying it on a phone. */
  devHost?: string;
}) {
  const key = (name: string) => `auth:${name}`;
  const defer = o.defer ?? ((task: () => Promise<void>) => task());

  /** False once this address, or the whole day, has had its share of mail. */
  async function mayMail(email: string): Promise<boolean> {
    const hash = createHash("sha256").update(email).digest("base64url");
    const own = await o.kv.increment(`mail:to:${hash}`, LINK_SECONDS);
    if (own > MAILS_PER_ADDRESS) return false;
    return (await o.kv.increment("mail:day", 24 * 60 * 60)) <= MAILS_PER_DAY;
  }

  const auth = betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    ...(o.devHost
      ? {
          baseURL: {
            allowedHosts: ["localhost:3000", o.devHost],
            fallback: process.env.BETTER_AUTH_URL,
          },
          trustedOrigins: [`http://${o.devHost}`], // https alone is assumed
          advanced: { trustedProxyHeaders: true }, // Next.js fills in http or https
        }
      : { baseURL: process.env.BETTER_AUTH_URL }),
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
        // The mailed link opens our page, not the endpoint that spends the
        // token: mail scanners follow links, but do not press buttons.
        sendMagicLink: async ({ email, token, url }) => {
          const page = new URL("/signin/link", url);
          page.searchParams.set("token", token);
          const address = email.toLowerCase();
          // Nothing here may change the reply, or its timing in production,
          // which would tell a listed address from an unlisted one.
          await defer(async () => {
            try {
              if (!(await o.isAllowed(address))) return;
              if (!(await mayMail(address))) return;
              await o.sendLink(address, page.toString());
            } catch (error) {
              // Mail and store errors can quote the address.
              console.error(
                "auth: could not send the link",
                error instanceof Error ? error.name : typeof error,
              );
            }
          });
        },
      }),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/magic-link") return;
        if ((ctx.body?.name?.length ?? 0) > MAX_NAME_LENGTH) {
          throw new APIError("BAD_REQUEST", { message: "Name is too long" });
        }
      }),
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

  async function handler(request: Request): Promise<Response> {
    if (!SERVED_PATHS.has(new URL(request.url).pathname)) {
      return new Response("Not Found", { status: 404 });
    }
    if (!request.body) return auth.handler(request);
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) {
      return new Response("Payload Too Large", { status: 413 });
    }
    return auth.handler(
      new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body,
      }),
    );
  }

  return { ...auth, handler };
}

let allowlist: ReturnType<typeof createAllowlist> | undefined;
let auth: ReturnType<typeof makeAuth> | undefined;
let kv: KV | undefined;

// Built on first use, so that `next build` needs no environment.
const getKV = () => (kv ??= upstashKV());

const members = createMembers(query, readRows);

// A developer's copy has its own database but the live store: under the same
// key its members could enter the live site while the live database is down.
const getAllowlist = () =>
  (allowlist ??= createAllowlist({
    read: members.read,
    kv: getKV(),
    storeKey: process.env.NODE_ENV === "production" ? "members:v1" : "members:v1:dev",
  }));

export const isAllowed = (email: string) => getAllowlist().isAllowed(email);
export const isAdmin = (email: string) => getAllowlist().isAdmin(email);

/** Straight from the database, for the page where they are changed. */
export const listMembers = members.people;

async function changed(result: Promise<Change>): Promise<Change> {
  const change = await result;
  getAllowlist().forget();
  return change;
}
export const addMember = (by: string, email: string) => changed(members.add(by, email));
export const renameMember = members.rename;
export const setMemberPhoto = members.setPhoto;
export const memberPhoto = members.photo;
export const ownPhoto = members.photoOf;
export const fillMembers = async (by: string) => members.fillFrom(by, await fetchStudents());
export const joinMembers = members.join;
export const splitMember = members.split;
export const removeMember = (by: string, email: string) => changed(members.remove(by, email));
export const setActive = (by: string, email: string, active: boolean) =>
  changed(members.setActive(by, email, active));
export const setRole = (by: string, email: string, role: "admin" | "user") =>
  changed(members.setRole(by, email, role));

/** Without a mail key a developer opens the link from this file, git-ignored. */
async function keepLink(_to: string, url: string): Promise<void> {
  await mkdir("node_modules/.cache", { recursive: true });
  await writeFile("node_modules/.cache/signin-link.txt", url);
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
  ]) {
    env(name);
  }
  // Only the emailed link needs it, so a developer can work without it.
  const live = process.env.NODE_ENV === "production";
  if (live) {
    env("RESEND_API_KEY");
  } else if (!process.env.RESEND_API_KEY) {
    console.warn("auth: no RESEND_API_KEY, sign-in links go to node_modules/.cache/signin-link.txt");
  }
  auth = makeAuth({
    kv: getKV(),
    isAllowed,
    sendLink: live || process.env.RESEND_API_KEY ? mail : keepLink,
    devHost: live ? undefined : process.env.DEV_HOST,
    defer: (task) => after(task),
  });
  return auth;
}
