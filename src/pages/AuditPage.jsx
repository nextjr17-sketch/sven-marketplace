import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDailyReports, todayStr } from '../lib/dailyReports';
import { useMembers } from '../lib/members';
import { useChecklistTasks } from '../lib/checklistTasks';
import { useStores } from '../lib/stores';
import {
  instancesCol, onSnapshot,
  submitDailyReport, unsubmitDailyReport,
} from '../lib/firestore';
import { useSeat } from '../lib/seat';
import { useMember } from '../lib/members';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

function formatTime(ts) {
  if (!ts) return '—';
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return '—'; }
}

function formatThaiDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', weekday: 'short' });
}

export default function AuditPage() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const isManager = me?.role === 'manager';
  const toast = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const [date, setDate] = useState(todayStr());
  const { members } = useMembers();
  const { tasks: allTasks } = useChecklistTasks();
  const { reports, loading } = useDailyReports(date);
  const [expandedSeat, setExpandedSeat] = useState(null);
  const [filter, setFilter] = useState(searchParams.get('filter') || 'all'); // 'all' | 'not-submitted' | 'submitted-clean' | 'submitted-pending' | 'no-task'

  // Sync filter to URL
  useEffect(() => {
    if (filter === 'all') {
      searchParams.delete('filter');
    } else {
      searchParams.set('filter', filter);
    }
    setSearchParams(searchParams, { replace: true });
  }, [filter]);

  // === Manager actions ===
  const handleDeleteReport = async (member) => {
    const ok = await confirm({
      title: `ลบ daily report ของ ${member.name}?`,
      message: 'รายงานวันนี้จะถูกลบ — สถานะกลับเป็น "ยังไม่ส่ง"',
      warning: 'ใช้กรณีพนักงานส่งผิด หรือต้องการให้ส่งใหม่',
      variant: 'danger',
      confirmText: 'ลบรายงาน',
    });
    if (!ok) return;
    try {
      await unsubmitDailyReport(member.id, date);
      toast(`ลบรายงานของ ${member.name} แล้ว`);
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleForceSubmit = async (member) => {
    const total = member.total;
    const completed = member.completed;
    const ok = await confirm({
      title: `ส่งงานแทน ${member.name}?`,
      message: `Manager จะส่งรายงานวันนี้แทน ${member.name} — ${completed}/${total} task เสร็จ${member.pending.length > 0 ? `, ${member.pending.length} task ยังไม่ติ๊ก` : ''}`,
      warning: member.pending.length > 0 ? 'มี task ที่ยังไม่ติ๊ก — จะถูกบันทึกพร้อมเหตุผล "Manager ส่งแทน"' : 'ใช้เมื่อพนักงานลืมกดส่งแต่ทำงานครบแล้ว',
      variant: 'warning',
      confirmText: 'ส่งแทน',
    });
    if (!ok) return;
    try {
      await submitDailyReport(member.id, date, {
        taskTotalCount: total,
        taskCompletedCount: completed,
        pendingReason: member.pending.length > 0 ? `[Manager ส่งแทน] task ค้าง ${member.pending.length} ตัว` : '',
        pendingTasks: member.pending.map(t => ({ id: t.id, title: t.title, type: 'daily' })),
      });
      toast(`ส่งงานแทน ${member.name} แล้ว`);
    } catch (e) { console.error(e); toast('Error'); }
  };

  // Subscribe to daily instance for the chosen date — to compute task progress per member
  const [dailyInstance, setDailyInstance] = useState(null);
  useEffect(() => {
    const unsub = onSnapshot(instancesCol(), (snap) => {
      let found = null;
      snap.forEach(d => {
        const data = d.data();
        if (data.type === 'daily' && data.instanceId === date) {
          found = data;
        }
      });
      setDailyInstance(found);
    });
    return unsub;
  }, [date]);

  // Compute per-member status (hooks must run before any early return)
  const dailyTasks = useMemo(() => allTasks.filter(t => t.type === 'daily' && !t.hidden), [allTasks]);
  const taskState = dailyInstance?.tasks || {};
  const assigns = dailyInstance?.assigns || {};
  const assignsByStore = dailyInstance?.assignsByStore || {};
  const tasksByStore = dailyInstance?.tasksByStore || {};
  const { stores, getStore, resolveAppliesTo } = useStores();

  // V30: helper — compute per-member, per-task store progress
  // Returns { stores: [storeId...], done: N, total: N, hasMultiple: bool } restricted to stores assigned to this member
  const getTaskStoreProgressForMember = (task, memberId) => {
    const allStores = resolveAppliesTo(task.appliesTo) || [];
    const taskAssignsByStore = assignsByStore[task.id] || {};
    const legacyAssign = assigns[task.id];

    // Determine which stores belong to this member
    let myStores;
    const perStoreEntries = Object.entries(taskAssignsByStore);
    if (perStoreEntries.length > 0) {
      // Per-store mode: only stores explicitly mapped to memberId
      myStores = allStores.filter(s => taskAssignsByStore[s.id] === memberId);
    } else if (legacyAssign === memberId) {
      // Legacy mode: member owns all stores of the task
      myStores = allStores;
    } else {
      myStores = [];
    }

    const perStore = tasksByStore[task.id] || {};
    const total = myStores.length;
    const done = myStores.filter(s => perStore[s.id] === true).length;
    return { stores: myStores.map(s => s.id), total, done, hasMultiple: total > 1 };
  };

  const memberStatuses = useMemo(() => {
    return members.map(m => {
      // V30: collect tasks assigned to this member from BOTH per-store AND legacy.
      const taskIdSet = new Set();
      Object.entries(assignsByStore).forEach(([tid, perStore]) => {
        if (perStore && Object.values(perStore).some(mid => mid === m.id)) {
          taskIdSet.add(tid);
        }
      });
      Object.entries(assigns).forEach(([tid, mid]) => {
        if (mid !== m.id) return;
        // Skip legacy if per-store has any entries for this task
        if (assignsByStore[tid] && Object.keys(assignsByStore[tid]).length > 0) return;
        taskIdSet.add(tid);
      });
      const myTasks = Array.from(taskIdSet).map(tid => allTasks.find(t => t.id === tid)).filter(Boolean);

      // V30: a task is "completed for member" if all member's stores are done
      const enriched = myTasks.map(t => {
        const sp = getTaskStoreProgressForMember(t, m.id);
        const completedForMember = sp.total > 0 && sp.done === sp.total;
        return { ...t, storeProgress: sp, completedForMember };
      });
      const total = enriched.length;
      const completed = enriched.filter(t => t.completedForMember).length;
      const pending = enriched.filter(t => !t.completedForMember);

      const report = reports[m.id];
      const submitted = !!report;
      const hasPendingAtSubmit = report && (report.taskTotalCount - report.taskCompletedCount) > 0;

      return {
        ...m,
        total,
        completed,
        pending,
        pct: total > 0 ? Math.round((completed / total) * 100) : 0,
        submitted,
        hasPendingAtSubmit,
        report,
      };
    });
  }, [members, assigns, assignsByStore, taskState, allTasks, reports, tasksByStore, stores]);

  // Summary
  const summary = useMemo(() => {
    let totalSubmitted = 0;
    let cleanSubmissions = 0;
    let pendingSubmissions = 0;
    let notSubmitted = 0;
    let noTask = 0;
    memberStatuses.forEach(s => {
      // Members with no tasks today aren't expected to submit
      if (s.total === 0) {
        noTask++;
        return;
      }
      if (s.submitted) {
        totalSubmitted++;
        if (s.hasPendingAtSubmit) pendingSubmissions++;
        else cleanSubmissions++;
      } else {
        notSubmitted++;
      }
    });
    return { totalSubmitted, cleanSubmissions, pendingSubmissions, notSubmitted, noTask };
  }, [memberStatuses]);

  const goToday = () => setDate(todayStr());
  const goPrevDay = () => {
    const d = new Date(date);
    d.setDate(d.getDate() - 1);
    setDate(d.toISOString().split('T')[0]);
  };
  const goNextDay = () => {
    const d = new Date(date);
    d.setDate(d.getDate() + 1);
    setDate(d.toISOString().split('T')[0]);
  };

  const isToday = date === todayStr();

  // Early return after all hooks have run (Rules of Hooks)
  if (!isManager) {
    return (
      <>
        <div className="page-header">
          <p className="page-eyebrow"><Icon name="shield" size={12} /> Audit</p>
          <h1 className="page-title">Audit Dashboard</h1>
          <p className="page-subtitle">เฉพาะ Manager เท่านั้น</p>
        </div>
        <div className="empty-state">
          <div className="empty-icon"><Icon name="shield" size={24} /></div>
          <p className="empty-title">ไม่มีสิทธิ์เข้าใช้</p>
          <p className="empty-desc">เฉพาะ Manager ตรวจสอบงานทีมได้</p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="shield" size={12} /> Audit</p>
        <h1 className="page-title">Audit Dashboard</h1>
        <p className="page-subtitle">ตรวจสอบว่าทีมทำงานเสร็จในแต่ละวันและรายงานเรียบร้อยหรือยัง</p>
      </div>

      {/* Date selector */}
      <div className="toolbar">
        <div className="toolbar-left">
          <button className="btn btn-sm btn-icon" onClick={goPrevDay} title="วันก่อนหน้า">
            <Icon name="arrowRight" size={12} style={{ transform: 'rotate(180deg)' }} />
          </button>
          <input type="date" className="input input-sm" style={{ minWidth: 160 }}
            value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn btn-sm btn-icon" onClick={goNextDay} title="วันถัดไป">
            <Icon name="arrowRight" size={12} />
          </button>
          {!isToday && (
            <button className="btn btn-sm btn-accent" onClick={goToday}>
              <Icon name="calendar" size={12} /> วันนี้
            </button>
          )}
          <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--text-muted)' }}>
            {formatThaiDate(date)}
            {isToday && ' · วันนี้'}
          </span>
        </div>
      </div>

      {/* Summary */}
      <div className="audit-summary">
        <div className="audit-summary-card navy">
          <div className="audit-summary-num">{members.length}</div>
          <div className="audit-summary-label">ทีมทั้งหมด</div>
        </div>
        <div className="audit-summary-card green">
          <div className="audit-summary-num">{summary.cleanSubmissions}</div>
          <div className="audit-summary-label">ส่งครบ</div>
        </div>
        <div className="audit-summary-card amber">
          <div className="audit-summary-num">{summary.pendingSubmissions}</div>
          <div className="audit-summary-label">ส่งพร้อมเหตุผล</div>
        </div>
        <div className="audit-summary-card red">
          <div className="audit-summary-num">{summary.notSubmitted}</div>
          <div className="audit-summary-label">ยังไม่ส่ง</div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="store-filter-bar" style={{ marginBottom: 12 }}>
        <span className="store-filter-label">กรอง</span>
        <button className={`store-filter-pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
          ทั้งหมด ({memberStatuses.length})
        </button>
        <button className={`store-filter-pill ${filter === 'not-submitted' ? 'active' : ''}`} onClick={() => setFilter('not-submitted')}>
          🔴 ยังไม่ส่ง ({summary.notSubmitted})
        </button>
        <button className={`store-filter-pill ${filter === 'submitted-clean' ? 'active' : ''}`} onClick={() => setFilter('submitted-clean')}>
          🟢 ส่งครบ ({summary.cleanSubmissions})
        </button>
        <button className={`store-filter-pill ${filter === 'submitted-pending' ? 'active' : ''}`} onClick={() => setFilter('submitted-pending')}>
          🟡 ส่งพร้อมเหตุผล ({summary.pendingSubmissions})
        </button>
        <button className={`store-filter-pill ${filter === 'no-task' ? 'active' : ''}`} onClick={() => setFilter('no-task')}>
          ⚪ ไม่มี task ({summary.noTask})
        </button>
      </div>

      {/* Members table */}
      {loading ? (
        <div className="loading"><div className="spinner" /> Loading...</div>
      ) : (
        <div className="audit-table">
          <div className="audit-row audit-row-header">
            <div></div>
            <div>พนักงาน</div>
            <div>Task</div>
            <div>Progress</div>
            <div>สถานะ</div>
            <div>เวลาส่ง</div>
          </div>

          {memberStatuses
            .filter(m => {
              if (filter === 'all') return true;
              if (filter === 'no-task') return m.total === 0;
              if (filter === 'not-submitted') return m.total > 0 && !m.submitted;
              if (filter === 'submitted-clean') return m.submitted && !m.hasPendingAtSubmit;
              if (filter === 'submitted-pending') return m.submitted && m.hasPendingAtSubmit;
              return true;
            })
            .map(m => {
            const isExpanded = expandedSeat === m.id;
            const status = m.total === 0 ? 'no-task'
              : m.submitted
                ? (m.hasPendingAtSubmit ? 'submitted-pending' : 'submitted-clean')
                : 'not-submitted';
            const statusLabel = m.total === 0 ? 'ไม่มี task'
              : m.submitted
                ? (m.hasPendingAtSubmit ? 'ส่งพร้อมเหตุผล' : 'ส่งครบ ✓')
                : 'ยังไม่ส่ง';

            const progressClass = m.pct === 100 ? '' : m.pct >= 50 ? 'warning' : 'danger';

            return (
              <div key={m.id}>
                <div
                  className={`audit-row ${isExpanded ? 'expanded' : ''}`}
                  onClick={() => setExpandedSeat(isExpanded ? null : m.id)}
                >
                  <div className="audit-avatar-cell">
                    <span className="avatar avatar-md" style={{ background: m.color }}>
                      {getInitials(m.name)}
                    </span>
                  </div>
                  <div className="audit-name-cell">
                    <span className="audit-name">{m.name}</span>
                    <span className="audit-role">{m.role}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {m.completed}/{m.total}
                  </div>
                  <div className="audit-progress">
                    <div className="audit-progress-bar">
                      <div className={`audit-progress-fill ${progressClass}`}
                        style={{ width: `${m.pct}%` }} />
                    </div>
                    <span className="audit-progress-text">{m.pct}%</span>
                  </div>
                  <div>
                    <span className={`audit-status ${status}`}>
                      <Icon name={m.submitted ? (m.hasPendingAtSubmit ? 'alert' : 'check') : 'clock'} size={11} />
                      {statusLabel}
                    </span>
                  </div>
                  <div className="audit-time">
                    {m.submitted ? formatTime(m.report.submittedAt) : '—'}
                  </div>
                </div>

                {isExpanded && (
                  <div className="audit-detail">
                    {/* Pending tasks */}
                    {m.pending.length > 0 && (
                      <div className="audit-detail-section">
                        <div className="audit-detail-title">
                          ⚠️ Task ค้าง ({m.pending.length})
                        </div>
                        {m.pending.map(t => {
                          // V29 BUG #6: show partial progress when task spans multiple stores
                          const sp = t.storeProgress;
                          const isPartial = sp && sp.hasMultiple && sp.done > 0;
                          return (
                            <div key={t.id} className={`audit-detail-task pending ${isPartial ? 'partial' : ''}`}>
                              <div className="check-icon">{isPartial ? '◐' : '○'}</div>
                              <div>{t.title}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-subtle)' }}>
                                {t.groupLabel}
                              </div>
                              {sp && sp.hasMultiple && (
                                <div className="audit-store-progress">
                                  <div className="audit-store-progress-track">
                                    <div className="audit-store-progress-fill" style={{ width: `${sp.total > 0 ? (sp.done / sp.total) * 100 : 0}%` }} />
                                  </div>
                                  <span className="audit-store-progress-text">{sp.done}/{sp.total} ร้าน</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Completed */}
                    {m.completed > 0 && (
                      <div className="audit-detail-section">
                        <div className="audit-detail-title">
                          ✓ Task ที่เสร็จแล้ว ({m.completed})
                        </div>
                        {Object.entries(assigns)
                          .filter(([tid, mid]) => mid === m.id && taskState[tid])
                          .map(([tid]) => allTasks.find(t => t.id === tid))
                          .filter(Boolean)
                          .map(t => (
                            <div key={t.id} className="audit-detail-task">
                              <div className="check-icon">
                                <Icon name="check" size={14} />
                              </div>
                              <div>{t.title}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-subtle)' }}>
                                {t.groupLabel}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}

                    {/* Submission reason */}
                    {m.submitted && m.report.pendingReason && (
                      <div className="audit-detail-section">
                        <div className="audit-detail-title">เหตุผลที่ {m.name} ใส่ตอนส่งงาน</div>
                        <div className="audit-detail-reason">
                          <strong>"{m.report.pendingReason}"</strong>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                            ส่งเมื่อ {formatTime(m.report.submittedAt)}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* No assignment for today */}
                    {m.total === 0 && (
                      <div className="audit-detail-section">
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          วันนี้ {m.name} ไม่ได้ assign task ใดๆ
                        </div>
                      </div>
                    )}

                    {/* Manager actions — only if member has tasks today */}
                    {m.total > 0 && (
                      <div className="audit-detail-actions">
                        {m.submitted ? (
                          <button className="btn btn-sm btn-icon-danger" onClick={() => handleDeleteReport(m)}>
                            <Icon name="trash" size={12} /> ลบรายงาน — ให้ส่งใหม่
                          </button>
                        ) : (
                          <button className="btn btn-sm btn-warning" onClick={() => handleForceSubmit(m)}>
                            <Icon name="send" size={12} /> ส่งแทน
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {memberStatuses.filter(m => {
            if (filter === 'all') return true;
            if (filter === 'no-task') return m.total === 0;
            if (filter === 'not-submitted') return m.total > 0 && !m.submitted;
            if (filter === 'submitted-clean') return m.submitted && !m.hasPendingAtSubmit;
            if (filter === 'submitted-pending') return m.submitted && m.hasPendingAtSubmit;
            return true;
          }).length === 0 && (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              ไม่มีข้อมูลในกรองนี้
            </div>
          )}
        </div>
      )}
    </>
  );
}
