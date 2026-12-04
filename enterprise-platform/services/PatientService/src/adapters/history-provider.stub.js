// WHAT: Provides empty history until downstream services are connected.
// COVERS: history-provider port
// USES: no external modules
export const historyProvider = { async getHistory() { return []; } };
