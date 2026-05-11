import { useState, useMemo } from 'react';
import { useSeat } from '../lib/seat';
import { useMember } from '../lib/members';
import { useStores } from '../lib/stores';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import {
  useCoupons, computeCouponStatus, daysLeft, partitionByStatus, formatDiscount,
} from '../lib/coupons';
import { addCoupon, updateCoupon, deleteCoupon } from '../lib/firestore';
import Icon from '../components/Icon';
import CouponFormModal from '../components/CouponFormModal';

const TABS = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'active', label: 'Active' },
  { id: 'expiring-soon', label: 'ใกล้หมด' },
  { id: 'expired', label: 'หมดอายุ' },
];

const PLATFORM_GRADIENT = {
  shopee: 'linear-gradient(135deg, #FF6B35, #EE4D2D)',
  tiktok: 'linear-gradient(135deg, #25F4EE, #FE2C55)',
  lazada: 'linear-gradient(135deg, #1A237E, #00C2FF)',
  facebook: 'linear-gradient(135deg, #1877F2, #0866FF)',
};

export default function CouponsPage() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const isManager = me?.role === 'manager';
  const { stores, getStore, getPlatform } = useStores();
  const { coupons, loading } = useCoupons();
  const toast = useToast();
  const confirm = useConfirm();

  const [activeTab, setActiveTab] = useState('all');
  const [editState, setEditState] = useState({ open: false, initial: null });

  // Compute partitions
  const buckets = useMemo(() => partitionByStatus(coupons), [coupons]);
  const counts = {
    all: coupons.length,
    active: buckets.active.length,
    'expiring-soon': buckets['expiring-soon'].length,
    expired: buckets.expired.length,
  };

  // Filtered + sorted list (closest to expiry first within Active/Expiring; reverse for Expired)
  const visible = useMemo(() => {
    let list;
    if (activeTab === 'all') {
      list = [...coupons];
    } else if (activeTab === 'active') {
      list = [...buckets.active, ...buckets['expiring-soon']];
    } else if (activeTab === 'expiring-soon') {
      list = [...buckets['expiring-soon']];
    } else if (activeTab === 'expired') {
      list = [...buckets.expired];
    } else {
      list = [...coupons];
    }
    list.sort((a, b) => {
      const ad = a.endDate || '9999';
      const bd = b.endDate || '9999';
      return ad.localeCompare(bd);
    });
    return list;
  }, [coupons, buckets, activeTab]);

  const handleSave = async (data) => {
    try {
      if (editState.initial?.id) {
        await updateCoupon(editState.initial.id, data, seatId);
        toast('แก้ไขแล้ว');
      } else {
        await addCoupon(data, seatId);
        toast('บันทึกคูปองแล้ว');
      }
      setEditState({ open: false, initial: null });
    } catch (e) {
      console.error(e);
      toast('Error');
    }
  };

  const handleDelete = async (coupon) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    const ok = await confirm({
      title: `ลบคูปอง "${coupon.name}"?`,
      message: `โค้ด ${coupon.code}`,
      warning: 'ลบแล้วกู้คืนไม่ได้',
      variant: 'danger',
      confirmText: 'ลบ',
    });
    if (!ok) return;
    try { await deleteCoupon(coupon.id); toast('ลบแล้ว'); }
    catch (e) { console.error(e); toast('Error'); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Icon name="ticket" size={20} /> Coupons
          </h1>
          <p className="page-subtitle">ทะเบียนคูปองส่วนลดของทุกร้าน · เตือนใกล้หมดอายุ</p>
        </div>
        {isManager && (
          <button className="btn btn-primary" onClick={() => setEditState({ open: true, initial: null })}>
            <Icon name="plus" /> เพิ่มคูปอง
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="cp-tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`cp-tab ${activeTab === t.id ? 'active' : ''} ${t.id === 'expiring-soon' ? 'cp-tab-warn' : ''} ${t.id === 'expired' ? 'cp-tab-muted' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
            <span className={`cp-tab-count ${t.id === 'expiring-soon' && counts[t.id] > 0 ? 'warn' : ''}`}>
              {counts[t.id] || 0}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="empty-state">
          <p className="empty-desc">กำลังโหลด...</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="ticket" size={24} /></div>
          <p className="empty-title">
            {activeTab === 'all' ? 'ยังไม่มีคูปอง' :
             activeTab === 'expiring-soon' ? 'ยังไม่มีคูปองใกล้หมด' :
             activeTab === 'expired' ? 'ยังไม่มีคูปองหมดอายุ' :
             'ไม่มีคูปองในกลุ่มนี้'}
          </p>
          {isManager && activeTab === 'all' && (
            <button className="btn btn-primary" onClick={() => setEditState({ open: true, initial: null })} style={{ marginTop: 12 }}>
              <Icon name="plus" /> เพิ่มคูปองตัวแรก
            </button>
          )}
        </div>
      ) : (
        <div className="cp-list">
          {visible.map(c => {
            const status = computeCouponStatus(c);
            const dl = daysLeft(c);
            const store = getStore(c.storeId);
            const platform = getPlatform(c.platformId);
            const platformKey = (platform?.id || c.platformId || '').toLowerCase();
            const initial = (platform?.name || '?').charAt(0).toUpperCase();
            return (
              <div key={c.id} className={`cp-row ${status === 'expired' ? 'expired' : ''} ${status === 'expiring-soon' ? 'warn' : ''}`}>
                <div
                  className="cp-icon"
                  style={{ background: PLATFORM_GRADIENT[platformKey] || 'var(--bg-tertiary, #ddd)' }}
                  title={`${platform?.name || ''} · ${store?.name || ''}`}
                >
                  {initial}
                </div>
                <div className="cp-info">
                  <div className="cp-name">{c.name}</div>
                  <div className="cp-meta">
                    <span className="cp-code">{c.code}</span>
                    <span className="cp-sep">·</span>
                    <span>{platform?.name || ''}</span>
                    <span className="cp-sep">·</span>
                    <span>{store?.name || '—'}</span>
                  </div>
                </div>
                <div className="cp-discount">
                  <div className="cp-discount-val">{formatDiscount(c)}</div>
                  {c.minSpend > 0 && (
                    <div className="cp-discount-min">ขั้นต่ำ ฿{Number(c.minSpend).toLocaleString()}</div>
                  )}
                </div>
                <div className="cp-dates">
                  <div className="cp-end">ถึง {formatShortDate(c.endDate)}</div>
                  {dl !== null && (
                    <div className={`cp-dl ${status === 'expiring-soon' ? 'warn' : status === 'expired' ? 'expired' : ''}`}>
                      {status === 'expired' ? 'หมดอายุแล้ว' : dl === 0 ? 'หมดวันนี้' : dl === 1 ? 'เหลือ 1 วัน' : `เหลือ ${dl} วัน`}
                    </div>
                  )}
                </div>
                <span className={`cp-stat cp-stat-${status}`}>
                  {status === 'active' && 'Active'}
                  {status === 'expiring-soon' && (<><Icon name="alert-triangle" size={10} /> ใกล้หมด</>)}
                  {status === 'expired' && 'Expired'}
                  {status === 'upcoming' && 'Upcoming'}
                  {status === 'invalid' && '—'}
                </span>
                <div className="cp-actions">
                  {isManager && (
                    <>
                      <button className="cp-action-btn" onClick={() => setEditState({ open: true, initial: c })} title="แก้ไข">
                        <Icon name="edit" size={13} />
                      </button>
                      <button className="cp-action-btn cp-action-danger" onClick={() => handleDelete(c)} title="ลบ">
                        <Icon name="trash" size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Form modal */}
      {editState.open && (
        <CouponFormModal
          open={editState.open}
          initial={editState.initial}
          stores={stores}
          getPlatform={getPlatform}
          onSave={handleSave}
          onClose={() => setEditState({ open: false, initial: null })}
        />
      )}
    </div>
  );
}

function formatShortDate(d) {
  if (!d) return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return d;
  return `${m[3]}/${m[2]}`;
}
