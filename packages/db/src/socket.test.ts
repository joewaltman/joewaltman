import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { connectWithRetry } from "./socket";

const servers: net.Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

// Find a free port, then release it so the first connection attempts are refused.
async function freePort(): Promise<number> {
  const s = net.createServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as net.AddressInfo;
  await new Promise((r) => s.close(r));
  return port;
}

describe("connectWithRetry", () => {
  it("keeps trying until a server that is still booting starts listening", async () => {
    const port = await freePort();
    setTimeout(() => {
      const s = net.createServer((c) => c.end());
      servers.push(s);
      s.listen(port, "127.0.0.1");
    }, 600);
    const started = Date.now();
    const socket = await connectWithRetry("127.0.0.1", port, { deadlineMs: 5_000, delayMs: 100 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(500);
    expect(socket.readyState).toBe("open");
    socket.destroy();
  });

  it("gives up with the last error after the deadline", async () => {
    const port = await freePort();
    await expect(connectWithRetry("127.0.0.1", port, { deadlineMs: 400, delayMs: 100 })).rejects.toThrow(/ECONNREFUSED/);
  });
});
