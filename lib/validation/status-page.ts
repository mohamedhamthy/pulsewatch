import { z } from "zod";

const statusPageFields = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(63),
  description: z.string().trim().max(1000),
  isPublic: z.boolean(),
  brandName: z.string().trim().max(80),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  monitorIds: z.array(z.string().min(1).max(128)).max(100),
});

const statusPageInputFields = statusPageFields.extend({
  description: z.string().trim().max(1000).default(""),
  isPublic: z.boolean().default(false),
  brandName: z.string().trim().max(80).default(""),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#17191d"),
  monitorIds: z.array(z.string().min(1).max(128)).max(100).default([]),
});

function validateMonitorIds(page: { monitorIds?: string[] }, context: z.RefinementCtx) {
  if (page.monitorIds && new Set(page.monitorIds).size !== page.monitorIds.length) {
    context.addIssue({ code: "custom", path: ["monitorIds"], message: "Selected monitors must be unique." });
  }
}

export const statusPageInputSchema = statusPageInputFields.superRefine(validateMonitorIds);

export const statusPagePatchSchema = statusPageFields.partial()
  .superRefine(validateMonitorIds)
  .refine((value) => Object.keys(value).length > 0, "Provide at least one status page field.");
