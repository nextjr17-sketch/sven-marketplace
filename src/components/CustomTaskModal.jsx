import { useState, useEffect } from 'react';
import { useMembers } from '../lib/members';
import Icon from './Icon';
import { useStores } from '../lib/stores';

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export default function CustomTaskModal({ open, onClose, onSave, initial }) {
  const { members } = useMembers();
  const { stores, getPlatform } = useStores();
  const activeStores = stores.filter(s => s.active !== false);
  const [form, setForm] = useState(getInitial(initial));

  useEffect(() => { setForm(getInitial(initial)); }, [initial, open]);

  if (!open) return null;
  const isEdit = !!initial?.id;

  const handleSubmit = () => {
    if (!form.title.trim()) return;
    // V35: restructure coupon fields into couponTemplate
    const payload = {
      title: form.title.trim(),
      description: form.description?.trim() || '',
      assignedTo: form.assignedTo || null,
      priority: form.priority || 'medium',
      dueDate: form.dueDate || null,
      requiresSubmission: !!form.requiresSubmission,
      requiresCoupon: !!form.requiresCoupon,
      couponTemplate: form.requiresCoupon ? {
        storeId: form.cpStoreId || null,
        discountType: form.cpDiscountType || 'percent',
        discountValue: parseFloat(form.cpDiscountValue) || 0,
        minSpend: parseFloat(form.cpMinSpend) || 0,
        maxUsage: form.cpMaxUsage ? parseInt(form.cpMaxUsage, 10) : null,
        scope: form.cpScope || 'shop',
        productSkus: form.cpScope === 'products' ? (form.cpProductSkus || '').trim() : '',
        startDate: form.cpStartDate || null,
        endDate: form.cpEndDate || null,
      } : null,
    };
    onSave(payload);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{isEdit ? 'แก้ไข task' : 'สร้าง task ใหม่'}</h3>
          <p className="modal-subtitle">งานเฉพาะกิจ ไม่ใช่ checklist ประจำวัน</p>
        </div>
        <div className="modal-body">
          <div className="field">
            <label className="field-label">Title <span className="text-danger">*</span></label>
            <input type="text" className="input" autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="เช่น: ทำคอนเทนต์ ZUBB 5 ตัว" />
          </div>
          <div className="field">
            <label className="field-label">Description</label>
            <textarea className="input" rows="2"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="(optional)" />
          </div>
          <div className="field-row">
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">Assign to</label>
              <select className="input"
                value={form.assignedTo || ''}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value || null })}>
                <option value="">— ไม่ระบุ —</option>
                {members.map(m => <option key={m.id} value={m.id}>{m.name} ({m.role})</option>)}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">Priority</label>
              <select className="input"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label className="field-label">Due date</label>
            <input type="date" className="input"
              value={form.dueDate || ''}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value || null })} />
          </div>

          <div className="field" style={{ marginTop: 16, padding: 12, background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox"
                checked={form.requiresSubmission}
                onChange={(e) => setForm({ ...form, requiresSubmission: e.target.checked })}
                style={{ marginTop: 3, width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary)' }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>ต้องส่งงาน + Manager review</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Member ต้อง upload Drive + paste link → รอ Manager approve
                </div>
              </div>
            </label>
          </div>

          {/* V34: Coupon-task flag */}
          <div className="field" style={{ marginTop: 8, padding: 12, background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)' }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox"
                checked={form.requiresCoupon}
                onChange={(e) => setForm({ ...form, requiresCoupon: e.target.checked })}
                style={{ marginTop: 3, width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary)' }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="ticket" size={13} /> ต้องบันทึกคูปอง
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Manager กำหนดรายละเอียด → Member กรอกแค่ชื่อ + โค้ดตอนส่งงาน
                </div>
              </div>
            </label>
          </div>
          {/* V35: Coupon template fields */}
          {form.requiresCoupon && (
            <div style={{ marginTop: 8, padding: 14, background: 'rgba(216,90,48,0.04)', border: '0.5px solid rgba(216,90,48,0.15)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#D85A30', marginBottom: 10, paddingBottom: 6, borderBottom: '0.5px solid rgba(216,90,48,0.15)' }}>
                รายละเอียดคูปอง (Manager กำหนด)
              </div>
              <div className="field" style={{ marginBottom: 10 }}>
                <label className="field-label">ร้านที่ใช้คูปอง</label>
                <select className="input" value={form.cpStoreId || ''} onChange={(e) => setForm({ ...form, cpStoreId: e.target.value || null })}>
                  <option value="">— เลือกร้าน —</option>
                  {activeStores.map(s => {
                    const p = getPlatform(s.platformId);
                    return <option key={s.id} value={s.id}>{p?.name ? `${p.name} · ` : ''}{s.name}</option>;
                  })}
                </select>
              </div>
              <div className="field-row" style={{ gridTemplateColumns: '110px 1fr 1fr', marginBottom: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">ประเภท</label>
                  <select className="input" value={form.cpDiscountType} onChange={(e) => setForm({ ...form, cpDiscountType: e.target.value })}>
                    <option value="percent">% เปอร์เซ็นต์</option><option value="amount">฿ บาท</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">มูลค่า <span className="text-danger">*</span></label>
                  <input type="number" className="input" value={form.cpDiscountValue} onChange={(e) => setForm({ ...form, cpDiscountValue: e.target.value })} placeholder={form.cpDiscountType === 'percent' ? '20' : '100'} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">ขั้นต่ำ (฿)</label>
                  <input type="number" className="input" value={form.cpMinSpend} onChange={(e) => setForm({ ...form, cpMinSpend: e.target.value })} placeholder="0" />
                </div>
              </div>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">จำนวนจำกัด</label>
                  <input type="number" className="input" value={form.cpMaxUsage} onChange={(e) => setForm({ ...form, cpMaxUsage: e.target.value })} placeholder="ว่าง = ไม่จำกัด" />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">ขอบเขต</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', border: '0.5px solid var(--border)', borderRadius: 6, cursor: 'pointer', fontSize: 11, background: form.cpScope === 'shop' ? 'var(--bg-subtle)' : 'transparent' }}>
                      <input type="radio" checked={form.cpScope === 'shop'} onChange={() => setForm({ ...form, cpScope: 'shop' })} style={{ margin: 0 }} /> ทั้งร้าน
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', border: '0.5px solid var(--border)', borderRadius: 6, cursor: 'pointer', fontSize: 11, background: form.cpScope === 'products' ? 'var(--bg-subtle)' : 'transparent' }}>
                      <input type="radio" checked={form.cpScope === 'products'} onChange={() => setForm({ ...form, cpScope: 'products' })} style={{ margin: 0 }} /> สินค้าระบุ
                    </label>
                  </div>
                </div>
              </div>
              {form.cpScope === 'products' && (
                <div className="field" style={{ marginBottom: 10 }}>
                  <label className="field-label">สินค้าที่ร่วม</label>
                  <textarea className="input" rows="2" value={form.cpProductSkus || ''} onChange={(e) => setForm({ ...form, cpProductSkus: e.target.value })}
                    placeholder="Filstim 30ml, Filstim 50ml, ..." style={{ resize: 'vertical', fontFamily: 'inherit' }} />
                </div>
              )}
              <div className="field-row">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">วันเริ่ม <span className="text-danger">*</span></label>
                  <input type="date" className="input" value={form.cpStartDate} onChange={(e) => setForm({ ...form, cpStartDate: e.target.value })} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">วันหมดอายุ <span className="text-danger">*</span></label>
                  <input type="date" className="input" value={form.cpEndDate} onChange={(e) => setForm({ ...form, cpEndDate: e.target.value })} />
                </div>
              </div>
            </div>
          )}
          {form.requiresSubmission && form.requiresCoupon && (
            <div style={{ marginTop: 8, padding: 10, background: 'var(--info-bg, #E6F1FB)', borderRadius: 'var(--radius-md)', fontSize: 11, color: 'var(--info-text, #0C447C)', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <Icon name="lightbulb" size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>Task นี้จะให้ member <strong>ส่งงาน + บันทึกคูปองในขั้นตอนเดียว</strong></span>
            </div>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={!form.title.trim()}>
            <Icon name={isEdit ? 'check' : 'plus'} />
            {isEdit ? 'บันทึก' : 'สร้าง'}
          </button>
        </div>
      </div>
    </div>
  );
}

function getInitial(initial) {
  const ct = initial?.couponTemplate || {};
  const today = new Date();
  const tISO = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const d30 = new Date(today); d30.setDate(d30.getDate() + 30);
  const d30ISO = `${d30.getFullYear()}-${String(d30.getMonth()+1).padStart(2,'0')}-${String(d30.getDate()).padStart(2,'0')}`;
  return {
    title: initial?.title || '',
    description: initial?.description || '',
    assignedTo: initial?.assignedTo || null,
    priority: initial?.priority || 'medium',
    dueDate: initial?.dueDate || '',
    requiresSubmission: initial?.requiresSubmission || false,
    requiresCoupon: initial?.requiresCoupon || false,
    cpDiscountType: ct.discountType || 'percent',
    cpStoreId: ct.storeId || '',
    cpDiscountValue: ct.discountValue || '',
    cpMinSpend: ct.minSpend || '',
    cpMaxUsage: ct.maxUsage || '',
    cpScope: ct.scope || 'shop',
    cpProductSkus: ct.productSkus || '',
    cpStartDate: ct.startDate || tISO,
    cpEndDate: ct.endDate || d30ISO,
  };
}
