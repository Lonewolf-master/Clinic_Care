const https = require('https');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'enterprise-platform', '.env') });

const brevoApiKey = process.env.IDENTITY_BREVO_API_KEY || process.env.BREVO_API_KEY;
if (!brevoApiKey) {
  console.error('Missing Brevo API key: set IDENTITY_BREVO_API_KEY or BREVO_API_KEY in enterprise-platform/.env');
  process.exit(1);
}

const data = JSON.stringify({
  sender: { name: 'ClinicCare', email: 'divinewisdomorima@gmail.com' },
  to: [{ name: 'Chidalu Wisdom', email: 'chidaluwisdomorima@gmail.com' }],
  subject: 'ClinicCare - Password Reset / Invitation Test',
  textContent: 'Hello Chidalu, this is a test email sent to chidaluwisdomorima@gmail.com from the verified sender divinewisdomorima@gmail.com.',
  htmlContent: '<div style="font-family: Arial, sans-serif; padding: 20px; color: #1f5a44;"><h2>ClinicCare Test Email</h2><p>Hello Chidalu,</p><p>This is a test email sent to <b>chidaluwisdomorima@gmail.com</b> using the verified sender <b>divinewisdomorima@gmail.com</b>.</p></div>'
});

const req = https.request({
  hostname: 'api.brevo.com',
  path: '/v3/smtp/email',
  method: 'POST',
  headers: {
'api-key': brevoApiKey,
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(data)
  }
}, (res) => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    console.log(`Status: ${res.statusCode}`);
    console.log(`Response: ${body}`);
  });
});

req.on('error', (e) => {
  console.error(`Error: ${e.message}`);
});

req.write(data);
req.end();
