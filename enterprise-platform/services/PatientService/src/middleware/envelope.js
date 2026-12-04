// WHAT: Adds the standard success response envelope.
// COVERS: TechStack v2 API response format
// USES: Express response object
export function envelope(req, res, next) {
  res.success = (data, meta = {}, status = 200) => res.status(status).json({
    status: 'success', data,
    meta: { requestId: req.requestId, timestamp: new Date().toISOString(), ...meta }
  });
  next();
}
