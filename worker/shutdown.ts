type Closable = { close: () => Promise<unknown> };
type Disconnectable = { quit: () => Promise<unknown> };

export function createGracefulShutdown(resources: {
  stopScheduling: () => void;
  server: { listening?: boolean; close: (callback: (error?: Error) => void) => void };
  worker: Closable;
  queue: Closable;
  redisClients: Disconnectable[];
  disconnectDatabase: () => Promise<unknown>;
}) {
  let shutdownPromise: Promise<void> | null = null;
  return () => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      resources.stopScheduling();
      if (resources.server.listening !== false) {
        await new Promise<void>((resolve, reject) => {
          resources.server.close((error) => error ? reject(error) : resolve());
        });
      }
      await resources.worker.close();
      await resources.queue.close();
      await Promise.all(resources.redisClients.map((client) => client.quit()));
      await resources.disconnectDatabase();
    })();
    return shutdownPromise;
  };
}
