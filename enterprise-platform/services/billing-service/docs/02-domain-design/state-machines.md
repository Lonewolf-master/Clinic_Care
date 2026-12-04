# State machines

## Invoice

| Current state | Operation | Next state | Status |
|---|---|---|---|
| No encounter invoice | Approved internal consultation/lab event | `UNPAID` | Internal handler only; transport missing |
| `UNPAID` | Add tariff line | `UNPAID` | Allowed |
| `UNPAID` | Payment smaller than balance | `PARTIALLY_PAID` | Allowed |
| `UNPAID` or `PARTIALLY_PAID` | Payment equals balance | `PAID` | Allowed |
| `PARTIALLY_PAID` | Add line or another charge event | No transition | Rejected/unsupported after first payment |
| `PAID` | Add line/payment | No transition | Rejected |
| Any state | Void / credit note | — | Not implemented; requires authorized reversal design |

The database stores `UNPAID`, `PARTIALLY_PAID`, `PAID`, and `VOIDED`. No API currently transitions an invoice to `VOIDED`. Payment record states are not modeled: committed payment rows are immutable.

## Tariff

`isActive=true` permits new invoice-line use; Admin may update catalogue data or set it false. No hard-delete endpoint exists. Previously captured lines remain unchanged.

## Receipt numbering

`REC-<clinic-year>-<six-digit sequence>` is allocated per kind/year within the payment transaction. Rollback does not commit a payment or receipt counter update. The database uniqueness constraint prevents duplicate receipt numbers.
