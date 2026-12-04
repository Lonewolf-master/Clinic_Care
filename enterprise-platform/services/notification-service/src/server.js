import 'dotenv/config';
import app from './app.js';

const PORT = process.env.PORT || 3008;

app.listen(PORT, () => {
  console.log(JSON.stringify({
    level: 'info',
    service: 'notification-service',
    message: 'Notification Service listening.',
    port: PORT,
  }));
});
