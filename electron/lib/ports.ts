import { createServer } from "node:net";

/**
 * Binds an ephemeral port on the given host, releases it, and returns the
 * number. The port is not reserved after this resolves, so the caller should
 * bind it immediately; in practice a freshly released ephemeral port is not
 * reused by another process within the startup window.
 */
export function findFreePort(host = "127.0.0.1"): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", reject);
    probe.listen(0, host, () => {
      const address = probe.address();
      if (address === null || typeof address === "string") {
        probe.close(() => reject(new Error("Could not determine a free port.")));
        return;
      }
      const { port } = address;
      probe.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}
