import { auth, sheets } from "@googleapis/sheets";
import { env, serviceAccount } from "./env";

/** Columns A and B of the first tab of the old permission sheet (a range without a tab name). */
export async function readRows(): Promise<string[][]> {
  const client = sheets({
    version: "v4",
    auth: new auth.JWT({
      ...serviceAccount(),
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    }),
  });
  const { data } = await client.spreadsheets.values.get(
    { spreadsheetId: env("ALLOWLIST_SHEET_ID"), range: "A:B" },
    { timeout: 10_000 },
  );
  return (data.values ?? []).map((row) => row.map(String));
}
