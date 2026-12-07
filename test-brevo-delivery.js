// Brevo delivery test script
// Run with: node test-brevo-delivery.js
// Based on identity-service/src/users/invitations.js deliverInvitation()

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'enterprise-platform', '.env') });

async function getFetch() {
  if (globalThis.fetch) return globalThis.fetch.bind(globalThis);
  const { default: nodeFetch } = await import('node-fetch');
  return nodeFetch;
}

// Load credentials from enterprise-platform/.env file
const BREVO_API_KEY = process.env.IDENTITY_BREVO_API_KEY || process.env.BREVO_API_KEY || '';
const BREVO_SENDER_EMAIL = process.env.IDENTITY_BREVO_SENDER_EMAIL || process.env.BREVO_SENDER_EMAIL || 'divinewisdomorima@gmail.com';
const BREVO_SENDER_NAME = process.env.IDENTITY_BREVO_SENDER_NAME || process.env.BREVO_SENDER_NAME || 'ClinicCare';
const BREVO_SMS_SENDER = process.env.IDENTITY_BREVO_SMS_SENDER || process.env.BREVO_SMS_SENDER || '';

// Email test — uses divinewisdomorima@gmail.com (verified single sender in Brevo)
// SMS test — requires BREVO_SMS_SENDER configured; currently returns PROVIDER_NOT_CONFIGURED

async function testEmail() {
  const fetch = await getFetch();
  console.log('\n=== Testing EMAIL delivery via Brevo ===');
  const payload = JSON.stringify({
    sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
    to: [{ name: 'Test User', email: 'divinewisdomorima@gmail.com' }],
    subject: 'Welcome to ClinicCare - Set up your password',
    textContent: 'Hello Test User,\nYour ClinicCare account is ready. Set your password using this one-time link: https://clinic.example/activate?token=one-time-token\nThe link expires 24 hours after it was issued.',
    htmlContent: '<!doctype html><html><body style="margin:0;background:#f3f7f5;font-family:Arial,sans-serif;color:#17352a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden"><tr><td style="padding:28px 32px;background:#1f5a44;color:#ffffff"><h1 style="margin:0;font-size:24px">Welcome to ClinicCare</h1></td></tr><tr><td style="padding:32px"><p>Hello Test User,</p><p>Santé Plus Polyclinic has created your ClinicCare staff account. ClinicCare supports secure patient care, appointments, laboratory, pharmacy, billing, maternity and reporting workflows.</p><p>Activate your account and create your password using the secure link below:</p><p style="margin:28px 0"><a href="https://clinic.example/activate?token=one-time-token" style="display:inline-block;padding:13px 22px;background:#1f5a44;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">Set up my password</a></p><p>This one-time link expires 24 hours after issuance. If you did not expect this account, do not open the link and contact the clinic administrator.</p></td></tr></table></td></tr></table></body></html>',
    tags: ['cliniccare', 'account_activation']
  });

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: payload
    });

    const data = await response.json();
    console.log(`Status: ${response.status}`);
    console.log(`Response:`, JSON.stringify(data, null, 2));
    if (response.ok) {
      console.log('✓ Email delivered successfully');
    }
  } catch (error) {
    console.error('✗ Email test failed:', error.message);
  }
}

async function testSMS() {
  const fetch = await getFetch();
  console.log('\n=== Testing SMS delivery via Brevo ===');

  if (!BREVO_SMS_SENDER) {
    console.log('⚠ BREVO_SMS_SENDER not configured — SMS test will return PROVIDER_NOT_CONFIGURED');
    console.log('   This matches the behavior in invitations.js: SMS falls back to manual until sender is set');
    return;
  }

  const payload = JSON.stringify({
    sender: BREVO_SMS_SENDER,
    recipient: '+23765242209',
    content: 'ClinicCare: Hello Test User. Set your password with this one-time link: https://clinic.example/activate?token=one-time-token. It expires in 24 hours.',
    type: 'transactional',
    tag: 'cliniccare-account-activation'
  });

  try {
    const response = await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
      method: 'POST',
      headers: {
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: payload
    });

    const data = await response.json();
    console.log(`Status: ${response.status}`);
    console.log(`Response:`, JSON.stringify(data, null, 2));
    if (response.ok) {
      console.log('✓ SMS delivered successfully');
    }
  } catch (error) {
    console.error('✗ SMS test failed:', error.message);
  }
}

// Run both tests
console.log('Brevo Delivery Test');
console.log('BREVO_API_KEY present:', Boolean(BREVO_API_KEY));
console.log('Sender Email:', BREVO_SENDER_EMAIL);
console.log('Sender Name:', BREVO_SENDER_NAME);
console.log('SMS Sender:', BREVO_SMS_SENDER || 'NOT CONFIGURED');
testEmail();
testSMS();