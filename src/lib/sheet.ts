import { auth, sheets } from "@googleapis/sheets";
import { env, serviceAccount } from "./env";

/** Column A of the first tab of the allowlist sheet (a range without a tab name). */
export async function readRows(): Promise<string[]> {
  const client = sheets({
    version: "v4",
    auth: new auth.JWT({
      ...serviceAccount(),
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    }),
  });
  const { data } = await client.spreadsheets.values.get(
    { spreadsheetId: env("ALLOWLIST_SHEET_ID"), range: "A:A" },
    { timeout: 10_000 },
  );
  return (data.values ?? []).map((row) => String(row[0] ?? ""));
}
