import { useStores } from '../lib/stores';
import Icon from './Icon';

// Selector for "appliesTo" field in tasks
// Modes:
// - 'all': applies to all active stores (default)
// - 'select': pick specific stores (returns array of storeIds)
//
// Note: special tokens like 'platform:shopee' could be added later
// but for simplicity we just store storeIds directly
export default function AppliesToSelector({ value, onChange }) {
  const { platforms, stores } = useStores();

  // value can be: undefined | 'all' | string[]
  const isAll = !value || value === 'all';
  const selected = Array.isArray(value) ? value : [];

  const setMode = (mode) => {
    if (mode === 'all') onChange('all');
    else if (mode === 'select') {
      // If switching from 'all' to 'select', start with all stores selected
      onChange(stores.filter(s => s.active).map(s => s.id));
    }
  };

  const toggleStore = (storeId) => {
    if (selected.includes(storeId)) {
      onChange(selected.filter(id => id !== storeId));
    } else {
      onChange([...selected, storeId]);
    }
  };

  const toggleAllInPlatform = (platformId) => {
    const platformStores = stores.filter(s => s.platformId === platformId);
    const allSelected = platformStores.every(s => selected.includes(s.id));
    if (allSelected) {
      onChange(selected.filter(id => !platformStores.find(s => s.id === id)));
    } else {
      const toAdd = platformStores.filter(s => !selected.includes(s.id)).map(s => s.id);
      onChange([...selected, ...toAdd]);
    }
  };

  return (
    <div className="applies-to-selector">
      <div className="applies-to-mode">
        <button type="button" className={isAll ? 'active' : ''} onClick={() => setMode('all')}>
          ✓ ทุกร้าน (auto)
        </button>
        <button type="button" className={!isAll ? 'active' : ''} onClick={() => setMode('select')}>
          เลือกร้านเอง
        </button>
      </div>

      {isAll ? (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '4px 8px', background: 'var(--bg-subtle)', borderRadius: 6 }}>
          Task นี้จะ apply กับร้าน active ทั้งหมด ({stores.filter(s => s.active).length} ร้าน) — ถ้ามีเพิ่ม store ใหม่ก็ apply ด้วย
        </div>
      ) : (
        <>
          {platforms.map(platform => {
            const platformStores = stores.filter(s => s.platformId === platform.id);
            if (platformStores.length === 0) return null;
            const allSel = platformStores.every(s => selected.includes(s.id));
            const someSel = platformStores.some(s => selected.includes(s.id));

            return (
              <div key={platform.id} className="applies-to-platform-group">
                <div className="applies-to-platform-header">
                  <input
                    type="checkbox"
                    checked={allSel}
                    ref={el => el && (el.indeterminate = !allSel && someSel)}
                    onChange={() => toggleAllInPlatform(platform.id)}
                  />
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: platform.color, display: 'inline-block' }} />
                  <span>{platform.name}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-subtle)' }}>
                    {platformStores.filter(s => selected.includes(s.id)).length}/{platformStores.length}
                  </span>
                </div>
                {platformStores.map(s => (
                  <label key={s.id} className="applies-to-store-row">
                    <input
                      type="checkbox"
                      checked={selected.includes(s.id)}
                      onChange={() => toggleStore(s.id)}
                    />
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, display: 'inline-block' }} />
                    <span>{s.name}</span>
                    {!s.active && <span style={{ fontSize: 10, color: 'var(--text-subtle)', marginLeft: 'auto' }}>ปิดอยู่</span>}
                  </label>
                ))}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
