const log = (level, service, message, meta = {}) => {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service,
    message,
    ...meta
  }));
};

module.exports = {
  info: (service, msg, meta) => log('INFO', service, msg, meta),
  error: (service, msg, meta) => log('ERROR', service, msg, meta),
  warn: (service, msg, meta) => log('WARN', service, msg, meta),
};
