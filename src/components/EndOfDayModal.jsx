import { useState, useEffect } from 'react';
import Icon from './Icon';

// Modal shown when member clicks "ส่งงานวันนี้"
// If pending tasks exist, requires reason
export default function EndOfDayModal({ open, onClose, onSubmit, pending, completed, total }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setReason(''); setError(''); }
  }, [open]);

  if (!open) return null;

  const hasPending = pending && pending.length > 0;
  const allDone = total > 0 && completed === total;

  const handleSubmit = () => {
    if (hasPending && !reason.trim()) {
      setError('กรุณาใส่เหตุผลที่ยังมี task ค้าง');
      return;
    }
    onSubmit({ reason: reason.trim() });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Icon name={allDone ? 'check' : hasPending ? 'alert' : 'send'} size={16} style={{ marginRight: 6, verticalAlign: -3 }} />
            ส่งงานวันนี้
          </h3>
          <p className="modal-subtitle">
            ยืนยันว่าทำงานวันนี้เรียบร้อยแล้ว Manager จะได้ตรวจสอบ
          </p>
        </div>

        <div className="modal-body">
          {/* Summary */}
          <div className={`eod-summary ${allDone ? 'success' : hasPending ? 'warning' : ''}`}>
            <div className="eod-summary-stat">
              <div className="eod-summary-num">{completed}</div>
              <div className="eod-summary-label">เสร็จ</div>
            </div>
            <div className="eod-summary-stat">
              <div className="eod-summary-num" style={{ color: hasPending ? 'var(--danger)' : 'var(--text-subtle)' }}>
                {pending?.length || 0}
              </div>
              <div className="eod-summary-label">ค้าง</div>
            </div>
            <div className="eod-summary-stat">
              <div className="eod-summary-num">{total}</div>
              <div className="eod-summary-label">ทั้งหมด</div>
            </div>
            <div className="eod-summary-stat">
              <div className="eod-summary-num" style={{ color: 'var(--accent)' }}>
                {total > 0 ? Math.round((completed / total) * 100) : 0}%
              </div>
              <div className="eod-summary-label">สำเร็จ</div>
            </div>
          </div>

          {allDone && (
            <div className="alert alert-success" style={{ marginTop: 16 }}>
              <Icon name="check" size={14} />
              <span>เยี่ยม! ทำงานครบทุก task ของวันนี้แล้ว 🎉</span>
            </div>
          )}

          {hasPending && (
            <>
              <div className="alert alert-warning" style={{ marginTop: 16 }}>
                <Icon name="alert" size={14} />
                <span>ยังมี <strong>{pending.length} task</strong> ค้างอยู่ — กรุณาใส่เหตุผลด้านล่าง</span>
              </div>

              <div className="field" style={{ marginTop: 12 }}>
                <label className="field-label">รายการ task ค้าง</label>
                <div className="eod-pending-list">
                  {pending.slice(0, 8).map((t, i) => (
                    <div key={i} className="eod-pending-item">
                      <span className="eod-pending-num">{i + 1}.</span>
                      <span>{t.title}</span>
                      {t.type && <span className="badge-default">{t.type}</span>}
                    </div>
                  ))}
                  {pending.length > 8 && (
                    <div className="eod-pending-more">...และอีก {pending.length - 8} task</div>
                  )}
                </div>
              </div>

              <div className="field" style={{ marginTop: 12 }}>
                <label className="field-label">
                  เหตุผลที่ยังไม่เสร็จ <span className="text-danger">*</span>
                </label>
                <textarea
                  className={`input ${error ? 'input-error' : ''}`}
                  rows="3"
                  value={reason}
                  onChange={(e) => { setReason(e.target.value); if (error) setError(''); }}
                  placeholder="เช่น: ลูกค้ายังไม่ตอบ, รอ KAM ส่งข้อมูล, ติดประชุม..."
                  style={{ resize: 'vertical', fontFamily: 'inherit' }}
                  autoFocus
                />
                {error && (
                  <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Icon name="alert" size={12} /> {error}
                  </div>
                )}
              </div>
            </>
          )}

          {!hasPending && total === 0 && (
            <div className="alert alert-info" style={{ marginTop: 16 }}>
              <Icon name="alert" size={14} />
              <span>วันนี้ยังไม่มี task ที่ assign ให้คุณ — ส่งได้เลย</span>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button
            className={`btn ${allDone ? 'btn-approve' : hasPending ? 'btn-warning' : 'btn-primary'}`}
            onClick={handleSubmit}
          >
            <Icon name="send" />
            {allDone ? 'ส่งงานวันนี้' : hasPending ? 'ส่งพร้อมเหตุผล' : 'ยืนยันส่ง'}
          </button>
        </div>
      </div>
    </div>
  );
}
