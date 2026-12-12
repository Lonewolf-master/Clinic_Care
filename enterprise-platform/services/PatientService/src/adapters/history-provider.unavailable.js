// WHAT: Marks history categories unavailable until approved downstream APIs are connected.
// COVERS: CMP-PAT-019, DEC-PAT-08
// USES: no external modules
export const historyProvider = { async getHistory() { return null; } };
