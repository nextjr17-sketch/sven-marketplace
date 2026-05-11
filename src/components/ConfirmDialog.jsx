import { useEffect } from 'react';
import Icon from './Icon';

// Reusable confirm dialog — replaces window.confirm()
// Usage: <ConfirmDialog open={open} title="..." message="..." onConfirm={...} onCancel={...} />
export default function ConfirmDialog({
  open,
  title = 'ยืนยัน',
  message,
  warning,
  confirmText = 'ตกลง',
  cancelText = 'ยกเลิก',
  variant = 'default', // 'default' | 'danger' | 'warning'
  icon,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
      if (e.key === 'Enter') onConfirm?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onConfirm, onCancel]);

  if (!open) return null;

  const confirmBtnClass = variant === 'danger' ? 'btn btn-danger'
    : variant === 'warning' ? 'btn btn-warning'
    : 'btn btn-primary';

  const iconName = icon || (variant === 'danger' ? 'trash' : variant === 'warning' ? 'alert' : 'check');

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal modal-confirm" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Icon name={iconName} size={16} style={{ marginRight: 6, verticalAlign: -3 }} />
            {title}
          </h3>
        </div>

        <div className="modal-body">
          {message && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{message}</p>}
          {warning && (
            <div className="alert alert-warning" style={{ marginTop: 12, fontSize: 12 }}>
              <Icon name="alert" size={14} />
              <span>{warning}</span>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onCancel}>{cancelText}</button>
          <button className={confirmBtnClass} onClick={onConfirm} autoFocus>
            <Icon name={iconName} /> {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
