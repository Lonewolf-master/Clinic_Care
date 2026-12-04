module.exports = (err, req, res, _next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    status: 'error',
    service: 'PatientService',
    message: err.message || 'Internal Server Error',
    correlationId: req.headers['x-correlation-id'] || null,
  });
};
