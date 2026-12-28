import { auth, sheets } from "@googleapis/sheets";
import { drive } from "@googleapis/drive";
import { env, serviceAccount } from "./env";
import { readStudents } from "./students";

/** The list of students. It opens only for those it is shared with, the service account among them. */
const STUDENTS_ID = "1VenjTmO172C9m2uV66bFu5fM0R4f10Ft65AGSVqq_Vo";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

export async function fetchStudents() {
  const jwt = new auth.JWT({
    ...serviceAccount(),
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  return readStudents(sheets({ version: "v4", auth: jwt }), STUDENTS_ID, async () => {
    const { data } = await drive({ version: "v3", auth: jwt }).files.export(
      { fileId: STUDENTS_ID, mimeType: XLSX },
      { responseType: "arraybuffer", timeout: 40_000 },
    );
    return Buffer.from(data as ArrayBuffer);
  });
}
