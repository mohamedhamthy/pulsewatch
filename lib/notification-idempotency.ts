export function notificationEventKey(eventKey: string, userId: string) {
  return `${eventKey}:${userId}`;
}

export function notificationEmailJobId(notificationId: string) {
  return `notification-${notificationId}`;
}

export function shouldRetryEmail(attemptsMade: number, maxAttempts: number) {
  return attemptsMade + 1 < maxAttempts;
}
