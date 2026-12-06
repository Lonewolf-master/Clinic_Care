const https = require('https');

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
    'api-key': 'YOUR_SENDINBLUE_API_KEY_HERE',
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
