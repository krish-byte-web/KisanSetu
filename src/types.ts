export type Lang = 'en' | 'hi' | 'mr';
export type UserRole = 'farmer' | 'buyer' | 'admin';
export type BuyerType = 'company' | 'wholesaler' | 'retailer' | 'individual';
export type VerificationTier = 'unverified' | 'phone_verified' | 'community_verified' | 'business_verified';

export interface User {
  id: number;
  full_name: string;
  mobile?: string;
  mobile_masked?: string;
  email?: string | null;
  role: UserRole;
  buyer_type?: BuyerType | null;
  preferred_language: Lang;
  state: string;
  district: string;
  taluka: string;
  pincode?: string;
  village: string;
  avatar_url?: string;
  verification_tier: VerificationTier;
  is_verified: number;
  is_suspended?: number;
  rating_avg: number;
  rating_count: number;
  unread_notifications?: number;
  unread_messages?: number;
  farmer_profile?: {
    farming_type: string;
    experience_years: number;
    main_crops: string;
    farm_size_acres?: number | null;
    bio: string;
  } | null;
  buyer_profile?: {
    business_name: string;
    business_type: string;
    gst_status: string;
    address: string;
    contact_person: string;
    product_interests: string;
    bio: string;
  } | null;
}

export interface Category {
  id: number;
  slug: string;
  name_en: string;
  name_hi: string;
  name_mr: string;
  base_unit: string;
  default_expiry_days: number;
  synonyms: string;
  image_url: string;
}

export interface LocationEntry {
  id: number;
  lgd_code: string;
  state: string;
  district: string;
  taluka: string;
  pincode?: string;
  village: string;
}

export interface DemoAccount {
  id: number;
  name: string;
  owner: string;
  mobile: string;
  role: UserRole;
  buyer_type?: BuyerType | null;
  location: string;
  verification_tier: VerificationTier;
}

export interface Product {
  id: number;
  farmer_id: number;
  farm_id?: number | null;
  crop_id?: number | null;
  category_id: number;
  category_slug?: string;
  category_name?: string;
  category_name_hi?: string;
  category_name_mr?: string;
  title: string;
  title_hi?: string;
  title_mr?: string;
  variety: string;
  description: string;
  listing_type: 'harvest_ready' | 'future_harvest';
  unit: string;
  base_unit: string;
  estimated_qty?: number | null;
  available_qty: number;
  reserved_qty: number;
  sold_qty: number;
  unreserved_qty: number;
  min_order_qty: number;
  expected_price: number;
  price_per_base_unit: number;
  negotiable: boolean;
  quality_grade: string;
  packaging: string;
  organic_claim: boolean;
  organic_verified: boolean;
  freshness_note: string;
  harvest_status: string;
  state: string;
  district: string;
  taluka: string;
  pincode?: string;
  village: string;
  pickup_location: string;
  available_from?: string | null;
  expected_harvest_date?: string | null;
  expires_at: string;
  status: 'draft' | 'pending' | 'active' | 'sold' | 'expired' | 'archived';
  views_count: number;
  is_featured: boolean;
  last_updated_at: string;
  created_at: string;
  primary_image: string;
  images?: { id: number; url: string; caption?: string }[];
  is_wishlisted?: boolean;
  farmer_name?: string;
  farmer_tier?: VerificationTier;
  farmer_rating?: number;
  farmer_rating_count?: number;
  location_rank?: number;
  location_tier?: 'same_taluka' | 'same_district' | 'same_state' | 'other_state';
}

export interface CropUpdate {
  id: number;
  crop_id?: number | null;
  product_id?: number | null;
  stage: 'plantation' | 'growing' | 'flowering' | 'fruit_development' | 'harvest_ready';
  note: string;
  image_url: string;
  recorded_date: string;
}

export interface OrderPayment {
  id: number;
  order_id: number;
  payment_type: string;
  amount: number;
  method: string;
  transaction_ref: string;
  status: string;
  verified_by_server: number;
  note: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_code: string;
  product_id?: number | null;
  farmer_id: number;
  buyer_id: number;
  snapshot_title: string;
  snapshot_variety: string;
  snapshot_grade: string;
  snapshot_image: string;
  snapshot_unit: string;
  snapshot_base_unit: string;
  snapshot_price_per_unit: number;
  snapshot_location: string;
  quantity: number;
  accepted_quantity?: number | null;
  subtotal: number;
  transport_fee: number;
  total_amount: number;
  amount_paid: number;
  payment_status: string;
  status: string;
  cancellation_rule: string;
  buyer_note: string;
  farmer_note: string;
  dispute_reason: string;
  created_at: string;
  updated_at: string;
  delivery?: {
    mode: string;
    who_pays: string;
    pickup_location: string;
    delivery_location: string;
    estimated_date?: string | null;
    transport_cost: number;
    status: string;
  } | null;
  payments: OrderPayment[];
  history: { id: number; from_status: string | null; to_status: string; changed_by_name: string; note: string; created_at: string }[];
  reviews: { id: number; reviewer_id: number; reviewer_name: string; rating: number; comment: string; created_at: string }[];
  farmer?: Partial<User>;
  buyer?: Partial<User> & { business_name?: string };
  allowed_transitions: string[];
  can_review: boolean;
}

export interface MarketPrice {
  id: number;
  category_id?: number;
  crop_name: string;
  market_name: string;
  district: string;
  state: string;
  unit: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  trend: number[];
  source: string;
  updated_at: string;
  is_live_govt?: boolean;
  is_stale?: boolean;
  age_hours?: number;
  analysis?: {
    pct_change: number;
    moving_avg: number;
    spread_inr: number;
    volatility_pct: number;
    signal: 'rising' | 'falling' | 'stable' | 'volatile';
    platform_order_avg: number | null;
    platform_order_count: number;
    active_listing_avg: number | null;
    active_listing_count: number;
    listing_vs_mandi_pct: number | null;
  };
}

export interface Requirement {
  id: number;
  buyer_id: number;
  category_name?: string;
  buyer_name?: string;
  business_name?: string;
  buyer_type?: string;
  verification_tier?: VerificationTier;
  rating_avg?: number;
  title: string;
  description: string;
  quantity: number;
  unit: string;
  target_price?: number | null;
  state: string;
  district: string;
  taluka: string;
  needed_by?: string | null;
  status: string;
  created_at: string;
}
