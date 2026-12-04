# State machines

## Patient lifecycle

```text
                  ADMIN deactivation + reason
ACTIVE ------------------------------------------------> INACTIVE
  |                                                      (terminal in current API)
  |
  +-------------- ADMIN deactivation + reason --------> DECEASED
                                                         (terminal in current API)
```

Only ACTIVE records can be deactivated. The service has no reactivation transition. Physical deletion is not a transition supported by the API.

## Portal account

```text
REGISTERED / UNVERIFIED -- valid PHONE_VERIFICATION OTP --> VERIFIED / UNLOCKED
VERIFIED / UNLOCKED ----- five failed passwords ---------> VERIFIED / LOCKED
LOCKED ------------------ successful password reset -----> UNLOCKED
VERIFIED / UNLOCKED ----- successful login --------------> VERIFIED / UNLOCKED
```

OTP records have a purpose, expiry, attempt count, and consumed timestamp. Refresh tokens transition from active to revoked when used for refresh/logout/reset; expired or revoked tokens cannot be refreshed. The service does not expose a distinct account-deletion flow.

## Outbox event

```text
PENDING -- publish succeeds --> PUBLISHED
PENDING -- publish fails ----> PENDING (retry)
PENDING -- attempts exhausted -> DEAD
```

The publisher uses at-least-once retry semantics. The current event adapter is in-process; durable external delivery and consumer idempotency remain deployment/integration responsibilities.
