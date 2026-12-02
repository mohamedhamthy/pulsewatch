import { createServer } from "node:http";
import Redis from "ioredis";
import { Server } from "socket.io";
import { prisma } from "../lib/prisma";
import { authenticateRealtimeCookie } from "../lib/realtime-auth";
import { authorizedRealtimeSessionIds, parseRealtimeEnvelope } from "../lib/realtime-audience";
import { realtimeChannel } from "../lib/realtime-events";

const redisUrl = process.env.REDIS_URL;
const secret = process.env.AUTH_SECRET;
if (!redisUrl) throw new Error("REDIS_URL is required to start the realtime server.");
if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to a random value of at least 32 characters.");

const port = Number(process.env.REALTIME_PORT ?? "3032");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("REALTIME_PORT must be a valid TCP port.");
const allowedOrigins = (process.env.REALTIME_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
if (!allowedOrigins.length) throw new Error("REALTIME_ALLOWED_ORIGINS must contain at least one trusted application origin.");
const allowedOriginSet = new Set(allowedOrigins);
const secureCookie = process.env.NODE_ENV === "production";

const redisPublisher = new Redis(redisUrl);
const redisSubscriber = new Redis(redisUrl);
const httpServer = createServer((request, response) => {
  if (request.method !== "GET" || request.url !== "/healthz") {
    response.writeHead(404).end();
    return;
  }
  void redisPublisher.ping().then((pong) => {
    const healthy = pong === "PONG" && redisSubscriber.status === "ready";
    response.writeHead(healthy ? 200 : 503, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: healthy ? "ok" : "degraded" }));
  }).catch(() => {
    response.writeHead(503, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "degraded" }));
  });
});

const io = new Server(httpServer, {
  cors: { origin: allowedOrigins, credentials: true },
  allowRequest(request, callback) {
    const origin = request.headers.origin;
    callback(null, Boolean(origin && allowedOriginSet.has(origin)));
  },
  maxHttpBufferSize: 16_384,
  transports: ["websocket"],
});

io.use(async (socket, next) => {
  try {
    const session = await authenticateRealtimeCookie(
      socket.request.headers.cookie,
      secret,
      secureCookie,
      async (userId, sessionId) => {
        const valid = await prisma.session.findFirst({
          where: {
            sessionToken: sessionId,
            userId,
            expires: { gt: new Date() },
            user: { emailVerified: { not: null } },
          },
          select: { userId: true, sessionToken: true },
        });
        return valid ? { userId: valid.userId, sessionId: valid.sessionToken } : null;
      },
    );
    if (!session) {
      next(new Error("Unauthorized"));
      return;
    }
    socket.data.userId = session.userId;
    socket.data.sessionId = session.sessionId;
    await socket.join(`session:${session.sessionId}`);
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

const directory = {
  async findTeamSessionIds(teamId: string) {
    const sessions = await prisma.session.findMany({
      where: {
        expires: { gt: new Date() },
        user: {
          emailVerified: { not: null },
          teamMemberships: { some: { teamId } },
        },
      },
      select: { sessionToken: true },
    });
    return sessions.map((session) => session.sessionToken);
  },
  async findUserSessionIds(userId: string) {
    const sessions = await prisma.session.findMany({
      where: {
        userId,
        expires: { gt: new Date() },
        user: { emailVerified: { not: null } },
      },
      select: { sessionToken: true },
    });
    return sessions.map((session) => session.sessionToken);
  },
};

redisSubscriber.on("message", (channel, rawEvent) => {
  if (channel !== realtimeChannel) return;
  const event = parseRealtimeEnvelope(rawEvent);
  if (!event) return;
  void authorizedRealtimeSessionIds(event, directory).then((sessionIds) => {
    for (const sessionId of sessionIds) {
      io.to(`session:${sessionId}`).emit(event.eventType, event.payload);
    }
  }).catch((error: unknown) => {
    console.error("Could not authorize realtime event recipients.", error instanceof Error ? error.name : "UnknownError");
  });
});
redisPublisher.on("error", (error) => console.error("Realtime Redis publisher error.", error.name));
redisSubscriber.on("error", (error) => console.error("Realtime Redis subscriber error.", error.name));

async function start() {
  await Promise.all([prisma.$connect(), redisPublisher.ping(), redisSubscriber.ping()]);
  await redisSubscriber.subscribe(realtimeChannel);
  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, "0.0.0.0", resolve);
  });
  console.log(JSON.stringify({ event: "realtime.started", port }));
}

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  console.log(JSON.stringify({ event: "realtime.shutdown", signal }));
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await Promise.all([redisPublisher.quit(), redisSubscriber.quit(), prisma.$disconnect()]);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void shutdown(signal).catch((error: unknown) => {
      console.error("Realtime shutdown failed.", error instanceof Error ? error.name : "UnknownError");
      process.exitCode = 1;
    });
  });
}

void start().catch(async (error: unknown) => {
  console.error("Realtime server failed to start.", error instanceof Error ? error.name : "UnknownError");
  await Promise.allSettled([io.close(), redisPublisher.quit(), redisSubscriber.quit(), prisma.$disconnect()]);
  process.exitCode = 1;
});
