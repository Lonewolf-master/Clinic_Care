# Runbook — M5 Pharmacy and Inventory Management

---

## Service Overview

| Item | Value |
|------|-------|
| Service name | pharmacy-service |
| Default port | 3005 |
| Health endpoint | `GET /health/ready` |
| Database | PostgreSQL — `pharmacy_db` schema |
| Event bus queue | `pharmacy.prescriptions` |
| Dead-letter queue | `pharmacy.dlq` |
| Deployment | On-premises local server (SRS-CON-01) |

---

## Starting and Stopping

```bash
# Start
systemctl start pharmacy-service

# Stop
systemctl stop pharmacy-service

# Restart
systemctl restart pharmacy-service

# Status
systemctl status pharmacy-service

# View logs (live)
journalctl -u pharmacy-service -f
```

---

## Health Checks

```bash
# Liveness
curl http://localhost:3005/health/live
# Expected: {"status":"UP"}

# Readiness (checks DB + event bus)
curl http://localhost:3005/health/ready
# Expected: {"status":"READY","checks":{"db":"UP","eventBus":"UP"}}
# 503 if any check fails
```

---

## Common Incidents

### Incident: Service returns 503 / health check fails

**Likely causes:**
1. PostgreSQL not running
2. Event bus not running
3. Configuration missing

**Steps:**
```bash
# 1. Check service logs
journalctl -u pharmacy-service --since "10 minutes ago"

# 2. Check PostgreSQL
systemctl status postgresql
psql -U pharmacy_app -d pharmacy_db -c "SELECT 1;"

# 3. Check event bus
systemctl status rabbitmq-server   # or equivalent

# 4. Check environment variables are set
systemctl show pharmacy-service --property Environment

# 5. Restart service
systemctl restart pharmacy-service
```

---

### Incident: Stock movement immutability trigger firing unexpectedly

**Symptom:** Application logs show `ERROR: stock_movement rows are immutable`  
**Cause:** Code is attempting to UPDATE or DELETE a stock_movement row  
**Resolution:**
1. Identify which code path triggered the UPDATE/DELETE
2. Fix: replace with an INSERT of a new ADJUSTED movement row
3. Never modify the trigger or disable it; it enforces SRS-BRL-13

---

### Incident: Prescription not appearing in PENDING queue

**Likely causes:**
1. Event bus consumer stopped
2. Event consumed but INSERT failed (check DB)
3. Duplicate event silently dropped (check idempotency)

**Steps:**
```bash
# 1. Check event bus consumer is running
journalctl -u pharmacy-service | grep "event"

# 2. Check dead-letter queue for failed messages
# (command depends on event bus implementation)

# 3. Query DB for prescription
psql -U pharmacy_app -d pharmacy_db -c \
  "SELECT prescription_id, status, received_at FROM pharmacy_db.prescription ORDER BY received_at DESC LIMIT 10;"

# 4. Replay the event from the event bus if available
# (manual re-publish to pharmacy.prescriptions queue)
```

---

### Incident: Dispensing fails with ERR_BUSINESS_RULE (zero stock) unexpectedly

**Symptom:** Staff reports drug is "in stock" but dispense fails  
**Steps:**
```bash
# 1. Check actual stock
psql -U pharmacy_app -d pharmacy_db -c \
  "SELECT d.drug_name, di.current_stock
   FROM pharmacy_db.drug_inventory di
   JOIN pharmacy_db.drug d ON d.drug_id = di.drug_id
   WHERE di.drug_id = '<drug-id>';"

# 2. Verify stock movements sum matches current_stock
psql -U pharmacy_app -d pharmacy_db -c \
  "SELECT SUM(quantity) as calculated_stock
   FROM pharmacy_db.stock_movement
   WHERE drug_id = '<drug-id>';"

# 3. If mismatch, reconcile via ADJUSTED movement (never direct UPDATE)
# 4. If currentStock really is 0, receive new stock via POST /api/inventory/receive
```

---

### Incident: Low-stock alert not triggered

**Likely causes:**
1. `drug.minimumStockLevel` is 0 (default; no alert configured)
2. Event bus publishing failure
3. Notification Service not consuming events

**Steps:**
```bash
# 1. Check drug threshold setting
psql -U pharmacy_app -d pharmacy_db -c \
  "SELECT drug_name, minimum_stock_level, current_stock FROM pharmacy_db.drug_inventory di
   JOIN pharmacy_db.drug d ON d.drug_id = di.drug_id
   WHERE di.drug_id = '<drug-id>';"

# 2. If minimumStockLevel=0, have ADMIN set it via PATCH /api/drugs/{id}
# 3. Check event bus for pharmacy.stock.low messages
# 4. Check Notification Service is running
```

---

## Database Maintenance

### Check Migration Status

```bash
flyway info -url=jdbc:postgresql://localhost:5432/pharmacy_db \
            -user=$DB_USER -password=$DB_PASSWORD \
            -schemas=pharmacy_db
```

### Apply Pending Migrations

```bash
flyway migrate -url=jdbc:postgresql://localhost:5432/pharmacy_db \
               -user=$DB_USER -password=$DB_PASSWORD \
               -schemas=pharmacy_db \
               -locations=filesystem:/opt/pharmacy-service/migrations
```

### Backup

```bash
# Daily backup (run as cron)
pg_dump -U pharmacy_app -F c pharmacy_db > /backups/pharmacy_$(date +%Y%m%d).dump
```

---

## Security Procedures

### JWT Public Key Rotation

1. Identity Service team generates new RSA key pair
2. Update `JWT_PUBLIC_KEY` environment variable with new public key
3. Restart pharmacy-service: `systemctl restart pharmacy-service`
4. Confirm health check: `GET /health/ready`

### Database Password Rotation

1. Update PostgreSQL user password: `ALTER USER pharmacy_app PASSWORD 'new-password';`
2. Update `DB_PASSWORD` environment variable
3. Restart pharmacy-service

---

## Escalation

| Issue | Escalate To |
|-------|------------|
| Data inconsistency (stock mismatch) | Backend Lead + DBA |
| PHI data exposure in logs | Security Officer immediately |
| DB corruption | DBA + Backend Lead |
| Event bus outage | Infrastructure team |
