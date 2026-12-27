"use client";

import { createAuthClient } from "better-auth/react";
import { magicLinkClient } from "better-auth/client/plugins";
import { useState, type SubmitEvent } from "react";

const client = createAuthClient({ plugins: [magicLinkClient()] });
const FAILED = "Нещо се обърка. Опитайте отново след малко.";
const URLS = { callbackURL: "/", errorCallbackURL: "/signin?error=google" };

export function SignInForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(
    call: () => Promise<{ error: unknown }>,
    success: string,
  ) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await call();
      setMessage(error ? FAILED : success);
    } catch {
      setMessage(FAILED);
    }
    setBusy(false);
  }

  function sendLink(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    run(
      () => client.signIn.magicLink({ email, callbackURL: "/" }),
      "Ако имейлът е в списъка, ще получите връзка.",
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(() => client.signIn.social({ provider: "google", ...URLS }), "")
        }
      >
        Вход с Google
      </button>
      {/* post: without JavaScript the address must not end up in the URL */}
      <form method="post" onSubmit={sendLink}>
        <label htmlFor="email">Имейл</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
        <button type="submit" disabled={busy}>
          Изпрати ми връзка за вход
        </button>
      </form>
      <p role="status">{message}</p>
    </>
  );
}
