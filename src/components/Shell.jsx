import { NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useSeat } from '../lib/seat';
import { useMember, useMembers } from '../lib/members';
import { useMyTasks } from '../lib/myTasks';
import { useSubmissions, countPendingReviews } from '../lib/submissions';
import { useDailyReports, todayStr } from '../lib/dailyReports';
import { useCoupons, partitionByStatus } from '../lib/coupons';
import { instanceDoc, onSnapshot } from '../lib/firestore';
import Icon from './Icon';

const NAV_INBOX_MANAGER = [
  { id: 'dashboard', icon: 'gauge', label: 'Dashboard', path: '/dashboard' },
  { id: 'reviews', icon: 'check', label: 'งานรอตรวจ', path: '/reviews' },
  { id: 'audit', icon: 'shield', label: 'Audit รายวัน', path: '/audit' },
];

const NAV_INBOX_MEMBER = [
  { id: 'mytasks', icon: 'inbox', label: 'My Tasks', path: '/mytasks' },
];

const NAV_TASKS = [
  { id: 'daily', icon: 'calendar', label: 'Daily', path: '/daily' },
  { id: 'weekly', icon: 'calendar', label: 'Weekly', path: '/weekly' },
  { id: 'monthly', icon: 'calendar', label: 'Monthly', path: '/monthly' },
  { id: 'campaign', icon: 'zap', label: 'Campaign', path: '/campaign' },
  { id: 'custom', icon: 'list', label: 'Custom Tasks', path: '/custom' },
];

const NAV_DATA = [
  { id: 'coupons', icon: 'ticket', label: 'Coupons', path: '/coupons' },
  { id: 'voucher', icon: 'shield', label: 'Voucher Audit', path: '/voucher' },
  { id: 'competitor', icon: 'trending', label: 'Competitor', path: '/competitor' },
  { id: 'kpi', icon: 'target', label: 'KPI Dashboard', path: '/kpi' },
];

const NAV_ADMIN = [
  { id: 'members', icon: 'users', label: 'Members', path: '/members' },
  { id: 'stores', icon: 'store', label: 'Platforms & Stores', path: '/stores' },
];

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

function NavItem({ item, badge }) {
  return (
    <NavLink to={item.path}
      className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
      <span className="nav-icon"><Icon name={item.icon} /></span>
      <span style={{ flex: 1 }}>{item.label}</span>
      {badge != null && badge > 0 && <span className="nav-badge">{badge}</span>}
    </NavLink>
  );
}

export default function Shell() {
  const { seatId, selectSeat } = useSeat();
  const me = useMember(seatId);
  const { pending } = useMyTasks(seatId);
  const { submissions } = useSubmissions();
  const { members } = useMembers();
  const today = todayStr();
  const { reports } = useDailyReports(today);
  const [todayInstance, setTodayInstance] = useState(null);
  useEffect(() => {
    const unsub = onSnapshot(instanceDoc('daily', today), (snap) => {
      setTodayInstance(snap.exists() ? snap.data() : null);
    });
    return unsub;
  }, [today]);
  const isManager = me?.role === 'manager';
  const pendingReviews = countPendingReviews(submissions);
  // V33: Coupon badge — count of expiring-soon coupons
  const { coupons } = useCoupons();
  const couponBuckets = partitionByStatus(coupons || []);
  const expiringSoonCount = couponBuckets['expiring-soon'].length;
  // Only count members who have tasks assigned today AND haven't submitted
  const notSubmittedCount = isManager ? (() => {
    const assigns = todayInstance?.assigns || {};
    const membersWithTasks = new Set(Object.values(assigns).filter(Boolean));
    return members.filter(m => membersWithTasks.has(m.id) && !reports[m.id]).length;
  })() : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <div className="topbar-logo">S</div>
          <div className="topbar-title">Workspace</div>
        </div>

        {me && (
          <div className="topbar-right">
            <div className="seat-display">
              <span className="avatar avatar-sm" style={{ background: me.color || '#18181B' }}>
                {getInitials(me.name)}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span className="seat-name">{me.name}</span>
                <span className="seat-role">{me.role}</span>
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => selectSeat(null)}>
              เปลี่ยน seat
            </button>
          </div>
        )}
      </header>

      <div className="app-body">
        <aside className="sidebar">
          <div className="sidebar-section">{isManager ? 'Manager' : 'Inbox'}</div>
          {(isManager ? NAV_INBOX_MANAGER : NAV_INBOX_MEMBER).map(item => (
            <NavItem
              key={item.id}
              item={item}
              badge={
                item.id === 'mytasks' ? pending.length :
                item.id === 'reviews' ? pendingReviews :
                item.id === 'audit' ? notSubmittedCount :
                item.id === 'dashboard' ? (pendingReviews + notSubmittedCount > 0 ? pendingReviews + notSubmittedCount : null) :
                null
              }
            />
          ))}

          <div className="sidebar-section">Tasks</div>
          {NAV_TASKS.map(item => <NavItem key={item.id} item={item} />)}

          <div className="sidebar-section">Data & Insights</div>
          {NAV_DATA.map(item => (
            <NavItem
              key={item.id}
              item={item}
              badge={item.id === 'coupons' ? expiringSoonCount : null}
            />
          ))}

          <div className="sidebar-section">Workspace</div>
          {NAV_ADMIN.map(item => <NavItem key={item.id} item={item} />)}
        </aside>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
