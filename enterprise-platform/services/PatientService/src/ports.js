// WHAT: Documents dependency contracts shared by services and adapters.
// COVERS: ports-and-adapters architecture
// USES: JSDoc only
/**
 * @typedef {{ query(text: string, params?: unknown[]): Promise<{rows: object[]}>,
 * withTransaction<T>(work: (tx: object) => Promise<T>): Promise<T> }} Database
 * @typedef {{ save(patientId: string, bytes: Buffer): Promise<void>, get(patientId: string): Promise<Buffer|null> }} PhotoStorage
 * @typedef {{ getHistory(patientId: string, category: string): Promise<object[]> }} HistoryProvider
 * @typedef {{ send(phone: string, purpose: string, code: string): Promise<void> }} NotificationSender
 * @typedef {{ publish(event: object): Promise<void> }} EventPublisher
 * @typedef {{ now(): Date }} Clock
 */
export {};
