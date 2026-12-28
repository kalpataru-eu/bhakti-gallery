import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The first load of the auth library is slow while other checks run beside it.
vi.setConfig({ testTimeout: 20_000 });

// getAuth keeps what it built, so every test loads the module afresh.
const freshGetAuth = async () => (await import("@/lib/auth")).getAuth;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-0123456789-abcdefghij-KLMNOP");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("GOOGLE_CLIENT_ID", "test-client-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-client-secret");
  vi.stubEnv("KV_REST_API_URL", "https://kv.example.org");
  vi.stubEnv("KV_REST_API_TOKEN", "test-token");
  vi.stubEnv("RESEND_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getAuth without RESEND_API_KEY", () => {
  it("refuses to start in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const getAuth = await freshGetAuth();
    expect(() => getAuth()).toThrow("RESEND_API_KEY");
  });

  it("starts in development and says once that mail is off", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const getAuth = await freshGetAuth();
    expect(getAuth()).toBe(getAuth());
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.lastCall![0]).toContain("RESEND_API_KEY");
  });

  it("still needs the other variables in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    const getAuth = await freshGetAuth();
    expect(() => getAuth()).toThrow("GOOGLE_CLIENT_ID");
  });
});
