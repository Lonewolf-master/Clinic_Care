# User stories

These are source-aligned scenarios, not newly approved requirements or replacement requirement IDs.

- **Cashier reviews a bill:** As a Cashier, I can list invoices, inspect lines/payments, and browse active tariffs so I can confirm charges before collection. Patient identity search is not included.
- **Cashier adds an approved item:** As a Cashier, I can add a catalogued service to an unpaid invoice without supplying or changing its price.
- **Cashier records a tender:** As a Cashier, I can record a positive cash or Mobile Money payment, capture a Mobile Money reference, receive a sequential receipt, and safely retry the same request.
- **Admin maintains tariffs:** As an Admin, I can create, revise, or deactivate catalogue entries with a retry key and reasoned audit trail.
- **Service processes upstream charge proposals:** The internal application service can apply a validated consultation or lab event idempotently; transport and publisher integration are not included.

Discount approval, Insurance/Corporate payer workflows, credit notes, shift close, offline entry, and receptionist balance lookups are not user stories delivered in this increment.
