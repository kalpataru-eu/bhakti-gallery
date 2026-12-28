import { afterEach, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";

afterEach(() => vi.unstubAllEnvs());

it("names only a developer's copy as a test", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(manifest().name).toBe("Бхакти архив");
  expect(manifest().icons?.every((icon) => icon.src.startsWith("/icon-"))).toBe(true);
  vi.stubEnv("NODE_ENV", "development");
  expect(manifest().name).toBe("Бхакти ТЕСТ");
  expect(manifest().icons?.every((icon) => icon.src.startsWith("/test-"))).toBe(true);
});
