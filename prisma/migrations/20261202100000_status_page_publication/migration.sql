-- Add public-update controls and status-page branding.
ALTER TABLE "IncidentUpdate"
ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "StatusPage"
ADD COLUMN "brandName" TEXT,
ADD COLUMN "brandColor" VARCHAR(7);
