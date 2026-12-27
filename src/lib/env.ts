export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function serviceAccount(): { email: string; key: string } {
  return {
    email: env("GOOGLE_SA_EMAIL"),
    // Env stores often keep the PEM key on one line with literal "\n".
    key: env("GOOGLE_SA_PRIVATE_KEY").replace(/\\n/g, "\n"),
  };
}
