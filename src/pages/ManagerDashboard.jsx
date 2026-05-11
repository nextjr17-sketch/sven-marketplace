import { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSeat } from '../lib/seat';
import { useMember, useMembers } from '../lib/members';
import { useChecklistTasks } from '../lib/checklistTasks';
import { useSubmissions, countPendingReviews } from '../lib/submissions';
import { useDailyReports, todayStr } from '../lib/dailyReports';
import { useStores } from '../lib/stores';
import { useCoupons, partitionByStatus, daysLeft, computeCouponStatus } from '../lib/coupons';
import {
  instancesCol, customTasksCol, onSnapshot, query, orderBy,
  saveInstanceMeta, instanceDoc,
} from '../lib/firestore';
import { useToast } from '../lib/toast';
import Icon from '../components/Icon';
import DailyBriefing from '../components/DailyBriefing';
import CustomTaskModal from '../components/CustomTaskModal';
import { createCustomTask, logActivity } from '../lib/firestore';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}
function formatThaiDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('th-TH', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}
function formatTime(ts) {
  if (!ts) return '—';
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return '—'; }
}
function daysUntil(date) {
  if (!date) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const target = new Date(date); target.setHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export default function ManagerDashboard() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const navigate = useNavigate();
  const toast = useToast();

  const today = todayStr();
  const { members } = useMembers();
  const { tasks: allTasks } = useChecklistTasks();
  const { submissions } = useSubmissions();
  const { reports } = useDailyReports(today);

  const [todayInstance, setTodayInstance] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [customTasks, setCustomTasks] = useState([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  // Subscribe to today's daily instance
  useEffect(() => {
    const unsub = onSnapshot(instanceDoc('daily', today), (snap) => {
      setTodayInstance(snap.exists() ? snap.data() : null);
    });
    return unsub;
  }, [today]);

  // Subscribe to all campaigns
  useEffect(() => {
    const unsub = onSnapshot(query(instancesCol(), orderBy('updatedAt', 'desc')), (snap) => {
      const list = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.type === 'campaign') list.push({ id: data.instanceId, ...data });
      });
      setCampaigns(list);
    });
    return unsub;
  }, []);

  // Subscribe to active custom tasks
  useEffect(() => {
    const unsub = onSnapshot(query(customTasksCol(), orderBy('createdAt', 'desc')), (snap) => {
      const list = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.status !== 'done') list.push({ id: d.id, ...data });
      });
      setCustomTasks(list);
    });
    return unsub;
  }, []);

  // === Computations ===

  const pendingReviewsCount = countPendingReviews(submissions);

  // Members who have tasks assigned today (only these are expected to submit)
  const todayAssigns = todayInstance?.assigns || {};
  const membersWithTasks = new Set(Object.values(todayAssigns).filter(Boolean));
  const notSubmittedMembers = members.filter(m => membersWithTasks.has(m.id) && !reports[m.id]);
  const notSubmittedCount = notSubmittedMembers.length;

  // Overdue campaign tasks
  const overdueCampaignTasks = useMemo(() => {
    let count = 0;
    campaigns.forEach(camp => {
      const taskState = camp.tasks || {};
      allTasks.forEach(t => {
        if (t.type !== 'campaign' || t.hidden) return;
        if (taskState[t.id]) return; // done
        if (!t.dueDate) return;
        if (daysUntil(t.dueDate) < 0) count++;
      });
    });
    return count;
  }, [campaigns, allTasks]);

  // Daily team progress
  const dailyTasks = useMemo(() => allTasks.filter(t => t.type === 'daily' && !t.hidden), [allTasks]);
  const taskState = todayInstance?.tasks || {};
  const assigns = todayInstance?.assigns || {};
  const assignsByStore = todayInstance?.assignsByStore || {};
  const tasksByStore = todayInstance?.tasksByStore || {};
  const { resolveAppliesTo: resolveAppliesToFn } = useStores();

  // V33: Coupon expiring-soon alert
  const { coupons } = useCoupons();
  const expiringCoupons = useMemo(() => {
    const buckets = partitionByStatus(coupons || []);
    // Sort: closest to expiry first
    return buckets['expiring-soon'].slice().sort((a, b) => {
      const al = daysLeft(a) ?? 999;
      const bl = daysLeft(b) ?? 999;
      return al - bl;
    });
  }, [coupons]);

  // V30: helper — for a member, return enriched per-task progress (using assignsByStore)
  const computeMemberTasks = (memberId) => {
    const taskIdSet = new Set();
    Object.entries(assignsByStore).forEach(([tid, perStore]) => {
      if (perStore && Object.values(perStore).some(mid => mid === memberId)) taskIdSet.add(tid);
    });
    Object.entries(assigns).forEach(([tid, mid]) => {
      if (mid !== memberId) return;
      if (assignsByStore[tid] && Object.keys(assignsByStore[tid]).length > 0) return;
      taskIdSet.add(tid);
    });
    const taskList = Array.from(taskIdSet).map(tid => allTasks.find(t => t.id === tid)).filter(Boolean);
    let total = 0;
    let completed = 0;
    taskList.forEach(t => {
      const allStores = resolveAppliesToFn(t.appliesTo) || [];
      const perStoreAssign = assignsByStore[t.id] || {};
      const perStoreCheck = tasksByStore[t.id] || {};
      const myStores = Object.keys(perStoreAssign).length > 0
        ? allStores.filter(s => perStoreAssign[s.id] === memberId)
        : allStores;
      total++;
      const allDone = myStores.length > 0 && myStores.every(s => perStoreCheck[s.id] === true);
      // Fallback: legacy flag
      if (allDone || (Object.keys(perStoreAssign).length === 0 && taskState[t.id])) {
        completed++;
      }
    });
    return { total, completed };
  };

  const teamProgress = useMemo(() => {
    let total = 0;
    let done = 0;
    members.forEach(m => {
      const { total: t, completed: c } = computeMemberTasks(m.id);
      total += t;
      done += c;
    });
    return {
      total,
      done,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [members, assigns, assignsByStore, taskState, tasksByStore, allTasks]);

  // Member statuses for grid
  const memberStatuses = useMemo(() => {
    return members.map(m => {
      const { total, completed } = computeMemberTasks(m.id);
      const report = reports[m.id];
      const submitted = !!report;
      const cleanSubmit = submitted && !report.pendingReason;

      let status = 'not-submitted';
      let dotColor = '#DC2626'; // red
      if (total === 0) {
        status = 'no-task';
        dotColor = '#A1A1AA'; // gray
      } else if (cleanSubmit) {
        status = 'clean';
        dotColor = '#16A34A'; // green
      } else if (submitted) {
        status = 'pending-reason';
        dotColor = '#D97706'; // amber
      }

      return { ...m, total, completed, submitted, status, dotColor, report };
    });
  }, [members, assigns, assignsByStore, taskState, tasksByStore, reports, allTasks]);

  // Custom tasks needing attention
  const overdueCustomTasks = useMemo(() => {
    return customTasks.filter(t => {
      if (!t.dueDate) return false;
      return daysUntil(t.dueDate) < 0;
    });
  }, [customTasks]);

  // Total alerts
  const totalAlerts = pendingReviewsCount + notSubmittedCount + overdueCampaignTasks + overdueCustomTasks.length;

  // === Handlers ===
  const handleCreateCustomTask = async (data) => {
    try {
      const ref = await createCustomTask(data, seatId);
      await logActivity(seatId, 'create_task', ref.id);
      toast('สร้างงานแล้ว');
      setCustomModalOpen(false);
    } catch (e) { toast('Error'); }
  };

  return (
    <>
      {/* === Header === */}
      <div className="page-header">
        <p className="page-eyebrow">
          <Icon name="shield" size={12} /> Manager Dashboard
        </p>
        <h1 className="page-title">สวัสดี {me?.name || ''}</h1>
        <p className="page-subtitle">{formatThaiDate(today)}</p>
      </div>

      {/* === Action Items === */}
      <div className="section-header">
        <h3>
          <Icon name="zap" size={12} /> ต้องทำตอนนี้
          {totalAlerts > 0 && (
            <span style={{
              marginLeft: 8, fontSize: 10, padding: '2px 7px',
              borderRadius: 99, background: 'var(--danger)', color: 'white',
              fontWeight: 700,
            }}>{totalAlerts}</span>
          )}
        </h3>
        <span className="spacer" />
      </div>

      <div className="action-grid">
        <ActionCard
          icon="check"
          label="งานรอตรวจ"
          count={pendingReviewsCount}
          variant={pendingReviewsCount > 0 ? 'warning' : 'neutral'}
          onClick={() => navigate('/reviews')}
          cta="ตรวจ →"
        />
        <ActionCard
          icon="clock"
          label="ยังไม่ส่งงาน"
          count={notSubmittedCount}
          variant={notSubmittedCount > 0 ? 'danger' : 'neutral'}
          subtitle={notSubmittedCount > 0 ? notSubmittedMembers.slice(0, 3).map(m => m.name).join(', ') + (notSubmittedCount > 3 ? '...' : '') : 'ทุกคนส่งครบ'}
          onClick={() => navigate('/audit?filter=not-submitted')}
          cta="Audit →"
        />
        <ActionCard
          icon="alert"
          label="Task overdue"
          count={overdueCampaignTasks + overdueCustomTasks.length}
          variant={overdueCampaignTasks + overdueCustomTasks.length > 0 ? 'danger' : 'neutral'}
          subtitle={`${overdueCampaignTasks} แคมเปญ · ${overdueCustomTasks.length} custom`}
          onClick={() => navigate('/campaign')}
          cta="ดู →"
        />
        <ActionCard
          icon="zap"
          label="Active Campaigns"
          count={campaigns.length}
          variant="info"
          subtitle={campaigns[0]?.meta?.name || campaigns[0]?.id || 'ไม่มี'}
          onClick={() => navigate('/campaign')}
          cta="ดู →"
        />
      </div>

      {/* V33: Coupon expiring alert */}
      {expiringCoupons.length > 0 && (
        <div className="coupon-alert-card">
          <div className="coupon-alert-icon">
            <Icon name="alert-triangle" size={18} />
          </div>
          <div className="coupon-alert-body">
            <div className="coupon-alert-title">
              {expiringCoupons.length} คูปองจะหมดอายุภายใน 7 วัน
            </div>
            <div className="coupon-alert-sub">
              {expiringCoupons.slice(0, 3).map((c, i) => {
                const dl = daysLeft(c);
                const dlText = dl === 0 ? 'หมดวันนี้' : dl === 1 ? '1 วัน' : `${dl} วัน`;
                return (
                  <span key={c.id}>
                    {i > 0 && ', '}
                    <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{c.code}</span> ({dlText})
                  </span>
                );
              })}
              {expiringCoupons.length > 3 && ` · อีก ${expiringCoupons.length - 3} ตัว`}
              {' · เริ่มทำคูปองทดแทนได้แล้ว'}
            </div>
          </div>
          <button className="coupon-alert-cta" onClick={() => navigate('/coupons')}>
            ดูรายการ <Icon name="arrow-right" size={12} />
          </button>
        </div>
      )}

      {/* === Today Snapshot + Briefing === */}
      <div className="dashboard-2col">
        <div>
          <div className="section-header">
            <h3><Icon name="bar" size={12} /> Daily progress วันนี้</h3>
            <span className="spacer" />
          </div>
          <div className="dashboard-progress-card">
            <div className="dashboard-progress-stat">
              <div className="dashboard-progress-num">{teamProgress.done}</div>
              <div className="dashboard-progress-of">/ {teamProgress.total}</div>
            </div>
            <div className="dashboard-progress-info">
              <div className="dashboard-progress-label">Task ที่ทีมทำเสร็จวันนี้</div>
              <div className="dashboard-progress-bar">
                <div className="dashboard-progress-fill" style={{ width: `${teamProgress.pct}%` }} />
              </div>
              <div className="dashboard-progress-meta">
                <span>{teamProgress.pct}% complete</span>
                <span>·</span>
                <span>ทีม {members.length} คน</span>
                <span>·</span>
                <span style={{ color: notSubmittedCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {membersWithTasks.size - notSubmittedCount}/{membersWithTasks.size} ส่งงานแล้ว
                  {membersWithTasks.size === 0 && ' (ยังไม่มีคน assign)'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="section-header">
            <h3><Icon name="alert" size={12} /> บรีฟวันนี้</h3>
            <span className="spacer" />
          </div>
          <DailyBriefing
            briefing={todayInstance?.meta?.briefing}
            isManager={true}
            type="daily"
            onSave={(v) => saveInstanceMeta('daily', today, 'briefing', v)}
          />
        </div>
      </div>

      {/* === Team Grid === */}
      <div className="section-header">
        <h3><Icon name="users" size={12} /> ทีมวันนี้</h3>
        <span className="spacer" />
      </div>
      <div className="team-status-grid">
        {memberStatuses.map(m => (
          <Link key={m.id} to="/audit" className="team-status-card-v2" style={{ '--member-color': m.color }}>
            <div className="team-status-avatar-v2">
              {getInitials(m.name)}
              <span className="team-status-dot" style={{ background: m.dotColor }} />
            </div>
            <div className="team-status-name">{m.name}</div>
            <div className="team-status-meta">
              {m.status === 'no-task' ? 'ไม่มี task' :
                m.status === 'clean' ? `✓ ส่งครบ` :
                m.status === 'pending-reason' ? `⚠️ มีเหตุผล` :
                m.total > 0 ? `${m.completed}/${m.total} ยังไม่ส่ง` : 'ยังไม่ส่ง'}
            </div>
          </Link>
        ))}
      </div>

      {/* === Quick Actions === */}
      <div className="section-header">
        <h3><Icon name="plus" size={12} /> Quick Actions</h3>
        <span className="spacer" />
      </div>
      <div className="quick-actions">
        <button className="quick-action-btn" onClick={() => setCustomModalOpen(true)}>
          <Icon name="plus" size={20} />
          <div>
            <div className="quick-action-title">สร้าง Custom Task</div>
            <div className="quick-action-desc">มอบหมายงานเฉพาะกิจ</div>
          </div>
        </button>
        <button className="quick-action-btn" onClick={() => navigate('/campaign')}>
          <Icon name="zap" size={20} />
          <div>
            <div className="quick-action-title">สร้าง / จัดการแคมเปญ</div>
            <div className="quick-action-desc">11.11 · 12.12 · Mega Sale</div>
          </div>
        </button>
        <button className="quick-action-btn" onClick={() => navigate('/daily')}>
          <Icon name="calendar" size={20} />
          <div>
            <div className="quick-action-title">เพิ่ม / แก้ Daily Tasks</div>
            <div className="quick-action-desc">ปรับ checklist ประจำวัน</div>
          </div>
        </button>
        <button className="quick-action-btn" onClick={() => navigate('/members')}>
          <Icon name="users" size={20} />
          <div>
            <div className="quick-action-title">จัดการสมาชิก</div>
            <div className="quick-action-desc">เพิ่ม/แก้ทีม + Cleanup</div>
          </div>
        </button>
        <button className="quick-action-btn" onClick={() => navigate('/stores')}>
          <Icon name="store" size={20} />
          <div>
            <div className="quick-action-title">Platforms & Stores</div>
            <div className="quick-action-desc">จัดการช่องทาง + ร้าน</div>
          </div>
        </button>
      </div>

      <CustomTaskModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onSave={handleCreateCustomTask}
        initial={null}
      />
    </>
  );
}

function ActionCard({ icon, label, count, variant = 'neutral', subtitle, onClick, cta }) {
  return (
    <button className={`action-card action-card-${variant}`} onClick={onClick}>
      <div className="action-card-icon">
        <Icon name={icon} size={18} />
      </div>
      <div className="action-card-content">
        <div className="action-card-count">{count}</div>
        <div className="action-card-label">{label}</div>
        {subtitle && <div className="action-card-subtitle">{subtitle}</div>}
      </div>
      <div className="action-card-cta">{cta}</div>
    </button>
  );
}
