# Validation and error handling

| Condition | HTTP | Error code / behavior |
|---|---:|---|
| Malformed JSON, UUID, unsupported property, invalid query or header | 400 | `ERR_VALIDATION` |
| Payment `<= 0`, over balance, unsupported business value, missing Mobile Money reference | 422 | `ERR_VALIDATION`; overpayment includes exact current balance |
| Missing/invalid token | 401 | `ERR_UNAUTHENTICATED` |
| Authenticated but insufficient role | 403 | `ERR_FORBIDDEN` |
| Unknown billing invoice/tariff | 404 | `ERR_NOT_FOUND` |
| Locked invoice, conflicting retry, duplicate tariff code, blocked insurer policy | 409 | `ERR_CONFLICT` |
| Request body over 64 KiB | 413 | `ERR_PAYLOAD_TOO_LARGE` |
| Database connectivity/schema dependency unavailable | 503 | `ERR_DEPENDENCY_UNAVAILABLE` |
| Unexpected internal failure | 500 | `ERR_INTERNAL`; generic client message and structured safe log |

Successful requests wrap data and metadata. Errors use a safe envelope with correlation ID; exception details and SQL values are not returned. Mobile Money reference is mandatory; cash must not include one. Tariff price cannot be supplied when appending an invoice line. All monetary input is a whole, unsigned decimal string, except nonpositive payment values produce 422. Requests reject extra properties.

Validation does not establish that a patient exists or that the caller has patient-specific access; no such platform contract is available.
