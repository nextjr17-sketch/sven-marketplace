import { useState, useEffect } from 'react';
import Icon from './Icon';

// Helper: today as YYYY-MM-DD
function todayId() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Helper: this week as YYYY-Wxx
function thisWeekId() {
  const d = new Date();
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  const week = 1 + Math.ceil((firstThursday - target) / 604800000);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

// Helper: this month as YYYY-MM
function thisMonthId() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Convert date to ISO week number
function dateToWeekId(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  const week = 1 + Math.ceil((firstThursday - target) / 604800000);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

const TYPE_CONFIG = {
  daily: {
    title: 'สร้าง Daily checklist ใหม่',
    subtitle: 'เลือกวันที่ของ checklist',
    icon: 'calendar',
  },
  weekly: {
    title: 'สร้าง Weekly checklist ใหม่',
    subtitle: 'เลือกสัปดาห์ของ checklist',
    icon: 'calendar',
  },
  monthly: {
    title: 'สร้าง Monthly checklist ใหม่',
    subtitle: 'เลือกเดือนของ checklist',
    icon: 'calendar',
  },
  campaign: {
    title: 'สร้าง Campaign ใหม่',
    subtitle: 'ตั้งชื่อแคมเปญ + กำหนดวันเริ่ม-จบ',
    icon: 'zap',
  },
};

export default function NewInstanceModal({ open, onClose, onCreate, type, existingIds }) {
  const config = TYPE_CONFIG[type] || TYPE_CONFIG.daily;

  const [form, setForm] = useState(getInitial(type));
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(getInitial(type));
      setError('');
    }
  }, [open, type]);

  if (!open) return null;

  const handleSubmit = () => {
    setError('');
    let id, meta = {};

    if (type === 'daily') {
      if (!form.date) { setError('กรุณาเลือกวันที่'); return; }
      id = form.date;
    } else if (type === 'weekly') {
      if (!form.date) { setError('กรุณาเลือกวันที่ในสัปดาห์'); return; }
      id = dateToWeekId(form.date);
    } else if (type === 'monthly') {
      if (!form.month) { setError('กรุณาเลือกเดือน'); return; }
      id = form.month;
    } else if (type === 'campaign') {
      if (!form.name.trim()) { setError('กรุณาตั้งชื่อแคมเปญ'); return; }
      if (!form.startDate) { setError('กรุณาเลือกวันเริ่ม'); return; }
      if (!form.endDate) { setError('กรุณาเลือกวัน deadline'); return; }
      if (new Date(form.endDate) < new Date(form.startDate)) {
        setError('Deadline ต้องอยู่หลังวันเริ่ม');
        return;
      }
      // Generate id from name (slug)
      id = form.name.trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '-').replace(/^-+|-+$/g, '') || `campaign-${Date.now()}`;
      meta = {
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
      };
    }

    if (existingIds && existingIds.includes(id)) {
      setError(`มี ${type} "${id}" อยู่แล้ว — เลือกชื่อ/วันที่อื่น`);
      return;
    }

    onCreate(id, meta);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Icon name={config.icon} size={16} style={{ marginRight: 6, verticalAlign: -3 }} />
            {config.title}
          </h3>
          <p className="modal-subtitle">{config.subtitle}</p>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <Icon name="alert" size={14} />
              <span>{error}</span>
            </div>
          )}

          {type === 'daily' && (
            <div className="field">
              <label className="field-label">วันที่ <span className="text-danger">*</span></label>
              <input type="date" className="input"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                autoFocus />
              <p style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 6 }}>
                จะสร้าง Daily checklist สำหรับวันที่ {form.date || '—'}
              </p>
            </div>
          )}

          {type === 'weekly' && (
            <div className="field">
              <label className="field-label">เลือกวันใดก็ได้ในสัปดาห์ <span className="text-danger">*</span></label>
              <input type="date" className="input"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                autoFocus />
              <p style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 6 }}>
                ระบบจะ auto-convert เป็นสัปดาห์: <strong>{form.date ? dateToWeekId(form.date) : '—'}</strong>
              </p>
            </div>
          )}

          {type === 'monthly' && (
            <div className="field">
              <label className="field-label">เดือน <span className="text-danger">*</span></label>
              <input type="month" className="input"
                value={form.month}
                onChange={(e) => setForm({ ...form, month: e.target.value })}
                autoFocus />
              <p style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 6 }}>
                Format: YYYY-MM (เช่น 2026-05)
              </p>
            </div>
          )}

          {type === 'campaign' && (
            <>
              <div className="field">
                <label className="field-label">ชื่อแคมเปญ <span className="text-danger">*</span></label>
                <input type="text" className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="เช่น 11.11 Mega Sale 2026"
                  autoFocus />
              </div>

              <div className="field-row">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">วันเริ่มต้น <span className="text-danger">*</span></label>
                  <input type="date" className="input"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">Deadline <span className="text-danger">*</span></label>
                  <input type="date" className="input"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </div>
              </div>

              {form.startDate && form.endDate && new Date(form.endDate) >= new Date(form.startDate) && (
                <div className="alert alert-info" style={{ marginTop: 12, fontSize: 12 }}>
                  <Icon name="clock" size={14} />
                  <span>
                    ระยะเวลาแคมเปญ: <strong>{daysBetween(form.startDate, form.endDate)} วัน</strong>
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={handleSubmit}>
            <Icon name="plus" /> สร้าง {type === 'campaign' ? 'แคมเปญ' : type}
          </button>
        </div>
      </div>
    </div>
  );
}

function daysBetween(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
}

function getInitial(type) {
  if (type === 'daily') return { date: todayId() };
  if (type === 'weekly') return { date: todayId() };
  if (type === 'monthly') return { month: thisMonthId() };
  if (type === 'campaign') return { name: '', startDate: '', endDate: '' };
  return {};
}
