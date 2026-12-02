import { z } from "zod";

export const incidentStatuses = ["Investigating", "Identified", "Monitoring", "Resolved"] as const;
export const incidentSeverities = ["Minor", "Major", "Critical"] as const;

export const incidentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.enum(incidentStatuses).optional(),
  severity: z.enum(incidentSeverities).optional(),
});

export const incidentUpdateSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  status: z.enum(incidentStatuses).optional(),
  severity: z.enum(incidentSeverities).optional(),
  publishPublicly: z.boolean().default(false),
});

export const notificationPreferenceSchema = z.object({
  emailEnabled: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
  incidentAlerts: z.boolean().optional(),
  recoveryAlerts: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one preference.");
