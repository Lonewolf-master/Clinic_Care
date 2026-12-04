// WHAT: Supplies a replaceable clock for deterministic service logic.
// COVERS: deterministic domain and service behavior
// USES: JavaScript Date
export const systemClock = { now: () => new Date() };
