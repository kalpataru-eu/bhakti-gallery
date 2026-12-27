import { describe, expect, it } from "vitest";
import { migrationTarget } from "../scripts/migrate.mjs";

const DB = "postgres://example.test/db";

describe("migrationTarget", () => {
  it("migrates production in the production build", () => {
    expect(migrationTarget({ VERCEL: "1", VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: DB })).toBe(DB);
  });
  it("never touches a database from a preview build", () => {
    expect(migrationTarget({ VERCEL: "1", VERCEL_ENV: "preview", DATABASE_URL_UNPOOLED: DB })).toBeNull();
  });
  it("fails the production build when the address is missing", () => {
    expect(() => migrationTarget({ VERCEL: "1", VERCEL_ENV: "production" })).toThrow("DATABASE_URL_UNPOOLED");
  });
  it("migrates the local database, or skips without one", () => {
    expect(migrationTarget({ DATABASE_URL_UNPOOLED: DB })).toBe(DB);
    expect(migrationTarget({})).toBeNull();
  });
});
