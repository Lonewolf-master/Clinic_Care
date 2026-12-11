# Synchronisation Architecture

The proposed service coordinates submission and reconciliation but does not own clinical or operational records. Source services apply approved operations and own their data integrity rules.

```text
Android client -> Synchronisation API -> queued operations
                                      -> deduplication/reconciliation
                                      -> source service operations
Source services -> change records    <- server change retrieval
```

Event transport and API mechanics are implementation proposals until approved.
