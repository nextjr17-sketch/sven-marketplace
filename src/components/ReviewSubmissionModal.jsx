import { useState, useEffect } from 'react';
import Icon from './Icon';
import { normalizeUrl } from '../lib/submissions';

// Modal for manager to review submission (approve / request changes)
export default function ReviewSubmissionModal({ open, onClose, onReview, submission, task }) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setComment(''); setError(''); }
  }, [open]);

  if (!open) return null;

  const handleApprove = () => {
    setError('');
    onReview('approved', comment);
    setComment('');
  };

  const handleRequestChanges = () => {
    if (!comment.trim()) {
      setError('กรุณาใส่เหตุผลที่ต้องให้แก้');
      return;
    }
    setError('');
    onReview('changes_requested', comment);
    setComment('');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <h3 className="modal-title">ตรวจงาน</h3>
          <p className="modal-subtitle">{task?.title || submission?.taskTitle}</p>
        </div>

        <div className="modal-body">
          {submission?.link && (
            <div className="field">
              <label className="field-label">งานที่ส่ง</label>
              <a href={normalizeUrl(submission.link)} target="_blank" rel="noopener noreferrer"
                 className="submission-link"
                 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Icon name="arrowRight" size={12} />
                เปิดลิ้ง {submission.link.length > 50 ? submission.link.substring(0, 50) + '...' : submission.link}
              </a>
            </div>
          )}

          {submission?.note && (
            <div className="field">
              <label className="field-label">หมายเหตุจากผู้ส่ง</label>
              <div className="review-card-content">
                {submission.note}
              </div>
            </div>
          )}

          <div className="field">
            <label className="field-label">Comment (ต้องใส่ถ้าจะส่งกลับแก้)</label>
            <textarea
              className={`input ${error ? 'input-error' : ''}`}
              rows="3"
              value={comment}
              onChange={(e) => { setComment(e.target.value); if (error) setError(''); }}
              placeholder="เช่น: ขอเปลี่ยนสีให้สดกว่านี้, link เข้าไม่ได้, ฯลฯ"
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />
            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Icon name="alert" size={12} /> {error}
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn btn-reject" onClick={handleRequestChanges}>
            <Icon name="x" /> ส่งกลับแก้
          </button>
          <button className="btn btn-approve" onClick={handleApprove}>
            <Icon name="check" /> Approve
          </button>
        </div>
      </div>
    </div>
  );
}
