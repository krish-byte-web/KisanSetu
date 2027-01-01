import './env.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const DB_PATH = path.join(DATA_DIR, 'kisansetu.sqlite');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');
export const PORT = Number(process.env.PORT || 3001);
export const SESSION_SECRET = process.env.SESSION_SECRET || 'kisansetu-local-dev-secret-change-in-production-v2';

export const UNIT_META = {
  kg: { label: 'kg', base: 'kg', factor: 1 },
  quintal: { label: 'quintal', base: 'kg', factor: 100 },
  ton: { label: 'ton', base: 'kg', factor: 1000 },
  piece: { label: 'piece', base: 'piece', factor: 1 },
  dozen: { label: 'dozen', base: 'piece', factor: 12 },
  crate: { label: 'crate (20 kg)', base: 'kg', factor: 20 },
};

export function toBaseQty(qty, unit) {
  const meta = UNIT_META[unit] || UNIT_META.kg;
  return Number((Number(qty || 0) * meta.factor).toFixed(4));
}

export function fromBaseQty(baseQty, unit) {
  const meta = UNIT_META[unit] || UNIT_META.kg;
  return Number((Number(baseQty || 0) / meta.factor).toFixed(3));
}

export function normalizePricePerBase(pricePerUnit, unit) {
  const meta = UNIT_META[unit] || UNIT_META.kg;
  return Number((Number(pricePerUnit || 0) / meta.factor).toFixed(4));
}

export function baseUnitFor(unit) {
  return (UNIT_META[unit] || UNIT_META.kg).base;
}

export function compatibleUnitsFor(baseUnit) {
  return Object.entries(UNIT_META)
    .filter(([, meta]) => meta.base === baseUnit)
    .map(([key]) => key);
}

/**
 * Canonical v2.0 order state machine (fixes the v1.0 7-vs-5 farmer/buyer mismatch)
 */
export const ORDER_TRANSITIONS = {
  pending_confirmation: {
    farmer: ['accepted', 'partially_accepted', 'rejected'],
    buyer: ['cancelled'],
    admin: ['cancelled', 'rejected'],
  },
  accepted: {
    farmer: ['in_progress', 'ready_for_pickup', 'cancelled'],
    buyer: ['cancelled', 'disputed'],
    admin: ['cancelled', 'disputed', 'completed'],
  },
  partially_accepted: {
    farmer: ['in_progress', 'ready_for_pickup', 'cancelled'],
    buyer: ['accepted', 'cancelled', 'disputed'],
    admin: ['cancelled', 'disputed'],
  },
  in_progress: {
    farmer: ['ready_for_pickup', 'dispatched', 'cancelled'],
    buyer: ['disputed'],
    admin: ['completed', 'cancelled', 'disputed'],
  },
  ready_for_pickup: {
    farmer: ['dispatched', 'completed'],
    buyer: ['completed', 'disputed'],
    admin: ['completed', 'disputed', 'cancelled'],
  },
  dispatched: {
    farmer: ['completed', 'disputed'],
    buyer: ['completed', 'disputed'],
    admin: ['completed', 'disputed', 'cancelled'],
  },
  disputed: {
    farmer: [],
    buyer: [],
    admin: ['completed', 'cancelled'],
  },
  completed: { farmer: [], buyer: [], admin: [] },
  rejected: { farmer: [], buyer: [], admin: [] },
  cancelled: { farmer: [], buyer: [], admin: [] },
  expired: { farmer: [], buyer: [], admin: [] },
};

export const RELEASING_STATUSES = new Set(['rejected', 'cancelled', 'expired']);
export const FINAL_DEDUCT_STATUSES = new Set(['completed']);
