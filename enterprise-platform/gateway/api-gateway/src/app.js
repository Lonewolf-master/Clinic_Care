const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const correlationMiddleware = require('./middlewares/correlation.middleware');
const loginThrottle = require('./middlewares/login-throttle.middleware');
const routes = require('./routes');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.set('trust proxy', process.env.TRUST_PROXY || false);
app.use(correlationMiddleware);
app.use(loginThrottle());
app.use('/', routes);

module.exports = app;
