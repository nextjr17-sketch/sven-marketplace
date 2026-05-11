import { useState, useEffect } from 'react';
import Icon from './Icon';

// V33: Modal to create/edit a coupon record.
// Used by:
//   - MyTasksPage: when member ticks a `requiresCoupon` task → opens form pre-filled with task context
//   - CouponsPage: standalone create / edit
//
// Props:
//   open: bool
//   onClose: () => void
//   onSave: (data) => Promise<void>  // returns when save complete
//   initial: existing coupon (for edit) or { storeId, sourceTaskId, ... } (for new)
//   stores: array of store objects from useStores
//   getPlatform: (platformId) => platform | null
//   contextLabel: optional string shown in header (e.g. "Shopee · Beautybooster · จาก task ...")

const TODAY_ISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const PLUS_DAYS_ISO = (n) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export default function CouponFormModal({
  open, onClose, onSave, initial, stores, getPlatform, contextLabel, lockStore,
}) {
  const [form, setForm] = useState(getDefault(initial));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(getDefault(initial));
      setError('');
      setSaving(false);
    }
  }, [open, initial]);

  if (!open) return null;
  const isEdit = !!initial?.id;
  const hasTemplate = !!initial?._hasTemplate; // V35: manager-set template → lock fields

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อคูปอง'); return; }
    if (!form.code.trim()) { setError('กรุณากรอกโค้ด'); return; }
    if (!form.storeId) { setError('กรุณาเลือกร้าน'); return; }
    const v = parseFloat(form.discountValue);
    if (!(v > 0)) { setError('มูลค่าส่วนลดต้อง > 0'); return; }
    if (form.discountType === 'percent' && v > 100) { setError('% ลดต้อง ≤ 100'); return; }
    if (!form.startDate) { setError('กรุณาเลือกวันเริ่ม'); return; }
    if (!form.endDate) { setError('กรุณาเลือกวันหมดอายุ'); return; }
    if (form.endDate < form.startDate) { setError('วันหมดอายุต้องไม่ก่อนวันเริ่ม'); return; }

    const store = stores.find(s => s.id === form.storeId);
    const platformId = store?.platformId || null;

    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      storeId: form.storeId,
      platformId,
      discountType: form.discountType,
      discountValue: v,
      minSpend: form.minSpend ? parseFloat(form.minSpend) : null,
      maxUsage: form.maxUsage ? parseInt(form.maxUsage, 10) : null,
      scope: form.scope,
      productSkus: form.scope === 'products' ? form.productSkus.trim() : '',
      startDate: form.startDate,
      endDate: form.endDate,
      // Source link (preserved on edit, set on create from task)
      sourceTaskId: initial?.sourceTaskId || null,
      sourceInstanceId: initial?.sourceInstanceId || null,
      sourceType: initial?.sourceType || null,
      sourceStoreId: initial?.sourceStoreId || form.storeId,
    };

    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch (e) {
      console.error(e);
      setError('บันทึกไม่สำเร็จ — ลองอีกครั้ง');
      setSaving(false);
    }
  };

  // Active stores for select
  const activeStores = (stores || []).filter(s => s.active !== false);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-coupon" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{isEdit ? 'แก้ไขคูปอง' : 'บันทึกคูปองใหม่'}</h3>
          {contextLabel && <p className="modal-subtitle">{contextLabel}</p>}
        </div>

        <div className="modal-body" style={{ padding: 0 }}>
          {error && (
            <div className="cp-form-error" style={{ margin: '16px 20px 0' }}>
              <Icon name="alert" size={12} /> {error}
            </div>
          )}

          {/* Section 1: Member input */}
          <div style={{ padding: '16px 20px', borderBottom: '0.5px solid var(--border)' }}>
            <div className="cpmodal-sec-h">
              <Icon name="edit" size={13} className="cpmodal-sec-icon" />
              <span className="cpmodal-sec-label">กรอกข้อมูล</span>
              {hasTemplate && <span className="cpmodal-tag cpmodal-tag-member"><Icon name="user" size={10} /> Member</span>}
            </div>
            <div className="field-row">
              <div className="field" style={{ flex: 2, marginBottom: 0 }}>
                <label className="field-label">ชื่อคูปอง <span className="text-danger">*</span></label>
                <input type="text" className="input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="เช่น Filstim ขั้นต่ำ 700 บาท ลด 20%" />
              </div>
              <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                <label className="field-label">โค้ด <span className="text-danger">*</span></label>
                <input type="text" className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="BEAUB60" maxLength={20} style={{ fontFamily: 'monospace', textTransform: 'uppercase' }} />
              </div>
            </div>
            {!hasTemplate && (
              <div className="field" style={{ marginTop: 10 }}>
                <label className="field-label">ร้าน <span className="text-danger">*</span></label>
                <select className="input" value={form.storeId} onChange={(e) => setForm({ ...form, storeId: e.target.value })} disabled={lockStore || (!!initial?.storeId && !isEdit)}>
                  <option value="">— เลือกร้าน —</option>
                  {activeStores.map(s => { const p = getPlatform ? getPlatform(s.platformId) : null; return <option key={s.id} value={s.id}>{p?.name ? `${p.name} · ` : ''}{s.name}</option>; })}
                </select>
              </div>
            )}
          </div>

          {/* Section 2: Manager brief (locked) or full form */}
          {hasTemplate ? (
            <div style={{ padding: '16px 20px' }}>
              <div className="cpmodal-sec-h">
                <Icon name="lock" size={13} className="cpmodal-sec-icon" style={{ opacity: 0.4 }} />
                <span className="cpmodal-sec-label" style={{ color: 'var(--text-subtle)' }}>Brief จาก Manager</span>
                <span className="cpmodal-tag cpmodal-tag-manager"><Icon name="crown" size={10} /> Manager</span>
              </div>
              <div className="field">
                <label className="field-label">ร้าน</label>
                <div className="cpmodal-locked">{(() => { const s = activeStores.find(st => st.id === form.storeId); const p = s && getPlatform ? getPlatform(s.platformId) : null; return s ? `${p?.name ? p.name + ' · ' : ''}${s.name}` : form.storeId || '—'; })()}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div>
              </div>
              <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginBottom: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">ส่วนลด</label><div className="cpmodal-locked">{form.discountType === 'amount' ? `฿ ${form.discountValue}` : `${form.discountValue}%`}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">ขั้นต่ำ</label><div className="cpmodal-locked">฿ {form.minSpend || 0}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">จำนวน</label><div className="cpmodal-locked">{form.maxUsage || 'ไม่จำกัด'}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
              </div>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">ขอบเขต</label><div className="cpmodal-locked">{form.scope === 'products' ? 'สินค้าระบุ' : 'ทั้งร้าน'}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
                {form.scope === 'products' && form.productSkus && (<div className="field" style={{ marginBottom: 0 }}><label className="field-label">สินค้าที่ร่วม</label><div className="cpmodal-locked">{form.productSkus}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>)}
              </div>
              <div className="field-row">
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">วันเริ่ม</label><div className="cpmodal-locked">{form.startDate || '—'}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
                <div className="field" style={{ marginBottom: 0 }}><label className="field-label">หมดอายุ</label><div className="cpmodal-locked">{form.endDate || '—'}<Icon name="lock" size={11} className="cpmodal-locked-icon" /></div></div>
              </div>
            </div>
          ) : (
            <div style={{ padding: '16px 20px' }}>
              <div className="field-row">
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">ประเภทส่วนลด</label><select className="input" value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}><option value="percent">% เปอร์เซ็นต์</option><option value="amount">฿ จำนวนเงิน</option></select></div>
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">มูลค่า <span className="text-danger">*</span></label><input type="number" className="input" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} placeholder={form.discountType === 'percent' ? '20' : '700'} min="0" step="any" /></div>
              </div>
              <div className="field-row">
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">ยอดขั้นต่ำ (฿)</label><input type="number" className="input" value={form.minSpend} onChange={(e) => setForm({ ...form, minSpend: e.target.value })} placeholder="0 = ไม่กำหนด" min="0" /></div>
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">จำนวนคูปอง (จำกัด)</label><input type="number" className="input" value={form.maxUsage} onChange={(e) => setForm({ ...form, maxUsage: e.target.value })} placeholder="ว่าง = ไม่จำกัด" min="0" /></div>
              </div>
              <div className="field"><label className="field-label">ขอบเขต</label><div className="cp-scope-row"><label className={`cp-scope-opt ${form.scope === 'shop' ? 'active' : ''}`}><input type="radio" name="scope" checked={form.scope === 'shop'} onChange={() => setForm({ ...form, scope: 'shop' })} /> ทั้งร้าน</label><label className={`cp-scope-opt ${form.scope === 'products' ? 'active' : ''}`}><input type="radio" name="scope" checked={form.scope === 'products'} onChange={() => setForm({ ...form, scope: 'products' })} /> สินค้าระบุ</label></div></div>
              {form.scope === 'products' && (<div className="field"><label className="field-label">SKU / รายการสินค้าที่ร่วม</label><textarea className="input" rows="3" value={form.productSkus} onChange={(e) => setForm({ ...form, productSkus: e.target.value })} placeholder="Filstim 30ml, Oh lala 50ml, ..." style={{ height: 'auto', resize: 'vertical', fontFamily: 'inherit' }} /></div>)}
              <div className="field-row">
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">วันเริ่ม <span className="text-danger">*</span></label><input type="date" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
                <div className="field" style={{ flex: 1, marginBottom: 0 }}><label className="field-label">วันหมดอายุ <span className="text-danger">*</span></label><input type="date" className="input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn" onClick={onClose} disabled={saving}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            <Icon name={isEdit ? 'check' : 'plus'} />
            {saving ? 'กำลังบันทึก...' : (isEdit ? 'บันทึกการแก้ไข' : 'บันทึกคูปอง')}
          </button>
        </div>
      </div>
    </div>
  );
}

function getDefault(initial) {
  return {
    name: initial?.name || '',
    code: initial?.code || '',
    storeId: initial?.storeId || '',
    discountType: initial?.discountType || 'percent',
    discountValue: initial?.discountValue != null ? String(initial.discountValue) : '',
    minSpend: initial?.minSpend != null ? String(initial.minSpend) : '',
    maxUsage: initial?.maxUsage != null ? String(initial.maxUsage) : '',
    scope: initial?.scope || 'shop',
    productSkus: initial?.productSkus || '',
    startDate: initial?.startDate || TODAY_ISO(),
    endDate: initial?.endDate || PLUS_DAYS_ISO(30),
  };
}
