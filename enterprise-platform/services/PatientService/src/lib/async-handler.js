// WHAT: Forwards rejected asynchronous route handlers to Express error middleware.
// COVERS: safe consistent API and page error handling
// USES: Express middleware conventions
export const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
