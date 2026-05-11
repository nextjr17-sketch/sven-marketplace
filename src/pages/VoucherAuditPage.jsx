import { useEffect, useState } from 'react';
import {
  vouchersCol, addVoucher, updateVoucher, deleteVoucher,
  onSnapshot, query, orderBy,
} from '../lib/firestore';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import { useSeat } from '../lib/seat';
import { useMembers } from '../lib/members';
import Icon from '../components/Icon';

const TYPES = ['Store Voucher', 'Shipping Subsidy', 'Affiliate', 'Campaign', 'Bundle', 'Other'];
const RECS = ['', 'Keep', 'Scale Up', 'Reduce', 'Discontinue', 'Review'];

function calcRoi(rev, cost) {
  const r = parseFloat(rev) || 0;
  const c = parseFloat(cost) || 0;
  if (c <= 0) return null;
  return (r - c) / c;
}

function roiClass(roi) {
  if (roi === null) return 'pill-neutral';
  if (roi < 0.5) return 'pill-danger';
  if (roi < 1.5) return 'pill-warning';
  return 'pill-success';
}

function roiText(roi) {
  if (roi === null) return '—';
  return (roi * 100).toFixed(1) + '%';
}

export default function VoucherAuditPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const confirm = useConfirm();
  const { seatId } = useSeat();
  const { members } = useMembers();

  useEffect(() => {
    const q = query(vouchersCol(), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      setItems(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  const handleAdd = async () => {
    try {
      await addVoucher({
        name: '', type: 'Store Voucher', discount: '',
        revenue: 0, cost: 0, recommendation: '', notes: '',
      }, seatId);
    } catch (e) { toast('Error'); }
  };

  const handleUpdate = async (id, field, value) => {
    try { await updateVoucher(id, { [field]: value }, seatId); }
    catch (e) { toast('Error'); }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'ลบรายการนี้?',
      message: 'ข้อมูล voucher จะถูกลบถาวร',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try { await deleteVoucher(id); toast('ลบแล้ว'); }
    catch (e) { toast('Error'); }
  };

  if (loading) return <div className="loading"><div className="spinner" /> Loading...</div>;

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="ticket" size={12} /> 05 · Voucher audit</p>
        <h1 className="page-title">Voucher & promotion audit</h1>
        <p className="page-subtitle">ตรวจสอบ ROI ของ voucher · ROI คำนวณอัตโนมัติ</p>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <span className="text-muted" style={{ fontSize: 12 }}>{items.length} รายการ</span>
        </div>
        <div className="toolbar-right">
          <button className="btn btn-primary" onClick={handleAdd}>
            <Icon name="plus" /> เพิ่ม voucher
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="ticket" size={24} /></div>
          <p className="empty-title">ยังไม่มีรายการ</p>
          <p className="empty-desc">เพิ่ม voucher ตัวแรกเพื่อเริ่มติดตาม ROI</p>
          <button className="btn btn-accent" onClick={handleAdd}>
            <Icon name="plus" /> เพิ่ม voucher
          </button>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>#</th>
              <th>Promotion</th>
              <th style={{ width: 130 }}>Type</th>
              <th style={{ width: 100 }}>Discount</th>
              <th style={{ width: 130 }}>Revenue</th>
              <th style={{ width: 110 }}>Cost</th>
              <th style={{ width: 90 }}>ROI</th>
              <th style={{ width: 130 }}>Recommendation</th>
              <th>Notes</th>
              <th style={{ width: 100 }}>Last edit</th>
              <th style={{ width: 50 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const roi = calcRoi(item.revenue, item.cost);
              const editor = members.find(m => m.id === item.lastEditBy);
              return (
                <tr key={item.id}>
                  <td className="cell-readonly cell-row-num">{String(idx + 1).padStart(2, '0')}</td>
                  <td><DebouncedInput initialValue={item.name || ''} onBlur={(v) => handleUpdate(item.id, 'name', v)} placeholder="Promotion name" /></td>
                  <td>
                    <select value={item.type || 'Store Voucher'} onChange={(e) => handleUpdate(item.id, 'type', e.target.value)}>
                      {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </td>
                  <td><DebouncedInput initialValue={item.discount || ''} onBlur={(v) => handleUpdate(item.id, 'discount', v)} placeholder="—" /></td>
                  <td><DebouncedInput type="number" initialValue={item.revenue || 0} onBlur={(v) => handleUpdate(item.id, 'revenue', parseFloat(v) || 0)} /></td>
                  <td><DebouncedInput type="number" initialValue={item.cost || 0} onBlur={(v) => handleUpdate(item.id, 'cost', parseFloat(v) || 0)} /></td>
                  <td className="cell-readonly"><span className={`pill ${roiClass(roi)}`}>{roiText(roi)}</span></td>
                  <td>
                    <select value={item.recommendation || ''} onChange={(e) => handleUpdate(item.id, 'recommendation', e.target.value)}>
                      {RECS.map(r => <option key={r} value={r}>{r || '—'}</option>)}
                    </select>
                  </td>
                  <td><DebouncedInput initialValue={item.notes || ''} onBlur={(v) => handleUpdate(item.id, 'notes', v)} placeholder="—" /></td>
                  <td className="cell-readonly text-subtle" style={{ fontSize: 11 }}>
                    {editor ? editor.name : '—'}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button className="btn btn-ghost btn-icon btn-sm" onClick={() => handleDelete(item.id)}>
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="section-header" style={{ marginTop: 32 }}>
        <h3>Decision guidelines</h3>
      </div>
      <div className="rules-list">
        <div className="rule-row" style={{ gridTemplateColumns: '200px 1fr' }}>
          <div className="rule-trigger">ROI &lt; 50%</div>
          <div className="rule-action">Discontinue หรือลดงบทันที</div>
        </div>
        <div className="rule-row" style={{ gridTemplateColumns: '200px 1fr' }}>
          <div className="rule-trigger">ROI 50% – 150%</div>
          <div className="rule-action">Keep — แต่หาวิธี optimize</div>
        </div>
        <div className="rule-row" style={{ gridTemplateColumns: '200px 1fr' }}>
          <div className="rule-trigger">ROI &gt; 150%</div>
          <div className="rule-action">Scale up — เพิ่มงบ</div>
        </div>
      </div>
    </>
  );
}

function DebouncedInput({ initialValue, onBlur, type = 'text', ...props }) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => { setValue(initialValue); }, [initialValue]);
  return (
    <input {...props} type={type} value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => { if (String(value) !== String(initialValue)) onBlur(value); }} />
  );
}
