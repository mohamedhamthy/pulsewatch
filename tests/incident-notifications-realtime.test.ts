import assert from "node:assert/strict";
import test from "node:test";
import { encode } from "next-auth/jwt";
import { isMonitorRecovered, isNewOutage } from "../lib/incident-state";
import { authenticateRealtimeCookie } from "../lib/realtime-auth";
import { authorizedRealtimeSessionIds, parseRealtimeEnvelope } from "../lib/realtime-audience";
import { notificationEmailJobId, notificationEventKey, shouldRetryEmail } from "../lib/notification-idempotency";

test("incident transitions create one incident per outage and resolve only after recovery", () => {
  assert.equal(isNewOutage("Operational", "Down"), true);
  assert.equal(isNewOutage("Down", "Down"), false);
  assert.equal(isNewOutage("Unknown", "Down"), true);
  assert.equal(isMonitorRecovered(true, "Operational"), true);
  assert.equal(isMonitorRecovered(false, "Operational"), false);
  assert.equal(isMonitorRecovered(true, "Paused"), false);
});

test("notification event keys and email job IDs are stable and retries are bounded", () => {
  assert.equal(notificationEventKey("incident:created:abc", "user-1"), "incident:created:abc:user-1");
  assert.equal(notificationEmailJobId("notice-1"), "notification-notice-1");
  assert.equal(shouldRetryEmail(0, 5), true);
  assert.equal(shouldRetryEmail(4, 5), false);
});

test("Socket.IO authentication accepts only a valid Auth.js cookie with an active session", async () => {
  const secret = "test-secret-with-more-than-thirty-two-characters";
  const cookieName = "authjs.session-token";
  const token = await encode({
    token: { sub: "user-1", sessionId: "session-1" },
    secret,
    salt: cookieName,
  });
  let resolved = "";
  const session = await authenticateRealtimeCookie(
    `${cookieName}=${token}`,
    secret,
    false,
    async (userId, sessionId) => {
      resolved = `${userId}:${sessionId}`;
      return { userId, sessionId };
    },
  );
  assert.equal(resolved, "user-1:session-1");
  assert.deepEqual(session, { userId: "user-1", sessionId: "session-1" });

  const invalid = await authenticateRealtimeCookie(
    `${cookieName}=invalid`,
    secret,
    false,
    async () => null,
  );
  assert.equal(invalid, null);
});

test("realtime events fan out only to session IDs authorized for the exact audience", async () => {
  const event = parseRealtimeEnvelope(JSON.stringify({
    eventType: "incident:created",
    audienceType: "team",
    audienceId: "team-a",
    payload: { id: "incident-a" },
  }));
  assert.ok(event);
  const recipients = await authorizedRealtimeSessionIds(event, {
    async findTeamSessionIds(teamId) { return teamId === "team-a" ? ["session-a"] : []; },
    async findUserSessionIds(userId) { return userId === "user-a" ? ["session-user-a"] : []; },
  });
  assert.deepEqual(recipients, ["session-a"]);
  const userEvent = parseRealtimeEnvelope(JSON.stringify({
    eventType: "notification:created",
    audienceType: "user",
    audienceId: "user-a",
    payload: { id: "notification-a" },
  }));
  assert.ok(userEvent);
  const userRecipients = await authorizedRealtimeSessionIds(userEvent, {
    async findTeamSessionIds() { return []; },
    async findUserSessionIds(userId) { return userId === "user-a" ? ["session-user-a"] : []; },
  });
  assert.deepEqual(userRecipients, ["session-user-a"]);
  const otherUserRecipients = await authorizedRealtimeSessionIds({ ...userEvent, audienceId: "user-b" }, {
    async findTeamSessionIds() { return []; },
    async findUserSessionIds(userId) { return userId === "user-a" ? ["session-user-a"] : []; },
  });
  assert.deepEqual(otherUserRecipients, []);
  assert.equal(parseRealtimeEnvelope(JSON.stringify({ eventType: "global", audienceType: "team", audienceId: "x", payload: {} })), null);
});
