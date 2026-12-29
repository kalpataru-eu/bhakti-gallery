import { deflateRawSync } from "node:zlib";
import type { sheets_v4 } from "@googleapis/sheets";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/person/[id]/route";
import { pictureType, picturesByRow, readStudents, readZip } from "@/lib/students";

const world = vi.hoisted(() => ({ email: null as string | null, photo: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({
    api: { getSession: async () => world.email && { user: { email: world.email, emailVerified: true } } },
  }),
  isAllowed: async (email: string) => email.endsWith("@example.org"),
  isAdmin: async (email: string) => email === "boss@example.org",
  memberPhoto: world.photo,
}));

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);

function zip(files: Record<string, string | Buffer>): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const packed = deflateRawSync(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, Buffer.from(name), packed);
    directory.push(entry, Buffer.from(name));
    at += 30 + name.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

const rel = (id: string, target: string) => `<Relationship Id="${id}" Type="t" Target="${target}"/>`;
const anchor = (row: number, id: string) =>
  `<xdr:oneCellAnchor><xdr:from><xdr:col>2</xdr:col><xdr:row>${row}</xdr:row></xdr:from><a:blip r:embed="${id}"/></xdr:oneCellAnchor>`;
const book = zip({
  "xl/workbook.xml": `<sheets><sheet name="Други" r:id="r1"/><sheet name="Бхакти" r:id="r2"/></sheets>`,
  "xl/_rels/workbook.xml.rels": rel("r1", "worksheets/sheet1.xml") + rel("r2", "worksheets/sheet2.xml"),
  "xl/worksheets/_rels/sheet2.xml.rels": rel("d", "../drawings/drawing1.xml"),
  "xl/drawings/drawing1.xml": anchor(1, "p1") + anchor(2, "p2"),
  "xl/drawings/_rels/drawing1.xml.rels": rel("p1", "../media/image1.jpg") + rel("p2", "../media/page.svg"),
  "xl/media/image1.jpg": JPEG,
  "xl/media/page.svg": "<svg/>",
});

it("finds the pictures of a tab by their row, and takes only pictures", () => {
  expect(readZip(book).get("xl/media/image1.jpg")!()).toEqual(JPEG);
  expect(picturesByRow(book, "Бхакти")).toEqual(new Map([[2, JPEG]]));
  expect(picturesByRow(book, "Други").size).toBe(0);
  expect(() => readZip(Buffer.from("not a zip"))).toThrow();
  expect(pictureType(Buffer.from("<svg"))).toBeUndefined();
});

it("reads the wanted columns wherever they are, and no others", async () => {
  const table = [
    ["№", "Мобилен телефон", "Духовно име", "и-мейл", "Рожден ден", "Посвещение", "Бележки"],
    ["1", "0888", " Рада  даси ", "One@Example.org, two@example.org", "1.1", "2020", "лично"],
    ["2", "0889", "Без поща", "няма", "2.2", "", ""],
  ];
  const asked: string[] = [];
  const api = {
    spreadsheets: {
      values: {
        get: async () => ({ data: { values: [table[0]] } }),
        batchGet: async ({ ranges }: { ranges: string[] }) => {
          asked.push(...ranges);
          const column = (range: string) => /!([A-Z])2/.exec(range)![1].charCodeAt(0) - 65;
          return { data: { valueRanges: ranges.map((r) => ({ values: [table.slice(1).map((row) => row[column(r)])] })) } };
        },
      },
    },
  } as unknown as sheets_v4.Sheets;
  expect(await readStudents(api, "id", async () => book)).toEqual([
    { emails: ["one@example.org", "two@example.org"], name: "Рада даси", phone: "0888", birthday: "1.1", initiated: "2020", photo: JPEG },
  ]);
  expect(asked.sort()).toEqual(["B", "C", "D", "E", "F"].map((c) => `'Бхакти'!${c}2:${c}`));
});

const ID = "0b9f6c1e-1111-4222-8333-444455556666";
const get = (id: string) =>
  GET(new Request(`http://localhost/api/person/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => world.photo.mockReset().mockResolvedValue(JPEG));

it("shows a person's photo to admins only", async () => {
  for (const [email, status] of [[null, 401], ["stranger@example.com", 403], ["user@example.org", 404]] as const) {
    world.email = email;
    expect((await get(ID)).status).toBe(status);
  }
  expect(world.photo).not.toHaveBeenCalled();
  world.email = "boss@example.org";
  const response = await get(ID);
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  expect(response.headers.get("cache-control")).toMatch(/^private/);
  expect((await get("' or 1=1")).status).toBe(404);
  world.photo.mockResolvedValue(Buffer.from("<html>"));
  expect((await get(ID)).status).toBe(404);
});
