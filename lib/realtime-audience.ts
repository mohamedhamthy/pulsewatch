import { z } from "zod";
import { realtimeEventNames } from "./realtime-types";

const envelopeSchema = z.object({
  eventType: z.enum(realtimeEventNames),
  audienceType: z.enum(["team", "user"]),
  audienceId: z.string().min(1).max(128),
  payload: z.record(z.string(), z.unknown()),
});

export type RealtimeEnvelope = z.infer<typeof envelopeSchema>;

export function parseRealtimeEnvelope(value: string): RealtimeEnvelope | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  const event = envelopeSchema.safeParse(parsed);
  return event.success ? event.data : null;
}

export async function authorizedRealtimeSessionIds(
  event: Pick<RealtimeEnvelope, "audienceType" | "audienceId">,
  directory: {
    findTeamSessionIds(teamId: string): Promise<string[]>;
    findUserSessionIds(userId: string): Promise<string[]>;
  },
) {
  return event.audienceType === "team"
    ? directory.findTeamSessionIds(event.audienceId)
    : directory.findUserSessionIds(event.audienceId);
}
