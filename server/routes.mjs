import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  FINAL_DEDUCT_STATUSES,
  ORDER_TRANSITIONS,
  RELEASING_STATUSES,
  UPLOADS_DIR,
  UNIT_META,
  baseUnitFor,
  fromBaseQty,
  normalizePricePerBase,
  toBaseQty,
} from './config.mjs';
import {
  createNotification,
  db,
  expireOutdatedListings,
  logAdminAudit,
  recalcUserRating,
  withTransaction,
} from './db.mjs';
import {
  getRequestUser,
  hashOtp,
  hashSecret,
  makeOtpCode,
  sanitizeUser,
  signToken,
  verifySecret,
} from './auth.mjs';
import { emitToAll, emitToUser, emitToUsers, registerSseClient } from './sse.mjs';
import { getIntegrationsStatus, sendRealSmsOtp, verifyGoogleIdToken } from './integrations.mjs';
import { computeMarketAnalysis, generateAiMarketInsight, syncGovtMandiPrices } from './marketAnalysis.mjs';

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(data));
}

function setSessionCookie(token) {
  return `ks_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1209600`;
}

function clearSessionCookie() {
  return `ks_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function readBody(req, limitBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function hasAcceptedOrderBetween(userA, userB) {
  if (!userA || !userB) return false;
  const row = db.prepare(`
    SELECT id FROM orders
    WHERE ((farmer_id = ? AND buyer_id = ?) OR (farmer_id = ? AND buyer_id = ?))
      AND status IN ('accepted','partially_accepted','in_progress','ready_for_pickup','dispatched','completed','disputed')
    LIMIT 1
  `).get(userA, userB, userB, userA);
  return Boolean(row);
}

function isBlocked(userA, userB) {
  if (!userA || !userB) return false;
  const row = db.prepare(`
    SELECT 1 FROM user_blocks
    WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
    LIMIT 1
  `).get(userA, userB, userB, userA);
  return Boolean(row);
}

function formatProductRow(row, viewerId = null) {
  if (!row) return null;
  const images = db.prepare(`SELECT id, url, caption, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id`).all(row.id);
  const wished = viewerId
    ? Boolean(db.prepare(`SELECT 1 FROM wishlists WHERE buyer_id = ? AND product_id = ?`).get(viewerId, row.id))
    : false;
  const unreservedQty = Math.max(0, Number((Number(row.available_qty) - Number(row.reserved_qty || 0)).toFixed(3)));
  return {
    ...row,
    negotiable: Boolean(row.negotiable),
    organic_claim: Boolean(row.organic_claim),
    organic_verified: Boolean(row.organic_verified),
    is_featured: Boolean(row.is_featured),
    unreserved_qty: unreservedQty,
    images,
    primary_image: images[0]?.url || '/images/onion-red.jpg',
    is_wishlisted: wished,
  };
}

function locationRank(item, refState, refDistrict, refTaluka) {
  if (refTaluka && item.taluka && item.taluka.toLowerCase() === refTaluka.toLowerCase()) return 0;
  if (refDistrict && item.district && item.district.toLowerCase() === refDistrict.toLowerCase()) return 1;
  if (refState && item.state && item.state.toLowerCase() === refState.toLowerCase()) return 2;
  return 3;
}

function locationTierLabel(rank) {
  if (rank === 0) return 'same_taluka';
  if (rank === 1) return 'same_district';
  if (rank === 2) return 'same_state';
  return 'other_state';
}

function enrichOrder(order, viewer) {
  const deliveries = db.prepare(`SELECT * FROM deliveries WHERE order_id = ?`).get(order.id);
  const payments = db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC`).all(order.id);
  const history = db.prepare(`
    SELECT h.*, u.full_name AS changed_by_name
    FROM order_status_history h
    LEFT JOIN users u ON u.id = h.changed_by
    WHERE h.order_id = ?
    ORDER BY h.id ASC
  `).all(order.id);
  const reviews = db.prepare(`
    SELECT r.*, u.full_name AS reviewer_name
    FROM reviews r JOIN users u ON u.id = r.reviewer_id
    WHERE r.order_id = ?
  `).all(order.id);
  const revealPhone = viewer && (viewer.role === 'admin' || hasAcceptedOrderBetween(order.farmer_id, order.buyer_id));
  const farmerRaw = db.prepare(`SELECT id, full_name, mobile, village, taluka, district, state, verification_tier, rating_avg, rating_count FROM users WHERE id = ?`).get(order.farmer_id);
  const buyerRaw = db.prepare(`
    SELECT u.id, u.full_name, u.mobile, u.buyer_type, u.village, u.taluka, u.district, u.state,
           u.verification_tier, u.rating_avg, u.rating_count, bp.business_name
    FROM users u LEFT JOIN buyer_profiles bp ON bp.user_id = u.id
    WHERE u.id = ?
  `).get(order.buyer_id);

  let allowedTransitions = [];
  if (viewer) {
    const t = ORDER_TRANSITIONS[order.status] || { farmer: [], buyer: [], admin: [] };
    if (viewer.role === 'admin') allowedTransitions = t.admin;
    else if (viewer.id === order.farmer_id) allowedTransitions = t.farmer;
    else if (viewer.id === order.buyer_id) allowedTransitions = t.buyer;
  }

  return {
    ...order,
    delivery: deliveries || null,
    payments,
    history,
    reviews,
    farmer: sanitizeUser(farmerRaw, { revealPhone }),
    buyer: sanitizeUser(buyerRaw, { revealPhone }),
    allowed_transitions: allowedTransitions,
    can_review: Boolean(
      viewer &&
      order.status === 'completed' &&
      (viewer.id === order.farmer_id || viewer.id === order.buyer_id) &&
      !reviews.some((r) => r.reviewer_id === viewer.id)
    ),
  };
}

function getDemoAccountsList() {
  const rows = db.prepare(`
    SELECT u.id, u.full_name, u.mobile, u.role, u.buyer_type, u.district, u.taluka, u.verification_tier,
           bp.business_name
    FROM users u
    LEFT JOIN buyer_profiles bp ON bp.user_id = u.id
    WHERE u.mobile IN ('9822011101','9822011102','9823022201','9823022204','9999900000') AND u.is_deleted = 0
    ORDER BY CASE u.role WHEN 'farmer' THEN 1 WHEN 'buyer' THEN 2 ELSE 3 END, u.id
  `).all();
  return rows.map((r) => ({
    id: r.id,
    name: r.business_name || r.full_name,
    owner: r.full_name,
    mobile: r.mobile,
    role: r.role,
    buyer_type: r.buyer_type,
    location: `${r.taluka}, ${r.district}`,
    verification_tier: r.verification_tier,
  }));
}

export async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;

  try {
    // Periodic safety expiry check on marketplace reads
    if (pathname.startsWith('/api/products') || pathname.startsWith('/api/dashboard') || pathname.startsWith('/api/admin')) {
      expireOutdatedListings();
    }

    // ---------- HEALTH, CONFIG & META ----------
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'KisanSetu API v2.0', time: new Date().toISOString() });
    }

    if (pathname === '/api/config/integrations' && method === 'GET') {
      return sendJson(res, 200, getIntegrationsStatus());
    }

    if (pathname === '/api/meta' && method === 'GET') {
      const categories = db.prepare(`SELECT * FROM categories ORDER BY sort_order, id`).all();
      const locations = db.prepare(`SELECT * FROM locations ORDER BY state, district, taluka, village`).all();
      const stats = {
        active_listings: db.prepare(`SELECT COUNT(*) AS c FROM products WHERE status = 'active'`).get().c,
        verified_farmers: db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'farmer' AND is_deleted = 0`).get().c,
        districts_covered: db.prepare(`SELECT COUNT(DISTINCT district) AS c FROM products WHERE status = 'active'`).get().c,
        completed_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE status = 'completed'`).get().c,
        open_requirements: db.prepare(`SELECT COUNT(*) AS c FROM buyer_requirements WHERE status = 'open'`).get().c,
      };
      return sendJson(res, 200, {
        categories,
        locations,
        units: UNIT_META,
        stats,
        demo_accounts: getDemoAccountsList(),
      });
    }

    // ---------- AUTH ----------
    if (pathname === '/api/auth/request-otp' && method === 'POST') {
      const body = await readBody(req);
      const mobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
      if (mobile.length !== 10) return sendJson(res, 400, { error: 'Enter a valid 10-digit mobile number.' });
      // Simple rate limit: max 5 OTPs in 10 minutes
      const recent = db.prepare(`SELECT COUNT(*) AS c FROM otp_codes WHERE mobile = ? AND datetime(created_at) > datetime('now', '-10 minutes')`).get(mobile).c;
      if (recent >= 5) return sendJson(res, 429, { error: 'Too many OTP requests. Please wait a few minutes.' });

      const code = makeOtpCode();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      db.prepare(`INSERT INTO otp_codes (mobile, code_hash, expires_at) VALUES (?, ?, ?)`).run(mobile, hashOtp(mobile, code), expiresAt);
      const existingUser = db.prepare(`SELECT id, full_name, role, buyer_type FROM users WHERE mobile = ? AND is_deleted = 0`).get(mobile);

      const smsResult = await sendRealSmsOtp(mobile, code);
      if (smsResult.delivered) {
        return sendJson(res, 200, {
          ok: true,
          mobile,
          exists: Boolean(existingUser),
          delivery: 'sms',
          provider: smsResult.provider,
          message: `Real OTP sent via SMS (${smsResult.provider.toUpperCase()}) to +91 ${mobile}.`,
        });
      }

      // Only returned when NO SMS provider key is set AND OTP_DEV_FALLBACK !== 'false'
      return sendJson(res, 200, {
        ok: true,
        mobile,
        exists: Boolean(existingUser),
        delivery: 'dev_fallback',
        provider: 'dev_fallback',
        demo_otp: code,
        message: 'Dev fallback active (add MSG91 / Fast2SMS / Twilio key in .env for real SMS OTP).',
      });
    }

    if (pathname === '/api/auth/verify-otp' && method === 'POST') {
      const body = await readBody(req);
      const mobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
      const code = String(body.code || '').trim();
      if (mobile.length !== 10 || code.length !== 6) {
        return sendJson(res, 400, { error: 'Enter valid 10-digit mobile and 6-digit OTP.' });
      }
      const otp = db.prepare(`
        SELECT * FROM otp_codes WHERE mobile = ? AND consumed = 0 ORDER BY id DESC LIMIT 1
      `).get(mobile);
      if (!otp || new Date(otp.expires_at).getTime() < Date.now()) {
        return sendJson(res, 400, { error: 'OTP expired or not found. Please request a new code.' });
      }
      if (otp.attempts >= 5) return sendJson(res, 429, { error: 'Too many failed attempts. Request a new OTP.' });
      if (otp.code_hash !== hashOtp(mobile, code)) {
        db.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`).run(otp.id);
        return sendJson(res, 400, { error: 'Incorrect OTP code.' });
      }
      db.prepare(`UPDATE otp_codes SET consumed = 1 WHERE id = ?`).run(otp.id);

      const mode = body.mode === 'login' ? 'login' : body.mode === 'register' ? 'register' : 'auto';
      const user = db.prepare(`SELECT * FROM users WHERE mobile = ? AND is_deleted = 0`).get(mobile);

      if (mode === 'login') {
        if (!user) {
          return sendJson(res, 404, {
            ok: false,
            needs_registration: true,
            error: 'This mobile number is not registered yet. Please switch to Register tab.',
          });
        }
        if (user.is_suspended) return sendJson(res, 403, { error: 'This account is suspended. Contact support.' });
        const token = signToken(user.id, user.role);
        return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
      }

      if (mode === 'register') {
        if (user) {
          return sendJson(res, 409, {
            ok: false,
            already_registered: true,
            error: 'This mobile number is already registered. Please switch to Login tab.',
          });
        }
        const regTicket = signToken(0, `otp:${mobile}`);
        return sendJson(res, 200, { ok: true, needs_registration: true, mobile, otp_verified: true, reg_ticket: regTicket });
      }

      if (!user) {
        const regTicket = signToken(0, `otp:${mobile}`);
        return sendJson(res, 200, { ok: true, needs_registration: true, mobile, otp_verified: true, reg_ticket: regTicket });
      }
      if (user.is_suspended) return sendJson(res, 403, { error: 'This account is suspended. Contact support.' });

      const token = signToken(user.id, user.role);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
    }

    // ---------- REAL GOOGLE SIGN-IN (VERIFY SIGNED ID TOKEN ONLY — ZERO DB EMAIL LISTING) ----------
    if (pathname === '/api/auth/google-login' && method === 'POST') {
      const body = await readBody(req);
      const verified = await verifyGoogleIdToken(body.credential);
      const user = db.prepare(`
        SELECT * FROM users WHERE lower(email) = lower(?) AND is_deleted = 0 LIMIT 1
      `).get(verified.email);
      if (!user) {
        return sendJson(res, 404, {
          ok: false,
          needs_registration: true,
          email: verified.email,
          name: verified.name,
          error: 'No registered account matches your Google email. Complete Register with Phone OTP first.',
        });
      }
      if (user.is_suspended) return sendJson(res, 403, { error: 'This account is suspended. Contact support.' });
      const token = signToken(user.id, user.role);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readBody(req);
      const mobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
      const fullName = String(body.full_name || '').trim();
      const role = body.role === 'farmer' ? 'farmer' : 'buyer';
      const buyerType = role === 'buyer'
        ? (['company', 'wholesaler', 'retailer', 'individual'].includes(body.buyer_type) ? body.buyer_type : 'individual')
        : null;
      const prefLang = ['en', 'hi', 'mr'].includes(body.preferred_language) ? body.preferred_language : 'en';
      if (mobile.length !== 10) return sendJson(res, 400, { error: 'Valid 10-digit mobile number is required.' });
      if (fullName.length < 2) return sendJson(res, 400, { error: 'Full name is required.' });

      const exists = db.prepare(`SELECT id FROM users WHERE mobile = ?`).get(mobile);
      if (exists) return sendJson(res, 409, { error: 'Mobile number is already registered. Please sign in.' });

      const state = String(body.state || 'Maharashtra').trim();
      const district = String(body.district || 'Nashik').trim();
      const taluka = String(body.taluka || '').trim();
      const pincode = String(body.pincode || '').replace(/\D/g, '').slice(0, 6);
      const village = String(body.village || '').trim();
      const email = String(body.email || '').trim() || null;
      const passwordHash = body.password ? hashSecret(body.password) : null;

      let createdUserId;
      withTransaction(() => {
        const resInsert = db.prepare(`
          INSERT INTO users (full_name, mobile, email, password_hash, role, buyer_type, preferred_language, state, district, taluka, pincode, village, verification_tier, is_verified)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'phone_verified', 1)
        `).run(fullName, mobile, email, passwordHash, role, buyerType, prefLang, state, district, taluka, pincode, village);
        createdUserId = Number(resInsert.lastInsertRowid);

        if (role === 'farmer') {
          db.prepare(`
            INSERT INTO farmer_profiles (user_id, farming_type, experience_years, main_crops, farm_size_acres, bio)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(
            createdUserId,
            String(body.farming_type || 'Mixed Farming'),
            Number(body.experience_years || 0),
            String(body.main_crops || ''),
            body.farm_size_acres ? Number(body.farm_size_acres) : null,
            String(body.bio || '')
          );
          if (body.farm_name || village || taluka) {
            db.prepare(`
              INSERT INTO farms (farmer_id, farm_name, state, district, taluka, pincode, village, area_acres, farming_method)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              createdUserId,
              String(body.farm_name || `${fullName}'s Farm`),
              state, district, taluka, pincode, village,
              body.farm_size_acres ? Number(body.farm_size_acres) : null,
              String(body.farming_type || 'Conventional')
            );
          }
        } else {
          db.prepare(`
            INSERT INTO buyer_profiles (user_id, business_name, business_type, address, contact_person, product_interests, bio)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            createdUserId,
            String(body.business_name || (buyerType === 'individual' ? '' : fullName)),
            String(body.business_type || buyerType),
            String(body.address || `${village ? village + ', ' : ''}${taluka ? taluka + ', ' : ''}${district}`),
            String(body.contact_person || fullName),
            String(body.product_interests || ''),
            String(body.bio || '')
          );
        }
        createNotification(
          createdUserId,
          'welcome',
          'Welcome to KisanSetu',
          role === 'farmer'
            ? 'Your farmer account is ready. Add a crop record or publish your first harvest listing.'
            : 'Explore verified farm produce nearby and connect directly with growers.',
          role === 'farmer' ? '/add' : '/explore'
        );
      });

      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(createdUserId);
      const token = signToken(user.id, user.role);
      return sendJson(res, 201, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBody(req);
      const identifier = String(body.identifier || body.mobile || body.email || '').trim();
      const password = String(body.password || '');
      const cleanMobile = identifier.replace(/\D/g, '').slice(-10);
      const user = db.prepare(`
        SELECT * FROM users WHERE (mobile = ? OR lower(email) = lower(?)) AND is_deleted = 0 LIMIT 1
      `).get(cleanMobile, identifier);
      if (!user || !user.password_hash || !verifySecret(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid credentials. Try Mobile + OTP login or a demo account.' });
      }
      if (user.is_suspended) return sendJson(res, 403, { error: 'This account is suspended. Contact support.' });
      const token = signToken(user.id, user.role);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
    }

    if (pathname === '/api/auth/demo-login' && method === 'POST') {
      const body = await readBody(req);
      const user = db.prepare(`SELECT * FROM users WHERE id = ? AND is_deleted = 0`).get(Number(body.user_id));
      if (!user || !['9822011101', '9822011102', '9823022201', '9823022204', '9999900000'].includes(user.mobile)) {
        return sendJson(res, 404, { error: 'Demo account not available.' });
      }
      const token = signToken(user.id, user.role);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user, { revealPhone: true }) }, { 'Set-Cookie': setSessionCookie(token) });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 200, { user: null });
      const farmerProfile = user.role === 'farmer'
        ? db.prepare(`SELECT * FROM farmer_profiles WHERE user_id = ?`).get(user.id)
        : null;
      const buyerProfile = user.role === 'buyer'
        ? db.prepare(`SELECT * FROM buyer_profiles WHERE user_id = ?`).get(user.id)
        : null;
      const unreadNotifications = db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0`).get(user.id).c;
      const unreadMessages = db.prepare(`
        SELECT COUNT(*) AS c FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.farmer_id = ? OR c.buyer_id = ?) AND m.sender_id != ? AND m.is_read = 0
      `).get(user.id, user.id, user.id).c;
      return sendJson(res, 200, {
        user: {
          ...sanitizeUser(user, { revealPhone: true }),
          farmer_profile: farmerProfile,
          buyer_profile: buyerProfile,
          unread_notifications: unreadNotifications,
          unread_messages: unreadMessages,
        },
      });
    }

    if (pathname === '/api/auth/me' && method === 'PATCH') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const body = await readBody(req);
      const allowedLang = ['en', 'hi', 'mr'].includes(body.preferred_language) ? body.preferred_language : user.preferred_language;
      db.prepare(`
        UPDATE users
        SET full_name = ?, email = ?, preferred_language = ?, state = ?, district = ?, taluka = ?, pincode = ?, village = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        String(body.full_name ?? user.full_name).trim(),
        body.email !== undefined ? (String(body.email).trim() || null) : user.email,
        allowedLang,
        String(body.state ?? user.state),
        String(body.district ?? user.district),
        String(body.taluka ?? user.taluka),
        String(body.pincode ?? user.pincode ?? '').replace(/\D/g, '').slice(0, 6),
        String(body.village ?? user.village),
        user.id
      );
      if (user.role === 'farmer' && body.farmer_profile) {
        const fp = body.farmer_profile;
        db.prepare(`
          UPDATE farmer_profiles SET farming_type = ?, experience_years = ?, main_crops = ?, farm_size_acres = ?, bio = ? WHERE user_id = ?
        `).run(
          String(fp.farming_type || 'Mixed'),
          Number(fp.experience_years || 0),
          String(fp.main_crops || ''),
          fp.farm_size_acres ? Number(fp.farm_size_acres) : null,
          String(fp.bio || ''),
          user.id
        );
      }
      if (user.role === 'buyer' && body.buyer_profile) {
        const bp = body.buyer_profile;
        db.prepare(`
          UPDATE buyer_profiles SET business_name = ?, business_type = ?, address = ?, contact_person = ?, product_interests = ?, bio = ? WHERE user_id = ?
        `).run(
          String(bp.business_name || ''),
          String(bp.business_type || ''),
          String(bp.address || ''),
          String(bp.contact_person || ''),
          String(bp.product_interests || ''),
          String(bp.bio || ''),
          user.id
        );
      }
      const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(updated, { revealPhone: true }) });
    }

    if (pathname === '/api/auth/delete-account' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      if (user.role === 'admin') return sendJson(res, 400, { error: 'Admin account cannot be self-deleted.' });
      withTransaction(() => {
        db.prepare(`
          UPDATE users
          SET is_deleted = 1, is_suspended = 1, full_name = 'Deleted User', email = NULL,
              mobile = 'deleted_' || id || '_' || strftime('%s','now'), updated_at = datetime('now')
          WHERE id = ?
        `).run(user.id);
        db.prepare(`UPDATE products SET status = 'archived' WHERE farmer_id = ? AND status IN ('active','draft','pending')`).run(user.id);
      });
      return sendJson(res, 200, { ok: true, message: 'Account deleted and active listings archived.' }, { 'Set-Cookie': clearSessionCookie() });
    }

    // ---------- SSE STREAM ----------
    if (pathname === '/api/stream' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Auth required for realtime stream.' });
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      const unregister = registerSseClient(user.id, res);
      req.on('close', unregister);
      return;
    }

    // ---------- IMAGE UPLOAD ----------
    if (pathname === '/api/uploads' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in to upload media.' });
      const body = await readBody(req, 4 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || '');
      const match = /^data:(image\/(jpeg|jpg|png|webp));base64,(.+)$/.exec(dataUrl);
      if (!match) return sendJson(res, 400, { error: 'Only compressed JPEG, PNG, or WebP images are supported.' });
      const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
      const buffer = Buffer.from(match[3], 'base64');
      if (buffer.length > 2.5 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'Image must be under 2.5 MB (low-data friendly limit).' });
      }
      const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
      return sendJson(res, 201, { ok: true, url: `/uploads/${filename}`, size_bytes: buffer.length });
    }

    // ---------- DASHBOARD ----------
    if (pathname === '/api/dashboard' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });

      if (user.role === 'farmer') {
        const listings = db.prepare(`
          SELECT p.*, c.name_en AS category_name, c.name_hi AS category_name_hi, c.name_mr AS category_name_mr
          FROM products p JOIN categories c ON c.id = p.category_id
          WHERE p.farmer_id = ?
          ORDER BY p.last_updated_at DESC
        `).all(user.id).map((r) => formatProductRow(r, user.id));

        const counts = {
          total_listings: listings.length,
          active_listings: listings.filter((l) => l.status === 'active').length,
          drafts: listings.filter((l) => l.status === 'draft').length,
          pending: listings.filter((l) => l.status === 'pending').length,
          sold_listings: listings.filter((l) => l.status === 'sold' || l.sold_qty > 0).length,
          expired: listings.filter((l) => l.status === 'expired').length,
          archived: listings.filter((l) => l.status === 'archived').length,
          views: listings.reduce((acc, l) => acc + Number(l.views_count || 0), 0),
          enquiries: db.prepare(`SELECT COUNT(*) AS c FROM enquiries WHERE farmer_id = ?`).get(user.id).c,
          open_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE (farmer_id = ? OR buyer_id = ?) AND status IN ('pending_confirmation','accepted','partially_accepted','in_progress','ready_for_pickup','dispatched')`).get(user.id, user.id).c,
        };
        const recentOrders = db.prepare(`SELECT * FROM orders WHERE (farmer_id = ? OR buyer_id = ?) ORDER BY id DESC LIMIT 5`).all(user.id, user.id).map((o) => enrichOrder(o, user));
        const marketSnapshot = db.prepare(`SELECT * FROM market_prices ORDER BY (CASE WHEN district = ? THEN 0 ELSE 1 END), id LIMIT 4`).all(user.district || '');
        const openRfqs = db.prepare(`
          SELECT br.*, c.name_en AS category_name, u.full_name AS buyer_name, u.buyer_type,
                 u.verification_tier, u.rating_avg, bp.business_name
          FROM buyer_requirements br
          LEFT JOIN categories c ON c.id = br.category_id
          JOIN users u ON u.id = br.buyer_id
          LEFT JOIN buyer_profiles bp ON bp.user_id = br.buyer_id
          WHERE br.status = 'open'
          ORDER BY br.id DESC
        `).all();
        const farmCount = db.prepare(`SELECT COUNT(*) AS c FROM farms WHERE farmer_id = ?`).get(user.id).c;
        const cropCount = db.prepare(`SELECT COUNT(*) AS c FROM crops WHERE farmer_id = ?`).get(user.id).c;

        return sendJson(res, 200, {
          role: 'farmer',
          counts: { ...counts, farms: farmCount, crops: cropCount },
          listings,
          recent_orders: recentOrders,
          market_snapshot: marketSnapshot.map((m) => ({ ...m, trend: JSON.parse(m.trend_json || '[]') })),
          open_requirements: openRfqs,
        });
      }

      if (user.role === 'buyer') {
        const orders = db.prepare(`SELECT * FROM orders WHERE buyer_id = ? ORDER BY id DESC LIMIT 6`).all(user.id).map((o) => enrichOrder(o, user));
        const wishlistIds = db.prepare(`SELECT product_id FROM wishlists WHERE buyer_id = ?`).all(user.id).map((r) => r.product_id);
        const wishlist = wishlistIds.length
          ? db.prepare(`
              SELECT p.*, u.full_name AS farmer_name, u.verification_tier AS farmer_tier, u.rating_avg AS farmer_rating, c.name_en AS category_name
              FROM products p JOIN users u ON u.id = p.farmer_id JOIN categories c ON c.id = p.category_id
              WHERE p.id IN (${wishlistIds.map(() => '?').join(',')})
            `).all(...wishlistIds).map((r) => formatProductRow(r, user.id))
          : [];
        const nearby = db.prepare(`
          SELECT p.*, u.full_name AS farmer_name, u.verification_tier AS farmer_tier, u.rating_avg AS farmer_rating, c.name_en AS category_name
          FROM products p JOIN users u ON u.id = p.farmer_id JOIN categories c ON c.id = p.category_id
          WHERE p.status = 'active'
          ORDER BY p.is_featured DESC, p.views_count DESC LIMIT 8
        `).all().map((r) => {
          const rank = locationRank(r, user.state, user.district, user.taluka);
          return { ...formatProductRow(r, user.id), location_rank: rank, location_tier: locationTierLabel(rank) };
        }).sort((a, b) => a.location_rank - b.location_rank).slice(0, 4);

        const myRfqs = db.prepare(`SELECT * FROM buyer_requirements WHERE buyer_id = ? ORDER BY id DESC`).all(user.id);
        const allOpenRfqs = db.prepare(`
          SELECT br.*, c.name_en AS category_name, u.full_name AS buyer_name, u.buyer_type,
                 u.verification_tier, u.rating_avg, bp.business_name
          FROM buyer_requirements br
          LEFT JOIN categories c ON c.id = br.category_id
          JOIN users u ON u.id = br.buyer_id
          LEFT JOIN buyer_profiles bp ON bp.user_id = br.buyer_id
          WHERE br.status = 'open'
          ORDER BY br.id DESC
        `).all();
        return sendJson(res, 200, {
          role: 'buyer',
          counts: {
            active_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE buyer_id = ? AND status IN ('pending_confirmation','accepted','partially_accepted','in_progress','ready_for_pickup','dispatched')`).get(user.id).c,
            completed_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE buyer_id = ? AND status = 'completed'`).get(user.id).c,
            saved_items: wishlist.length,
            open_enquiries: db.prepare(`SELECT COUNT(*) AS c FROM enquiries WHERE buyer_id = ? AND status IN ('open','negotiating')`).get(user.id).c,
            my_requirements: myRfqs.filter((r) => r.status === 'open').length,
          },
          recent_orders: orders,
          wishlist,
          recommended: nearby,
          my_requirements: myRfqs,
          open_requirements: allOpenRfqs,
        });
      }

      return sendJson(res, 200, { role: 'admin' });
    }

    // ---------- FARMS & SEPARATE PRIVATE CROPS ----------
    if (pathname === '/api/farms' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'farmer') return sendJson(res, 403, { error: 'Farmer access required.' });
      const farms = db.prepare(`SELECT * FROM farms WHERE farmer_id = ? ORDER BY id DESC`).all(user.id);
      const crops = db.prepare(`
        SELECT c.*, f.farm_name, cat.name_en AS category_name
        FROM crops c
        LEFT JOIN farms f ON f.id = c.farm_id
        LEFT JOIN categories cat ON cat.id = c.category_id
        WHERE c.farmer_id = ?
        ORDER BY c.id DESC
      `).all(user.id).map((crop) => ({
        ...crop,
        updates: db.prepare(`SELECT * FROM crop_updates WHERE crop_id = ? ORDER BY recorded_date DESC, id DESC`).all(crop.id),
      }));
      return sendJson(res, 200, { farms, crops });
    }

    if (pathname === '/api/farms' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'farmer') return sendJson(res, 403, { error: 'Farmer access required.' });
      const b = await readBody(req);
      if (!String(b.farm_name || '').trim()) return sendJson(res, 400, { error: 'Farm name is required.' });
      const r = db.prepare(`
        INSERT INTO farms (farmer_id, farm_name, state, district, taluka, pincode, village, area_acres, soil_type, irrigation_type, farming_method, season)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id, String(b.farm_name).trim(),
        String(b.state || user.state || 'Maharashtra'),
        String(b.district || user.district || ''),
        String(b.taluka || user.taluka || ''),
        String(b.pincode || user.pincode || '').replace(/\D/g, '').slice(0, 6),
        String(b.village || user.village || ''),
        b.area_acres ? Number(b.area_acres) : null,
        String(b.soil_type || ''),
        String(b.irrigation_type || ''),
        String(b.farming_method || 'Conventional'),
        String(b.season || 'Rabi')
      );
      return sendJson(res, 201, { ok: true, id: Number(r.lastInsertRowid) });
    }

    if (pathname === '/api/crops' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'farmer') return sendJson(res, 403, { error: 'Farmer access required.' });
      const b = await readBody(req);
      if (!String(b.crop_name || '').trim()) return sendJson(res, 400, { error: 'Crop name is required.' });
      const r = db.prepare(`
        INSERT INTO crops (farmer_id, farm_id, category_id, crop_name, variety, planting_date, expected_harvest_date, estimated_qty, unit, current_stage, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        b.farm_id ? Number(b.farm_id) : null,
        b.category_id ? Number(b.category_id) : null,
        String(b.crop_name).trim(),
        String(b.variety || ''),
        b.planting_date || null,
        b.expected_harvest_date || null,
        Number(b.estimated_qty || 0),
        String(b.unit || 'quintal'),
        ['plantation', 'growing', 'flowering', 'fruit_development', 'harvest_ready', 'harvested'].includes(b.current_stage) ? b.current_stage : 'plantation',
        String(b.notes || '')
      );
      return sendJson(res, 201, { ok: true, id: Number(r.lastInsertRowid) });
    }

    const cropUpdateMatch = /^\/api\/crops\/(\d+)\/updates$/.exec(pathname);
    if (cropUpdateMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'farmer') return sendJson(res, 403, { error: 'Farmer access required.' });
      const cropId = Number(cropUpdateMatch[1]);
      const crop = db.prepare(`SELECT * FROM crops WHERE id = ? AND farmer_id = ?`).get(cropId, user.id);
      if (!crop) return sendJson(res, 404, { error: 'Crop record not found.' });
      const b = await readBody(req);
      const stage = ['plantation', 'growing', 'flowering', 'fruit_development', 'harvest_ready'].includes(b.stage) ? b.stage : 'growing';
      const linkedProduct = db.prepare(`SELECT id FROM products WHERE crop_id = ? AND farmer_id = ? LIMIT 1`).get(cropId, user.id);
      const r = db.prepare(`
        INSERT INTO crop_updates (crop_id, product_id, farmer_id, stage, note, image_url, recorded_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        cropId,
        b.product_id ? Number(b.product_id) : (linkedProduct?.id || null),
        user.id,
        stage,
        String(b.note || ''),
        String(b.image_url || ''),
        String(b.recorded_date || new Date().toISOString().slice(0, 10))
      );
      db.prepare(`UPDATE crops SET current_stage = ?, updated_at = datetime('now') WHERE id = ?`).run(stage, cropId);
      return sendJson(res, 201, { ok: true, id: Number(r.lastInsertRowid) });
    }

    // ---------- PRODUCTS (MULTILINGUAL + LOCATION DISCOVERY) ----------
    if (pathname === '/api/products' && method === 'GET') {
      const viewer = getRequestUser(req);
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const category = String(url.searchParams.get('category') || '').trim();
      const state = String(url.searchParams.get('state') || '').trim();
      const district = String(url.searchParams.get('district') || '').trim();
      const taluka = String(url.searchParams.get('taluka') || '').trim();
      const organicOnly = url.searchParams.get('organic_verified') === 'true';
      const listingType = String(url.searchParams.get('listing_type') || '').trim();
      const minPrice = url.searchParams.get('min_price');
      const maxPrice = url.searchParams.get('max_price');
      const sortBy = String(url.searchParams.get('sort') || 'nearby');
      const includeMine = url.searchParams.get('mine') === 'true' && viewer;
      const featuredOnly = url.searchParams.get('featured') === 'true';

      const refState = url.searchParams.get('ref_state') || state || viewer?.state || 'Maharashtra';
      const refDistrict = url.searchParams.get('ref_district') || district || viewer?.district || '';
      const refTaluka = url.searchParams.get('ref_taluka') || taluka || viewer?.taluka || '';

      const where = [];
      const params = [];

      if (includeMine) {
        where.push('p.farmer_id = ?');
        params.push(viewer.id);
      } else {
        where.push("p.status = 'active'");
      }
      if (category) {
        where.push('c.slug = ?');
        params.push(category);
      }
      if (state) {
        where.push('lower(p.state) = lower(?)');
        params.push(state);
      }
      if (district) {
        where.push('lower(p.district) = lower(?)');
        params.push(district);
      }
      if (taluka) {
        where.push('lower(p.taluka) = lower(?)');
        params.push(taluka);
      }
      if (organicOnly) {
        where.push('p.organic_verified = 1');
      }
      if (['harvest_ready', 'future_harvest'].includes(listingType)) {
        where.push('p.listing_type = ?');
        params.push(listingType);
      }
      if (featuredOnly) {
        where.push('p.is_featured = 1');
      }
      if (minPrice !== null && minPrice !== '') {
        where.push('p.expected_price >= ?');
        params.push(Number(minPrice));
      }
      if (maxPrice !== null && maxPrice !== '') {
        where.push('p.expected_price <= ?');
        params.push(Number(maxPrice));
      }

      const rows = db.prepare(`
        SELECT p.*,
               c.slug AS category_slug, c.name_en AS category_name, c.name_hi AS category_name_hi, c.name_mr AS category_name_mr, c.synonyms AS category_synonyms,
               u.full_name AS farmer_name, u.verification_tier AS farmer_tier, u.rating_avg AS farmer_rating, u.rating_count AS farmer_rating_count
        FROM products p
        JOIN categories c ON c.id = p.category_id
        JOIN users u ON u.id = p.farmer_id
        WHERE ${where.join(' AND ')}
      `).all(...params);

      let items = rows.filter((row) => {
        if (!q) return true;
        const haystack = [
          row.title, row.title_hi, row.title_mr, row.variety, row.description, row.search_keywords,
          row.farmer_name, row.category_name, row.category_name_hi, row.category_name_mr,
          row.village, row.taluka, row.district, row.state,
        ].join(' ').toLowerCase();
        return q.split(/\s+/).every((tok) => haystack.includes(tok));
      }).map((row) => {
        const rank = locationRank(row, refState, refDistrict, refTaluka);
        return {
          ...formatProductRow(row, viewer?.id || null),
          location_rank: rank,
          location_tier: locationTierLabel(rank),
        };
      });

      if (sortBy === 'price_asc') items.sort((a, b) => a.price_per_base_unit - b.price_per_base_unit);
      else if (sortBy === 'price_desc') items.sort((a, b) => b.price_per_base_unit - a.price_per_base_unit);
      else if (sortBy === 'newest') items.sort((a, b) => b.id - a.id);
      else if (sortBy === 'popular') items.sort((a, b) => b.views_count - a.views_count);
      else items.sort((a, b) => (a.location_rank - b.location_rank) || (b.is_featured - a.is_featured) || (b.id - a.id));

      return sendJson(res, 200, { products: items, total: items.length });
    }

    if (pathname === '/api/products' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'farmer') return sendJson(res, 403, { error: 'Only farmers can create listings.' });
      const b = await readBody(req);
      const title = String(b.title || '').trim();
      const titleHi = String(b.title_hi || '').trim();
      const titleMr = String(b.title_mr || '').trim();
      const cat = db.prepare(`SELECT * FROM categories WHERE id = ? OR slug = ?`).get(Number(b.category_id) || -1, String(b.category_id || ''));
      if (!title || !cat) return sendJson(res, 400, { error: 'Product title and category are required.' });
      const unit = UNIT_META[b.unit] ? b.unit : 'kg';
      const availableQty = Number(b.available_qty || 0);
      const expectedPrice = Number(b.expected_price || 0);
      if (availableQty <= 0 || expectedPrice <= 0) {
        return sendJson(res, 400, { error: 'Available quantity and expected price must be greater than zero.' });
      }
      const status = b.status === 'draft' ? 'draft' : 'active';
      const expiresAt = b.expires_at
        ? new Date(b.expires_at).toISOString()
        : new Date(Date.now() + (cat.default_expiry_days || 14) * 24 * 60 * 60 * 1000).toISOString();

      let productId;
      withTransaction(() => {
        const resInsert = db.prepare(`
          INSERT INTO products (
            farmer_id, farm_id, crop_id, category_id, title, title_hi, title_mr, variety, description, search_keywords,
            listing_type, unit, base_unit, estimated_qty, available_qty, min_order_qty,
            expected_price, price_per_base_unit, negotiable, quality_grade, packaging,
            organic_claim, organic_verified, freshness_note, harvest_status,
            state, district, taluka, pincode, village, pickup_location,
            available_from, expected_harvest_date, expires_at, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          user.id,
          b.farm_id ? Number(b.farm_id) : null,
          b.crop_id ? Number(b.crop_id) : null,
          cat.id,
          title,
          titleHi,
          titleMr,
          String(b.variety || ''),
          String(b.description || ''),
          `${title} ${titleHi} ${titleMr} ${b.variety || ''} ${cat.synonyms}`.toLowerCase(),
          b.listing_type === 'future_harvest' ? 'future_harvest' : 'harvest_ready',
          unit,
          baseUnitFor(unit),
          b.estimated_qty ? Number(b.estimated_qty) : availableQty,
          availableQty,
          Math.max(0.1, Number(b.min_order_qty || 1)),
          expectedPrice,
          normalizePricePerBase(expectedPrice, unit),
          b.negotiable === false ? 0 : 1,
          String(b.quality_grade || 'Grade A'),
          String(b.packaging || 'Standard sack / crate'),
          b.organic_claim ? 1 : 0,
          String(b.freshness_note || 'Fresh harvest'),
          String(b.harvest_status || (b.listing_type === 'future_harvest' ? 'Future expected harvest' : 'Harvested & Ready')),
          String(b.state || user.state || 'Maharashtra'),
          String(b.district || user.district || ''),
          String(b.taluka || user.taluka || ''),
          String(b.pincode || user.pincode || '').replace(/\D/g, '').slice(0, 6),
          String(b.village || user.village || ''),
          String(b.pickup_location || `${b.village || user.village || ''}, ${b.taluka || user.taluka || ''}${b.pincode ? ' - ' + b.pincode : ''}`),
          b.available_from || new Date().toISOString().slice(0, 10),
          b.expected_harvest_date || null,
          expiresAt,
          status
        );
        productId = Number(resInsert.lastInsertRowid);
        const images = Array.isArray(b.images) && b.images.length > 0 ? b.images : [cat.image_url || '/images/onion-red.jpg'];
        const insertImg = db.prepare(`INSERT INTO product_images (product_id, url, caption, sort_order) VALUES (?, ?, ?, ?)`);
        images.slice(0, 6).forEach((urlStr, idx) => insertImg.run(productId, String(urlStr), title, idx));
      });
      return sendJson(res, 201, { ok: true, id: productId, status });
    }

    const productMatch = /^\/api\/products\/(\d+)$/.exec(pathname);
    if (productMatch && method === 'GET') {
      const id = Number(productMatch[1]);
      const viewer = getRequestUser(req);
      const row = db.prepare(`
        SELECT p.*,
               c.slug AS category_slug, c.name_en AS category_name, c.name_hi AS category_name_hi, c.name_mr AS category_name_mr,
               u.full_name AS farmer_name, u.mobile AS farmer_mobile, u.avatar_url AS farmer_avatar,
               u.verification_tier AS farmer_tier, u.rating_avg AS farmer_rating, u.rating_count AS farmer_rating_count,
               u.village AS farmer_village, u.taluka AS farmer_taluka, u.district AS farmer_district, u.state AS farmer_state,
               fp.farming_type, fp.experience_years, fp.main_crops, fp.bio AS farmer_bio
        FROM products p
        JOIN categories c ON c.id = p.category_id
        JOIN users u ON u.id = p.farmer_id
        LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
        WHERE p.id = ?
      `).get(id);
      if (!row) return sendJson(res, 404, { error: 'Listing not found.' });
      if (row.status !== 'active' && viewer?.id !== row.farmer_id && viewer?.role !== 'admin') {
        return sendJson(res, 404, { error: 'Listing is not currently available.' });
      }
      if (!viewer || viewer.id !== row.farmer_id) {
        db.prepare(`UPDATE products SET views_count = views_count + 1 WHERE id = ?`).run(id);
      }
      const updates = db.prepare(`
        SELECT * FROM crop_updates
        WHERE product_id = ? OR (crop_id IS NOT NULL AND crop_id = ?)
        ORDER BY recorded_date ASC, id ASC
      `).all(id, row.crop_id || -1);
      const marketRef = db.prepare(`SELECT * FROM market_prices WHERE category_id = ? ORDER BY (CASE WHEN district = ? THEN 0 ELSE 1 END), id LIMIT 1`).get(row.category_id, row.district);
      const revealPhone = Boolean(viewer && (viewer.id === row.farmer_id || viewer.role === 'admin' || hasAcceptedOrderBetween(viewer.id, row.farmer_id)));
      const product = formatProductRow(row, viewer?.id || null);
      delete product.farmer_mobile;
      return sendJson(res, 200, {
        product,
        farmer: {
          id: row.farmer_id,
          full_name: row.farmer_name,
          avatar_url: row.farmer_avatar,
          mobile_masked: revealPhone ? row.farmer_mobile : `${String(row.farmer_mobile).slice(0, 2)}******${String(row.farmer_mobile).slice(-2)}`,
          phone_revealed: revealPhone,
          verification_tier: row.farmer_tier,
          rating_avg: row.farmer_rating,
          rating_count: row.farmer_rating_count,
          village: row.farmer_village,
          taluka: row.farmer_taluka,
          district: row.farmer_district,
          state: row.farmer_state,
          farming_type: row.farming_type,
          experience_years: row.experience_years,
          main_crops: row.main_crops,
          bio: row.farmer_bio,
          completed_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE farmer_id = ? AND status = 'completed'`).get(row.farmer_id).c,
        },
        crop_updates: updates,
        market_reference: marketRef ? { ...marketRef, trend: JSON.parse(marketRef.trend_json || '[]') } : null,
      });
    }

    if (productMatch && method === 'PATCH') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const id = Number(productMatch[1]);
      const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
      if (!existing) return sendJson(res, 404, { error: 'Listing not found.' });
      if (existing.farmer_id !== user.id && user.role !== 'admin') return sendJson(res, 403, { error: 'Not authorized.' });
      const b = await readBody(req);

      const newTitle = b.title !== undefined ? String(b.title).trim() : existing.title;
      if (!newTitle) return sendJson(res, 400, { error: 'Product title cannot be empty.' });
      const newTitleHi = b.title_hi !== undefined ? String(b.title_hi).trim() : String(existing.title_hi || '');
      const newTitleMr = b.title_mr !== undefined ? String(b.title_mr).trim() : String(existing.title_mr || '');

      const cat = b.category_id !== undefined
        ? db.prepare(`SELECT * FROM categories WHERE id = ? OR slug = ?`).get(Number(b.category_id) || -1, String(b.category_id || ''))
        : db.prepare(`SELECT * FROM categories WHERE id = ?`).get(existing.category_id);
      if (!cat) return sendJson(res, 400, { error: 'Valid category is required.' });

      const newUnit = b.unit && UNIT_META[b.unit] ? b.unit : existing.unit;
      const newPrice = b.expected_price !== undefined ? Number(b.expected_price) : Number(existing.expected_price);
      if (!Number.isFinite(newPrice) || newPrice <= 0) {
        return sendJson(res, 400, { error: 'Expected price must be greater than zero.' });
      }
      const newQty = b.available_qty !== undefined ? Number(b.available_qty) : Number(existing.available_qty);
      if (!Number.isFinite(newQty) || newQty < 0) {
        return sendJson(res, 400, { error: 'Available quantity cannot be negative.' });
      }
      const reservedQty = Number(existing.reserved_qty || 0);
      if (newQty < reservedQty) {
        return sendJson(res, 400, { error: `Available quantity cannot be less than reserved order quantity (${reservedQty}).` });
      }
      const newEstimatedQty = b.estimated_qty !== undefined
        ? (b.estimated_qty === '' || b.estimated_qty === null ? null : Math.max(0, Number(b.estimated_qty) || 0))
        : existing.estimated_qty;
      const newMinOrder = b.min_order_qty !== undefined
        ? Math.max(0.1, Number(b.min_order_qty) || 1)
        : Number(existing.min_order_qty);

      const newStatus = ['draft', 'pending', 'active', 'sold', 'expired', 'archived'].includes(b.status) ? b.status : existing.status;
      const newListingType = b.listing_type === 'future_harvest'
        ? 'future_harvest'
        : (b.listing_type === 'harvest_ready' ? 'harvest_ready' : existing.listing_type);

      let newExpires = existing.expires_at;
      if (b.extend_days) {
        newExpires = new Date(Date.now() + Number(b.extend_days) * 24 * 60 * 60 * 1000).toISOString();
      } else if (b.expires_at) {
        const rawExp = String(b.expires_at).trim();
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawExp) ? new Date(`${rawExp}T23:59:59.000Z`) : new Date(rawExp);
        if (Number.isNaN(parsed.getTime())) {
          return sendJson(res, 400, { error: 'Invalid expiry date.' });
        }
        newExpires = parsed.toISOString();
      }

      const newVariety = b.variety !== undefined ? String(b.variety).trim() : String(existing.variety || '');
      const newDesc = b.description !== undefined ? String(b.description) : String(existing.description || '');
      const newGrade = b.quality_grade !== undefined ? String(b.quality_grade).trim() : String(existing.quality_grade || '');
      const newPackaging = b.packaging !== undefined ? String(b.packaging).trim() : String(existing.packaging || '');
      const newFreshness = b.freshness_note !== undefined ? String(b.freshness_note).trim() : String(existing.freshness_note || '');
      const newHarvestStatus = b.harvest_status !== undefined ? String(b.harvest_status).trim() : String(existing.harvest_status || '');
      const newNegotiable = b.negotiable !== undefined ? (b.negotiable ? 1 : 0) : existing.negotiable;
      const newOrganicClaim = b.organic_claim !== undefined ? (b.organic_claim ? 1 : 0) : existing.organic_claim;
      // Never allow non-admin users to self-verify organic claims.
      const newOrganicVerified = user.role === 'admin' && b.organic_verified !== undefined
        ? (b.organic_verified ? 1 : 0)
        : (newOrganicClaim !== existing.organic_claim ? 0 : existing.organic_verified);

      const newState = b.state !== undefined ? (String(b.state).trim() || existing.state) : existing.state;
      const newDistrict = b.district !== undefined ? String(b.district).trim() : existing.district;
      const newTaluka = b.taluka !== undefined ? String(b.taluka).trim() : existing.taluka;
      const newPincode = b.pincode !== undefined ? String(b.pincode).replace(/\D/g, '').slice(0, 6) : String(existing.pincode || '');
      const newVillage = b.village !== undefined ? String(b.village).trim() : existing.village;
      const addressTouched = b.state !== undefined || b.district !== undefined || b.taluka !== undefined || b.pincode !== undefined || b.village !== undefined;
      const autoPickup = `${newVillage}${newVillage && newTaluka ? ', ' : ''}${newTaluka}${newPincode ? ' - ' + newPincode : ''}`.trim();
      const newPickup = b.pickup_location !== undefined
        ? String(b.pickup_location).trim()
        : (addressTouched && autoPickup ? autoPickup : existing.pickup_location);

      const newHarvestDate = b.expected_harvest_date !== undefined
        ? (String(b.expected_harvest_date || '').trim() || null)
        : existing.expected_harvest_date;
      const newKeywords = `${newTitle} ${newTitleHi} ${newTitleMr} ${newVariety} ${cat.synonyms || ''}`.toLowerCase();

      const safeImages = Array.isArray(b.images)
        ? b.images
            .map((u) => String(u || '').trim())
            .filter((u) => /^(\/(images|uploads)\/|https?:\/\/)/.test(u))
            .slice(0, 6)
        : null;

      withTransaction(() => {
        db.prepare(`
          UPDATE products
          SET category_id = ?, title = ?, title_hi = ?, title_mr = ?, variety = ?, description = ?, search_keywords = ?,
              listing_type = ?, unit = ?, base_unit = ?, expected_price = ?, price_per_base_unit = ?,
              estimated_qty = ?, available_qty = ?, min_order_qty = ?, quality_grade = ?, packaging = ?,
              negotiable = ?, organic_claim = ?, organic_verified = ?, freshness_note = ?, harvest_status = ?,
              state = ?, district = ?, taluka = ?, pincode = ?, village = ?, pickup_location = ?,
              expected_harvest_date = ?, expires_at = ?, status = ?, last_updated_at = datetime('now')
          WHERE id = ?
        `).run(
          cat.id,
          newTitle,
          newTitleHi,
          newTitleMr,
          newVariety,
          newDesc,
          newKeywords,
          newListingType,
          newUnit,
          baseUnitFor(newUnit),
          newPrice,
          normalizePricePerBase(newPrice, newUnit),
          newEstimatedQty,
          newQty,
          newMinOrder,
          newGrade,
          newPackaging,
          newNegotiable,
          newOrganicClaim,
          newOrganicVerified,
          newFreshness,
          newHarvestStatus,
          newState,
          newDistrict,
          newTaluka,
          newPincode,
          newVillage,
          newPickup,
          newHarvestDate,
          newExpires,
          newStatus,
          id
        );

        if (safeImages && safeImages.length > 0) {
          db.prepare(`DELETE FROM product_images WHERE product_id = ?`).run(id);
          const insertImg = db.prepare(`INSERT INTO product_images (product_id, url, caption, sort_order) VALUES (?, ?, ?, ?)`);
          safeImages.forEach((urlStr, idx) => insertImg.run(id, urlStr, newTitle, idx));
        }
      });

      const updatedRow = db.prepare(`
        SELECT p.*, c.name_en AS category_name, c.name_hi AS category_name_hi, c.name_mr AS category_name_mr
        FROM products p JOIN categories c ON c.id = p.category_id
        WHERE p.id = ?
      `).get(id);
      return sendJson(res, 200, {
        ok: true,
        id,
        status: newStatus,
        expires_at: newExpires,
        product: formatProductRow(updatedRow, user.id),
      });
    }

    // ---------- PUBLIC PROFILES ----------
    const farmerProfileMatch = /^\/api\/farmers\/(\d+)$/.exec(pathname);
    if (farmerProfileMatch && method === 'GET') {
      const id = Number(farmerProfileMatch[1]);
      const viewer = getRequestUser(req);
      const userRow = db.prepare(`
        SELECT u.*, fp.farming_type, fp.experience_years, fp.main_crops, fp.farm_size_acres, fp.bio
        FROM users u LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
        WHERE u.id = ? AND u.role = 'farmer' AND u.is_deleted = 0
      `).get(id);
      if (!userRow) return sendJson(res, 404, { error: 'Farmer not found.' });
      const revealPhone = Boolean(viewer && (viewer.id === id || viewer.role === 'admin' || hasAcceptedOrderBetween(viewer.id, id)));
      const listings = db.prepare(`
        SELECT p.*, c.name_en AS category_name FROM products p JOIN categories c ON c.id = p.category_id
        WHERE p.farmer_id = ? AND p.status = 'active' ORDER BY p.id DESC
      `).all(id).map((r) => formatProductRow(r, viewer?.id || null));
      const reviews = db.prepare(`
        SELECT r.*, u.full_name AS reviewer_name, u.buyer_type, o.snapshot_title
        FROM reviews r JOIN users u ON u.id = r.reviewer_id JOIN orders o ON o.id = r.order_id
        WHERE r.reviewee_id = ? ORDER BY r.id DESC
      `).all(id);
      const completedOrders = db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE farmer_id = ? AND status = 'completed'`).get(id).c;
      return sendJson(res, 200, {
        farmer: { ...sanitizeUser(userRow, { revealPhone }), phone_revealed: revealPhone, completed_orders: completedOrders },
        listings,
        reviews,
      });
    }

    const buyerProfileMatch = /^\/api\/buyers\/(\d+)$/.exec(pathname);
    if (buyerProfileMatch && method === 'GET') {
      const id = Number(buyerProfileMatch[1]);
      const viewer = getRequestUser(req);
      const userRow = db.prepare(`
        SELECT u.*, bp.business_name, bp.business_type, bp.gst_status, bp.address, bp.contact_person, bp.product_interests, bp.bio
        FROM users u LEFT JOIN buyer_profiles bp ON bp.user_id = u.id
        WHERE u.id = ? AND u.role = 'buyer' AND u.is_deleted = 0
      `).get(id);
      if (!userRow) return sendJson(res, 404, { error: 'Buyer not found.' });
      const revealPhone = Boolean(viewer && (viewer.id === id || viewer.role === 'admin' || hasAcceptedOrderBetween(viewer.id, id)));
      const reviews = db.prepare(`
        SELECT r.*, u.full_name AS reviewer_name, o.snapshot_title
        FROM reviews r JOIN users u ON u.id = r.reviewer_id JOIN orders o ON o.id = r.order_id
        WHERE r.reviewee_id = ? ORDER BY r.id DESC
      `).all(id);
      const completedOrders = db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE buyer_id = ? AND status = 'completed'`).get(id).c;
      const requirements = db.prepare(`SELECT * FROM buyer_requirements WHERE buyer_id = ? AND status = 'open' ORDER BY id DESC`).all(id);
      return sendJson(res, 200, {
        buyer: { ...sanitizeUser(userRow, { revealPhone }), phone_revealed: revealPhone, completed_orders: completedOrders },
        reviews,
        requirements,
      });
    }

    // ---------- WISHLIST ----------
    if (pathname === '/api/wishlists' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const rows = db.prepare(`
        SELECT p.*, u.full_name AS farmer_name, u.verification_tier AS farmer_tier, u.rating_avg AS farmer_rating, c.name_en AS category_name
        FROM wishlists w
        JOIN products p ON p.id = w.product_id
        JOIN users u ON u.id = p.farmer_id
        JOIN categories c ON c.id = p.category_id
        WHERE w.buyer_id = ? ORDER BY w.created_at DESC
      `).all(user.id).map((r) => formatProductRow(r, user.id));
      return sendJson(res, 200, { items: rows });
    }

    if (pathname === '/api/wishlists/toggle' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in to save items.' });
      const b = await readBody(req);
      const productId = Number(b.product_id);
      const existing = db.prepare(`SELECT 1 FROM wishlists WHERE buyer_id = ? AND product_id = ?`).get(user.id, productId);
      if (existing) {
        db.prepare(`DELETE FROM wishlists WHERE buyer_id = ? AND product_id = ?`).run(user.id, productId);
        return sendJson(res, 200, { ok: true, wishlisted: false });
      }
      db.prepare(`INSERT INTO wishlists (buyer_id, product_id) VALUES (?, ?)`).run(user.id, productId);
      return sendJson(res, 200, { ok: true, wishlisted: true });
    }

    // ---------- BUYER REQUIREMENTS (REVERSE RFQ) ----------
    if (pathname === '/api/requirements' && method === 'GET') {
      const rows = db.prepare(`
        SELECT br.*, c.name_en AS category_name, u.full_name AS buyer_name, u.buyer_type, u.verification_tier,
               u.rating_avg, bp.business_name
        FROM buyer_requirements br
        LEFT JOIN categories c ON c.id = br.category_id
        JOIN users u ON u.id = br.buyer_id
        LEFT JOIN buyer_profiles bp ON bp.user_id = br.buyer_id
        WHERE br.status = 'open'
        ORDER BY br.id DESC
      `).all();
      return sendJson(res, 200, { requirements: rows });
    }

    if (pathname === '/api/requirements' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || user.role !== 'buyer') return sendJson(res, 403, { error: 'Buyer account required to post requirements.' });
      const b = await readBody(req);
      if (!String(b.title || '').trim() || Number(b.quantity) <= 0) {
        return sendJson(res, 400, { error: 'Title and valid quantity are required.' });
      }
      const r = db.prepare(`
        INSERT INTO buyer_requirements (buyer_id, category_id, title, description, quantity, unit, target_price, state, district, taluka, needed_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        b.category_id ? Number(b.category_id) : null,
        String(b.title).trim(),
        String(b.description || ''),
        Number(b.quantity),
        UNIT_META[b.unit] ? b.unit : 'quintal',
        b.target_price ? Number(b.target_price) : null,
        String(b.state || user.state || 'Maharashtra'),
        String(b.district || user.district || ''),
        String(b.taluka || user.taluka || ''),
        b.needed_by || null
      );
      const newId = Number(r.lastInsertRowid);
      const enriched = db.prepare(`
        SELECT br.*, c.name_en AS category_name, u.full_name AS buyer_name, u.buyer_type, u.verification_tier,
               u.rating_avg, bp.business_name
        FROM buyer_requirements br
        LEFT JOIN categories c ON c.id = br.category_id
        JOIN users u ON u.id = br.buyer_id
        LEFT JOIN buyer_profiles bp ON bp.user_id = br.buyer_id
        WHERE br.id = ?
      `).get(newId);

      // Notify all active farmers so new buyer requirements appear immediately in bell + dashboards
      const farmers = db.prepare(`SELECT id FROM users WHERE role = 'farmer' AND is_deleted = 0 AND is_suspended = 0`).all();
      const bodyText = `${enriched.business_name || enriched.buyer_name}: ${enriched.title} (${enriched.quantity} ${enriched.unit}${enriched.district ? ' · ' + enriched.district : ''})`;
      for (const f of farmers) {
        createNotification(f.id, 'requirement', 'New buyer requirement posted', bodyText, '/requirements');
      }
      emitToAll('requirement_posted', {
        id: newId,
        buyer_id: user.id,
        title: enriched.title,
        quantity: enriched.quantity,
        unit: enriched.unit,
        district: enriched.district,
      });

      return sendJson(res, 201, { ok: true, id: newId, requirement: enriched });
    }

    // ---------- CONVERSATIONS, MESSAGES & STRUCTURED NEGOTIATION ----------
    if (pathname === '/api/conversations' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const rows = db.prepare(`
        SELECT c.*, p.title AS product_title, p.expected_price AS product_price, p.unit AS product_unit,
               f.full_name AS farmer_name, f.district AS farmer_district, f.verification_tier AS farmer_tier,
               b.full_name AS buyer_name, b.buyer_type, b.district AS buyer_district, bp.business_name,
               (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
               (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.is_read = 0) AS unread_count
        FROM conversations c
        LEFT JOIN products p ON p.id = c.product_id
        JOIN users f ON f.id = c.farmer_id
        JOIN users b ON b.id = c.buyer_id
        LEFT JOIN buyer_profiles bp ON bp.user_id = b.id
        WHERE c.farmer_id = ? OR c.buyer_id = ?
        ORDER BY c.last_message_at DESC, c.id DESC
      `).all(user.id, user.id, user.id);

      return sendJson(res, 200, {
        conversations: rows.map((r) => {
          const img = r.product_id ? db.prepare(`SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order LIMIT 1`).get(r.product_id)?.url : null;
          return { ...r, product_image: img || '/images/onion-red.jpg' };
        }),
      });
    }

    if (pathname === '/api/conversations' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const b = await readBody(req);
      const productId = b.product_id ? Number(b.product_id) : null;
      let farmerId = b.farmer_id ? Number(b.farmer_id) : null;
      let buyerId = b.buyer_id ? Number(b.buyer_id) : null;
      let product = null;
      if (productId) {
        product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId);
        if (!product) return sendJson(res, 404, { error: 'Listing not found.' });
        farmerId = product.farmer_id;
        buyerId = user.id !== product.farmer_id ? user.id : buyerId;
      } else if (user.role === 'farmer') {
        farmerId = user.id;
      } else {
        buyerId = user.id;
      }
      if (!farmerId || !buyerId || farmerId === buyerId) {
        return sendJson(res, 400, { error: 'Valid farmer and buyer required.' });
      }
      if (isBlocked(farmerId, buyerId)) {
        return sendJson(res, 403, { error: 'Communication is blocked between these accounts.' });
      }
      let conv = db.prepare(`
        SELECT * FROM conversations WHERE farmer_id = ? AND buyer_id = ? AND COALESCE(product_id, 0) = COALESCE(?, 0) LIMIT 1
      `).get(farmerId, buyerId, productId);
      if (!conv) {
        const resC = db.prepare(`INSERT INTO conversations (farmer_id, buyer_id, product_id) VALUES (?, ?, ?)`).run(farmerId, buyerId, productId);
        conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(Number(resC.lastInsertRowid));
        if (product) {
          const img = db.prepare(`SELECT url FROM product_images WHERE product_id = ? LIMIT 1`).get(product.id)?.url || '/images/onion-red.jpg';
          db.prepare(`INSERT INTO messages (conversation_id, sender_id, message_type, body, meta_json) VALUES (?, ?, 'product_card', ?, ?)`).run(
            conv.id, user.id, `Enquiry about ${product.title}`,
            JSON.stringify({ productId: product.id, title: product.title, price: product.expected_price, unit: product.unit, image: img })
          );
        }
      }
      if (b.initial_message) {
        db.prepare(`INSERT INTO messages (conversation_id, sender_id, message_type, body) VALUES (?, ?, 'text', ?)`).run(conv.id, user.id, String(b.initial_message).trim());
        db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`).run(conv.id);
        if (product && b.requested_qty) {
          db.prepare(`
            INSERT INTO enquiries (conversation_id, product_id, farmer_id, buyer_id, requested_qty, unit, target_price, message)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(conv.id, product.id, farmerId, buyerId, Number(b.requested_qty), String(b.unit || product.unit), b.target_price ? Number(b.target_price) : null, String(b.initial_message).trim());
        }
        const otherId = user.id === farmerId ? buyerId : farmerId;
        createNotification(otherId, 'message', 'New enquiry received', `${user.full_name}: ${String(b.initial_message).slice(0, 80)}`, `/messages?conv=${conv.id}`);
        emitToUser(otherId, 'chat_message', { conversation_id: conv.id });
      }
      return sendJson(res, 201, { ok: true, conversation_id: conv.id });
    }

    const convMsgsMatch = /^\/api\/conversations\/(\d+)\/messages$/.exec(pathname);
    if (convMsgsMatch && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const convId = Number(convMsgsMatch[1]);
      const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId);
      if (!conv || (conv.farmer_id !== user.id && conv.buyer_id !== user.id && user.role !== 'admin')) {
        return sendJson(res, 403, { error: 'Not authorized for this conversation.' });
      }
      db.prepare(`UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ?`).run(convId, user.id);
      const messages = db.prepare(`
        SELECT m.*, u.full_name AS sender_name, u.role AS sender_role
        FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.conversation_id = ? ORDER BY m.id ASC
      `).all(convId).map((m) => ({ ...m, meta: JSON.parse(m.meta_json || '{}') }));
      const offers = db.prepare(`SELECT * FROM price_offers WHERE conversation_id = ? ORDER BY id DESC`).all(convId);
      const revealPhone = hasAcceptedOrderBetween(conv.farmer_id, conv.buyer_id) || user.role === 'admin';
      const otherId = user.id === conv.farmer_id ? conv.buyer_id : conv.farmer_id;
      const otherRaw = db.prepare(`
        SELECT u.id, u.full_name, u.mobile, u.role, u.buyer_type, u.district, u.taluka, u.verification_tier, u.rating_avg, bp.business_name
        FROM users u LEFT JOIN buyer_profiles bp ON bp.user_id = u.id WHERE u.id = ?
      `).get(otherId);
      const product = conv.product_id ? formatProductRow(db.prepare(`SELECT * FROM products WHERE id = ?`).get(conv.product_id), user.id) : null;
      return sendJson(res, 200, {
        conversation: conv,
        other_party: { ...sanitizeUser(otherRaw, { revealPhone }), phone_revealed: revealPhone },
        product,
        messages,
        offers,
        blocked: isBlocked(conv.farmer_id, conv.buyer_id),
      });
    }

    if (convMsgsMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const convId = Number(convMsgsMatch[1]);
      const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId);
      if (!conv || (conv.farmer_id !== user.id && conv.buyer_id !== user.id)) {
        return sendJson(res, 403, { error: 'Not authorized.' });
      }
      if (isBlocked(conv.farmer_id, conv.buyer_id)) {
        return sendJson(res, 403, { error: 'Messaging is blocked between these users.' });
      }
      const b = await readBody(req);
      const bodyText = String(b.body || '').trim();
      const attachmentUrl = String(b.attachment_url || '');
      if (!bodyText && !attachmentUrl) return sendJson(res, 400, { error: 'Message cannot be empty.' });
      const msgType = attachmentUrl && !bodyText ? 'image' : 'text';
      const ins = db.prepare(`INSERT INTO messages (conversation_id, sender_id, message_type, body, attachment_url) VALUES (?, ?, ?, ?, ?)`).run(
        convId, user.id, msgType, bodyText, attachmentUrl
      );
      db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`).run(convId);
      const otherId = user.id === conv.farmer_id ? conv.buyer_id : conv.farmer_id;
      const msg = db.prepare(`SELECT m.*, u.full_name AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`).get(Number(ins.lastInsertRowid));
      createNotification(otherId, 'message', `New message from ${user.full_name}`, bodyText || 'Sent an image', `/messages?conv=${convId}`);
      emitToUsers([conv.farmer_id, conv.buyer_id], 'chat_message', { conversation_id: convId, message: { ...msg, meta: {} } });
      return sendJson(res, 201, { ok: true, message: { ...msg, meta: {} } });
    }

    const convOfferMatch = /^\/api\/conversations\/(\d+)\/offers$/.exec(pathname);
    if (convOfferMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const convId = Number(convOfferMatch[1]);
      const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId);
      if (!conv || (conv.farmer_id !== user.id && conv.buyer_id !== user.id)) return sendJson(res, 403, { error: 'Not authorized.' });
      const b = await readBody(req);
      const productId = Number(b.product_id || conv.product_id);
      const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId);
      if (!product) return sendJson(res, 404, { error: 'Product required for price offer.' });
      const qty = Number(b.quantity);
      const price = Number(b.price_per_unit);
      const unit = UNIT_META[b.unit] ? b.unit : product.unit;
      if (qty <= 0 || price <= 0) return sendJson(res, 400, { error: 'Valid quantity and price are required.' });
      const deliveryMode = ['pickup_by_buyer', 'farmer_delivery', 'transport_request'].includes(b.delivery_mode) ? b.delivery_mode : 'pickup_by_buyer';

      const insOffer = db.prepare(`
        INSERT INTO price_offers (conversation_id, product_id, proposed_by, quantity, unit, price_per_unit, delivery_mode, note, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(convId, productId, user.id, qty, unit, price, deliveryMode, String(b.note || ''));
      const offerId = Number(insOffer.lastInsertRowid);
      const total = Math.round(qty * price);
      const meta = { offerId, quantity: qty, unit, price_per_unit: price, status: 'pending', delivery_mode: deliveryMode };
      db.prepare(`INSERT INTO messages (conversation_id, sender_id, message_type, body, meta_json) VALUES (?, ?, 'offer', ?, ?)`).run(
        convId, user.id, `Price Offer: ₹${price.toLocaleString('en-IN')}/${unit} × ${qty} ${unit} (₹${total.toLocaleString('en-IN')})`, JSON.stringify(meta)
      );
      db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`).run(convId);
      const otherId = user.id === conv.farmer_id ? conv.buyer_id : conv.farmer_id;
      createNotification(otherId, 'offer', 'New price offer', `${user.full_name} offered ₹${price}/${unit} for ${qty} ${unit}.`, `/messages?conv=${convId}`);
      emitToUsers([conv.farmer_id, conv.buyer_id], 'chat_message', { conversation_id: convId });
      return sendJson(res, 201, { ok: true, offer_id: offerId });
    }

    const offerRespMatch = /^\/api\/offers\/(\d+)\/respond$/.exec(pathname);
    if (offerRespMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const offerId = Number(offerRespMatch[1]);
      const offer = db.prepare(`SELECT * FROM price_offers WHERE id = ?`).get(offerId);
      if (!offer || offer.status !== 'pending') return sendJson(res, 400, { error: 'Offer is no longer pending.' });
      const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(offer.conversation_id);
      if (!conv || (conv.farmer_id !== user.id && conv.buyer_id !== user.id)) return sendJson(res, 403, { error: 'Not authorized.' });
      if (offer.proposed_by === user.id) return sendJson(res, 400, { error: 'Wait for the other party to respond to your offer.' });

      const b = await readBody(req);
      const action = b.action === 'accept' ? 'accepted' : 'rejected';
      db.prepare(`UPDATE price_offers SET status = ?, responded_at = datetime('now') WHERE id = ?`).run(action, offerId);
      db.prepare(`INSERT INTO messages (conversation_id, sender_id, message_type, body, meta_json) VALUES (?, ?, 'system', ?, ?)`).run(
        conv.id, user.id,
        action === 'accepted'
          ? `Offer accepted at ₹${offer.price_per_unit}/${offer.unit} for ${offer.quantity} ${offer.unit}. Buyer can confirm order now.`
          : `Offer of ₹${offer.price_per_unit}/${offer.unit} was declined.`,
        JSON.stringify({ offerId, status: action })
      );
      db.prepare(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`).run(conv.id);
      const otherId = offer.proposed_by;
      createNotification(otherId, 'offer', `Offer ${action}`, `${user.full_name} ${action} your price offer.`, `/messages?conv=${conv.id}`);
      emitToUsers([conv.farmer_id, conv.buyer_id], 'chat_message', { conversation_id: conv.id });
      return sendJson(res, 200, { ok: true, status: action });
    }

    // ---------- ORDERS (TRANSACTIONAL RESERVATION + CANONICAL STATE MACHINE) ----------
    if (pathname === '/api/orders' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const statusFilter = String(url.searchParams.get('status') || '').trim();
      const where = [];
      const params = [];
      if (user.role === 'farmer' || user.role === 'buyer') { where.push('(farmer_id = ? OR buyer_id = ?)'); params.push(user.id, user.id); }
      if (statusFilter && statusFilter !== 'all') {
        if (statusFilter === 'active') {
          where.push("status IN ('pending_confirmation','accepted','partially_accepted','in_progress','ready_for_pickup','dispatched')");
        } else {
          where.push('status = ?');
          params.push(statusFilter);
        }
      }
      const rows = db.prepare(`SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`).all(...params);
      return sendJson(res, 200, { orders: rows.map((o) => enrichOrder(o, user)) });
    }

    if (pathname === '/api/orders' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user || !['buyer', 'farmer'].includes(user.role)) return sendJson(res, 403, { error: 'Sign in as a buyer or farmer to place orders.' });
      const b = await readBody(req);
      const productId = Number(b.product_id);
      const requestedQty = Number(b.quantity);
      const requestedUnit = UNIT_META[b.unit] ? b.unit : null;
      const offerId = b.offer_id ? Number(b.offer_id) : null;

      let orderId;
      let orderCode;
      let farmerId;

      withTransaction(() => {
        const product = db.prepare(`SELECT * FROM products WHERE id = ? AND status = 'active'`).get(productId);
        if (!product) throw Object.assign(new Error('Product is not currently available.'), { status: 404 });
        if (product.farmer_id === user.id) {
          throw Object.assign(new Error('You cannot place an order on your own listing.'), { status: 400 });
        }
        const img = db.prepare(`SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order LIMIT 1`).get(product.id)?.url || '/images/onion-red.jpg';

        const unit = requestedUnit || product.unit;
        if (baseUnitFor(unit) !== product.base_unit) {
          throw Object.assign(new Error(`Unit "${unit}" is incompatible with listing base unit "${product.base_unit}".`), { status: 400 });
        }

        const baseQtyRequested = toBaseQty(requestedQty, unit);
        const availBase = toBaseQty(Number(product.available_qty) - Number(product.reserved_qty || 0), product.unit);
        if (baseQtyRequested <= 0) throw Object.assign(new Error('Quantity must be greater than zero.'), { status: 400 });
        if (baseQtyRequested > availBase) {
          throw Object.assign(new Error(`Only ${fromBaseQty(availBase, unit)} ${unit} currently unreserved & available.`), { status: 409 });
        }

        let pricePerUnit = Number(normalizePricePerBase(product.expected_price, product.unit) * UNIT_META[unit].factor);
        if (offerId) {
          const offer = db.prepare(`SELECT * FROM price_offers WHERE id = ? AND product_id = ?`).get(offerId, product.id);
          if (offer && offer.status === 'accepted') {
            pricePerUnit = Number(normalizePricePerBase(offer.price_per_unit, offer.unit) * UNIT_META[unit].factor);
            db.prepare(`UPDATE price_offers SET status = 'converted' WHERE id = ?`).run(offer.id);
          }
        }
        const subtotal = Math.round(requestedQty * pricePerUnit);
        const deliveryMode = ['pickup_by_buyer', 'farmer_delivery', 'transport_request'].includes(b.delivery_mode) ? b.delivery_mode : 'pickup_by_buyer';
        const transportFee = deliveryMode === 'pickup_by_buyer' ? 0 : Math.max(0, Number(b.transport_fee || 0));
        const total = subtotal + transportFee;

        // Reserve stock atomically inside BEGIN IMMEDIATE transaction!
        const reserveInProductUnit = fromBaseQty(baseQtyRequested, product.unit);
        db.prepare(`UPDATE products SET reserved_qty = reserved_qty + ?, last_updated_at = datetime('now') WHERE id = ?`).run(reserveInProductUnit, product.id);

        orderCode = `KS-2026-${crypto.randomInt(2000, 9999)}`;
        farmerId = product.farmer_id;
        const ins = db.prepare(`
          INSERT INTO orders (
            order_code, product_id, offer_id, farmer_id, buyer_id,
            snapshot_title, snapshot_variety, snapshot_grade, snapshot_image,
            snapshot_unit, snapshot_base_unit, snapshot_price_per_unit, snapshot_location,
            quantity, base_quantity, subtotal, transport_fee, platform_fee, total_amount,
            payment_status, status, buyer_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending', 'pending_confirmation', ?)
        `).run(
          orderCode, product.id, offerId, product.farmer_id, user.id,
          product.title, product.variety, product.quality_grade, img,
          unit, product.base_unit, Number(pricePerUnit.toFixed(2)),
          `${product.village}, ${product.taluka}, ${product.district}`,
          requestedQty, baseQtyRequested, subtotal, transportFee, total,
          String(b.buyer_note || '')
        );
        orderId = Number(ins.lastInsertRowid);

        db.prepare(`
          INSERT INTO deliveries (order_id, mode, who_pays, pickup_location, delivery_location, estimated_date, transport_cost, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')
        `).run(
          orderId,
          deliveryMode,
          ['buyer', 'farmer', 'shared'].includes(b.who_pays) ? b.who_pays : 'buyer',
          product.pickup_location || `${product.village}, ${product.taluka}, ${product.district}`,
          String(b.delivery_location || `${user.village ? user.village + ', ' : ''}${user.taluka ? user.taluka + ', ' : ''}${user.district}`),
          b.estimated_date || null,
          transportFee
        );

        db.prepare(`INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, 'pending_confirmation', ?, ?)`).run(
          orderId, user.id, `Order created (${requestedQty} ${unit} @ ₹${pricePerUnit.toFixed(2)}/${unit})`
        );

        createNotification(product.farmer_id, 'order', 'New order request', `${user.full_name} ordered ${requestedQty} ${unit} of ${product.title} (${orderCode}).`, `/orders`);
      });

      emitToUser(farmerId, 'order_update', { order_id: orderId, order_code: orderCode });
      const created = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
      return sendJson(res, 201, { ok: true, order: enrichOrder(created, user) });
    }

    const orderStatusMatch = /^\/api\/orders\/(\d+)\/status$/.exec(pathname);
    if (orderStatusMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const orderId = Number(orderStatusMatch[1]);
      const b = await readBody(req);
      const nextStatus = String(b.status || '').trim();
      const note = String(b.note || '').trim();

      let updatedOrder;
      withTransaction(() => {
        const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
        if (!order) throw Object.assign(new Error('Order not found.'), { status: 404 });
        const roleKey = user.role === 'admin' ? 'admin' : (user.id === order.farmer_id ? 'farmer' : (user.id === order.buyer_id ? 'buyer' : null));
        if (!roleKey) throw Object.assign(new Error('Not authorized for this order.'), { status: 403 });
        const allowed = (ORDER_TRANSITIONS[order.status] || {})[roleKey] || [];
        if (!allowed.includes(nextStatus)) {
          throw Object.assign(new Error(`Cannot transition order from "${order.status}" to "${nextStatus}".`), { status: 400 });
        }

        let acceptedQty = order.accepted_quantity ?? order.quantity;
        if (nextStatus === 'partially_accepted' && b.accepted_quantity !== undefined) {
          acceptedQty = Math.max(0.1, Math.min(Number(order.quantity), Number(b.accepted_quantity)));
        }

        // Release reserved qty on rejection/cancel, deduct on completion
        if (order.product_id) {
          const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(order.product_id);
          if (prod) {
            const orderInProdUnit = fromBaseQty(order.base_quantity, prod.unit);
            if (RELEASING_STATUSES.has(nextStatus)) {
              db.prepare(`UPDATE products SET reserved_qty = MAX(0, reserved_qty - ?), last_updated_at = datetime('now') WHERE id = ?`).run(orderInProdUnit, prod.id);
            } else if (FINAL_DEDUCT_STATUSES.has(nextStatus)) {
              const finalQtyInProd = fromBaseQty(toBaseQty(acceptedQty, order.snapshot_unit), prod.unit);
              const newAvail = Math.max(0, Number(prod.available_qty) - finalQtyInProd);
              const newReserved = Math.max(0, Number(prod.reserved_qty) - orderInProdUnit);
              const newSold = Number(prod.sold_qty) + finalQtyInProd;
              db.prepare(`
                UPDATE products
                SET available_qty = ?, reserved_qty = ?, sold_qty = ?,
                    status = CASE WHEN ? <= 0 THEN 'sold' ELSE status END,
                    last_updated_at = datetime('now')
                WHERE id = ?
              `).run(newAvail, newReserved, newSold, newAvail, prod.id);
            }
          }
        }

        const newSubtotal = nextStatus === 'partially_accepted' ? Math.round(acceptedQty * order.snapshot_price_per_unit) : order.subtotal;
        const newTotal = newSubtotal + Number(order.transport_fee || 0) + Number(order.platform_fee || 0);
        const disputeReason = nextStatus === 'disputed' ? (note || 'Quality or quantity difference raised') : order.dispute_reason;

        db.prepare(`
          UPDATE orders
          SET status = ?, accepted_quantity = ?, subtotal = ?, total_amount = ?,
              dispute_reason = ?, farmer_note = CASE WHEN ? = 'farmer' AND ? != '' THEN ? ELSE farmer_note END,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(nextStatus, acceptedQty, newSubtotal, newTotal, disputeReason, roleKey, note, note, orderId);

        db.prepare(`INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)`).run(
          orderId, order.status, nextStatus, user.id, note || `Marked ${nextStatus}`
        );

        if (nextStatus === 'dispatched') {
          db.prepare(`UPDATE deliveries SET status = 'in_transit', updated_at = datetime('now') WHERE order_id = ?`).run(orderId);
        } else if (nextStatus === 'completed') {
          db.prepare(`UPDATE deliveries SET status = 'delivered', updated_at = datetime('now') WHERE order_id = ?`).run(orderId);
        } else if (nextStatus === 'cancelled' || nextStatus === 'rejected') {
          db.prepare(`UPDATE deliveries SET status = 'cancelled', updated_at = datetime('now') WHERE order_id = ?`).run(orderId);
        }

        if (user.role === 'admin') {
          logAdminAudit(user.id, 'order_status', 'order', orderId, `${order.order_code}: ${order.status} -> ${nextStatus}. ${note}`);
        }

        const notifyTarget = user.id === order.farmer_id ? order.buyer_id : order.farmer_id;
        createNotification(notifyTarget, 'order', `Order ${order.order_code} updated`, `Status changed to ${nextStatus.replaceAll('_', ' ')}.`, '/orders');
        updatedOrder = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
      });

      emitToUsers([updatedOrder.farmer_id, updatedOrder.buyer_id], 'order_update', { order_id: orderId, status: nextStatus });
      return sendJson(res, 200, { ok: true, order: enrichOrder(updatedOrder, user) });
    }

    const orderPayMatch = /^\/api\/orders\/(\d+)\/payments$/.exec(pathname);
    if (orderPayMatch && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const orderId = Number(orderPayMatch[1]);
      const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
      if (!order) return sendJson(res, 404, { error: 'Order not found.' });
      if (user.id !== order.buyer_id && user.role !== 'admin') {
        return sendJson(res, 403, { error: 'Only buyer or admin can record payment.' });
      }
      const b = await readBody(req);
      const amount = Math.round(Number(b.amount || 0));
      if (!Number.isFinite(amount) || amount <= 0) return sendJson(res, 400, { error: 'Payment amount must be greater than zero.' });
      const method = String(b.method || 'upi_demo');
      const isDemoMode = method === 'upi_demo';
      const txnRef = `TXN-DEMO-${crypto.randomInt(100000, 999999)}`;

      // Keep verified_by_server=0 for non-admin simulated demo entries (honest audit trail).
      // For simulated Demo Payments, immediately reflect deduction in order balance up to Full Paid.
      const isServerVerified = user.role === 'admin' ? 1 : 0;
      const payStatus = (isServerVerified || isDemoMode) ? 'paid' : 'processing';

      let nextPayStatus = order.payment_status;
      withTransaction(() => {
        const currentPaid = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE order_id = ? AND status = 'paid'`).get(orderId).s;
        const remaining = Math.max(0, Number(order.total_amount) - currentPaid);
        if (remaining <= 0) {
          throw Object.assign(new Error('This order is already Full Paid.'), { status: 400 });
        }
        if (amount > remaining) {
          throw Object.assign(new Error(`Amount exceeds remaining balance (₹${remaining.toLocaleString('en-IN')}).`), { status: 400 });
        }
        const rawType = ['advance', 'remaining', 'full', 'refund'].includes(b.payment_type) ? b.payment_type : 'advance';
        const paymentType = amount >= remaining ? (currentPaid === 0 ? 'full' : 'remaining') : rawType;

        db.prepare(`
          INSERT INTO payments (order_id, payer_id, payment_type, amount, method, transaction_ref, status, verified_by_server, note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId, user.id, paymentType, amount,
          method, txnRef, payStatus, isServerVerified,
          String(b.note || 'Demo payment recorded — simulated balance update (no real money charged).')
        );
        const totalPaid = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE order_id = ? AND status = 'paid'`).get(orderId).s;
        nextPayStatus = totalPaid >= order.total_amount ? 'paid' : (totalPaid > 0 ? 'partial' : 'processing');
        db.prepare(`UPDATE orders SET amount_paid = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?`).run(totalPaid, nextPayStatus, orderId);
        const balLeft = Math.max(0, Number(order.total_amount) - totalPaid);
        createNotification(
          order.farmer_id,
          'payment',
          `Demo payment received (${order.order_code})`,
          `₹${amount.toLocaleString('en-IN')} (${paymentType}). ${balLeft === 0 ? 'Full Paid!' : `Remaining: ₹${balLeft.toLocaleString('en-IN')}`}`,
          '/orders'
        );
      });
      emitToUsers([order.farmer_id, order.buyer_id], 'order_update', { order_id: orderId, payment_status: nextPayStatus });
      const updated = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
      return sendJson(res, 201, { ok: true, order: enrichOrder(updated, user) });
    }

    // ---------- REVIEWS (ONLY COMPLETED ORDERS, BIDIRECTIONAL) ----------
    if (pathname === '/api/reviews' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const b = await readBody(req);
      const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(Number(b.order_id));
      if (!order) return sendJson(res, 404, { error: 'Order not found.' });
      if (order.status !== 'completed') return sendJson(res, 400, { error: 'Reviews are allowed only after an order is Completed.' });
      if (user.id !== order.farmer_id && user.id !== order.buyer_id) return sendJson(res, 403, { error: 'Only order participants can leave reviews.' });
      const rating = Math.round(Number(b.rating));
      if (rating < 1 || rating > 5) return sendJson(res, 400, { error: 'Rating must be between 1 and 5.' });
      const revieweeId = user.id === order.farmer_id ? order.buyer_id : order.farmer_id;

      try {
        db.prepare(`INSERT INTO reviews (order_id, reviewer_id, reviewee_id, rating, comment) VALUES (?, ?, ?, ?, ?)`).run(
          order.id, user.id, revieweeId, rating, String(b.comment || '').trim()
        );
      } catch {
        return sendJson(res, 409, { error: 'You have already reviewed this order.' });
      }
      recalcUserRating(revieweeId);
      createNotification(revieweeId, 'review', 'New verified review received', `${user.full_name} rated ${rating}/5 on ${order.order_code}.`, user.role === 'farmer' ? `/buyers/${revieweeId}` : `/farmers/${revieweeId}`);
      return sendJson(res, 201, { ok: true });
    }

    // ---------- MARKET PRICES (STATISTICAL + LIVE AGMARKNET SYNC + GEMINI AI) ----------
    if (pathname === '/api/market-prices' && method === 'GET') {
      const stateFilter = String(url.searchParams.get('state') || '').trim().toLowerCase();
      const district = String(url.searchParams.get('district') || '').trim().toLowerCase();
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();

      const aliasGroup = (d) => {
        const s = String(d || '').toLowerCase();
        if (s.includes('ahilyanagar') || s.includes('ahmednagar')) return 'ahilyanagar';
        if (s.includes('amravati') || s.includes('amarawati')) return 'amravati';
        if (s.includes('sambhajinagar') || s.includes('aurangabad')) return 'chhatrapati sambhajinagar';
        if (s.includes('dharashiv') || s.includes('osmanabad')) return 'dharashiv';
        if (s.includes('mumbai')) return 'mumbai';
        if (s.includes('buldhana') || s.includes('buldana')) return 'buldhana';
        if (s.includes('raigad') || s.includes('raigarh')) return 'raigad';
        if (s.includes('beed') || s.includes('bid')) return 'beed';
        return s.replace(/\s*\([^)]*\)/g, '').trim();
      };

      const targetAlias = district ? aliasGroup(district) : '';

      const rows = db.prepare(`
        SELECT mp.*, c.name_en AS category_name, c.name_hi AS category_name_hi, c.name_mr AS category_name_mr, c.synonyms
        FROM market_prices mp LEFT JOIN categories c ON c.id = mp.category_id
        ORDER BY mp.district, mp.crop_name
      `).all().filter((r) => {
        if (stateFilter && String(r.state || '').toLowerCase() !== stateFilter) return false;
        if (targetAlias && aliasGroup(r.district) !== targetAlias) return false;
        if (q) {
          const hay = `${r.crop_name} ${r.market_name} ${r.district} ${r.synonyms || ''}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      }).map((r) => computeMarketAnalysis(r));
      return sendJson(res, 200, { prices: rows, integrations: getIntegrationsStatus() });
    }

    if (pathname === '/api/market-prices/sync-govt' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in to sync government mandi data.' });
      const b = await readBody(req);
      const result = await syncGovtMandiPrices({
        state: String(b.state || 'Maharashtra'),
        commodity: String(b.commodity || ''),
        limit: Number(b.limit || 50),
      });
      if (user.role === 'admin') {
        logAdminAudit(user.id, 'sync_govt_mandi', 'market_prices', null, `Synced ${result.synced} AGMARKNET rows (${result.state})`);
      }
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/market-prices/ai-insight' && method === 'POST') {
      const b = await readBody(req);
      const result = await generateAiMarketInsight({
        priceId: b.price_id,
        cropQuery: String(b.crop_query || ''),
        lang: ['en', 'hi', 'mr'].includes(b.lang) ? b.lang : 'en',
      });
      return sendJson(res, 200, { ok: true, ...result });
    }

    // ---------- NOTIFICATIONS ----------
    if (pathname === '/api/notifications' && method === 'GET') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const items = db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40`).all(user.id);
      return sendJson(res, 200, { notifications: items });
    }

    if (pathname === '/api/notifications/read-all' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(user.id);
      return sendJson(res, 200, { ok: true });
    }

    // ---------- REPORTS, BLOCKS & SUPPORT ----------
    if (pathname === '/api/reports' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const b = await readBody(req);
      const targetType = ['user', 'product', 'message', 'order'].includes(b.target_type) ? b.target_type : 'product';
      db.prepare(`INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?)`).run(
        user.id, targetType, Number(b.target_id || 0), String(b.reason || 'Suspicious activity'), String(b.details || '')
      );
      return sendJson(res, 201, { ok: true });
    }

    if (pathname === '/api/blocks/toggle' && method === 'POST') {
      const user = getRequestUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please sign in.' });
      const b = await readBody(req);
      const blockedId = Number(b.blocked_id);
      if (!blockedId || blockedId === user.id) return sendJson(res, 400, { error: 'Invalid user ID.' });
      const exists = db.prepare(`SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?`).get(user.id, blockedId);
      if (exists) {
        db.prepare(`DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?`).run(user.id, blockedId);
        return sendJson(res, 200, { ok: true, blocked: false });
      }
      db.prepare(`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)`).run(user.id, blockedId);
      return sendJson(res, 200, { ok: true, blocked: true });
    }

    if (pathname === '/api/support' && method === 'POST') {
      const user = getRequestUser(req);
      const b = await readBody(req);
      if (!String(b.subject || '').trim() || !String(b.description || '').trim()) {
        return sendJson(res, 400, { error: 'Subject and description are required.' });
      }
      db.prepare(`INSERT INTO support_tickets (user_id, topic, subject, description) VALUES (?, ?, ?, ?)`).run(
        user?.id || null, String(b.topic || 'General'), String(b.subject).trim(), String(b.description).trim()
      );
      return sendJson(res, 201, { ok: true });
    }

    // ---------- ADMIN PANEL (ACCESS CONTROLLED + AUDIT TRAIL) ----------
    if (pathname.startsWith('/api/admin/')) {
      const admin = getRequestUser(req);
      if (!admin || admin.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const stats = {
          users: db.prepare(`SELECT COUNT(*) AS c FROM users WHERE is_deleted = 0`).get().c,
          farmers: db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'farmer' AND is_deleted = 0`).get().c,
          buyers: db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'buyer' AND is_deleted = 0`).get().c,
          active_listings: db.prepare(`SELECT COUNT(*) AS c FROM products WHERE status = 'active'`).get().c,
          expired_listings: db.prepare(`SELECT COUNT(*) AS c FROM products WHERE status = 'expired'`).get().c,
          total_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders`).get().c,
          disputed_orders: db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE status = 'disputed'`).get().c,
          open_reports: db.prepare(`SELECT COUNT(*) AS c FROM reports WHERE status = 'open'`).get().c,
          open_tickets: db.prepare(`SELECT COUNT(*) AS c FROM support_tickets WHERE status = 'open'`).get().c,
          gmv_completed: db.prepare(`SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE status = 'completed'`).get().s,
        };
        const districtActivity = db.prepare(`
          SELECT district, COUNT(*) AS listings, SUM(views_count) AS views
          FROM products GROUP BY district ORDER BY listings DESC LIMIT 8
        `).all();
        const categoryDemand = db.prepare(`
          SELECT c.name_en AS category, COUNT(p.id) AS listings, COALESCE(SUM(p.views_count), 0) AS views
          FROM categories c LEFT JOIN products p ON p.category_id = c.id
          GROUP BY c.id ORDER BY views DESC
        `).all();
        const users = db.prepare(`
          SELECT id, full_name, mobile, email, role, buyer_type, state, district, taluka, verification_tier, is_suspended, rating_avg, rating_count, created_at
          FROM users WHERE is_deleted = 0 ORDER BY id DESC
        `).all();
        const products = db.prepare(`
          SELECT p.*, u.full_name AS farmer_name, c.name_en AS category_name
          FROM products p JOIN users u ON u.id = p.farmer_id JOIN categories c ON c.id = p.category_id
          ORDER BY p.id DESC
        `).all().map((r) => formatProductRow(r, admin.id));
        const orders = db.prepare(`SELECT * FROM orders ORDER BY id DESC`).all().map((o) => enrichOrder(o, admin));
        const reports = db.prepare(`
          SELECT r.*, u.full_name AS reporter_name
          FROM reports r JOIN users u ON u.id = r.reporter_id ORDER BY r.id DESC
        `).all();
        const tickets = db.prepare(`
          SELECT t.*, u.full_name AS user_name
          FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.id DESC
        `).all();
        const auditLogs = db.prepare(`
          SELECT a.*, u.full_name AS admin_name
          FROM admin_audit_logs a JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 50
        `).all();
        const payments = db.prepare(`
          SELECT p.*, o.order_code, o.total_amount, u.full_name AS payer_name
          FROM payments p JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.payer_id
          ORDER BY p.id DESC
        `).all();
        const marketPrices = db.prepare(`
          SELECT id, crop_name, market_name, district, state, unit, min_price, max_price, modal_price, source, updated_at
          FROM market_prices
          ORDER BY CASE WHEN source = 'Admin reference update' THEN 0 ELSE 1 END, id DESC
        `).all();
        return sendJson(res, 200, { stats, district_activity: districtActivity, category_demand: categoryDemand, users, products, orders, reports, tickets, payments, market_prices: marketPrices, audit_logs: auditLogs });
      }

      const userModMatch = /^\/api\/admin\/users\/(\d+)$/.exec(pathname);
      if (userModMatch && method === 'PATCH') {
        const targetId = Number(userModMatch[1]);
        const b = await readBody(req);
        const u = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId);
        if (!u) return sendJson(res, 404, { error: 'User not found.' });
        const newSuspended = b.is_suspended !== undefined ? (b.is_suspended ? 1 : 0) : u.is_suspended;
        const newTier = ['unverified', 'phone_verified', 'community_verified', 'business_verified'].includes(b.verification_tier)
          ? b.verification_tier : u.verification_tier;
        db.prepare(`UPDATE users SET is_suspended = ?, verification_tier = ?, updated_at = datetime('now') WHERE id = ?`).run(newSuspended, newTier, targetId);
        logAdminAudit(admin.id, 'update_user', 'user', targetId, `suspended=${newSuspended}, tier=${newTier}`);
        return sendJson(res, 200, { ok: true });
      }

      const prodModMatch = /^\/api\/admin\/products\/(\d+)$/.exec(pathname);
      if (prodModMatch && method === 'PATCH') {
        const targetId = Number(prodModMatch[1]);
        const b = await readBody(req);
        const p = db.prepare(`SELECT * FROM products WHERE id = ?`).get(targetId);
        if (!p) return sendJson(res, 404, { error: 'Product not found.' });
        const newStatus = ['draft', 'pending', 'active', 'sold', 'expired', 'archived'].includes(b.status) ? b.status : p.status;
        const newOrg = b.organic_verified !== undefined ? (b.organic_verified ? 1 : 0) : p.organic_verified;
        const newFeat = b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : p.is_featured;
        db.prepare(`UPDATE products SET status = ?, organic_verified = ?, is_featured = ?, last_updated_at = datetime('now') WHERE id = ?`).run(newStatus, newOrg, newFeat, targetId);
        logAdminAudit(admin.id, 'moderate_product', 'product', targetId, `status=${newStatus}, organic_verified=${newOrg}, featured=${newFeat}`);
        return sendJson(res, 200, { ok: true });
      }

      const payVerifyMatch = /^\/api\/admin\/payments\/(\d+)\/verify$/.exec(pathname);
      if (payVerifyMatch && method === 'POST') {
        const payId = Number(payVerifyMatch[1]);
        const b = await readBody(req);
        const pay = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(payId);
        if (!pay) return sendJson(res, 404, { error: 'Payment not found.' });
        const nextStatus = ['paid', 'failed', 'refunded'].includes(b.status) ? b.status : 'paid';
        withTransaction(() => {
          db.prepare(`UPDATE payments SET status = ?, verified_by_server = 1, note = ? WHERE id = ?`).run(
            nextStatus, String(b.note || `Verified by admin as ${nextStatus}`), payId
          );
          const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(pay.order_id);
          const totalVerified = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE order_id = ? AND status = 'paid'`).get(order.id).s;
          const nextOrderPayStatus = nextStatus === 'refunded' && totalVerified === 0
            ? 'refunded'
            : (totalVerified >= order.total_amount ? 'paid' : (totalVerified > 0 ? 'partial' : nextStatus));
          db.prepare(`UPDATE orders SET amount_paid = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?`).run(totalVerified, nextOrderPayStatus, order.id);
          logAdminAudit(admin.id, 'verify_payment', 'payment', payId, `Order ${order.order_code}: payment marked ${nextStatus}`);
        });
        return sendJson(res, 200, { ok: true });
      }

      const reportMatch = /^\/api\/admin\/reports\/(\d+)$/.exec(pathname);
      if (reportMatch && method === 'PATCH') {
        const repId = Number(reportMatch[1]);
        const b = await readBody(req);
        const nextStatus = ['open', 'reviewing', 'resolved', 'dismissed'].includes(b.status) ? b.status : 'resolved';
        db.prepare(`UPDATE reports SET status = ?, resolution_note = ? WHERE id = ?`).run(nextStatus, String(b.resolution_note || ''), repId);
        logAdminAudit(admin.id, 'resolve_report', 'report', repId, `status=${nextStatus} ${b.resolution_note || ''}`);
        return sendJson(res, 200, { ok: true });
      }

      const ticketMatch = /^\/api\/admin\/tickets\/(\d+)$/.exec(pathname);
      if (ticketMatch && method === 'PATCH') {
        const ticketId = Number(ticketMatch[1]);
        const b = await readBody(req);
        db.prepare(`UPDATE support_tickets SET status = ?, admin_reply = ? WHERE id = ?`).run(
          ['open', 'in_progress', 'resolved'].includes(b.status) ? b.status : 'resolved',
          String(b.admin_reply || ''),
          ticketId
        );
        logAdminAudit(admin.id, 'reply_ticket', 'support_ticket', ticketId, String(b.admin_reply || 'Resolved'));
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/market-prices' && method === 'POST') {
        const b = await readBody(req);
        const cat = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(Number(b.category_id));
        const modal = Number(b.modal_price || 0);
        if (!b.crop_name || !b.market_name || modal <= 0) return sendJson(res, 400, { error: 'Crop, market and modal price required.' });
        const trend = [Math.round(modal * 0.96), Math.round(modal * 0.98), Math.round(modal * 0.97), Math.round(modal * 0.99), Math.round(modal * 1.01), modal, modal];
        const r = db.prepare(`
          INSERT INTO market_prices (category_id, crop_name, market_name, district, state, unit, min_price, max_price, modal_price, trend_json, source)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          cat?.id || null, String(b.crop_name).trim(), String(b.market_name).trim(),
          String(b.district || 'Nashik'), String(b.state || 'Maharashtra'), String(b.unit || 'quintal'),
          Number(b.min_price || modal * 0.9), Number(b.max_price || modal * 1.1), modal,
          JSON.stringify(trend), String(b.source || 'Admin reference update')
        );
        logAdminAudit(admin.id, 'add_market_price', 'market_price', Number(r.lastInsertRowid), `${b.crop_name} @ ${b.market_name}`);
        return sendJson(res, 201, { ok: true, id: Number(r.lastInsertRowid) });
      }

      const marketDelMatch = /^\/api\/admin\/market-prices\/(\d+)$/.exec(pathname);
      if (marketDelMatch && method === 'DELETE') {
        const priceId = Number(marketDelMatch[1]);
        const row = db.prepare(`SELECT id, crop_name, market_name, district, source FROM market_prices WHERE id = ?`).get(priceId);
        if (!row) return sendJson(res, 404, { error: 'Mandi reference entry not found.' });
        db.prepare(`DELETE FROM market_prices WHERE id = ?`).run(priceId);
        logAdminAudit(admin.id, 'delete_market_price', 'market_price', priceId, `Deleted ${row.crop_name} @ ${row.market_name} (${row.district}) [${row.source}]`);
        return sendJson(res, 200, { ok: true, deleted_id: priceId });
      }
    }

    return sendJson(res, 404, { error: `API route not found: ${method} ${pathname}` });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('API Error:', err);
    return sendJson(res, status, { error: err.message || 'Internal server error' });
  }
}
