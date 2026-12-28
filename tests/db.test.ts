import { createServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { query } from "@/lib/db";

const open: Socket[] = [];
const server = createServer((socket) => {
  open.push(socket);
  socket.on("error", () => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  for (const socket of open) socket.destroy();
  server.close();
});

it("gives up in time on a database that takes the call and says nothing", async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  vi.stubEnv("DATABASE_URL", `postgres://u:p@127.0.0.1:${(server.address() as AddressInfo).port}/db`);
  const start = Date.now();
  await expect(query("select 1", [], 300)).rejects.toThrow();
  expect(Date.now() - start).toBeLessThan(2_000);
});
