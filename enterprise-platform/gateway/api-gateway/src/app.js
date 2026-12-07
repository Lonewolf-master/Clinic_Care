const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const correlationMiddleware = require('./middlewares/correlation.middleware');
const loginThrottle = require('./middlewares/login-throttle.middleware');
const authFailureThrottle = require('./middlewares/auth-failure-throttle.middleware');
const { loadRegisteredServices } = require('./config/swagger.config');
const routes = require('./routes');

const throttledPrefixes = loadRegisteredServices()
  .filter((service) => service.throttleAuthFailures)
  .flatMap((service) => service.routePrefixes ?? []);

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.set('trust proxy', process.env.TRUST_PROXY || false);
app.use(correlationMiddleware);
app.use(loginThrottle());
app.use(authFailureThrottle({ prefixes: throttledPrefixes }));
app.use('/', routes);

module.exports = app;
