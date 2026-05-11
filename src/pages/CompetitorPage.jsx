import { useEffect, useState } from 'react';
import {
  competitorsCol, addCompetitor, updateCompetitor, deleteCompetitor,
  onSnapshot, query, orderBy,
} from '../lib/firestore';
import { useToast } from '../lib/toast';
import { useSeat } from '../lib/seat';
import { useMembers } from '../lib/members';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';

function calcDiff(t, o) {
  const tp = parseFloat(t) || 0;
  const op = parseFloat(o) || 0;
  if (tp <= 0 || op <= 0) return null;
  return (op - tp) / tp;
}
function diffClass(d) {
  if (d === null) return 'pill-neutral';
  if (d > 0.05) return 'pill-danger';
  if (d < -0.05) return 'pill-success';
  return 'pill-warning';
}
function diffText(d) {
  if (d === null) return '—';
  return (d * 100).toFixed(1) + '%';
}

export default function CompetitorPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const confirm = useConfirm();
  const { seatId } = useSeat();
  const { members } = useMembers();

  useEffect(() => {
    const q = query(competitorsCol(), orderBy('createdAt', 'asc'));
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
      await addCompetitor({ shop: '', sku: '', their_price: 0, our_price: 0, promo: '', notes: '' }, seatId);
    } catch (e) { toast('Error'); }
  };

  const handleUpdate = async (id, field, value) => {
    try { await updateCompetitor(id, { [field]: value }, seatId); }
    catch (e) { toast('Error'); }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'ลบรายการนี้?',
      message: 'ข้อมูลคู่แข่งจะถูกลบถาวร',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try { await deleteCompetitor(id); toast('ลบแล้ว'); }
    catch (e) { toast('Error'); }
  };

  if (loading) return <div className="loading"><div className="spinner" /> Loading...</div>;

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="trending" size={12} /> 06 · Competitor</p>
        <h1 className="page-title">Competitor tracking</h1>
        <p className="page-subtitle">ติดตามราคาคู่แข่ง · ส่วนต่างคำนวณอัตโนมัติ</p>
      </div>

      <div className="alert alert-warning">
        <Icon name="alert" size={16} />
        <span>หากคู่แข่งตัดราคาต่ำกว่า MAP เกิน 10% — รายงานบริษัทแม่ทันที</span>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <span className="text-muted" style={{ fontSize: 12 }}>{items.length} รายการ</span>
        </div>
        <div className="toolbar-right">
          <button className="btn btn-primary" onClick={handleAdd}>
            <Icon name="plus" /> เพิ่มรายการ
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="trending" size={24} /></div>
          <p className="empty-title">ยังไม่มีรายการ</p>
          <p className="empty-desc">เพิ่มคู่แข่งเพื่อเริ่มติดตามราคา</p>
          <button className="btn btn-accent" onClick={handleAdd}>
            <Icon name="plus" /> เพิ่มรายการ
          </button>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>#</th>
              <th>Competitor</th>
              <th>SKU</th>
              <th style={{ width: 110 }}>Their</th>
              <th style={{ width: 110 }}>Our</th>
              <th style={{ width: 90 }}>Diff</th>
              <th>Promotion</th>
              <th>Notes</th>
              <th style={{ width: 100 }}>Last edit</th>
              <th style={{ width: 50 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const diff = calcDiff(item.their_price, item.our_price);
              const editor = members.find(m => m.id === item.lastEditBy);
              return (
                <tr key={item.id}>
                  <td className="cell-readonly cell-row-num">{String(idx + 1).padStart(2, '0')}</td>
                  <td><DebouncedInput initialValue={item.shop || ''} onBlur={(v) => handleUpdate(item.id, 'shop', v)} placeholder="Shop name" /></td>
                  <td><DebouncedInput initialValue={item.sku || ''} onBlur={(v) => handleUpdate(item.id, 'sku', v)} placeholder="SKU" /></td>
                  <td><DebouncedInput type="number" initialValue={item.their_price || 0} onBlur={(v) => handleUpdate(item.id, 'their_price', parseFloat(v) || 0)} /></td>
                  <td><DebouncedInput type="number" initialValue={item.our_price || 0} onBlur={(v) => handleUpdate(item.id, 'our_price', parseFloat(v) || 0)} /></td>
                  <td className="cell-readonly"><span className={`pill ${diffClass(diff)}`}>{diffText(diff)}</span></td>
                  <td><DebouncedInput initialValue={item.promo || ''} onBlur={(v) => handleUpdate(item.id, 'promo', v)} placeholder="—" /></td>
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
