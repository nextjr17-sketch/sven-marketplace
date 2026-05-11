import { useState, useEffect } from 'react';
import Icon from './Icon';

// Daily briefing — a per-instance note from Manager to team
// Saved in instance.meta.briefing
// Manager: editable textarea (saves on blur)
// Member: read-only
export default function DailyBriefing({ briefing, isManager, onSave, type }) {
  const [value, setValue] = useState(briefing || '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setValue(briefing || ''); }, [briefing]);

  const handleSave = async () => {
    if (value === briefing) { setEditing(false); return; }
    setSaving(true);
    try {
      await onSave(value);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  const label = type === 'daily' ? 'บรีฟวันนี้'
    : type === 'weekly' ? 'บรีฟสัปดาห์นี้'
    : type === 'monthly' ? 'บรีฟเดือนนี้'
    : type === 'campaign' ? 'บรีฟแคมเปญ'
    : 'บรีฟ';

  // Member: hide if no briefing exists
  if (!isManager && !briefing) return null;

  return (
    <div className="briefing-box">
      <div className="briefing-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="alert" size={14} />
          <span className="briefing-label">{label}</span>
        </div>
        {isManager && !editing && (
          <button className="btn btn-ghost btn-xs" onClick={() => setEditing(true)}>
            <Icon name="edit" size={12} /> {briefing ? 'แก้' : '+ เขียน'}
          </button>
        )}
      </div>

      {editing ? (
        <div>
          <textarea
            className="input"
            rows="3"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="เช่น: วันนี้เน้น ZUBB เพราะ Live เย็น 18:00 / มี Mega Sale วันที่ 5 / ต้อง check stock ก่อน 14:00"
            style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: 13 }}
            autoFocus
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-sm" onClick={() => { setValue(briefing || ''); setEditing(false); }}>
              ยกเลิก
            </button>
            <button className="btn btn-sm btn-primary" onClick={handleSave} disabled={saving}>
              <Icon name="check" /> บันทึก
            </button>
          </div>
        </div>
      ) : (
        <div className="briefing-content">
          {briefing ? (
            <div style={{ whiteSpace: 'pre-wrap' }}>{briefing}</div>
          ) : (
            <span className="text-subtle">ยังไม่มีบรีฟ — Manager คลิก "+ เขียน" เพื่อเพิ่มคำสั่งของวันนี้</span>
          )}
        </div>
      )}
    </div>
  );
}
