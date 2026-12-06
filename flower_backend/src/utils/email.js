const axios = require('axios');

/**
 * Transactional email via Brevo's HTTP API.
 *
 * Only one message exists: the password reset code. Nothing else is emailed
 * automatically.
 *
 * With no BREVO_API_KEY and OTP_DEV_ECHO=true the code is logged instead, so the
 * flow can be exercised locally. In any other case a failed send throws, so the
 * person is told rather than left waiting for mail that was never sent.
 */

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const APP_NAME = process.env.APP_NAME || 'FlowerApp';

const devEcho = () => !process.env.BREVO_API_KEY && process.env.OTP_DEV_ECHO === 'true';

async function sendEmail({ toEmail, toName, subject, html, text }) {
  if (devEcho()) {
    console.log(`[dev email] to=${toEmail} subject="${subject}"\n${text}`);
    return { messageId: 'dev-echo' };
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) throw new Error('BREVO_API_KEY is not configured');

  const { data } = await axios.post(
    BREVO_ENDPOINT,
    {
      sender: {
        name: process.env.BREVO_FROM_NAME || APP_NAME,
        email: process.env.BREVO_FROM_EMAIL
      },
      to: [{ email: toEmail, ...(toName ? { name: toName } : {}) }],
      subject,
      htmlContent: html,
      textContent: text
    },
    {
      headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey },
      timeout: 20000
    }
  );
  return { messageId: data && data.messageId };
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function codeTemplate({ name, otp, minutes, purpose }) {
  const reset = purpose === 'reset';
  const lead = reset ? `Use this code to reset your ${APP_NAME} password:` : `Use this code to verify your email for ${APP_NAME}:`;
  const ignore = reset
    ? 'If you did not ask to reset your password you can ignore this email — your password has not changed.'
    : 'If you did not create an account you can ignore this email.';
  const safeName = escapeHtml(name);

  return {
    subject: reset ? `Your ${APP_NAME} password reset code` : `Your ${APP_NAME} verification code`,
    text: `Hi ${name},\n\n${lead} ${otp}\n\nIt expires in ${minutes} minutes. ${ignore}\n`,
    html: `
      <html>
        <body style="font-family:Arial,Helvetica,sans-serif;color:#1c1b1f;line-height:1.5">
          <p>Hi ${safeName},</p>
          <p>${lead}</p>
          <p style="font-family:'Courier New',monospace;font-size:30px;font-weight:bold;letter-spacing:8px;margin:20px 0;color:#a3195b">${otp}</p>
          <p>It expires in ${minutes} minutes.</p>
          <p style="color:#49454f;font-size:13px">${ignore}</p>
        </body>
      </html>`
  };
}

/** Throws a 502 the web app can show; the provider's own message is only logged. */
async function sendCodeEmail({ toEmail, name, otp, minutes, purpose }) {
  try {
    await sendEmail({ toEmail, toName: name, ...codeTemplate({ name: name || toEmail, otp, minutes, purpose }) });
  } catch (err) {
    console.error('Code email failed:', (err.response && JSON.stringify(err.response.data)) || err.message);
    const failure = new Error('We could not send the code just now. Please try again in a moment.');
    failure.status = 502;
    throw failure;
  }
}

module.exports = { sendCodeEmail, devEcho };
