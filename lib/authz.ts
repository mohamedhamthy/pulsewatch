import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { TeamRole } from "@prisma/client";

export async function getCurrentUser() {
  const session = await auth();
  if (!session?.user.id || !session.sessionId) return null;

  const databaseSession = await prisma.session.findFirst({
    where: {
      sessionToken: session.sessionId,
      userId: session.user.id,
      expires: { gt: new Date() },
    },
    select: {
      user: { select: { id: true, name: true, email: true, emailVerified: true } },
    },
  });
  if (!databaseSession?.user.emailVerified) return null;
  return databaseSession.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireTeamAccess(teamId: string, roles?: TeamRole[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, reason: "unauthenticated" as const };

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: user.id } },
    select: { teamId: true, role: true },
  });
  if (!membership || (roles && !roles.includes(membership.role))) {
    return { ok: false as const, reason: "forbidden" as const };
  }
  return { ok: true as const, user, membership };
}

export async function requireDefaultTeamAccess(roles?: TeamRole[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, reason: "unauthenticated" as const };

  const membership = await prisma.teamMember.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: { teamId: true, role: true },
  });
  if (!membership || (roles && !roles.includes(membership.role))) {
    return { ok: false as const, reason: "forbidden" as const };
  }
  return { ok: true as const, user, membership };
}
