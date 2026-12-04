const swaggerJsdoc = require('swagger-jsdoc');
const path = require('path');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'PatientService Service API',
      version: '1.0.0',
      description: 'API documentation for PatientService',
    },
    servers: [
      {
        url: 'http://localhost:8000',
        description: 'API Gateway',
      },
    ],
  },
  apis: [path.join(__dirname, '../docs/*.yaml')],
};

module.exports = swaggerJsdoc(options);
