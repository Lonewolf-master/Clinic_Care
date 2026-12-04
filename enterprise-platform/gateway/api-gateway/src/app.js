const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const correlationMiddleware = require('./middlewares/correlation.middleware');
const routes = require('./routes');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(correlationMiddleware);
app.use('/', routes);

module.exports = app;
