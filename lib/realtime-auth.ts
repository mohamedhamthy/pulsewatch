import { getToken } from "next-auth/jwt";

export type RealtimeSession = { userId: string; sessionId: string };

export async function authenticateRealtimeCookie(
  cookieHeader: string | undefined,
  secret: string,
  secureCookie: boolean,
  resolveSession: (userId: string, sessionId: string) => Promise<RealtimeSession | null>,
) {
  if (!cookieHeader) return null;
  const token = await getToken({
    req: new Request("http://localhost", { headers: { cookie: cookieHeader } }),
    secret,
    secureCookie,
  });
  if (typeof token?.sub !== "string" || typeof token.sessionId !== "string") return null;
  return resolveSession(token.sub, token.sessionId);
}
