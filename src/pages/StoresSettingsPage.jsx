import { useState } from 'react';
import { useStores } from '../lib/stores';
import { useSeat } from '../lib/seat';
import { useMember } from '../lib/members';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import {
  upsertPlatform, deletePlatform,
  upsertStore, deleteStore, deleteStoreWithCleanup,
} from '../lib/firestore';
import { DEFAULT_PLATFORMS, DEFAULT_STORES } from '../lib/config';
import Icon from '../components/Icon';

const PLATFORM_COLORS = ['#EE4D2D', '#000000', '#0F146D', '#1877F2', '#E4405F', '#25D366', '#1DA1F2', '#FF0000'];
const STORE_COLORS = ['#EE4D2D', '#FF6B35', '#0F146D', '#1A2332', '#7C3AED', '#0D9488', '#16A34A', '#DC2626', '#D97706', '#0891B2'];

function slugify(s) {
  return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `s_${Date.now()}`;
}

export default function StoresSettingsPage() {
  const { platforms, stores, getStoresForPlatform, loading } = useStores();
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const isManager = me?.role === 'manager';
  const toast = useToast();
  const confirm = useConfirm();

  const [editingPlatform, setEditingPlatform] = useState(null);
  const [editingStore, setEditingStore] = useState(null);

  if (loading) return <div className="loading"><div className="spinner" /> Loading...</div>;

  if (!isManager) {
    return (
      <>
        <div className="page-header">
          <p className="page-eyebrow"><Icon name="store" size={12} /> Settings</p>
          <h1 className="page-title">Platforms & Stores</h1>
        </div>
        <div className="empty-state">
          <div className="empty-icon"><Icon name="shield" size={24} /></div>
          <p className="empty-title">เฉพาะ Manager</p>
          <p className="empty-desc">การตั้งค่า platform/store เปลี่ยนได้เฉพาะ Manager</p>
        </div>
      </>
    );
  }

  // === Platform handlers ===
  const handleNewPlatform = () => {
    setEditingPlatform({ isNew: true, id: '', name: '', color: '#18181B', icon: 'shopping-bag', active: true, order: platforms.length + 1 });
  };

  const handleSavePlatform = async () => {
    const p = editingPlatform;
    if (!p.name.trim()) { toast('กรุณาใส่ชื่อ'); return; }
    const id = p.isNew ? slugify(p.name) : p.id;
    if (p.isNew && platforms.find(x => x.id === id)) {
      toast(`ID "${id}" มีอยู่แล้ว`); return;
    }
    try {
      await upsertPlatform({ ...p, id });
      toast(p.isNew ? 'เพิ่ม platform แล้ว' : 'บันทึกแล้ว');
      setEditingPlatform(null);
    } catch (e) { toast('Error'); }
  };

  const handleDeletePlatform = async (platform) => {
    const myStores = getStoresForPlatform(platform.id);
    const ok = await confirm({
      title: `ลบ platform "${platform.name}"?`,
      message: myStores.length > 0
        ? `มี ${myStores.length} store ที่อยู่ใน platform นี้ จะถูกลบทั้งหมด`
        : 'จะลบ platform นี้ออก',
      warning: 'ลบแล้วกู้คืนไม่ได้',
      variant: 'danger',
      confirmText: 'ลบ platform',
    });
    if (!ok) return;
    try {
      // Delete all stores of this platform first
      await Promise.all(myStores.map(s => deleteStore(s.id)));
      await deletePlatform(platform.id);
      toast('ลบแล้ว');
    } catch (e) { toast('Error'); }
  };

  // === Store handlers ===
  const handleNewStore = (platformId) => {
    const platform = platforms.find(p => p.id === platformId);
    const myStores = getStoresForPlatform(platformId);
    setEditingStore({
      isNew: true,
      platformId,
      id: '',
      name: '',
      color: platform?.color || '#18181B',
      active: true,
      order: myStores.length + 1,
    });
  };

  const handleSaveStore = async () => {
    const s = editingStore;
    if (!s.name.trim()) { toast('กรุณาใส่ชื่อร้าน'); return; }
    const id = s.isNew ? `${s.platformId}_${slugify(s.name)}` : s.id;
    if (s.isNew && stores.find(x => x.id === id)) {
      toast(`ID "${id}" มีอยู่แล้ว`); return;
    }
    try {
      await upsertStore({ ...s, id });
      toast(s.isNew ? 'เพิ่มร้านแล้ว' : 'บันทึกแล้ว');
      setEditingStore(null);
    } catch (e) { toast('Error'); }
  };

  const handleDeleteStore = async (store) => {
    const ok = await confirm({
      title: `ลบร้าน "${store.name}"?`,
      message: 'Task ที่ผูกกับร้านนี้จะกลับเป็น "ทุกร้าน" และข้อมูลการติ๊กของร้านนี้จะถูกล้างทั้งหมด',
      warning: 'ลบแล้วกู้คืนไม่ได้ — ข้อมูลใน task instances ทั้งหมดจะถูกกวาด',
      variant: 'danger',
      confirmText: 'ลบร้าน',
    });
    if (!ok) return;
    try {
      const result = await deleteStoreWithCleanup(store.id);
      const note = [
        result.tasksUpdated > 0 ? `tasks ${result.tasksUpdated} ตัว` : '',
        result.instancesUpdated > 0 ? `instances ${result.instancesUpdated} doc` : '',
      ].filter(Boolean).join(' · ');
      toast(`ลบ ${store.name} แล้ว${note ? ' · ล้าง ' + note : ''}`);
    }
    catch (e) { console.error(e); toast('Error'); }
  };

  const handleToggleStoreActive = async (store) => {
    try {
      await upsertStore({ ...store, active: !store.active });
      toast(store.active ? 'ปิดร้านชั่วคราว' : 'เปิดร้าน');
    } catch (e) { toast('Error'); }
  };

  const handleRestoreDefaults = async () => {
    const existing = new Set(platforms.map(p => p.id));
    const missingP = DEFAULT_PLATFORMS.filter(p => !existing.has(p.id));
    const existingS = new Set(stores.map(s => s.id));
    const missingS = DEFAULT_STORES.filter(s => !existingS.has(s.id));
    if (missingP.length === 0 && missingS.length === 0) {
      toast('Default ครบหมดแล้ว');
      return;
    }
    const ok = await confirm({
      title: 'เพิ่ม default ที่ขาด?',
      message: `จะเพิ่ม: ${missingP.length} platforms + ${missingS.length} stores`,
      variant: 'info',
      confirmText: 'เพิ่มทั้งหมด',
    });
    if (!ok) return;
    try {
      await Promise.all(missingP.map(p => upsertPlatform(p)));
      await Promise.all(missingS.map(s => upsertStore(s)));
      toast('เพิ่มแล้ว');
    } catch (e) { toast('Error'); }
  };

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="store" size={12} /> Settings</p>
        <h1 className="page-title">Platforms & Stores</h1>
        <p className="page-subtitle">จัดการช่องทางขาย + ร้านในแต่ละแพลทฟอร์ม</p>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <span className="text-muted" style={{ fontSize: 12 }}>
            {platforms.length} platforms · {stores.length} stores · {stores.filter(s => s.active).length} active
          </span>
        </div>
        <div className="toolbar-right">
          <button className="btn btn-sm" onClick={handleRestoreDefaults} title="เพิ่ม platform/store default ที่ถูกลบ">
            <Icon name="users" size={12} /> เพิ่ม default ที่ขาด
          </button>
          <button className="btn btn-primary" onClick={handleNewPlatform}>
            <Icon name="plus" /> เพิ่ม Platform
          </button>
        </div>
      </div>

      {/* Platform Cards */}
      {platforms.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">ยังไม่มี platform</p>
          <p className="empty-desc">เพิ่ม Shopee, TikTok, Lazada หรืออื่นๆ</p>
        </div>
      ) : (
        platforms.map(platform => (
          <PlatformCard
            key={platform.id}
            platform={platform}
            stores={getStoresForPlatform(platform.id)}
            onEdit={() => setEditingPlatform(platform)}
            onDelete={() => handleDeletePlatform(platform)}
            onAddStore={() => handleNewStore(platform.id)}
            onEditStore={(s) => setEditingStore(s)}
            onDeleteStore={handleDeleteStore}
            onToggleActive={handleToggleStoreActive}
          />
        ))
      )}

      {/* Platform Edit Modal */}
      {editingPlatform && (
        <div className="modal-overlay" onClick={() => setEditingPlatform(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editingPlatform.isNew ? 'เพิ่ม Platform' : 'แก้ไข Platform'}</h3>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">ชื่อ Platform</label>
                <input type="text" className="input"
                  value={editingPlatform.name}
                  onChange={(e) => setEditingPlatform({ ...editingPlatform, name: e.target.value })}
                  placeholder="เช่น Shopee, TikTok, Lazada"
                  autoFocus />
              </div>
              <div className="field">
                <label className="field-label">สี</label>
                <div className="color-grid">
                  {PLATFORM_COLORS.map(c => (
                    <button key={c}
                      className={`color-swatch ${editingPlatform.color === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() => setEditingPlatform({ ...editingPlatform, color: c })} />
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setEditingPlatform(null)}>ยกเลิก</button>
              <button className="btn btn-primary" onClick={handleSavePlatform}>
                <Icon name="check" /> {editingPlatform.isNew ? 'เพิ่ม' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Store Edit Modal */}
      {editingStore && (
        <div className="modal-overlay" onClick={() => setEditingStore(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editingStore.isNew ? 'เพิ่มร้าน' : 'แก้ไขร้าน'}</h3>
              <p className="modal-subtitle">
                {platforms.find(p => p.id === editingStore.platformId)?.name}
              </p>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">ชื่อร้าน</label>
                <input type="text" className="input"
                  value={editingStore.name}
                  onChange={(e) => setEditingStore({ ...editingStore, name: e.target.value })}
                  placeholder="เช่น Beautybooster, Vitaboosters"
                  autoFocus />
              </div>
              <div className="field">
                <label className="field-label">สี</label>
                <div className="color-grid">
                  {STORE_COLORS.map(c => (
                    <button key={c}
                      className={`color-swatch ${editingStore.color === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() => setEditingStore({ ...editingStore, color: c })} />
                  ))}
                </div>
              </div>
              <div className="field">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox"
                    checked={editingStore.active !== false}
                    onChange={(e) => setEditingStore({ ...editingStore, active: e.target.checked })} />
                  <span style={{ fontSize: 13 }}>Active — ใช้งานในระบบ</span>
                </label>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setEditingStore(null)}>ยกเลิก</button>
              <button className="btn btn-primary" onClick={handleSaveStore}>
                <Icon name="check" /> {editingStore.isNew ? 'เพิ่ม' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PlatformCard({ platform, stores, onEdit, onDelete, onAddStore, onEditStore, onDeleteStore, onToggleActive }) {
  return (
    <div className={`platform-card platform-${platform.id || 'default'}`}>
      <div className="platform-card-header-v2">
        <div className="platform-card-icon-v2">
          <Icon name={platform.icon || 'shopping-bag'} size={20} />
        </div>
        <div style={{ flex: 1, position: 'relative', zIndex: 1 }}>
          <h3 className="platform-card-name-v2">{platform.name}</h3>
          <div className="platform-card-meta-v2">
            {stores.length} ร้าน · {stores.filter(s => s.active).length} active
          </div>
        </div>
        <button className="btn btn-ghost-light btn-icon btn-sm" onClick={onEdit} title="แก้ไข platform" style={{ position: 'relative', zIndex: 1 }}>
          <Icon name="edit" size={14} />
        </button>
        <button className="btn btn-ghost-light btn-icon btn-sm" onClick={onDelete} title="ลบ platform" style={{ position: 'relative', zIndex: 1 }}>
          <Icon name="trash" size={14} />
        </button>
      </div>

      <div className="platform-stores">
        {stores.length === 0 ? (
          <div className="platform-stores-empty">
            ยังไม่มีร้านใน {platform.name}
          </div>
        ) : (
          stores.map(s => (
            <div key={s.id} className={`store-row ${!s.active ? 'inactive' : ''}`}>
              <div className="store-color-dot" style={{ background: s.color }} />
              <div style={{ flex: 1 }}>
                <div className="store-row-name">{s.name}</div>
                <div className="store-row-id">{s.id}</div>
              </div>
              <span className={`store-active-pill ${s.active ? 'active' : 'inactive'}`}>
                {s.active ? 'Active' : 'ปิด'}
              </span>
              <button className="btn btn-ghost btn-icon btn-xs" onClick={() => onToggleActive(s)} title={s.active ? 'ปิดชั่วคราว' : 'เปิด'}>
                <Icon name={s.active ? 'eye-off' : 'check'} size={12} />
              </button>
              <button className="btn btn-ghost btn-icon btn-xs" onClick={() => onEditStore(s)} title="แก้ไข">
                <Icon name="edit" size={12} />
              </button>
              <button className="btn btn-ghost btn-icon btn-xs btn-icon-danger" onClick={() => onDeleteStore(s)} title="ลบ">
                <Icon name="trash" size={12} />
              </button>
            </div>
          ))
        )}
        <button className="add-store-btn" onClick={onAddStore}>
          <Icon name="plus" size={14} /> เพิ่มร้านใน {platform.name}
        </button>
      </div>
    </div>
  );
}
