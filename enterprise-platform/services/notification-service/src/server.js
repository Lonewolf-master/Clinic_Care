require('dotenv').config();
const app = require('./app');
const { initSubscribers } = require('./events/subscribers/notification.subscriber');

const PORT = process.env.PORT || 3008;

app.listen(PORT, async () => {
  await initSubscribers();
  console.log(`🚀 notification-service running on port ${PORT}`);
});
