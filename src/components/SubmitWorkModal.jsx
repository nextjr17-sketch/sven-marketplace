import { useState, useEffect } from 'react';
import Icon from './Icon';

// V34: SubmitWorkModal with optional coupon mode
const TODAY_ISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const ADD_DAYS = (iso, days) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const d = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export default function SubmitWorkModal({
  open, onClose, onSubmit, task, existingSubmission,
  couponMode, couponTemplate, storeContext, stores, getPlatform,
}) {
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [cpName, setCpName] = useState('');
  const [cpCode, setCpCode] = useState('');
  const [cpStoreId, setCpStoreId] = useState('');
  const [cpDiscountType, setCpDiscountType] = useState('percent');
  const [cpDiscountValue, setCpDiscountValue] = useState('');
  const [cpMinSpend, setCpMinSpend] = useState('');
  const [cpMaxUsage, setCpMaxUsage] = useState('');
  const [cpScope, setCpScope] = useState('shop');
  const [cpProductSkus, setCpProductSkus] = useState('');
  const [cpStartDate, setCpStartDate] = useState('');
  const [cpEndDate, setCpEndDate] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setLink(existingSubmission?.link || '');
      setNote(existingSubmission?.note || '');
      setCpName(task?.title || '');
      setCpCode('');
      setCpStoreId(storeContext?.storeId || '');
      setCpDiscountType('percent');
      setCpDiscountValue('');
      setCpMinSpend('');
      setCpMaxUsage('');
      setCpScope('shop');
      setCpProductSkus('');
      setCpStartDate(TODAY_ISO());
      setCpEndDate(ADD_DAYS(TODAY_ISO(), 30));
      setError('');
    }
  }, [open, existingSubmission, task, storeContext]);

  if (!open) return null;

  const isResubmit = existingSubmission?.status === 'changes_requested';
  const activeStores = (stores || []).filter(s => s.active !== false);

  const handleSubmit = () => {
    setError('');
    if (!link.trim() && !note.trim()) {
      setError('กรอก Link หรือหมายเหตุ อย่างน้อย 1 ช่อง');
      return;
    }
    const data = { link: link.trim(), note: note.trim() };

    if (couponMode) {
      if (!cpName.trim()) { setError('กรอกชื่อคูปอง'); return; }
      if (!cpCode.trim()) { setError('กรอกโค้ดคูปอง'); return; }

      // V35: Use couponTemplate from manager when available, member only provides name + code
      const ct = couponTemplate || {};
      const useTemplate = !!couponTemplate;

      const stId = useTemplate ? (storeContext?.storeId || cpStoreId) : cpStoreId;
      if (!stId && !useTemplate) { setError('เลือกร้าน'); return; }

      const dType = useTemplate ? ct.discountType : cpDiscountType;
      const dVal = useTemplate ? ct.discountValue : parseFloat(cpDiscountValue);
      if (!useTemplate && !(dVal > 0)) { setError('กรอกมูลค่าส่วนลด'); return; }

      const sDate = useTemplate ? ct.startDate : cpStartDate;
      const eDate = useTemplate ? ct.endDate : cpEndDate;
      if (!useTemplate && (!sDate || !eDate)) { setError('กรอกวันเริ่ม-วันหมดอายุ'); return; }

      const store = activeStores.find(s => s.id === (stId || storeContext?.storeId));
      data.coupon = {
        name: cpName.trim(),
        code: cpCode.trim().toUpperCase(),
        storeId: stId || storeContext?.storeId || '',
        platformId: store?.platformId || ct.platformId || '',
        discountType: dType || 'percent',
        discountValue: parseFloat(dVal) || 0,
        minSpend: useTemplate ? (ct.minSpend || 0) : (cpMinSpend ? parseFloat(cpMinSpend) : 0),
        maxUsage: useTemplate ? (ct.maxUsage || null) : (cpMaxUsage ? parseInt(cpMaxUsage, 10) : null),
        scope: useTemplate ? (ct.scope || 'shop') : cpScope,
        productSkus: useTemplate ? (ct.productSkus || '') : (cpScope === 'products' ? cpProductSkus.trim() : ''),
        startDate: sDate || '',
        endDate: eDate || '',
      };
    }
    onSubmit(data);
  };

  const fixedStore = storeContext?.storeId ? activeStores.find(s => s.id === storeContext.storeId) : null;
  const fixedPlatform = fixedStore && getPlatform ? getPlatform(fixedStore.platformId) : null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal ${couponMode ? 'modal-coupon' : ''}`} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">
            {couponMode ? (isResubmit ? 'ส่งงาน + คูปอง อีกครั้ง' : 'ส่งงาน + บันทึกคูปอง') : (isResubmit ? 'ส่งงานอีกครั้ง' : 'ส่งงาน')}
          </h3>
          <p className="modal-subtitle">
            {fixedPlatform && fixedStore ? `${fixedPlatform.name} · ${fixedStore.name} · ` : ''}
            {task?.title || ''}
          </p>
        </div>

        <div className="modal-body">
          {isResubmit && existingSubmission?.reviewComment && (
            <div className="comment-box" style={{ marginBottom: 16 }}>
              <strong>Manager comment:</strong>
              <div style={{ marginTop: 4 }}>{existingSubmission.reviewComment}</div>
            </div>
          )}

          {error && <div className="cp-form-error">{error}</div>}

          <div className="modal-section-h">
            <Icon name="send" size={11} /> หลักฐานการทำงาน
          </div>

          <div className="alert alert-info" style={{ marginBottom: 12, fontSize: 12 }}>
            <Icon name="alert" size={14} />
            <span>Upload งานขึ้น Google Drive (หรือ screenshot) → copy link มาวางด้านล่าง</span>
          </div>

          <div className="field">
            <label className="field-label">Link / URL <span className="text-danger">*</span></label>
            <input
              type="url"
              className="input"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://drive.google.com/... หรือ https://shopee.co.th/..."
              autoFocus
            />
            <p style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 4 }}>
              ตั้ง share permission เป็น "Anyone with the link" ก่อนวาง
            </p>
          </div>

          <div className="field">
            <label className="field-label">หมายเหตุ</label>
            <textarea
              className="input"
              rows="2"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="อธิบายงานที่ส่ง (optional)"
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>

          {couponMode && couponTemplate && (
            <div className="coupon-section">
              <div className="modal-section-h">
                <Icon name="ticket" size={11} /> บันทึกคูปอง
              </div>
              <div className="field-row" style={{ marginBottom: 10 }}>
                <div className="field">
                  <label className="field-label">ชื่อคูปอง <span className="text-danger">*</span></label>
                  <input type="text" className="input" value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="เช่น Filstim 20% ขั้นต่ำ 700" />
                </div>
                <div className="field">
                  <label className="field-label">โค้ด <span className="text-danger">*</span></label>
                  <input type="text" className="input" value={cpCode} onChange={(e) => setCpCode(e.target.value.toUpperCase())} placeholder="BEAUB60" style={{ fontFamily: 'monospace', textTransform: 'uppercase' }} />
                </div>
              </div>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-subtle)', marginBottom: 6 }}>
                รายละเอียดจาก Manager (แก้ไม่ได้)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 6 }}>
                <div className="cp-locked-pill">{couponTemplate.discountType === 'amount' ? `฿${couponTemplate.discountValue}` : `${couponTemplate.discountValue}%`}</div>
                <div className="cp-locked-pill">ขั้นต่ำ ฿{couponTemplate.minSpend || 0}</div>
                <div className="cp-locked-pill">{couponTemplate.scope === 'products' ? 'สินค้าระบุ' : 'ทั้งร้าน'}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <div className="cp-locked-pill">เริ่ม {couponTemplate.startDate || '—'}</div>
                <div className="cp-locked-pill">ถึง {couponTemplate.endDate || '—'}</div>
              </div>
              {couponTemplate.maxUsage && (
                <div style={{ marginTop: 6 }}><div className="cp-locked-pill" style={{ width: 'fit-content' }}>จำกัด {couponTemplate.maxUsage} ใบ</div></div>
              )}
            </div>
          )}

          {couponMode && !couponTemplate && (
            <div className="coupon-section">
              <div className="modal-section-h">
                <Icon name="ticket" size={11} /> รายละเอียดคูปอง
              </div>
              <div className="field-row">
                <div className="field">
                  <label className="field-label">ชื่อคูปอง <span className="text-danger">*</span></label>
                  <input type="text" className="input" value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="เช่น Filstim 20% ขั้นต่ำ 700" />
                </div>
                <div className="field">
                  <label className="field-label">โค้ด <span className="text-danger">*</span></label>
                  <input type="text" className="input" value={cpCode} onChange={(e) => setCpCode(e.target.value.toUpperCase())} placeholder="BEAUB60" style={{ fontFamily: 'monospace', textTransform: 'uppercase' }} />
                </div>
              </div>
              {!fixedStore && (
                <div className="field">
                  <label className="field-label">ร้าน <span className="text-danger">*</span></label>
                  <select className="input" value={cpStoreId} onChange={(e) => setCpStoreId(e.target.value)}>
                    <option value="">— เลือกร้าน —</option>
                    {activeStores.map(s => { const p = getPlatform ? getPlatform(s.platformId) : null; return <option key={s.id} value={s.id}>{p?.name ? `${p.name} · ` : ''}{s.name}</option>; })}
                  </select>
                </div>
              )}
              <div className="field-row" style={{ gridTemplateColumns: '110px 1fr 1fr' }}>
                <div className="field"><label className="field-label">ประเภท</label><select className="input" value={cpDiscountType} onChange={(e) => setCpDiscountType(e.target.value)}><option value="percent">% ลด</option><option value="amount">฿ ลด</option></select></div>
                <div className="field"><label className="field-label">มูลค่า <span className="text-danger">*</span></label><input type="number" className="input" value={cpDiscountValue} onChange={(e) => setCpDiscountValue(e.target.value)} placeholder={cpDiscountType === 'percent' ? '20' : '100'} /></div>
                <div className="field"><label className="field-label">ขั้นต่ำ ฿</label><input type="number" className="input" value={cpMinSpend} onChange={(e) => setCpMinSpend(e.target.value)} placeholder="700" /></div>
              </div>
              <div className="field-row">
                <div className="field"><label className="field-label">จำนวนจำกัด</label><input type="number" className="input" value={cpMaxUsage} onChange={(e) => setCpMaxUsage(e.target.value)} placeholder="10000" /></div>
                <div className="field"><label className="field-label">ขอบเขต</label><select className="input" value={cpScope} onChange={(e) => setCpScope(e.target.value)}><option value="shop">ทั้งร้าน</option><option value="products">สินค้าระบุ</option></select></div>
              </div>
              <div className="field-row">
                <div className="field"><label className="field-label">วันเริ่ม <span className="text-danger">*</span></label><input type="date" className="input" value={cpStartDate} onChange={(e) => setCpStartDate(e.target.value)} /></div>
                <div className="field"><label className="field-label">วันหมดอายุ <span className="text-danger">*</span></label><input type="date" className="input" value={cpEndDate} onChange={(e) => setCpEndDate(e.target.value)} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn btn-accent" onClick={handleSubmit}>
            <Icon name="send" />
            {couponMode ? (isResubmit ? 'ส่งใหม่ + อัปเดตคูปอง' : 'ส่งงาน + บันทึกคูปอง') : (isResubmit ? 'ส่งอีกครั้ง' : 'ส่งงาน')}
          </button>
        </div>
      </div>
    </div>
  );
}
