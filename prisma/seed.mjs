import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_OWNER_NAME?.trim();
  const password = process.env.SEED_OWNER_PASSWORD;
  if (!email || !name || !password || password.length < 12 || password.length > 72) {
    throw new Error("Set SEED_OWNER_EMAIL, SEED_OWNER_NAME, and a 12-72 character SEED_OWNER_PASSWORD before seeding.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash, emailVerified: new Date() },
    update: {},
    select: { id: true },
  });
  const team = await prisma.team.upsert({
    where: { slug: "pulsewatch-workspace" },
    create: { name: "PulseWatch Workspace", slug: "pulsewatch-workspace" },
    update: {},
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: team.id, userId: user.id } },
      create: { teamId: team.id, userId: user.id, role: "Owner" },
      update: { role: "Owner" },
    }),
    prisma.notificationPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
    }),
  ]);
  console.log(`Seeded owner account ${email}.`);
}

main()
  .catch((error) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
