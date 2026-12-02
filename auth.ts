import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { loginSchema } from "@/lib/validation/auth";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";

const sessionMaxAgeSeconds = 60 * 60 * 24 * 7;

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: sessionMaxAgeSeconds },
  useSecureCookies: process.env.NODE_ENV === "production",
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const rateLimit = await consumeRateLimit("login", parsed.data.email, 10, 15 * 60 * 1000);
        if (!rateLimit.allowed) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
          select: { id: true, name: true, email: true, emailVerified: true, passwordHash: true },
        });
        if (!user?.passwordHash || !user.emailVerified) return null;
        if (!await compare(parsed.data.password, user.passwordHash)) return null;

        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        const sessionId = randomUUID();
        await prisma.session.create({
          data: {
            sessionToken: sessionId,
            userId: user.id,
            expires: new Date(Date.now() + sessionMaxAgeSeconds * 1000),
          },
        });
        token.sub = user.id;
        token.sessionId = sessionId;
      } else if (token.sessionId) {
        const validSession = await prisma.session.findFirst({
          where: { sessionToken: token.sessionId, expires: { gt: new Date() } },
          select: { id: true },
        });
        if (!validSession) {
          token.sub = undefined;
          token.sessionId = undefined;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.sessionId = token.sessionId ?? "";
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.sessionId) {
        await prisma.session.deleteMany({ where: { sessionToken: message.token.sessionId } });
      }
    },
  },
});
