import './env.mjs';

export function getIntegrationsStatus() {
  const smsProvider = process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID
    ? 'msg91'
    : process.env.FAST2SMS_API_KEY
    ? 'fast2sms'
    : process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
    ? 'twilio'
    : 'none';

  return {
    google_auth_enabled: Boolean(process.env.GOOGLE_CLIENT_ID),
    google_client_id: process.env.GOOGLE_CLIENT_ID || '',
    sms_provider: smsProvider,
    otp_dev_fallback: smsProvider === 'none' && process.env.OTP_DEV_FALLBACK !== 'false',
    govt_mandi_enabled: Boolean(process.env.DATA_GOV_API_KEY),
    govt_resource_id: process.env.DATA_GOV_MANDI_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070',
    gemini_ai_enabled: Boolean(process.env.GEMINI_API_KEY),
    gemini_model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  };
}

/**
 * Send REAL SMS OTP via configured provider (MSG91 / Fast2SMS / Twilio).
 * Throws if no provider works; never silently fakes live delivery.
 */
export async function sendRealSmsOtp(mobile10, code) {
  const status = getIntegrationsStatus();
  const indianPhone = `91${mobile10}`;

  if (status.sms_provider === 'msg91') {
    const url = new URL('https://control.msg91.com/api/v5/otp');
    url.searchParams.set('template_id', process.env.MSG91_TEMPLATE_ID);
    url.searchParams.set('mobile', indianPhone);
    url.searchParams.set('authkey', process.env.MSG91_AUTH_KEY);
    url.searchParams.set('otp', code);
    const resp = await fetch(url, { method: 'POST' });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.type === 'error') {
      throw new Error(data.message || `MSG91 SMS failed (${resp.status})`);
    }
    return { delivered: true, provider: 'msg91' };
  }

  if (status.sms_provider === 'fast2sms') {
    const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: code,
        numbers: mobile10,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.return === false) {
      throw new Error(Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Fast2SMS failed'));
    }
    return { delivered: true, provider: 'fast2sms' };
  }

  if (status.sms_provider === 'twilio') {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const auth = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;
    const body = new URLSearchParams({
      To: `+${indianPhone}`,
      From: from,
      Body: `Your KisanSetu verification OTP is ${code}. Valid for 5 minutes.`,
    });
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `Twilio SMS failed (${resp.status})`);
    }
    return { delivered: true, provider: 'twilio' };
  }

  if (status.otp_dev_fallback) {
    return { delivered: false, provider: 'dev_fallback' };
  }

  throw new Error('No SMS OTP provider configured in .env (MSG91 / Fast2SMS / Twilio).');
}

/**
 * Verify a real Google Identity Services ID token (JWT credential) directly with Google.
 * Strictly validates audience (GOOGLE_CLIENT_ID) and email_verified === true.
 */
export async function verifyGoogleIdToken(idToken) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw Object.assign(new Error('Google Sign-In is not configured. Add GOOGLE_CLIENT_ID to .env.'), { status: 503 });
  }
  if (!idToken || typeof idToken !== 'string') {
    throw Object.assign(new Error('Missing Google ID token credential.'), { status: 400 });
  }

  const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  const info = await resp.json().catch(() => ({}));
  if (!resp.ok || !info.email) {
    throw Object.assign(new Error('Invalid or expired Google Sign-In token.'), { status: 401 });
  }
  if (info.aud !== clientId) {
    throw Object.assign(new Error('Google token audience mismatch (check GOOGLE_CLIENT_ID).'), { status: 401 });
  }
  if (info.email_verified !== 'true' && info.email_verified !== true) {
    throw Object.assign(new Error('Google email address is not verified.'), { status: 401 });
  }
  if (Number(info.exp) * 1000 < Date.now()) {
    throw Object.assign(new Error('Google Sign-In token expired.'), { status: 401 });
  }

  return {
    email: String(info.email).toLowerCase(),
    name: String(info.name || info.email.split('@')[0]),
    picture: String(info.picture || ''),
    sub: String(info.sub || ''),
  };
}
