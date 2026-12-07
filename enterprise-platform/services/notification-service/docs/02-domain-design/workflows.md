# Notification Workflows

## In-app notification

Approve source event -> approve recipient -> create in-app notification -> expose delivery state.

## SMS

Approve provider and content -> receive trigger -> resolve locale/template -> dispatch through adapter -> persist delivery/failure callback.

## ANC reminder

`OD-NOT-02` and provider `OD-05` must be resolved before a deterministic reminder workflow can be activated.
