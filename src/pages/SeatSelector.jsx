import { useSeat } from '../lib/seat';
import { useMembers } from '../lib/members';
import Icon from '../components/Icon';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

export default function SeatSelector() {
  const { selectSeat, lock } = useSeat();
  const { members, loading } = useMembers();

  if (loading) return (
    <div className="auth-shell">
      <div className="loading"><div className="spinner" /> Loading members...</div>
    </div>
  );

  return (
    <div className="auth-shell">
      <div className="auth-card" style={{ maxWidth: 560 }}>
        <div className="auth-brand">
          <h1 className="auth-title">เลือก seat ของคุณ</h1>
          <p className="auth-subtitle">คลิกที่ชื่อเพื่อเริ่มทำงาน — สลับได้ตลอด</p>
        </div>

        {members.length === 0 ? (
          <div className="empty-state" style={{ marginBottom: 24 }}>
            <div className="empty-icon"><Icon name="users" size={24} /></div>
            <p className="empty-title">ยังไม่มีสมาชิก</p>
            <p className="empty-desc">หัวหน้าต้อง add สมาชิกก่อน</p>
          </div>
        ) : (
          <div className="seat-grid">
            {members.map(m => (
              <button key={m.id}
                className={`seat-tile ${m.role === 'manager' ? 'manager' : ''}`}
                onClick={() => selectSeat(m.id)}>
                <span className="avatar avatar-md" style={{ background: m.color || '#18181B' }}>
                  {getInitials(m.name)}
                </span>
                <div className="seat-tile-info">
                  <div className="seat-tile-name">{m.name}</div>
                  <div className="seat-tile-role">{m.role}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)', textAlign: 'center' }}>
          <button className="btn btn-ghost btn-sm" onClick={lock}>ออกจากระบบ</button>
        </div>
      </div>
    </div>
  );
}
