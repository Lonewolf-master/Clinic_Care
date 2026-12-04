require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 8000;

app.listen(PORT, () => {
  console.log(`🌐 API Gateway running on http://localhost:${PORT}`);
  console.log(`📚 Unified Swagger UI available at http://localhost:${PORT}/api-docs`);
});
