import { useEffect, useState } from 'react';
import { couponsCol, onSnapshot, query, orderBy } from './firestore';

// V33: Coupon status helpers
//
// Status is computed live from start/end dates:
//   - 'upcoming'      : today < startDate (rare — coupon not yet started)
//   - 'active'        : today within range AND > 7 days until end
//   - 'expiring-soon' : today within range AND <= 7 days until end
//   - 'expired'       : today > endDate
//   - 'invalid'       : missing dates

export function computeCouponStatus(coupon, now = new Date()) {
  if (!coupon || !coupon.startDate || !coupon.endDate) return 'invalid';
  const start = parseLocalDate(coupon.startDate);
  const end = parseLocalDate(coupon.endDate);
  if (!start || !end) return 'invalid';
  // Normalize all to date-only for comparison (ignore time-of-day)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (today < start) return 'upcoming';
  if (today > end) return 'expired';
  const daysLeft = Math.ceil((end - today) / 86400000);
  if (daysLeft <= 7) return 'expiring-soon';
  return 'active';
}

// Days remaining until end (negative = expired)
export function daysLeft(coupon, now = new Date()) {
  if (!coupon || !coupon.endDate) return null;
  const end = parseLocalDate(coupon.endDate);
  if (!end) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - today) / 86400000);
}

// Parse 'yyyy-mm-dd' as a LOCAL date (not UTC)
// — using `new Date('yyyy-mm-dd')` assumes UTC which can shift the day in TH timezone
function parseLocalDate(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
}

// Live subscription to coupons collection
export function useCoupons() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Order by createdAt desc (newest first); UI can re-sort as needed
    const q = query(couponsCol(), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      setCoupons(list);
      setLoading(false);
    }, (err) => {
      console.error('useCoupons:', err);
      setLoading(false);
    });
    return unsub;
  }, []);

  return { coupons, loading };
}

// Convenience selectors
export function partitionByStatus(coupons, now = new Date()) {
  const buckets = { active: [], 'expiring-soon': [], expired: [], upcoming: [], invalid: [] };
  coupons.forEach(c => {
    const s = computeCouponStatus(c, now);
    buckets[s].push(c);
  });
  return buckets;
}

// Format display: "20%" or "฿700"
export function formatDiscount(coupon) {
  if (!coupon) return '';
  const v = coupon.discountValue ?? 0;
  if (coupon.discountType === 'amount') return `฿${Number(v).toLocaleString()}`;
  return `${v}%`;
}
