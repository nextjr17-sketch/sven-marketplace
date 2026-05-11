import { useState } from 'react';
import { useSeat } from '../lib/seat';
import Icon from '../components/Icon';

export default function PasswordGate() {
  const { tryPassword } = useSeat();
  const [pwd, setPwd] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!tryPassword(pwd)) setError('รหัสไม่ถูกต้อง');
  };

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <div className="auth-logo">S</div>
          <h1 className="auth-title">Sven Trading</h1>
          <p className="auth-subtitle">Shopee Operations · Workplan</p>
        </div>

        {error && (
          <div className="alert alert-danger">
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="field">
          <label className="field-label">Workspace password</label>
          <input
            type="password"
            className="input"
            value={pwd}
            onChange={(e) => { setPwd(e.target.value); setError(''); }}
            autoFocus
            placeholder="••••••"
          />
        </div>

        <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '10px' }}>
          เข้าใช้งาน
        </button>

        <p className="text-subtle" style={{ fontSize: 11, textAlign: 'center', margin: '20px 0 0' }}>
          ติดต่อหัวหน้าทีมเพื่อขอรหัส
        </p>
      </form>
    </div>
  );
}
