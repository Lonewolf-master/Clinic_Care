// WHAT: Writes and claims transactional outbox events.
// COVERS: durable at-least-once event publication
// USES: database query port
export function createOutboxEventModel(db, transactionDb = db) {
  return {
    async insert(row) { return db.query(`INSERT INTO patient_svc.outbox_events(event_id,event_name,payload,created_at) VALUES($1,$2,$3,$4)`,
      [row.eventId,row.eventName,row.payload,row.createdAt ?? new Date().toISOString()]); },
    async pending(limit = 50) { return (await db.query(`SELECT event_id AS "eventId",event_name AS "eventName",payload,attempts
      FROM patient_svc.outbox_events WHERE status='PENDING' ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit])).rows; },
    async markPublished(id, at) { return db.query(`UPDATE patient_svc.outbox_events SET status='PUBLISHED',published_at=$2 WHERE event_id=$1`, [id,at]); },
    async markUnrouted(id, reason) { return db.query(`UPDATE patient_svc.outbox_events SET status='UNROUTED',last_error=$2 WHERE event_id=$1`, [id,reason]); },
    async markFailed(id, attempts, message, dead) { return db.query(`UPDATE patient_svc.outbox_events SET attempts=$2,last_error=$3,status=$4 WHERE event_id=$1`,
      [id,attempts,message,dead ? 'DEAD' : 'PENDING']); },
    async processPending(handler, limit, maxAttempts) {
      return transactionDb.withTransaction(async (tx) => {
        const rows = (await tx.query(`SELECT event_id AS "eventId",event_name AS "eventName",payload,attempts
          FROM patient_svc.outbox_events WHERE status='PENDING' ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit])).rows;
        const deadEvents = [];
        const failedEvents = [];
        const unroutedEvents = [];
        for (const row of rows) {
          try {
            const result = await handler(row);
            if (result?.unrouted) {
              await tx.query(`UPDATE patient_svc.outbox_events SET status='UNROUTED',last_error=$2 WHERE event_id=$1`, [row.eventId,result.reason]);
              unroutedEvents.push(row.eventId);
            } else {
              await tx.query(`UPDATE patient_svc.outbox_events SET status='PUBLISHED',published_at=now() WHERE event_id=$1`, [row.eventId]);
            }
          } catch (error) {
            const attempts = (row.attempts ?? 0) + 1;
            const dead = attempts >= maxAttempts;
            await tx.query(`UPDATE patient_svc.outbox_events SET attempts=$2,last_error=$3,status=$4 WHERE event_id=$1`,
              [row.eventId,attempts,String(error.name ?? 'Error').slice(0,300),dead ? 'DEAD' : 'PENDING']);
            if (dead) deadEvents.push(row.eventId);
            else failedEvents.push(row.eventId);
          }
        }
        return { count: rows.length, deadEvents, failedEvents, unroutedEvents };
      });
    }
  };
}
