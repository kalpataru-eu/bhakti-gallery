import { afterEach, expect, it, vi } from "vitest";
import { decline, install, INSTALL_SCRIPT, installWay, isDeclined } from "@/lib/install";

const ANDROID = "Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0) Chrome/140";

function phone(userAgent: string, { installed = false, touch = 0 } = {}) {
  const target = new EventTarget();
  vi.stubGlobal("window", target);
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: touch });
  vi.stubGlobal("matchMedia", () => ({ matches: installed }));
  new Function(INSTALL_SCRIPT)();
  return target;
}
const offer = () =>
  Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome: "dismissed" }),
  });

afterEach(() => vi.unstubAllGlobals());

it("shows a button once Chrome on a phone offers it, and uses the offer once", async () => {
  const target = phone(ANDROID);
  expect(installWay()).toBeNull();
  const event = offer();
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(installWay()).toBe("button");
  await install();
  await install();
  expect(event.prompt).toHaveBeenCalledTimes(1);
  expect(installWay()).toBeNull();
});

it("goes away once the app is installed", () => {
  const target = phone(ANDROID);
  target.dispatchEvent(offer());
  target.dispatchEvent(new Event("appinstalled"));
  expect(installWay()).toBeNull();
});

it("explains it on an iPhone and an iPad", () => {
  phone(IPHONE);
  expect(installWay()).toBe("ios");
  phone(MAC, { touch: 5 });
  expect(installWay()).toBe("ios");
});

it("is silent on a computer and inside the app", () => {
  phone(WINDOWS).dispatchEvent(offer());
  expect(installWay()).toBeNull();
  phone(MAC);
  expect(installWay()).toBeNull();
  phone(IPHONE, { installed: true });
  expect(installWay()).toBeNull();
});

it("remembers that it was closed, where the browser keeps anything", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  expect(isDeclined()).toBe(false);
  decline();
  expect(isDeclined()).toBe(true);
  vi.unstubAllGlobals();
  vi.stubGlobal("localStorage", undefined);
  expect(() => decline()).not.toThrow();
  expect(isDeclined()).toBe(false);
});
