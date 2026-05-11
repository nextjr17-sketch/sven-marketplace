import { useState, useRef, useEffect } from 'react';
import Icon from './Icon';

/**
 * Compact store check summary — replaces the per-store pills row.
 * Shows "🏪 4 ร้าน · 2 เสร็จ ▾" — clicking opens a popover to toggle each store.
 *
 * V29 BUG #2 fix: Uses fixed positioning + auto-flip (same pattern as AssignDropdown v27)
 * to avoid clipping by parent containers with overflow hidden.
 */
export default function StoreCheckSummary({ stores, storeState, getPlatform, onToggle, disabled }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const POPOVER_WIDTH = 280;
    const POPOVER_HEIGHT = Math.min(80 + (stores?.length || 0) * 38 + 48, 400);
    const margin = 4;
    let top = rect.bottom + margin;
    let left = rect.left;
    if (top + POPOVER_HEIGHT > window.innerHeight - 8) {
      top = rect.top - POPOVER_HEIGHT - margin;
    }
    if (left + POPOVER_WIDTH > window.innerWidth - 8) {
      left = window.innerWidth - POPOVER_WIDTH - 8;
    }
    if (left < 8) left = 8;
    setPos({ top, left });
  }, [open, stores]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target) &&
          btnRef.current && !btnRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onScroll = () => setOpen(false);
    const onKeydown = (e) => { if (e.key === 'Escape') setOpen(false); };

    const t = setTimeout(() => document.addEventListener('mousedown', onClick), 0);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKeydown);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKeydown);
    };
  }, [open]);

  if (!stores || stores.length === 0) return null;

  const total = stores.length;
  const done = stores.filter(s => storeState[s.id] === true).length;
  const allDone = done === total;
  const someDone = done > 0 && done < total;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`store-check-summary-btn ${allDone ? 'all-done' : someDone ? 'partial' : ''}`}
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        disabled={disabled}
        title={`${done}/${total} ร้านเสร็จ — คลิกเพื่อจัดการ`}
      >
        <Icon name="store" size={11} />
        <span className="scs-text">
          <span className="scs-num">{done}/{total}</span> ร้าน
        </span>
        <Icon name="chevron-down" size={10} />
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="store-check-summary-popover"
          style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="scs-popover-header">
            <span>เลือกร้านที่ทำเสร็จ</span>
            <span className="scs-popover-count">{done}/{total}</span>
          </div>
          <div className="scs-popover-list">
            {stores.map(s => {
              const checked = storeState[s.id] === true;
              const platform = getPlatform ? getPlatform(s.platformId) : null;
              return (
                <label key={s.id} className={`scs-row ${checked ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(e) => onToggle(s.id, e.target.checked)}
                  />
                  <span className="scs-row-dot" style={{ background: s.color }} />
                  <span className="scs-row-platform">{platform?.name || ''}</span>
                  <span className="scs-row-name">{s.name}</span>
                  {checked && <Icon name="check" size={12} className="scs-row-check" />}
                </label>
              );
            })}
          </div>
          <div className="scs-popover-footer">
            <button
              type="button"
              className="scs-bulk-btn"
              onClick={() => stores.forEach(s => onToggle(s.id, true))}
              disabled={disabled || allDone}
            >
              ทุกร้าน
            </button>
            <button
              type="button"
              className="scs-bulk-btn"
              onClick={() => stores.forEach(s => onToggle(s.id, false))}
              disabled={disabled || done === 0}
            >
              ล้างทั้งหมด
            </button>
          </div>
        </div>
      )}
    </>
  );
}
