// WHAT: Records notifications in memory for deterministic portal tests.
// COVERS: notification sender test port
// USES: no external modules
export function createMemoryNotificationSender() {
  const messages = [];
  return { isConfigured: true, messages, async send(phone, purpose, code) { messages.push({ phone, purpose, code }); } };
}
