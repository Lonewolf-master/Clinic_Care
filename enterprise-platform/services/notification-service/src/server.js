import 'dotenv/config';
import { createApp } from './app.js';
import { loadAuthConfig } from './config/auth.js';

const PORT = process.env.PORT || 3008;
const app = createApp({ auth: loadAuthConfig() });

app.listen(PORT, () => {
  console.log(JSON.stringify({
    level: 'info',
    service: 'notification-service',
    message: 'Notification Service listening.',
    port: PORT,
  }));
});
