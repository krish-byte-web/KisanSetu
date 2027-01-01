import './env.mjs';
import { db, withTransaction } from './db.mjs';

const DEFAULT_RESOURCE = '9ef84268-d588-465a-a308-a864a43d0070';

function mapCategoryForCommodity(name) {
  const s = String(name || '').toLowerCase();
  const find = (slug) => db.prepare(`SELECT id FROM categories WHERE slug = ?`).get(slug)?.id || null;
  if (/onion|tomato|potato|brinjal|cabbage|cauliflower|chilli|bhindi|garlic|carrot|peas/.test(s)) return find('vegetables');
  if (/mango|orange|banana|apple|grape|pomegranate|papaya|guava|lemon/.test(s)) return find('fruits');
  if (/wheat|rice|paddy|maize|jowar|bajra|barley/.test(s)) return find('grains');
  if (/tur|arhar|moong|urad|gram|chana|lentil|masoor/.test(s)) return find('pulses');
  if (/turmeric|ginger|coriander|cumin|jeera|cardamom|pepper/.test(s)) return find('spices');
  if (/soybean|soya|groundnut|mustard|sesame|sunflower|cotton/.test(s)) return find('oilseeds');
  if (/jaggery|gur|sugar/.test(s)) return find('sweeteners');
  if (/rose|marigold|jasmine/.test(s)) return find('flowers');
  return find('vegetables');
}

/**
 * Fetch live AGMARKNET daily mandi prices from data.gov.in Open Government Data API
 * and upsert them into SQLite while building real day-over-day trend arrays.
 */
export async function syncGovtMandiPrices({ state = 'Maharashtra', commodity = '', limit = 50 } = {}) {
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('DATA_GOV_API_KEY is not configured in .env. Register free at https://data.gov.in/ and add your key.'),
      { status: 503 }
    );
  }
  const resourceId = process.env.DATA_GOV_MANDI_RESOURCE_ID || DEFAULT_RESOURCE;
  const url = new URL(`https://api.data.gov.in/resource/${resourceId}`);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(Math.min(200, Math.max(10, Number(limit || 50)))));
  if (state) url.searchParams.set('filters[state]', state);
  if (commodity) url.searchParams.set('filters[commodity]', commodity);

  const resp = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) {
    throw new Error(`data.gov.in API returned HTTP ${resp.status}. Check API key or try again.`);
  }
  const payload = await resp.json();
  const records = Array.isArray(payload.records) ? payload.records : [];
  if (records.length === 0) {
    return { synced: 0, state, commodity, message: 'No matching daily records returned by AGMARKNET right now.' };
  }

  let synced = 0;
  withTransaction(() => {
    for (const r of records) {
      const cropName = String(r.commodity || '').trim();
      const marketName = String(r.market || '').trim();
      const district = String(r.district || '').trim();
      const recState = String(r.state || state || 'Maharashtra').trim();
      const minP = Number(r.min_price || 0);
      const maxP = Number(r.max_price || 0);
      const modalP = Number(r.modal_price || 0);
      const arrivalDate = String(r.arrival_date || new Date().toISOString().slice(0, 10));
      if (!cropName || !marketName || modalP <= 0) continue;

      const sourceLabel = `AGMARKNET / data.gov.in (${arrivalDate})`;
      const existing = db.prepare(`
        SELECT id, trend_json FROM market_prices
        WHERE lower(crop_name) = lower(?) AND lower(market_name) = lower(?) AND lower(district) = lower(?)
        LIMIT 1
      `).get(cropName, marketName, district);

      if (existing) {
        let trend = [];
        try { trend = JSON.parse(existing.trend_json || '[]'); } catch { trend = []; }
        if (!trend.length || trend[trend.length - 1] !== modalP) {
          trend.push(modalP);
          if (trend.length > 30) trend = trend.slice(-30);
        }
        db.prepare(`
          UPDATE market_prices
          SET min_price = ?, max_price = ?, modal_price = ?, trend_json = ?, source = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(minP || modalP, maxP || modalP, modalP, JSON.stringify(trend), sourceLabel, existing.id);
      } else {
        db.prepare(`
          INSERT INTO market_prices (category_id, crop_name, market_name, district, state, unit, min_price, max_price, modal_price, trend_json, source)
          VALUES (?, ?, ?, ?, ?, 'quintal', ?, ?, ?, ?, ?)
        `).run(
          mapCategoryForCommodity(cropName),
          cropName, marketName, district, recState,
          minP || modalP, maxP || modalP, modalP,
          JSON.stringify([modalP]), sourceLabel
        );
      }
      synced += 1;
    }
  });

  return { synced, state, commodity, fetched: records.length, source: 'AGMARKNET (data.gov.in)' };
}

/**
 * Compute real statistical market analysis directly from SQLite records
 * (mandi trends + KisanSetu completed orders + active listings).
 */
export function computeMarketAnalysis(row) {
  let trend = [];
  try { trend = JSON.parse(row.trend_json || '[]').map(Number).filter((n) => Number.isFinite(n) && n > 0); } catch { trend = []; }
  const first = trend[0] ?? row.modal_price;
  const last = trend[trend.length - 1] ?? row.modal_price;
  const pctChange = first > 0 ? Number((((last - first) / first) * 100).toFixed(1)) : 0;
  const avg = trend.length ? Math.round(trend.reduce((a, b) => a + b, 0) / trend.length) : row.modal_price;
  const spread = Math.max(0, Number(row.max_price) - Number(row.min_price));
  const volatilityPct = row.modal_price > 0 ? Number(((spread / row.modal_price) * 100).toFixed(1)) : 0;

  let signal = 'stable';
  if (volatilityPct >= 40) signal = 'volatile';
  else if (pctChange >= 2.5) signal = 'rising';
  else if (pctChange <= -2.5) signal = 'falling';

  // Compare with real completed platform orders (farm-gate) & active farmer listings
  const cropWord = String(row.crop_name).split(/[\s(]/)[0].toLowerCase();
  const completedRows = db.prepare(`
    SELECT snapshot_price_per_unit, snapshot_unit, quantity
    FROM orders
    WHERE status = 'completed' AND lower(snapshot_title) LIKE ?
  `).all(`%${cropWord}%`);
  const activeRows = db.prepare(`
    SELECT expected_price, unit, district
    FROM products
    WHERE status = 'active' AND lower(title) LIKE ?
  `).all(`%${cropWord}%`);

  const toQuintalPrice = (price, unit) => {
    const p = Number(price || 0);
    if (unit === 'kg') return p * 100;
    if (unit === 'ton') return p / 10;
    if (unit === 'quintal') return p;
    return null;
  };

  const orderPrices = completedRows.map((o) => toQuintalPrice(o.snapshot_price_per_unit, o.snapshot_unit)).filter(Boolean);
  const listingPrices = activeRows.map((l) => toQuintalPrice(l.expected_price, l.unit)).filter(Boolean);

  const platformOrderAvg = orderPrices.length ? Math.round(orderPrices.reduce((a, b) => a + b, 0) / orderPrices.length) : null;
  const activeListingAvg = listingPrices.length ? Math.round(listingPrices.reduce((a, b) => a + b, 0) / listingPrices.length) : null;
  const listingVsMandiPct = activeListingAvg && row.modal_price > 0
    ? Number((((activeListingAvg - row.modal_price) / row.modal_price) * 100).toFixed(1))
    : null;

  const isLiveGovt = String(row.source || '').toLowerCase().includes('agmarknet');
  const ageHours = Math.max(0, Math.round((Date.now() - new Date(row.updated_at).getTime()) / 3600000));

  return {
    ...row,
    trend,
    is_live_govt: isLiveGovt,
    age_hours: Number.isFinite(ageHours) ? ageHours : 0,
    is_stale: ageHours > 48,
    analysis: {
      pct_change: pctChange,
      moving_avg: avg,
      spread_inr: spread,
      volatility_pct: volatilityPct,
      signal,
      platform_order_avg: platformOrderAvg,
      platform_order_count: orderPrices.length,
      active_listing_avg: activeListingAvg,
      active_listing_count: listingPrices.length,
      listing_vs_mandi_pct: listingVsMandiPct,
    },
  };
}

/**
 * Generate grounded market analysis insight using real Gemini AI (when GEMINI_API_KEY is configured),
 * or transparent deterministic statistical summary (when no API key is configured).
 */
export async function generateAiMarketInsight({ priceId, cropQuery = '', lang = 'en' }) {
  let row = priceId
    ? db.prepare(`SELECT * FROM market_prices WHERE id = ?`).get(Number(priceId))
    : null;
  if (!row && cropQuery) {
    row = db.prepare(`SELECT * FROM market_prices WHERE lower(crop_name) LIKE ? OR lower(market_name) LIKE ? LIMIT 1`)
      .get(`%${cropQuery.toLowerCase()}%`, `%${cropQuery.toLowerCase()}%`);
  }
  if (!row) {
    row = db.prepare(`SELECT * FROM market_prices ORDER BY id LIMIT 1`).get();
  }
  if (!row) {
    throw Object.assign(new Error('No market price records available yet.'), { status: 404 });
  }

  const enriched = computeMarketAnalysis(row);
  const a = enriched.analysis;
  const langName = lang === 'hi' ? 'Hindi (Devanagari)' : lang === 'mr' ? 'Marathi (Devanagari)' : 'English';

  const geminiKey = process.env.GEMINI_API_KEY;
  let fallbackReason = '';
  if (geminiKey) {
    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
    const candidateModels = [...new Set([primaryModel, 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'])];
    const prompt = [
      `You are an Indian agricultural market analyst assisting farmers and bulk buyers on KisanSetu.`,
      `Write a concise, practical 3-bullet analysis in ${langName}.`,
      `Use ONLY the numbers provided below. Never guarantee future prices or invent facts.`,
      `Crop: ${enriched.crop_name}`,
      `Market: ${enriched.market_name}, ${enriched.district}, ${enriched.state}`,
      `Source: ${enriched.source} (${enriched.is_live_govt ? 'Live Govt AGMARKNET data' : 'Demo reference data'})`,
      `Prices (per ${enriched.unit}): Min ₹${enriched.min_price}, Modal ₹${enriched.modal_price}, Max ₹${enriched.max_price}`,
      `Trend points: ${JSON.stringify(enriched.trend)}`,
      `Period % Change: ${a.pct_change}%, Moving Average: ₹${a.moving_avg}, Volatility Spread: ${a.volatility_pct}%, Signal: ${a.signal}`,
      a.platform_order_avg ? `KisanSetu Completed Farm-Gate Avg: ₹${a.platform_order_avg} (${a.platform_order_count} orders)` : `KisanSetu Completed Farm-Gate Avg: No completed orders yet`,
      a.active_listing_avg ? `KisanSetu Active Listing Avg: ₹${a.active_listing_avg} (${a.listing_vs_mandi_pct}% vs mandi modal)` : `KisanSetu Active Listing Avg: None`,
      `Include: (1) Current price trend summary, (2) Pricing tip for farmers/buyers, (3) Risk/freshness note.`,
      `Return ONLY the 3 concise bullet points starting with "• " (no "Draft:" prefix, no intro).`,
    ].join('\n');

    for (const model of candidateModels) {
      try {
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
          }),
        });
        const data = await resp.json().catch(() => ({}));
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (resp.ok && text) {
          return {
            engine: 'gemini_ai',
            model,
            crop: enriched,
            insight: text.trim(),
            grounded_source: enriched.source,
          };
        }
        fallbackReason = data?.error?.message || `HTTP ${resp.status}`;
        if (resp.status !== 404) {
          console.warn(`Gemini model ${model} failed (${resp.status}):`, fallbackReason);
          break;
        }
      } catch (err) {
        fallbackReason = err?.cause?.code === 'ENOTFOUND'
          ? 'Temporary DNS/internet issue reaching Gemini API'
          : (err?.message || 'Gemini request timed out');
        console.warn(`Gemini network error (${model}):`, fallbackReason);
        break;
      }
    }
  }

  // Honest deterministic statistical fallback (NO fake AI claim!)
  const dirWord = a.signal === 'rising'
    ? (lang === 'hi' ? 'तेज़ी (बढ़ रहा है)' : lang === 'mr' ? 'वाढता कल' : 'Rising')
    : a.signal === 'falling'
    ? (lang === 'hi' ? 'गिरावट' : lang === 'mr' ? 'घटता कल' : 'Falling')
    : a.signal === 'volatile'
    ? (lang === 'hi' ? 'उतार-चढ़ाव भरा' : lang === 'mr' ? 'अस्थिर / चढ-उतार' : 'High Volatility')
    : (lang === 'hi' ? 'स्थिर' : lang === 'mr' ? 'स्थिर' : 'Stable');

  const lines = lang === 'hi'
    ? [
        `• ट्रेंड (${enriched.crop_name}, ${enriched.market_name}): ${dirWord} — बदलाव ${a.pct_change > 0 ? '+' : ''}${a.pct_change}%, औसत ₹${a.moving_avg}/${enriched.unit}।`,
        a.active_listing_avg
          ? `• तुलना: ऐप पर सक्रिय औसत दाम ₹${a.active_listing_avg}/${enriched.unit} है (मंडी मोडल ₹${enriched.modal_price} से ${Number(a.listing_vs_mandi_pct) > 0 ? '+' : ''}${a.listing_vs_mandi_pct}%)।`
          : `• भाव सीमा: न्यूनतम ₹${enriched.min_price} से अधिकतम ₹${enriched.max_price} (स्प्रेड/वोलैटिलिटी ${a.volatility_pct}%)।`,
        `• सुझाव: ${a.signal === 'rising' ? 'ग्रेड-A स्टॉक के लिए बेहतर दाम पर मोलभाव करें।' : a.signal === 'volatile' ? 'क्वालिटी और वज़न के हिसाब से लॉट अलग-अलग रखें।' : 'स्थानीय मंडी भाव से तुलना करके ही सौदा पक्का करें।'}`,
      ]
    : lang === 'mr'
    ? [
        `• कल (${enriched.crop_name}, ${enriched.market_name}): ${dirWord} — बदल ${a.pct_change > 0 ? '+' : ''}${a.pct_change}%, सरासरी ₹${a.moving_avg}/${enriched.unit}.`,
        a.active_listing_avg
          ? `• तुलना: अॅपवरील सक्रिय सरासरी भाव ₹${a.active_listing_avg}/${enriched.unit} आहे (मंडी मोडल ₹${enriched.modal_price} पेक्षा ${Number(a.listing_vs_mandi_pct) > 0 ? '+' : ''}${a.listing_vs_mandi_pct}%).`
          : `• भाव श्रेणी: किमान ₹${enriched.min_price} ते कमाल ₹${enriched.max_price} (चढ-उतार ${a.volatility_pct}%).`,
        `• सल्ला: ${a.signal === 'rising' ? 'ग्रेड-A मालासाठी चांगल्या भावाची चर्चा करा.' : a.signal === 'volatile' ? 'प्रतवारीनुसार लॉट वेगळे ठेवून विक्री करा.' : 'सौदा करण्यापूर्वी स्थानिक मंडी भावाची खात्री करा.'}`,
      ]
    : [
        `• Trend (${enriched.crop_name}, ${enriched.market_name}): ${dirWord} — ${a.pct_change > 0 ? '+' : ''}${a.pct_change}% change, moving average ₹${a.moving_avg}/${enriched.unit}.`,
        a.active_listing_avg
          ? `• Comparison: Active KisanSetu listings average ₹${a.active_listing_avg}/${enriched.unit} (${Number(a.listing_vs_mandi_pct) > 0 ? '+' : ''}${a.listing_vs_mandi_pct}% vs mandi modal ₹${enriched.modal_price}).`
          : `• Spread: Min ₹${enriched.min_price} to Max ₹${enriched.max_price} (${a.volatility_pct}% volatility spread).`,
        `• Tip: ${a.signal === 'rising' ? 'Good momentum for well-graded lots; negotiate near upper modal band.' : a.signal === 'volatile' ? 'Wide quality gap — sort Grade A/B clearly before pricing.' : 'Steady market; compare transport cost for nearby districts.'}`,
      ];

  return {
    engine: 'statistical_local',
    model: 'formula-based',
    crop: enriched,
    insight: lines.join('\n'),
    grounded_source: enriched.source,
    fallback_reason: fallbackReason || undefined,
  };
}
