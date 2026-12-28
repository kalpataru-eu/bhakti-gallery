import { expect, it, vi } from "vitest";
import { makeAuth } from "@/lib/auth";
import { memoryKV } from "@/lib/kv";

process.env.BETTER_AUTH_SECRET = "test-secret-0123456789-abcdefghij-KLMNOP";
process.env.BETTER_AUTH_URL = "http://localhost:3000";

const email = "listed@example.org";
const PHONE = "192.168.1.20:3000";

async function linkFor(host: string, proto: string) {
  const sendLink = vi.fn<(email: string, url: string) => Promise<void>>(async () => {});
  const auth = makeAuth({ kv: memoryKV(), isAllowed: async (one) => one === email, sendLink, devHost: PHONE });
  const ask = (address: string) =>
    auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/magic-link", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host,
          "x-forwarded-host": host,
          "x-forwarded-proto": proto,
          origin: `${proto}://${host}`,
        },
        body: JSON.stringify({ email: address, callbackURL: "/" }),
      }),
    );
  await ask("stranger@example.org");
  expect(sendLink).not.toHaveBeenCalled();
  await ask(email);
  return new URL(sendLink.mock.calls[0][1]).origin;
}

it("makes the link for the host that asked, and for no unknown one", async () => {
  expect(await linkFor(PHONE, "http")).toBe(`http://${PHONE}`);
  expect(await linkFor("localhost:3000", "http")).toBe("http://localhost:3000");
  expect(await linkFor("evil.example", "https")).toBe("http://localhost:3000");
});
