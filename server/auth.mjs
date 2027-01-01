import crypto from 'node:crypto';
import { SESSION_SECRET } from './config.mjs';
import { db } from './db.mjs';

export function hashSecret(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(value), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifySecret(value, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expected] = stored.split(':');
  const actual = crypto.scryptSync(String(value), salt, 32);
  const expBuf = Buffer.from(expected, 'hex');
  if (actual.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(actual, expBuf);
}

export function signToken(userId, role) {
  const payload = {
    uid: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getRequestUser(req) {
  const auth = req.headers.authorization || '';
  let token = '';
  if (auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req.headers.cookie || '');
    token = cookies.ks_session || '';
  }
  if (!token) {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    token = urlObj.searchParams.get('token') || '';
  }
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = db.prepare(`
    SELECT id, full_name, mobile, email, role, buyer_type, preferred_language, location_id,
           state, district, taluka, pincode, village, avatar_url, verification_tier, is_verified,
           is_suspended, is_deleted, rating_avg, rating_count, created_at
    FROM users
    WHERE id = ? AND is_deleted = 0
  `).get(payload.uid);
  if (!user || user.is_suspended) return null;
  return user;
}

export function sanitizeUser(user, { revealPhone = false } = {}) {
  if (!user) return null;
  const copy = { ...user };
  delete copy.password_hash;
  if (!revealPhone && copy.mobile) {
    copy.mobile_masked = `${copy.mobile.slice(0, 2)}******${copy.mobile.slice(-2)}`;
    delete copy.mobile;
  } else if (copy.mobile) {
    copy.mobile_masked = copy.mobile;
  }
  return copy;
}

export function makeOtpCode() {
  return String(crypto.randomInt(100000, 999999));
}

export function hashOtp(mobile, code) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(`${mobile}:${code}`).digest('hex');
}
