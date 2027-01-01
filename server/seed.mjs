import { db } from './db.mjs';
import { hashSecret } from './auth.mjs';
import { baseUnitFor, normalizePricePerBase, toBaseQty } from './config.mjs';

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function dateOnlyFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function seedIfEmpty() {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (existing && existing.cnt > 0) return false;

  // 1. Standardized LGD-style Locations (Maharashtra + Neighboring States)
  const locations = [
    ['MH-NSK-NIP-01', 'Maharashtra', 'Nashik', 'Niphad', 'Lasalgaon', 20.1456, 74.2286],
    ['MH-NSK-DIN-02', 'Maharashtra', 'Nashik', 'Dindori', 'Ozar', 20.2000, 73.9200],
    ['MH-NSK-SIN-03', 'Maharashtra', 'Nashik', 'Sinnar', 'Panchavati', 19.8500, 74.0000],
    ['MH-PUN-JUN-01', 'Maharashtra', 'Pune', 'Junnar', 'Narayangaon', 19.1200, 73.9700],
    ['MH-PUN-BAR-02', 'Maharashtra', 'Pune', 'Baramati', 'Malegaon Bk', 18.1500, 74.5700],
    ['MH-PUN-SHI-03', 'Maharashtra', 'Pune', 'Shirur', 'Shikrapur', 18.6900, 74.1300],
    ['MH-NGP-KAT-01', 'Maharashtra', 'Nagpur', 'Katol', 'Kondhali', 21.2700, 78.5800],
    ['MH-NGP-SAV-02', 'Maharashtra', 'Nagpur', 'Savner', 'Kalmeshwar', 21.3800, 78.9100],
    ['MH-SNG-MIR-01', 'Maharashtra', 'Sangli', 'Miraj', 'Tasgaon', 16.8300, 74.6400],
    ['MH-KLP-KAR-01', 'Maharashtra', 'Kolhapur', 'Karveer', 'Gokul Shirgaon', 16.7000, 74.2400],
    ['MH-JAL-RAV-01', 'Maharashtra', 'Jalgaon', 'Raver', 'Savda', 21.2500, 76.0300],
    ['MH-SOL-SAN-01', 'Maharashtra', 'Solapur', 'Sangola', 'Jath Road', 17.4300, 75.1900],
    ['MH-RTN-DEV-01', 'Maharashtra', 'Ratnagiri', 'Devgad', 'Vijaydurg', 16.3700, 73.3800],
    ['MH-SAT-KAR-01', 'Maharashtra', 'Satara', 'Karad', 'Umbraj', 17.2800, 74.1800],
    ['MH-WRD-HIN-01', 'Maharashtra', 'Wardha', 'Hinganghat', 'Samudrapur', 20.5500, 78.8400],
    ['GJ-SUR-BAR-01', 'Gujarat', 'Surat', 'Bardoli', 'Kadod', 21.1200, 73.1100],
    ['MP-IND-SAN-01', 'Madhya Pradesh', 'Indore', 'Sanwer', 'Dewas Naka', 22.9700, 75.8300],
    ['KA-BEL-ATH-01', 'Karnataka', 'Belagavi', 'Athani', 'Kagwad', 16.7300, 75.0600],
  ];
  const insertLoc = db.prepare(`
    INSERT INTO locations (lgd_code, state, district, taluka, village, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const locIds = {};
  for (const loc of locations) {
    const res = insertLoc.run(...loc);
    locIds[loc[0]] = Number(res.lastInsertRowid);
  }

  // 2. Multilingual Categories with Synonyms & Category-Aware Expiry
  const categories = [
    ['vegetables', 'Vegetables', 'सब्जियां', 'भाज्या', 'kg', 7, 'vegetable sabji bhaji onion kanda pyaj tomato tamatar potato batata chili mirchi', '/images/onion-red.jpg', 1],
    ['fruits', 'Fruits', 'फल', 'फळे', 'kg', 10, 'fruit phal mango amba orange santra banana kela pomegranate dalimb grape draksh angoor', '/images/mango-alphonso.jpg', 2],
    ['grains', 'Grains', 'अनाज', 'धान्य', 'kg', 60, 'grain anaj dhanya wheat gehu gahu rice chawal tandul bajra jowar maize makka', '/images/soybean-wheat.jpg', 3],
    ['pulses', 'Pulses', 'दालें', 'कडधान्ये', 'kg', 60, 'pulse dal tur toor moong urad chana harbhara chickpea lentil', '/images/soybean-wheat.jpg', 4],
    ['spices', 'Spices', 'मसाले', 'मसाले', 'kg', 45, 'spice masala turmeric haldi halad ginger adrak garlic lahsun mirch', '/images/turmeric-sangli.jpg', 5],
    ['oilseeds', 'Oilseeds', 'तिलहन', 'तेलबिया', 'kg', 60, 'oilseed soybean soyabean groundnut shengdana peanut mustard mohri sunflower', '/images/soybean-wheat.jpg', 6],
    ['sweeteners', 'Jaggery & Processed', 'गुड़ और उत्पाद', 'गूळ आणि उत्पादने', 'kg', 45, 'jaggery gul gud sugarcane oos organic honey', '/images/jaggery-kolhapur.jpg', 7],
    ['flowers', 'Flowers', 'फूल', 'फुले', 'kg', 3, 'flower phool rose gulab marigold zendu jasmine mogra', '/images/orange-nagpur.jpg', 8],
  ];
  const insertCat = db.prepare(`
    INSERT INTO categories (slug, name_en, name_hi, name_mr, base_unit, default_expiry_days, synonyms, image_url, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const catIds = {};
  for (const cat of categories) {
    const res = insertCat.run(...cat);
    catIds[cat[0]] = Number(res.lastInsertRowid);
  }

  // 3. Users (4 Farmers, 4 Buyers covering Company/Wholesaler/Retailer/Individual, 1 Admin)
  const insertUser = db.prepare(`
    INSERT INTO users (full_name, mobile, email, password_hash, role, buyer_type, preferred_language, location_id, state, district, taluka, village, avatar_url, verification_tier, is_verified, rating_avg, rating_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const pass = hashSecret('demo1234');

  const rameshId = Number(insertUser.run(
    'Ramesh Patil', '9822011101', 'ramesh.patil@kisansetu.demo', pass, 'farmer', null, 'mr',
    locIds['MH-NSK-NIP-01'], 'Maharashtra', 'Nashik', 'Niphad', 'Lasalgaon',
    '/images/farmer-story.jpg', 'community_verified', 1, 4.8, 12
  ).lastInsertRowid);

  const sunitaId = Number(insertUser.run(
    'Sunita Deshmukh', '9822011102', 'sunita.d@kisansetu.demo', pass, 'farmer', null, 'mr',
    locIds['MH-PUN-JUN-01'], 'Maharashtra', 'Pune', 'Junnar', 'Narayangaon',
    '', 'business_verified', 1, 4.9, 9
  ).lastInsertRowid);

  const vijayId = Number(insertUser.run(
    'Vijay Kale', '9822011103', 'vijay.kale@kisansetu.demo', pass, 'farmer', null, 'hi',
    locIds['MH-NGP-KAT-01'], 'Maharashtra', 'Nagpur', 'Katol', 'Kondhali',
    '', 'community_verified', 1, 4.7, 7
  ).lastInsertRowid);

  const maheshId = Number(insertUser.run(
    'Mahesh Sawant', '9822011104', 'mahesh.s@kisansetu.demo', pass, 'farmer', null, 'mr',
    locIds['MH-SNG-MIR-01'], 'Maharashtra', 'Sangli', 'Miraj', 'Tasgaon',
    '', 'phone_verified', 1, 4.6, 5
  ).lastInsertRowid);

  const freshMartId = Number(insertUser.run(
    'Sahyadri Fresh Foods Pvt Ltd', '9823022201', 'procurement@sahyadrifresh.demo', pass, 'buyer', 'company', 'en',
    locIds['MH-PUN-SHI-03'], 'Maharashtra', 'Pune', 'Shirur', 'Shikrapur',
    '', 'business_verified', 1, 4.8, 15
  ).lastInsertRowid);

  const rajeshWholesalerId = Number(insertUser.run(
    'Rajesh Trading Co.', '9823022202', 'rajesh.trade@kisansetu.demo', pass, 'buyer', 'wholesaler', 'hi',
    locIds['MH-NSK-SIN-03'], 'Maharashtra', 'Nashik', 'Sinnar', 'Panchavati',
    '', 'community_verified', 1, 4.7, 8
  ).lastInsertRowid);

  const anitaRetailerId = Number(insertUser.run(
    'Anita Kirana & Mart', '9823022203', '', pass, 'buyer', 'retailer', 'mr',
    locIds['MH-KLP-KAR-01'], 'Maharashtra', 'Kolhapur', 'Karveer', 'Gokul Shirgaon',
    '', 'phone_verified', 1, 4.5, 4
  ).lastInsertRowid);

  const priyaConsumerId = Number(insertUser.run(
    'Priya Kulkarni', '9823022204', 'priya.k@kisansetu.demo', pass, 'buyer', 'individual', 'en',
    locIds['MH-PUN-BAR-02'], 'Maharashtra', 'Pune', 'Baramati', 'Malegaon Bk',
    '', 'phone_verified', 1, 5.0, 2
  ).lastInsertRowid);

  const adminId = Number(insertUser.run(
    'KisanSetu Admin', '9999900000', 'admin@kisansetu.demo', hashSecret('admin123'), 'admin', null, 'en',
    locIds['MH-PUN-SHI-03'], 'Maharashtra', 'Pune', 'Shirur', 'Shikrapur',
    '', 'business_verified', 1, 0, 0
  ).lastInsertRowid);

  // Profiles
  const insertFarmerProfile = db.prepare(`
    INSERT INTO farmer_profiles (user_id, farming_type, experience_years, main_crops, farm_size_acres, bio)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertFarmerProfile.run(rameshId, 'Drip Irrigated & Conventional', 16, 'Red Onion, Thompson Grapes', 12.5, 'Third-generation Nashik onion and grape grower focused on graded harvests and clean curing.');
  insertFarmerProfile.run(sunitaId, 'Organic Certified (NPOP)', 11, 'Polyhouse Tomatoes, Pomegranate, Soybean', 8.0, 'Women-led organic collective delivering residue-free vegetables and fruits to Pune & Mumbai buyers.');
  insertFarmerProfile.run(vijayId, 'Orchard & Mixed', 14, 'Nagpur Mandarin, Jalgaon Banana, Wheat', 18.0, 'Vidarbha orchard grower supplying direct bulk crates to wholesalers and juice processors.');
  insertFarmerProfile.run(maheshId, 'Traditional Artisanal', 19, 'Sangli Turmeric, Kolhapur Jaggery, Alphonso Mango', 9.5, 'Direct farm-gate supplier specializing in high-curcumin turmeric, chemical-free jaggery, and Konkan mangoes.');

  const insertBuyerProfile = db.prepare(`
    INSERT INTO buyer_profiles (user_id, business_name, business_type, gst_status, address, contact_person, product_interests, bio)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBuyerProfile.run(freshMartId, 'Sahyadri Fresh Foods Pvt Ltd', 'Food Processing & Retail Chain', 'verified', 'Plot 14, MIDC Shikrapur, Pune', 'Siddharth Joshi', 'Red Onion, Tomato, Turmeric, Alphonso Mango', 'Bulk processor sourcing 50+ tons monthly directly from Maharashtra FPOs and progressive farmers.');
  insertBuyerProfile.run(rajeshWholesalerId, 'Rajesh Trading Co.', 'APMC Wholesale Trader', 'verified', 'Shop 22, Market Yard, Nashik', 'Rajesh Agarwal', 'Onion, Banana, Orange, Soybean', 'Fast-settlement wholesaler supplying North India and Gujarat retail chains.');
  insertBuyerProfile.run(anitaRetailerId, 'Anita Kirana & Mart', 'Neighborhood Grocery Store', 'not_provided', 'Main Road, Gokul Shirgaon, Kolhapur', 'Anita Chavan', 'Jaggery, Turmeric, Tomatoes, Onions', 'Weekly fresh restocking directly from nearby taluka farms.');
  insertBuyerProfile.run(priyaConsumerId, 'Personal Household', 'Individual Buyer', 'not_provided', 'Baramati, Pune', 'Priya Kulkarni', 'Organic Mangoes, Jaggery, Fresh Vegetables', 'Buying chemical-free seasonal produce directly from trusted local growers.');

  // 4. Farms (multi-farm support)
  const insertFarm = db.prepare(`
    INSERT INTO farms (farmer_id, farm_name, state, district, taluka, village, area_acres, soil_type, irrigation_type, farming_method, season)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const farm1 = Number(insertFarm.run(rameshId, 'Godavari Valley Farm', 'Maharashtra', 'Nashik', 'Niphad', 'Lasalgaon', 7.5, 'Black Cotton', 'Drip', 'Conventional', 'Rabi').lastInsertRowid);
  const farm2 = Number(insertFarm.run(rameshId, 'Dindori Vineyard Plot', 'Maharashtra', 'Nashik', 'Dindori', 'Ozar', 5.0, 'Red Loamy', 'Drip', 'Low-Residue', 'Rabi').lastInsertRowid);
  const farm3 = Number(insertFarm.run(sunitaId, 'Sahyadri Organic Polyhouse', 'Maharashtra', 'Pune', 'Junnar', 'Narayangaon', 8.0, 'Alluvial Loam', 'Drip & Fogger', 'Organic', 'Kharif/Rabi').lastInsertRowid);
  const farm4 = Number(insertFarm.run(vijayId, 'Katol Citrus Orchard', 'Maharashtra', 'Nagpur', 'Katol', 'Kondhali', 12.0, 'Medium Black', 'Drip', 'Conventional', 'Ambia Bahar').lastInsertRowid);
  const farm5 = Number(insertFarm.run(maheshId, 'Krishna River Spice Farm', 'Maharashtra', 'Sangli', 'Miraj', 'Tasgaon', 9.5, 'Rich Black', 'Flood + Drip', 'Natural/Organic', 'Annual').lastInsertRowid);

  // 5. Private Crop Records (explicitly separate from public sale listings!)
  const insertCrop = db.prepare(`
    INSERT INTO crops (farmer_id, farm_id, category_id, crop_name, variety, planting_date, expected_harvest_date, estimated_qty, unit, current_stage, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const cropOnion = Number(insertCrop.run(rameshId, farm1, catIds.vegetables, 'Red Onion', 'Bhima Kiran (Rabi)', dateOnlyFromNow(-110), dateOnlyFromNow(-4), 120, 'quintal', 'harvest_ready', 'Well cured under shade net, moisture below 14%.').lastInsertRowid);
  const cropGrapes = Number(insertCrop.run(rameshId, farm2, catIds.fruits, 'Green Grapes', 'Thompson Seedless', dateOnlyFromNow(-85), dateOnlyFromNow(18), 45, 'quintal', 'fruit_development', 'Sugar Brix level currently at 15.2°, export thinning complete.').lastInsertRowid);
  const cropTomato = Number(insertCrop.run(sunitaId, farm3, catIds.vegetables, 'Polyhouse Tomato', 'Abhinav Hybrid', dateOnlyFromNow(-68), dateOnlyFromNow(-2), 38, 'quintal', 'harvest_ready', 'Zero synthetic pesticide spray; sticky traps used.').lastInsertRowid);
  const cropOrange = Number(insertCrop.run(vijayId, farm4, catIds.fruits, 'Nagpur Mandarin', 'Ambia GI Variety', dateOnlyFromNow(-180), dateOnlyFromNow(-3), 85, 'quintal', 'harvest_ready', 'Sweet juicy sizing 65-75mm graded for direct crates.').lastInsertRowid);
  const cropMango = Number(insertCrop.run(maheshId, farm5, catIds.fruits, 'Alphonso Mango', 'Devgad Hapus', dateOnlyFromNow(-95), dateOnlyFromNow(22), 240, 'dozen', 'flowering', 'Strong blossom retention; early pre-booking open for bulk buyers.').lastInsertRowid);

  // 6. Public Product Listings (harvest_ready + future_harvest + 1 expired sample!)
  const insertProduct = db.prepare(`
    INSERT INTO products (
      farmer_id, farm_id, crop_id, category_id, title, variety, description, search_keywords,
      listing_type, unit, base_unit, estimated_qty, available_qty, reserved_qty, sold_qty, min_order_qty,
      expected_price, price_per_base_unit, negotiable, quality_grade, packaging,
      organic_claim, organic_verified, freshness_note, harvest_status,
      state, district, taluka, village, pickup_location, available_from, expected_harvest_date,
      expires_at, status, views_count, is_featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertImg = db.prepare(`INSERT INTO product_images (product_id, url, caption, sort_order) VALUES (?, ?, ?, ?)`);

  function addListing(p, images) {
    const baseU = baseUnitFor(p.unit);
    const res = insertProduct.run(
      p.farmer_id, p.farm_id || null, p.crop_id || null, p.category_id,
      p.title, p.variety, p.description, p.keywords,
      p.listing_type || 'harvest_ready', p.unit, baseU,
      p.estimated_qty ?? p.available_qty, p.available_qty, p.reserved_qty || 0, p.sold_qty || 0, p.min_order_qty || 1,
      p.expected_price, normalizePricePerBase(p.expected_price, p.unit), p.negotiable ?? 1,
      p.quality_grade || 'Grade A', p.packaging || 'Jute sack (50 kg)',
      p.organic_claim ? 1 : 0, p.organic_verified ? 1 : 0, p.freshness_note || 'Fresh harvest', p.harvest_status || 'Harvested & Ready',
      p.state || 'Maharashtra', p.district, p.taluka, p.village, p.pickup_location || `${p.village}, ${p.taluka}`,
      p.available_from || dateOnlyFromNow(0), p.expected_harvest_date || dateOnlyFromNow(0),
      p.expires_at, p.status || 'active', p.views_count || 42, p.is_featured ? 1 : 0
    );
    const id = Number(res.lastInsertRowid);
    images.forEach((url, idx) => insertImg.run(id, url, p.title, idx));
    return id;
  }

  const pOnion = addListing({
    farmer_id: rameshId, farm_id: farm1, crop_id: cropOnion, category_id: catIds.vegetables,
    title: 'Nashik Red Onion (Bhima Kiran)',
    variety: 'Bhima Kiran — Medium/Bold',
    description: 'Sun-cured Rabi red onions from Lasalgaon belt with tight dry outer skin and 4–5 month storage life. Uniform 50–65 mm sizing, ready for bulk dispatch or farm-gate pickup.',
    keywords: 'onion red onion kanda pyaj प्याज कांदा lasalgaon nashik bhima kiran rabi',
    unit: 'quintal', estimated_qty: 120, available_qty: 100, reserved_qty: 5, sold_qty: 15, min_order_qty: 5,
    expected_price: 2150, quality_grade: 'Grade A', packaging: '50 kg vented mesh sack',
    freshness_note: 'Cured 4 days ago', harvest_status: 'Harvested & Ready',
    district: 'Nashik', taluka: 'Niphad', village: 'Lasalgaon',
    expires_at: daysFromNow(14), views_count: 348, is_featured: true,
  }, ['/images/onion-red.jpg']);

  const pTomato = addListing({
    farmer_id: sunitaId, farm_id: farm3, crop_id: cropTomato, category_id: catIds.vegetables,
    title: 'Organic Polyhouse Tomatoes',
    variety: 'Abhinav Hybrid',
    description: 'Glossy firm red tomatoes grown under protected polyhouse with NPOP-verified organic practices. Ideal for hotels, supermarkets, and direct fresh food chains.',
    keywords: 'tomato tomatoes tamatar टोमॅटो टमाटर organic polyhouse pune narayangaon junnar',
    unit: 'kg', estimated_qty: 3800, available_qty: 3200, reserved_qty: 200, sold_qty: 400, min_order_qty: 20,
    expected_price: 28, quality_grade: 'Export Grade A', packaging: '20 kg plastic crate',
    organic_claim: true, organic_verified: true, freshness_note: 'Picked every morning', harvest_status: 'Daily Harvest Ready',
    district: 'Pune', taluka: 'Junnar', village: 'Narayangaon',
    expires_at: daysFromNow(6), views_count: 412, is_featured: true,
  }, ['/images/tomato-fresh.jpg']);

  const pOrange = addListing({
    farmer_id: vijayId, farm_id: farm4, category_id: catIds.fruits,
    title: 'Nagpur Mandarin Oranges',
    variety: 'Ambia Bahar GI',
    description: 'Sweet-tangy thin-skinned Nagpur santra directly from Katol orchard. Sorted for juice content and minimal blemishes, suitable for wholesalers and retail stalls.',
    keywords: 'orange santra nagpur mandarin संत्रे संतरा fruit katol citrus',
    unit: 'quintal', estimated_qty: 85, available_qty: 68, reserved_qty: 0, sold_qty: 17, min_order_qty: 2,
    expected_price: 4200, quality_grade: 'Grade A', packaging: '18 kg ventilated wooden/plastic box',
    freshness_note: 'Tree-ripened harvest', harvest_status: 'Harvested & Ready',
    district: 'Nagpur', taluka: 'Katol', village: 'Kondhali',
    expires_at: daysFromNow(9), views_count: 265, is_featured: true,
  }, ['/images/orange-nagpur.jpg']);

  const pMango = addListing({
    farmer_id: maheshId, farm_id: farm5, crop_id: cropMango, category_id: catIds.fruits,
    title: 'Devgad Alphonso Mangoes (Pre-Booking)',
    variety: 'Hapus — Naturally Ripened',
    description: 'Upcoming seasonal harvest from mature coastal orchard grafts. Zero carbide ripening — future expected harvest open for early wholesale and family box bookings.',
    keywords: 'mango alphonso hapus amba आंबा आम fruit ratnagiri devgad prebook',
    listing_type: 'future_harvest', unit: 'dozen', estimated_qty: 240, available_qty: 220, reserved_qty: 20, sold_qty: 0, min_order_qty: 5,
    expected_price: 780, quality_grade: 'Premium 250g+ each', packaging: '1 dozen hay-lined box',
    organic_claim: true, organic_verified: false, freshness_note: 'Upcoming orchard lot', harvest_status: 'Expected Harvest in 3 weeks',
    district: 'Ratnagiri', taluka: 'Devgad', village: 'Vijaydurg',
    available_from: dateOnlyFromNow(22), expected_harvest_date: dateOnlyFromNow(22),
    expires_at: daysFromNow(30), views_count: 529, is_featured: true,
  }, ['/images/mango-alphonso.jpg']);

  const pTurmeric = addListing({
    farmer_id: maheshId, farm_id: farm5, category_id: catIds.spices,
    title: 'Sangli Raw Turmeric (Rajapuri)',
    variety: 'Rajapuri High-Curcumin (4.8%)',
    description: 'Cleaned and boiled sun-dried turmeric fingers straight from Miraj/Tasgaon farms. Lab-tested rich aroma and color preferred by masala brands.',
    keywords: 'turmeric haldi halad हल्दी हळद spice sangli rajapuri',
    unit: 'quintal', estimated_qty: 40, available_qty: 34, reserved_qty: 0, sold_qty: 6, min_order_qty: 1,
    expected_price: 14800, quality_grade: 'Grade A+', packaging: '40 kg jute bag',
    organic_claim: true, organic_verified: true, freshness_note: 'Moisture < 10%, long shelf life', harvest_status: 'Harvested & Cured',
    district: 'Sangli', taluka: 'Miraj', village: 'Tasgaon',
    expires_at: daysFromNow(40), views_count: 194, is_featured: true,
  }, ['/images/turmeric-sangli.jpg']);

  const pBanana = addListing({
    farmer_id: vijayId, farm_id: farm4, category_id: catIds.fruits,
    title: 'Jalgaon Grand Naine Bananas',
    variety: 'G9 Tissue Culture',
    description: 'Uniform green-to-turning-gold banana hands ready for ripening chambers or wholesale trade. Clean latex-washed and packed in cushioned crates.',
    keywords: 'banana kela keli केला केळी jalgaon g9 fruit raver',
    unit: 'quintal', estimated_qty: 110, available_qty: 90, reserved_qty: 0, sold_qty: 20, min_order_qty: 5,
    expected_price: 1850, quality_grade: 'Export G9', packaging: '14 kg foam-lined carton',
    freshness_note: 'Cut to order on pickup day', harvest_status: 'Ready to Harvest',
    district: 'Jalgaon', taluka: 'Raver', village: 'Savda',
    expires_at: daysFromNow(11), views_count: 176,
  }, ['/images/banana-jalgaon.jpg']);

  const pJaggery = addListing({
    farmer_id: maheshId, farm_id: farm5, category_id: catIds.sweeteners,
    title: 'Kolhapur Organic Jaggery Blocks',
    variety: 'Chemical-Free Golden Gul',
    description: 'Traditional firewood-boiled sugarcane jaggery made without sodium hydrosulfite or bleaching agents. Rich mineral taste for retail shops and households.',
    keywords: 'jaggery gul gud गुड़ गूळ kolhapur organic sugar',
    unit: 'kg', estimated_qty: 1500, available_qty: 1200, reserved_qty: 0, sold_qty: 300, min_order_qty: 10,
    expected_price: 62, quality_grade: 'Pure Natural', packaging: '1 kg / 5 kg food-grade packs',
    organic_claim: true, organic_verified: true, freshness_note: 'Fresh crushing batch', harvest_status: 'Packed & Ready',
    district: 'Kolhapur', taluka: 'Karveer', village: 'Gokul Shirgaon',
    expires_at: daysFromNow(45), views_count: 238, is_featured: true,
  }, ['/images/jaggery-kolhapur.jpg']);

  const pSoybean = addListing({
    farmer_id: sunitaId, farm_id: farm3, category_id: catIds.oilseeds,
    title: 'Golden Soybean & Lokwan Wheat Lot',
    variety: 'JS-335 Non-GMO Soybean',
    description: 'Machine-cleaned dry soybean grains suitable for oil mills, soya food processors, and seed buyers. Low foreign matter (<1%) and moisture tested.',
    keywords: 'soybean soyabean सोयाबीन wheat gehu gahu गहू grain oilseed wardha',
    unit: 'quintal', estimated_qty: 95, available_qty: 75, reserved_qty: 0, sold_qty: 20, min_order_qty: 5,
    expected_price: 4650, quality_grade: 'FAQ Grade A', packaging: '50 kg PP sack',
    freshness_note: 'Stored in dry warehouse', harvest_status: 'Harvested & Ready',
    district: 'Wardha', taluka: 'Hinganghat', village: 'Samudrapur',
    expires_at: daysFromNow(55), views_count: 145,
  }, ['/images/soybean-wheat.jpg']);

  const pPomegranate = addListing({
    farmer_id: sunitaId, farm_id: farm3, category_id: catIds.fruits,
    title: 'Solapur Bhagwa Pomegranates',
    variety: 'Bhagwa (Deep Ruby)',
    description: 'Sweet soft-seeded ruby-red Bhagwa pomegranates graded at 250–350g per fruit. Clean rind free from bacterial blight.',
    keywords: 'pomegranate dalimb anar डाळिंब अनार solapur bhagwa fruit',
    unit: 'kg', estimated_qty: 2000, available_qty: 1650, reserved_qty: 0, sold_qty: 350, min_order_qty: 25,
    expected_price: 118, quality_grade: 'Super Bhagwa', packaging: '10 kg corrugated box',
    freshness_note: 'Harvested within 24 hrs', harvest_status: 'Harvested & Ready',
    district: 'Solapur', taluka: 'Sangola', village: 'Jath Road',
    expires_at: daysFromNow(10), views_count: 289,
  }, ['/images/pomegranate-solapur.jpg']);

  const pGrapes = addListing({
    farmer_id: rameshId, farm_id: farm2, crop_id: cropGrapes, category_id: catIds.fruits,
    title: 'Nashik Thompson Green Grapes (Future Harvest)',
    variety: 'Thompson Seedless — Export Lot',
    description: 'Residue-monitored vineyard clusters approaching 18° Brix harvest maturity. Pre-book full crates directly from Dindori plot.',
    keywords: 'grapes draksh angoor द्राक्षे अंगूर nashik dindori green thompson fruit',
    listing_type: 'future_harvest', unit: 'kg', estimated_qty: 4500, available_qty: 4500, reserved_qty: 0, sold_qty: 0, min_order_qty: 50,
    expected_price: 72, quality_grade: 'Export Grade', packaging: '5 kg punnet carton',
    freshness_note: 'Currently at Brix 15.2°', harvest_status: 'Harvest expected in 18 days',
    district: 'Nashik', taluka: 'Dindori', village: 'Ozar',
    available_from: dateOnlyFromNow(18), expected_harvest_date: dateOnlyFromNow(18),
    expires_at: daysFromNow(28), views_count: 205,
  }, ['/images/grapes-nashik.jpg']);

  const pWheat = addListing({
    farmer_id: vijayId, farm_id: farm4, category_id: catIds.grains,
    title: 'Lokwan Milling Wheat (Cleaned Lot)',
    variety: 'Lokwan Premium',
    description: 'Plump golden wheat grains with high protein content, zero dust stones, ideal for atta mills and grocery retailers.',
    keywords: 'wheat gehu gahu गेहूं गहू lokwan grain',
    unit: 'quintal', estimated_qty: 60, available_qty: 48, reserved_qty: 0, sold_qty: 12, min_order_qty: 2,
    expected_price: 2920, quality_grade: 'Grade A', packaging: '50 kg gunny bag',
    freshness_note: 'New season harvest', harvest_status: 'Harvested & Ready',
    district: 'Satara', taluka: 'Karad', village: 'Umbraj',
    expires_at: daysFromNow(60), views_count: 132,
  }, ['/images/soybean-wheat.jpg']);

  // Also include 1 cross-state listing to showcase regional discovery order (Same village/taluka -> district -> state -> other states)
  addListing({
    farmer_id: rameshId, farm_id: farm1, category_id: catIds.vegetables,
    title: 'Surat Fresh Red Onion Lot (Partner FPO)',
    variety: 'Garwa Storage Grade',
    description: 'Cross-state supply lot available from neighboring Bardoli partner storage shed for southern Gujarat and north Maharashtra buyers.',
    keywords: 'onion kanda pyaj surat gujarat bardoli bulk',
    unit: 'quintal', estimated_qty: 70, available_qty: 70, min_order_qty: 10,
    expected_price: 2290, quality_grade: 'Grade A', packaging: '50 kg sack',
    state: 'Gujarat', district: 'Surat', taluka: 'Bardoli', village: 'Kadod',
    expires_at: daysFromNow(16), views_count: 98,
  }, ['/images/onion-red.jpg']);

  // 1 already-expired listing so farmer sees "Expired & Extend/Republish" working immediately
  addListing({
    farmer_id: rameshId, farm_id: farm1, category_id: catIds.vegetables,
    title: 'Early Kharif Red Onion Batch',
    variety: 'N-53 Medium',
    description: 'Previous week lot — extend availability date to republish remaining bags to active feed.',
    keywords: 'onion kanda kharif nashik',
    unit: 'quintal', estimated_qty: 30, available_qty: 12, min_order_qty: 2,
    expected_price: 1950, quality_grade: 'Grade B+',
    district: 'Nashik', taluka: 'Niphad', village: 'Lasalgaon',
    expires_at: daysFromNow(-2), status: 'expired', views_count: 84,
  }, ['/images/onion-red.jpg']);

  // 7. Dated Crop Progress Updates (linked to private crop records AND visible on product pages!)
  const insertCropUpdate = db.prepare(`
    INSERT INTO crop_updates (crop_id, product_id, farmer_id, stage, note, image_url, recorded_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertCropUpdate.run(cropOnion, pOnion, rameshId, 'plantation', 'Transplanted Bhima Kiran seedlings across 7.5 acres using raised-bed drip irrigation.', '/images/hero-farmland.jpg', dateOnlyFromNow(-105));
  insertCropUpdate.run(cropOnion, pOnion, rameshId, 'growing', 'Strong uniform bulb formation observed; organic micronutrient drench completed.', '/images/farmer-story.jpg', dateOnlyFromNow(-58));
  insertCropUpdate.run(cropOnion, pOnion, rameshId, 'harvest_ready', 'Harvested, shade-cured for 4 days, and graded into 50 kg vented mesh sacks.', '/images/onion-red.jpg', dateOnlyFromNow(-2));

  insertCropUpdate.run(cropTomato, pTomato, sunitaId, 'flowering', 'Dense flowering under temperature-controlled polyhouse; pollination looks healthy.', '/images/farmer-story.jpg', dateOnlyFromNow(-42));
  insertCropUpdate.run(cropTomato, pTomato, sunitaId, 'fruit_development', 'Fruits reaching uniform 85–100g size with zero blight spots.', '/images/tomato-fresh.jpg', dateOnlyFromNow(-18));
  insertCropUpdate.run(cropTomato, pTomato, sunitaId, 'harvest_ready', 'Morning harvest batch ready in sanitized 20 kg crates.', '/images/tomato-fresh.jpg', dateOnlyFromNow(-1));

  insertCropUpdate.run(cropGrapes, pGrapes, rameshId, 'growing', 'Berry thinning completed for export bunch uniformity.', '/images/grapes-nashik.jpg', dateOnlyFromNow(-30));
  insertCropUpdate.run(cropGrapes, pGrapes, rameshId, 'fruit_development', 'Brix reading reached 15.2°; harvest targeted at 18° in ~18 days.', '/images/grapes-nashik.jpg', dateOnlyFromNow(-3));

  insertCropUpdate.run(cropMango, pMango, maheshId, 'flowering', 'Heavy clean mango blossom retained across 120 trees after cool coastal nights.', '/images/mango-alphonso.jpg', dateOnlyFromNow(-12));

  // 8. Buyer Requirements (Reverse Marketplace / RFQ)
  const insertReq = db.prepare(`
    INSERT INTO buyer_requirements (buyer_id, category_id, title, description, quantity, unit, target_price, state, district, taluka, needed_by, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReq.run(freshMartId, catIds.vegetables, 'Need 8 tons Nashik Red Onion (Grade A)', 'Ongoing weekly requirement for our Shikrapur dehydration & retail packing unit. Payment within 48 hrs of weighbridge verification.', 80, 'quintal', 2080, 'Maharashtra', 'Pune', 'Shirur', dateOnlyFromNow(7), 'open');
  insertReq.run(rajeshWholesalerId, catIds.fruits, 'Bulk Nagpur Mandarin Oranges (50+ crates)', 'Looking for direct Katol/Warud orchard lots, 65mm+ sizing with buyer pickup arranged.', 25, 'quintal', 4000, 'Maharashtra', 'Nagpur', 'Katol', dateOnlyFromNow(5), 'open');
  insertReq.run(anitaRetailerId, catIds.sweeteners, 'Pure Chemical-Free Jaggery (250 kg)', 'Want monthly supply in 1 kg consumer packs directly from Kolhapur or Sangli producer.', 250, 'kg', 58, 'Maharashtra', 'Kolhapur', 'Karveer', dateOnlyFromNow(10), 'open');

  // 9. Conversations, Messages, Structured Price Offers & Enquiry
  const insertConv = db.prepare(`
    INSERT INTO conversations (farmer_id, buyer_id, product_id, last_message_at)
    VALUES (?, ?, ?, datetime('now'))
  `);
  const conv1 = Number(insertConv.run(rameshId, freshMartId, pOnion).lastInsertRowid);
  const conv2 = Number(insertConv.run(sunitaId, priyaConsumerId, pTomato).lastInsertRowid);

  db.prepare(`
    INSERT INTO enquiries (conversation_id, product_id, farmer_id, buyer_id, requested_qty, unit, target_price, message, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(conv1, pOnion, rameshId, freshMartId, 500, 'kg', 20.5, 'Need 500 kg cured red onions for trial batch before 5-ton weekly contract.', 'negotiating');

  const insertMsg = db.prepare(`
    INSERT INTO messages (conversation_id, sender_id, message_type, body, meta_json, is_read)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run(conv1, freshMartId, 'product_card', 'Enquiry about Nashik Red Onion (Bhima Kiran)', JSON.stringify({ productId: pOnion, title: 'Nashik Red Onion (Bhima Kiran)', price: 2150, unit: 'quintal', image: '/images/onion-red.jpg' }), 1);
  insertMsg.run(conv1, freshMartId, 'text', 'Namaskar Ramesh ji! Can we start with a 5 quintal (500 kg) trial pickup from Lasalgaon this week?', '{}', 1);
  insertMsg.run(conv1, rameshId, 'text', 'Namaskar! Yes, freshly cured stock is ready. I can load 50 kg vented mesh sacks right at Godavari Valley Farm.', '{}', 1);

  const offerId1 = Number(db.prepare(`
    INSERT INTO price_offers (conversation_id, product_id, proposed_by, quantity, unit, price_per_unit, delivery_mode, note, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(conv1, pOnion, freshMartId, 5, 'quintal', 2050, 'pickup_by_buyer', 'Immediate pickup with digital weighbridge slip.', 'pending').lastInsertRowid);

  insertMsg.run(conv1, freshMartId, 'offer', 'Offered ₹2,050/quintal for 5 quintal (Total ₹10,250)', JSON.stringify({ offerId: offerId1, quantity: 5, unit: 'quintal', price_per_unit: 2050, status: 'pending', delivery_mode: 'pickup_by_buyer' }), 0);

  insertMsg.run(conv2, priyaConsumerId, 'text', 'Hi Sunita tai, are the organic polyhouse tomatoes available in 20 kg crate pickup on Sunday?', '{}', 1);
  insertMsg.run(conv2, sunitaId, 'text', 'Yes Priya ji, we harvest fresh every morning at 6 AM. Happy to keep 1 crate ready!', '{}', 1);

  // 10. Orders (covering completed+reviewed, accepted/in_progress, pending_confirmation, disputed)
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, product_id, farmer_id, buyer_id,
      snapshot_title, snapshot_variety, snapshot_grade, snapshot_image,
      snapshot_unit, snapshot_base_unit, snapshot_price_per_unit, snapshot_location,
      quantity, base_quantity, accepted_quantity, subtotal, transport_fee, platform_fee, total_amount, amount_paid,
      payment_status, status, buyer_note, farmer_note, dispute_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const ord1 = Number(insertOrder.run(
    'KS-2026-1001', pOnion, rameshId, rajeshWholesalerId,
    'Nashik Red Onion (Bhima Kiran)', 'Bhima Kiran — Medium/Bold', 'Grade A', '/images/onion-red.jpg',
    'quintal', 'kg', 2100, 'Lasalgaon, Niphad, Nashik',
    15, toBaseQty(15, 'quintal'), 15, 31500, 0, 0, 31500, 31500,
    'paid', 'completed', 'Pick up with own Tempo.', 'Weighed & handed over cleanly.', ''
  ).lastInsertRowid);

  const ord2 = Number(insertOrder.run(
    'KS-2026-1002', pTomato, sunitaId, freshMartId,
    'Organic Polyhouse Tomatoes', 'Abhinav Hybrid', 'Export Grade A', '/images/tomato-fresh.jpg',
    'kg', 'kg', 27, 'Narayangaon, Junnar, Pune',
    200, toBaseQty(200, 'kg'), 200, 5400, 450, 0, 5850, 2000,
    'partial', 'in_progress', '35% advance paid, remaining after delivery.', 'Packed in 10 sanitized crates.', ''
  ).lastInsertRowid);

  const ord3 = Number(insertOrder.run(
    'KS-2026-1003', pOnion, rameshId, anitaRetailerId,
    'Nashik Red Onion (Bhima Kiran)', 'Bhima Kiran — Medium/Bold', 'Grade A', '/images/onion-red.jpg',
    'quintal', 'kg', 2150, 'Lasalgaon, Niphad, Nashik',
    5, toBaseQty(5, 'quintal'), null, 10750, 600, 0, 11350, 0,
    'pending', 'pending_confirmation', 'Need delivery to Kolhapur market if possible.', '', ''
  ).lastInsertRowid);

  const ord4 = Number(insertOrder.run(
    'KS-2026-1004', pOrange, vijayId, rajeshWholesalerId,
    'Nagpur Mandarin Oranges', 'Ambia Bahar GI', 'Grade A', '/images/orange-nagpur.jpg',
    'quintal', 'kg', 4100, 'Kondhali, Katol, Nagpur',
    4, toBaseQty(4, 'quintal'), 4, 16400, 0, 0, 16400, 8200,
    'partial', 'disputed', '2 crates showed transit bruising; requesting partial adjustment.', 'Loaded fresh from orchard — review transit photo.', 'Transit bruising on 2 crates (~18 kg weight difference)'
  ).lastInsertRowid);

  // Order history
  const insertHist = db.prepare(`INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)`);
  insertHist.run(ord1, null, 'pending_confirmation', rajeshWholesalerId, 'Order placed');
  insertHist.run(ord1, 'pending_confirmation', 'accepted', rameshId, 'Confirmed lot availability');
  insertHist.run(ord1, 'accepted', 'completed', rajeshWholesalerId, 'Received & weighed 15 quintal cleanly');
  insertHist.run(ord2, null, 'pending_confirmation', freshMartId, 'Bulk polyhouse tomato order');
  insertHist.run(ord2, 'pending_confirmation', 'in_progress', sunitaId, 'Crates being washed & sorted');
  insertHist.run(ord3, null, 'pending_confirmation', anitaRetailerId, 'Awaiting farmer confirmation');
  insertHist.run(ord4, 'dispatched', 'disputed', rajeshWholesalerId, 'Raised quality difference claim for 2 crates');

  // Payments (1-to-many per order!)
  const insertPay = db.prepare(`INSERT INTO payments (order_id, payer_id, payment_type, amount, method, transaction_ref, status, verified_by_server, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertPay.run(ord1, rajeshWholesalerId, 'full', 31500, 'upi_demo', 'TXN-DEMO-90112', 'paid', 1, 'Verified server-side demo record');
  insertPay.run(ord2, freshMartId, 'advance', 2000, 'upi_demo', 'TXN-DEMO-90455', 'paid', 1, 'Advance deposit (remaining ₹3,850 on delivery)');
  insertPay.run(ord4, rajeshWholesalerId, 'advance', 8200, 'bank_transfer_demo', 'TXN-DEMO-90881', 'processing', 0, 'Awaiting admin dispute resolution before balance');

  // Deliveries
  const insertDel = db.prepare(`INSERT INTO deliveries (order_id, mode, who_pays, pickup_location, delivery_location, estimated_date, transport_cost, transporter_note, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertDel.run(ord1, 'pickup_by_buyer', 'buyer', 'Godavari Valley Farm, Lasalgaon', 'Market Yard, Nashik', dateOnlyFromNow(-5), 0, 'Buyer Tempo MH-15-TR-2211', 'delivered');
  insertDel.run(ord2, 'farmer_delivery', 'shared', 'Polyhouse Gate, Narayangaon', 'MIDC Shikrapur, Pune', dateOnlyFromNow(1), 450, 'Morning cold van dispatch', 'packed');
  insertDel.run(ord3, 'transport_request', 'buyer', 'Lasalgaon, Nashik', 'Gokul Shirgaon, Kolhapur', dateOnlyFromNow(3), 600, 'Transport quote requested', 'scheduled');
  insertDel.run(ord4, 'pickup_by_buyer', 'buyer', 'Katol Orchard, Nagpur', 'Market Yard, Nashik', dateOnlyFromNow(-1), 0, 'Long-haul truck', 'in_transit');

  // Bidirectional genuine reviews on completed order ONLY
  const insertRev = db.prepare(`INSERT INTO reviews (order_id, reviewer_id, reviewee_id, rating, comment) VALUES (?, ?, ?, ?, ?)`);
  insertRev.run(ord1, rajeshWholesalerId, rameshId, 5, 'Clean dry onions, accurate weight at weighbridge, zero hidden moisture. Will book every Rabi cycle!');
  insertRev.run(ord1, rameshId, rajeshWholesalerId, 5, 'Smooth pickup and prompt settlement on the spot. Very reliable buyer.');

  // Wishlist
  db.prepare(`INSERT INTO wishlists (buyer_id, product_id) VALUES (?, ?)`).run(priyaConsumerId, pMango);
  db.prepare(`INSERT INTO wishlists (buyer_id, product_id) VALUES (?, ?)`).run(priyaConsumerId, pJaggery);
  db.prepare(`INSERT INTO wishlists (buyer_id, product_id) VALUES (?, ?)`).run(freshMartId, pTurmeric);

  // 11. Market Price References (with 7-day trend arrays & honest disclaimer)
  const insertMkt = db.prepare(`INSERT INTO market_prices (category_id, crop_name, market_name, district, state, unit, min_price, max_price, modal_price, trend_json, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertMkt.run(catIds.vegetables, 'Red Onion', 'Lasalgaon APMC', 'Nashik', 'Maharashtra', 'quintal', 1750, 2450, 2120, JSON.stringify([1980, 2020, 2000, 2090, 2140, 2100, 2120]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.vegetables, 'Tomato (Hybrid)', 'Narayangaon Mandi', 'Pune', 'Maharashtra', 'quintal', 1900, 2950, 2480, JSON.stringify([2600, 2550, 2420, 2380, 2450, 2520, 2480]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.fruits, 'Nagpur Orange', 'Katol Market', 'Nagpur', 'Maharashtra', 'quintal', 3400, 4800, 4150, JSON.stringify([3900, 3980, 4050, 4000, 4120, 4180, 4150]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.spices, 'Turmeric (Rajapuri)', 'Sangli APMC', 'Sangli', 'Maharashtra', 'quintal', 12900, 16200, 14600, JSON.stringify([13800, 14000, 14150, 14300, 14420, 14550, 14600]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.oilseeds, 'Soybean (FAQ)', 'Hinganghat Mandi', 'Wardha', 'Maharashtra', 'quintal', 4250, 4820, 4590, JSON.stringify([4520, 4500, 4550, 4610, 4580, 4620, 4590]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.fruits, 'Banana (G9)', 'Raver Market', 'Jalgaon', 'Maharashtra', 'quintal', 1480, 2100, 1820, JSON.stringify([1760, 1780, 1800, 1790, 1840, 1810, 1820]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.grains, 'Wheat (Lokwan)', 'Karad APMC', 'Satara', 'Maharashtra', 'quintal', 2650, 3150, 2890, JSON.stringify([2840, 2850, 2870, 2880, 2875, 2900, 2890]), 'Demo mandi reference (verify locally)');
  insertMkt.run(catIds.fruits, 'Pomegranate (Bhagwa)', 'Sangola Market', 'Solapur', 'Maharashtra', 'quintal', 8800, 13200, 11400, JSON.stringify([10900, 11100, 11050, 11200, 11300, 11500, 11400]), 'Demo mandi reference (verify locally)');

  // 12. Notifications
  const insertNotif = db.prepare(`INSERT INTO notifications (user_id, kind, title, body, link, is_read) VALUES (?, ?, ?, ?, ?, ?)`);
  insertNotif.run(rameshId, 'offer', 'New price offer received', 'Sahyadri Fresh Foods offered ₹2,050/quintal for 5 quintal of Red Onion.', '/messages', 0);
  insertNotif.run(rameshId, 'order', 'New order awaiting confirmation', 'Anita Kirana & Mart requested 5 quintal of Nashik Red Onion (KS-2026-1003).', '/orders', 0);
  insertNotif.run(rameshId, 'expiry', 'Listing expired automatically', '"Early Kharif Red Onion Batch" moved to Expired. Edit & extend anytime.', '/dashboard?tab=listings', 0);
  insertNotif.run(freshMartId, 'order', 'Order packing in progress', 'Sunita Deshmukh marked KS-2026-1002 as In Progress (10 crates packed).', '/orders', 0);
  insertNotif.run(adminId, 'report', 'Open dispute requires review', 'KS-2026-1004 (Nagpur Mandarin Oranges) has a transit quality claim.', '/admin', 0);

  // 13. Sample Report, Support Ticket & Admin Audit Logs
  db.prepare(`INSERT INTO reports (reporter_id, target_type, target_id, reason, details, status) VALUES (?, ?, ?, ?, ?, ?)`).run(
    rajeshWholesalerId, 'order', ord4, 'Quality / transit damage mismatch', 'Two crates arrived bruised; photo evidence available on chat.', 'open'
  );
  db.prepare(`INSERT INTO support_tickets (user_id, topic, subject, description, status) VALUES (?, ?, ?, ?, ?)`).run(
    maheshId, 'Verification', 'Organic certificate check for Alphonso orchard', 'Submitted NPOP renewal application; please guide on upgrading to Verified Organic badge.', 'open'
  );
  db.prepare(`INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)`).run(
    adminId, 'verify_organic', 'product', pTomato, 'Verified NPOP certificate for Polyhouse Tomatoes (Sunita Deshmukh).'
  );
  db.prepare(`INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)`).run(
    adminId, 'verify_user', 'user', freshMartId, 'Upgraded Sahyadri Fresh Foods Pvt Ltd to business_verified tier.'
  );

  return true;
}
