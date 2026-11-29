import net from "node:net";

// Railway puts Postgres to sleep when the site has been idle for a while, and the first
// connection after that can fail while it boots. Keep trying until the deadline instead of
// failing the page or the startup migration.

export type RetryOptions = { deadlineMs?: number; delayMs?: number; attemptTimeoutMs?: number };

export async function connectWithRetry(host: string, port: number, opts: RetryOptions = {}): Promise<net.Socket> {
  const { deadlineMs = 60_000, delayMs = 1_000, attemptTimeoutMs = 10_000 } = opts;
  const giveUpAt = Date.now() + deadlineMs;
  for (;;) {
    try {
      return await connectOnce(host, port, Math.min(attemptTimeoutMs, Math.max(1, giveUpAt - Date.now())));
    } catch (err) {
      if (Date.now() + delayMs >= giveUpAt) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

function connectOnce(host: string, port: number, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    const fail = (err: Error) => {
      socket.destroy();
      reject(err);
    };
    socket.setTimeout(timeoutMs, () => fail(new Error(`Timed out connecting to ${host}:${port}`)));
    socket.once("error", fail);
    socket.once("connect", () => {
      socket.setTimeout(0);
      socket.removeAllListeners("timeout");
      socket.removeListener("error", fail);
      resolve(socket);
    });
  });
}

// The postgres client calls this for every new connection and expects a connected socket back.
// Its types leave the option out, so callers spread this into the options object.
export function retryingSocket(opts?: RetryOptions) {
  return {
    socket: ({ host, port }: { host: string[]; port: number[] }) => connectWithRetry(host[0] ?? "localhost", port[0] ?? 5432, opts),
  };
}
