# Notification Configuration

`OD-05`-dependent provider configuration must remain disabled until provider and contract approval. Other open settings include retry count/backoff/expiry, retention, template management mode, locale fallback, and replay permissions.

## SMS Gateway

Production Compose defaults `SMS_GATEWAY_ENABLED` to `false`; leave it disabled until the provider and delivery contract are approved. When enabled, configure all three values:

| Runtime setting | GitHub production setting | Notes |
|---|---|---|
| `SMS_GATEWAY_ENABLED` | Variable `PROD_SMS_GATEWAY_ENABLED` | Set to `true` only after approval. |
| `SMS_GATEWAY_URL` | Variable `PROD_SMS_GATEWAY_URL` | HTTPS provider endpoint. |
| `SMS_GATEWAY_API_KEY` | Secret `PROD_SMS_GATEWAY_API_KEY` | Obtain from the approved SMS provider. |
| `SMS_SENDER_ID` | Variable `PROD_SMS_SENDER_ID` | Provider-approved sender ID. |
| `SMS_GATEWAY_TIMEOUT_MS` | Variable `PROD_SMS_GATEWAY_TIMEOUT_MS` | Defaults to 10000 ms; accepted range is 1000-30000 ms. |

The patient-recipient encryption key is configured separately as secret `PROD_SMS_RECIPIENT_ENCRYPTION_KEY` and remains required even while gateway delivery is disabled.
