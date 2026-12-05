# Runbook — Clinical/EMR Service (M3)

> Source: SRS §5 (Constraints), SRS-CON-01, NFR-PERF-01

---

## Service Management (PM2)

### Start

```bash
pm2 start ecosystem.config.js --only clinical-emr-service
```

### Stop

```bash
pm2 stop clinical-emr-service
```

### Restart

```bash
pm2 restart clinical-emr-service
```

### View Logs (live)

```bash
pm2 logs clinical-emr-service --lines 100
```

### Check Status

```bash
pm2 status clinical-emr-service
```

---

## Health Check

```bash
curl -s http://localhost:3003/health | jq .
```

**Expected response:**

```json
{
  "status": "ok",
  "db": "connected",
  "eventBus": "connected",
  "icd10Catalogue": "loaded"
}
```

**Degraded response (service still running but impaired):**

```json
{
  "status": "degraded",
  "db": "connected",
  "eventBus": "disconnected",
  "icd10Catalogue": "loaded"
}
```

---

## Troubleshooting

### Database Connection Failure

**Symptom:** `"db": "disconnected"` in health check; logs show `ECONNREFUSED` or `password authentication failed`.

**Steps:**
1. Verify PostgreSQL is running: `sudo systemctl status postgresql`
2. Check `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` env vars.
3. Test connection manually: `psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c '\l'`
4. Check connection pool usage: query `pg_stat_activity` for `clinical_app` sessions.
5. Restart service after fix: `pm2 restart clinical-emr-service`

### Event Bus Connection Failure

**Symptom:** `"eventBus": "disconnected"`; prescriptions/lab requests not reaching Pharmacy/Lab services.

**Steps:**
1. Check broker is running (host defined in `EVENT_BUS_HOST`).
2. Verify credentials (`EVENT_BUS_USER`, `EVENT_BUS_PASSWORD`).
3. Check dead-letter queue (`EVENT_BUS_DEAD_LETTER_QUEUE`) for failed messages.
4. Review retry count (`EVENT_BUS_MAX_RETRIES`); DLQ entries indicate repeated failure.
5. After broker recovery, restart service — events queued during downtime will drain automatically.

### ICD-10 Catalogue Not Loaded

**Symptom:** `"icd10Catalogue": "unloaded"`; ICD-10 search returns `503`.

**Steps:**
1. Verify `ICD10_CATALOGUE_PATH` points to the bundled catalogue file.
2. Check file permissions: `ls -lh $ICD10_CATALOGUE_PATH`
3. If file is corrupted, restore from installation package.
4. Restart service.

### Encounter Finalisation Failing

**Symptom:** `POST /encounters/:id/finalize` returns `422 MISSING_PRIMARY_DIAGNOSIS` or `400 SOAP_INCOMPLETE`.

**Resolution:** This is a user-facing validation error, not a service fault. Advise the doctor to:
- Ensure at least one ICD-10 diagnosis is added with `isPrimary: true`.
- Ensure no SOAP section exceeds 4000 characters.

### Encounter Locked After Finalisation

**Symptom:** Doctor cannot edit SOAP notes; `403 ENCOUNTER_FINALIZED` returned.

**Resolution:** Only an ADMIN user can unlock a finalised encounter via `POST /encounters/:id/unlock` with a mandatory `reason`. This creates an audit log entry. See SRS-BRL-03.

### Performance Degradation (> 2s response)

**NFR target:** ≤ 2s under 20 concurrent users (NFR-PERF-01).

**Steps:**
1. Check active DB connections: `SELECT count(*) FROM pg_stat_activity WHERE datname = 'clinical_db';`
2. Check slow query log in PostgreSQL for queries > 500ms.
3. Verify connection pool is not exhausted (`DB_POOL_MAX`).
4. Check event bus consumer lag if prescription/lab events are queued.
5. Review PM2 cluster mode — ensure the service has adequate CPU allocation.

### PHI Encryption Key Issue

**Symptom:** SOAP note fields return garbled data; decryption errors in logs.

**CAUTION: PHI data at risk. Escalate immediately.**

**Steps:**
1. Do NOT restart the service until the correct key is confirmed.
2. Verify `CLINICAL_PHI_ENCRYPTION_KEY` matches the key used when data was written.
3. Keys are stored in a secure vault — retrieve from the designated key custodian.
4. After key is corrected, restart the service and verify SOAP note retrieval.

---

## PHI Encryption Key Rotation

**Pre-requisites:** Maintenance window; no active encounter sessions.

1. Stop the service: `pm2 stop clinical-emr-service`
2. Run the key rotation script (re-encrypts all SOAP fields with the new key):
   ```bash
   node scripts/rotate-phi-key.js \
     --old-key $OLD_CLINICAL_PHI_ENCRYPTION_KEY \
     --new-key $NEW_CLINICAL_PHI_ENCRYPTION_KEY
   ```
3. Update `CLINICAL_PHI_ENCRYPTION_KEY` in the environment/secrets store.
4. Start the service: `pm2 start clinical-emr-service`
5. Run health check and smoke test a SOAP note read.

---

## Post-Deployment Smoke Tests

After any deployment or migration:

```bash
# 1. Health check
curl -s http://localhost:3003/health | jq .

# 2. ICD-10 search
curl -s "http://localhost:3003/api/v1/icd10/search?q=J45" \
  -H "Authorization: Bearer $TEST_TOKEN" | jq '.results | length'

# 3. Create a test encounter (requires a valid patient ID in the system)
# 4. Record vitals
# 5. Add a diagnosis
# 6. Finalise encounter
# Clean up: delete or unlock the test encounter
```

---

## Escalation

| Condition | Escalate To |
|---|---|
| DB data loss or corruption | Database Administrator |
| PHI encryption key mismatch | Security Officer + System Administrator |
| Event bus messages in DLQ > 10 | Integration / DevOps team |
| Service unresponsive after restart | System Administrator |
| Unlocking a finalised encounter | Requires ADMIN role user |
