import { useState, useMemo } from 'react';
import { useSeat } from '../lib/seat';
import { useMember, useMembers } from '../lib/members';
import { useMyTasks } from '../lib/myTasks';
import { useSubmissions, getSubmissionKey, normalizeUrl } from '../lib/submissions';
import { useMyDailyReport, todayStr } from '../lib/dailyReports';
import { useStores } from '../lib/stores';
import { formatDueDay, dueDayStatus } from '../lib/dueDay';
import { useCoupons } from '../lib/coupons';
import {
  saveInstanceField, saveInstanceTaskByStore, completeCustomTask, logActivity,
  submitWork, customTaskDoc, submitDailyReport, unsubmitDailyReport,
  addCoupon,
} from '../lib/firestore';
import { updateDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';
import SubmitWorkModal from '../components/SubmitWorkModal';
import EndOfDayModal from '../components/EndOfDayModal';
import StoreCheckSummary from '../components/StoreCheckSummary';
import CouponFormModal from '../components/CouponFormModal';

function formatDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString('th-TH', { month: 'short', day: 'numeric' });
}
function formatTime(ts) {
  if (!ts) return '—';
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return '—'; }
}
function dueStatus(dueDate) {
  if (!dueDate) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(dueDate); due.setHours(0,0,0,0);
  const diff = (due - today) / (1000 * 60 * 60 * 24);
  if (diff < 0) return 'overdue';
  if (diff <= 2) return 'due-soon';
  return null;
}

const TABS = [
  { id: 'all', label: 'ทั้งหมด', filter: () => true },
  { id: 'daily', label: 'Daily', filter: t => t.kind === 'checklist' && t.type === 'daily' },
  { id: 'weekly', label: 'Weekly', filter: t => t.kind === 'checklist' && t.type === 'weekly' },
  { id: 'monthly', label: 'Monthly', filter: t => t.kind === 'checklist' && t.type === 'monthly' },
  { id: 'campaign', label: 'Campaign', filter: t => t.kind === 'checklist' && t.type === 'campaign' },
  { id: 'custom', label: 'Custom', filter: t => t.kind === 'custom' },
];

export default function MyTasksPage() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const { pending, done } = useMyTasks(seatId);
  const { submissions } = useSubmissions();
  const today = todayStr();
  const { report: myReport } = useMyDailyReport(seatId, today);
  const { getPlatform, resolveAppliesTo, stores } = useStores();
  const toast = useToast();
  const confirm = useConfirm();

  // V33: Coupon flow state
  const { coupons } = useCoupons();
  const [couponState, setCouponState] = useState({ open: false, task: null, storeId: null });

  // Helper: does an existing coupon link to (taskId, instanceId, storeId)?
  const hasCouponFor = (task, storeId) => {
    if (!task) return false;
    const srcTaskId = task.kind === 'custom' ? task.docId : task.taskId;
    const srcInstanceId = task.kind === 'custom' ? task.docId : task.instanceId;
    return coupons.some(c =>
      c.sourceTaskId === srcTaskId &&
      c.sourceInstanceId === srcInstanceId &&
      c.sourceStoreId === (storeId || null)
    );
  };

  // V29 BUG #1 fix: Per-store toggle for member — V34: combined submission+coupon flow
  const handleStoreToggle = async (task, storeId, checked) => {
    // V34: Combined submission+coupon — open SubmitWorkModal (with coupon section)
    if (task.requiresSubmission && checked) {
      if (task.requiresCoupon) {
        toast('คลิก "ส่งงาน + คูปอง" เพื่อกรอกข้อมูล');
      } else {
        toast('Task นี้ต้องส่งงานก่อน');
      }
      return;
    }
    // V33: requiresCoupon-only flow — opens CouponFormModal directly
    if (task.requiresCoupon && checked && !hasCouponFor(task, storeId)) {
      setCouponState({ open: true, task, storeId });
      return;
    }
    try {
      await saveInstanceTaskByStore(task.type, task.instanceId, task.taskId, storeId, checked);
      const taskStores = resolveAppliesTo(task.appliesTo);
      const newState = { ...task.tasksByStore, [storeId]: checked };
      const allChecked = taskStores.every(s => newState[s.id] === true);
      await saveInstanceField(task.type, task.instanceId, 'tasks', task.taskId, allChecked);
      if (allChecked) {
        await saveInstanceField(task.type, task.instanceId, 'completedBy', task.taskId, seatId);
        await logActivity(seatId, 'completed', `${task.type}/${task.instanceId}/${task.taskId}`);
      }
    } catch (e) { console.error(e); toast('Error'); }
  };

  // V33: After coupon form save → create coupon record + complete the store check
  const handleCouponSave = async (data) => {
    const { task, storeId } = couponState;
    if (!task) return;
    const isCustom = task.kind === 'custom';
    try {
      // 1. Save coupon record (linked to source task + store)
      await addCoupon({
        ...data,
        sourceTaskId: isCustom ? task.docId : task.taskId,
        sourceInstanceId: isCustom ? task.docId : task.instanceId,
        sourceType: isCustom ? 'custom' : task.type,
        sourceStoreId: storeId || null,
      }, seatId);

      // 2. Mark task/store as done
      if (isCustom) {
        await completeCustomTask(task.docId, seatId, true);
        await logActivity(seatId, 'complete_task', task.docId);
      } else if (storeId) {
        await saveInstanceTaskByStore(task.type, task.instanceId, task.taskId, storeId, true);
        const taskStores = resolveAppliesTo(task.appliesTo);
        const newState = { ...task.tasksByStore, [storeId]: true };
        const allChecked = taskStores.every(s => newState[s.id] === true);
        await saveInstanceField(task.type, task.instanceId, 'tasks', task.taskId, allChecked);
        if (allChecked) {
          await saveInstanceField(task.type, task.instanceId, 'completedBy', task.taskId, seatId);
        }
      } else {
        await saveInstanceField(task.type, task.instanceId, 'tasks', task.taskId, true);
        await saveInstanceField(task.type, task.instanceId, 'completedBy', task.taskId, seatId);
      }
      await logActivity(seatId, 'coupon_logged', `${isCustom ? 'custom' : task.type}/${task.taskId || task.docId}/${storeId || '-'}`);
      toast('บันทึกคูปองแล้ว');
      setCouponState({ open: false, task: null, storeId: null });
    } catch (e) {
      console.error(e);
      toast('Error: ' + (e?.message || ''));
    }
  };
  const [activeTab, setActiveTab] = useState('all');
  const [submitState, setSubmitState] = useState({ open: false, task: null, storeId: null });
  const [eodModalOpen, setEodModalOpen] = useState(false);

  // Filter today's daily-task pending only (for EOD)
  const todayDailyPending = pending.filter(t => t.kind === 'checklist' && t.type === 'daily' && t.instanceId === today);
  const todayDailyDone = done.filter(t => t.kind === 'checklist' && t.type === 'daily' && t.instanceId === today);
  const todayTotal = todayDailyPending.length + todayDailyDone.length;
  const todayCompleted = todayDailyDone.length;

  const handleToggle = async (task, checked) => {
    if (task.requiresSubmission && checked) {
      toast(task.requiresCoupon
        ? 'คลิก "ส่งงาน + คูปอง" เพื่อกรอกข้อมูล'
        : 'Task นี้ต้องส่งงาน — คลิก "ส่งงาน"');
      return;
    }
    // V33: requiresCoupon-only flow (no submission) — opens CouponFormModal
    if (task.requiresCoupon && !task.requiresSubmission && checked && !hasCouponFor(task, null)) {
      setCouponState({ open: true, task, storeId: null });
      return;
    }
    try {
      if (task.kind === 'custom') {
        await completeCustomTask(task.docId, seatId, checked);
        await logActivity(seatId, checked ? 'complete_task' : 'reopen_task', task.docId);
      } else {
        await saveInstanceField(task.type, task.instanceId, 'tasks', task.taskId, checked);
        if (checked) {
          await saveInstanceField(task.type, task.instanceId, 'completedBy', task.taskId, seatId);
          await logActivity(seatId, 'completed', `${task.type}/${task.instanceId}/${task.taskId}`);
        }
      }
    } catch (e) { toast('Error'); }
  };

  const handleEodSubmit = async ({ reason }) => {
    try {
      await submitDailyReport(seatId, today, {
        taskTotalCount: todayTotal,
        taskCompletedCount: todayCompleted,
        pendingReason: reason,
        pendingTasks: todayDailyPending.map(t => ({
          id: t.taskId,
          title: t.title,
          type: t.type,
        })),
      });
      await logActivity(seatId, 'submit_daily_report', `${today}`);
      toast('ส่งงานวันนี้เรียบร้อย ✓');
      setEodModalOpen(false);
    } catch (e) {
      console.error(e);
      toast('Error');
    }
  };

  const handleUnsubmitEod = async () => {
    const ok = await confirm({
      title: 'ยกเลิกการส่งงานวันนี้?',
      message: 'จะกลับไปสถานะ "ยังไม่ส่ง" — Manager จะเห็นว่าคุณยังไม่ได้ส่ง',
      variant: 'warning',
      confirmText: 'ยกเลิกการส่ง',
    });
    if (!ok) return;
    try {
      await unsubmitDailyReport(seatId, today);
      toast('ยกเลิกแล้ว');
    } catch (e) { toast('Error'); }
  };

  const handleSubmitWork = async ({ link, note, coupon }) => {
    const task = submitState.task;
    const storeId = submitState.storeId || null;
    if (!task) return;
    try {
      // 1. Submit work (creates submission record awaiting review)
      if (task.kind === 'custom') {
        await submitWork('custom', task.docId, task.docId, task.title, link, note, seatId);
      } else {
        await submitWork(task.type, task.instanceId, task.taskId, task.title, link, note, seatId);
      }
      await logActivity(seatId, 'submit_work', task.id);

      // 2. V34: Create coupon record (immediate, doesn't wait for approval)
      if (coupon) {
        const isCustom = task.kind === 'custom';
        await addCoupon({
          ...coupon,
          sourceTaskId: isCustom ? task.docId : task.taskId,
          sourceInstanceId: isCustom ? task.docId : task.instanceId,
          sourceType: isCustom ? 'custom' : task.type,
          sourceStoreId: storeId,
        }, seatId);
        await logActivity(seatId, 'coupon_logged', `${isCustom ? 'custom' : task.type}/${task.taskId || task.docId}/${storeId || '-'}`);
        toast('ส่งงาน + บันทึกคูปอง เรียบร้อย ✓');
      } else {
        toast('ส่งงานแล้ว — รอ Manager ตรวจ');
      }

      setSubmitState({ open: false, task: null, storeId: null });
    } catch (e) { console.error(e); toast('Error: ' + (e?.message || '')); }
  };

  const tabCounts = TABS.reduce((acc, tab) => {
    acc[tab.id] = pending.filter(tab.filter).length;
    return acc;
  }, {});

  const activeFilter = TABS.find(t => t.id === activeTab)?.filter || (() => true);
  const filteredPending = pending.filter(activeFilter);
  const filteredDone = done.filter(activeFilter);

  // V35: Group pending tasks by date (newest first)
  const groupedPending = useMemo(() => {
    const groups = new Map();
    filteredPending.forEach(task => {
      const key = task.kind === 'custom'
        ? (task.dueDate || 'no-date')
        : (task.instanceId || 'unknown');
      const typeLabel = task.kind === 'custom' ? 'custom' : task.type;
      const groupKey = `${key}__${typeLabel}`;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, { key, type: typeLabel, tasks: [] });
      }
      groups.get(groupKey).tasks.push(task);
    });
    return Array.from(groups.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [filteredPending]);

  // Helper to get submission for a task
  const getSubmission = (task) => {
    if (task.kind === 'custom') {
      return submissions[getSubmissionKey('custom', task.docId, task.docId)];
    }
    return submissions[getSubmissionKey(task.type, task.instanceId, task.taskId)];
  };

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow">
          <Icon name="inbox" size={12} /> My tasks
        </p>
        <h1 className="page-title">งานของฉัน</h1>
        <p className="page-subtitle">
          {me ? `รวม task ที่ได้รับมอบหมายของ ${me.name}` : 'รวม task ที่ได้รับมอบหมาย'}
        </p>
      </div>

      {/* === End-of-day banner === */}
      {seatId && (
        <EodBanner
          report={myReport}
          total={todayTotal}
          completed={todayCompleted}
          pending={todayDailyPending}
          onSubmit={() => setEodModalOpen(true)}
          onUnsubmit={handleUnsubmitEod}
        />
      )}

      <div className="subtabs">
        {TABS.map(tab => (
          <button key={tab.id} className={`subtab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}>
            {tab.label}
            {tabCounts[tab.id] > 0 && (
              <span className="subtab-count">{tabCounts[tab.id]}</span>
            )}
          </button>
        ))}
      </div>

      <div className="section-header">
        <h3>ค้างอยู่</h3>
        <span className="section-count">{filteredPending.length}</span>
      </div>

      {filteredPending.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="check" size={24} /></div>
          <p className="empty-title">ไม่มี task ค้าง</p>
          <p className="empty-desc">เยี่ยม! ทำงานครบทุกอย่างที่ได้รับมอบหมาย</p>
        </div>
      ) : (
        <div>
          {groupedPending.map(group => (
            <div key={`${group.key}-${group.type}`} className="date-group">
              <DateGroupHeadline groupKey={group.key} type={group.type} count={group.tasks.length} />
              {group.tasks.map(task => (
                <TaskCard
                  key={task.id}
                  task={task}
                  submission={getSubmission(task)}
                  onToggle={handleToggle}
                  onStoreToggle={handleStoreToggle}
                  onSubmit={(storeId) => setSubmitState({ open: true, task, storeId: storeId || null })}
                  resolveAppliesTo={resolveAppliesTo}
                  getPlatform={getPlatform}
                  coupons={coupons}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {filteredDone.length > 0 && (
        <>
          <div className="section-header" style={{ marginTop: 32 }}>
            <h3>เสร็จแล้ว</h3>
            <span className="section-count">{filteredDone.length}</span>
          </div>
          <div>
            {filteredDone.map(task => (
              <TaskCard
                key={task.id}
                task={task}
                submission={getSubmission(task)}
                onToggle={handleToggle}
                onStoreToggle={handleStoreToggle}
                onSubmit={(storeId) => setSubmitState({ open: true, task, storeId: storeId || null })}
                resolveAppliesTo={resolveAppliesTo}
                getPlatform={getPlatform}
                coupons={coupons}
              />
            ))}
          </div>
        </>
      )}

      <SubmitWorkModal
        open={submitState.open}
        task={submitState.task}
        existingSubmission={submitState.task ? getSubmission(submitState.task) : null}
        onClose={() => setSubmitState({ open: false, task: null, storeId: null })}
        onSubmit={handleSubmitWork}
        couponMode={!!submitState.task?.requiresCoupon}
        couponTemplate={submitState.task?.couponTemplate || null}
        storeContext={submitState.storeId ? { storeId: submitState.storeId } : null}
        stores={stores}
        getPlatform={getPlatform}
      />

      <EndOfDayModal
        open={eodModalOpen}
        onClose={() => setEodModalOpen(false)}
        onSubmit={handleEodSubmit}
        pending={todayDailyPending}
        completed={todayCompleted}
        total={todayTotal}
      />

      {/* V33: Coupon form modal — opens when member ticks a requiresCoupon task */}
      {couponState.open && (() => {
        const task = couponState.task;
        const storeId = couponState.storeId;
        const store = storeId ? stores.find(s => s.id === storeId) : null;
        const platform = store ? getPlatform(store.platformId) : null;
        const contextLabel = store
          ? `${platform?.name || ''} · ${store.name} · จาก task "${task?.title || ''}"`
          : `จาก task "${task?.title || ''}"`;
        const ct = task?.couponTemplate || {};
        const initial = {
          storeId: storeId || ct.storeId || '',
          platformId: store?.platformId || '',
          name: task?.title || '',
          // V35: spread manager's coupon template so fields are pre-filled
          discountType: ct.discountType || 'percent',
          discountValue: ct.discountValue || '',
          minSpend: ct.minSpend || '',
          maxUsage: ct.maxUsage || '',
          scope: ct.scope || 'shop',
          productSkus: ct.productSkus || '',
          startDate: ct.startDate || '',
          endDate: ct.endDate || '',
          _hasTemplate: !!task?.couponTemplate,
        };
        return (
          <CouponFormModal
            open={couponState.open}
            initial={initial}
            stores={stores}
            getPlatform={getPlatform}
            contextLabel={contextLabel}
            lockStore={!!storeId}
            onClose={() => setCouponState({ open: false, task: null, storeId: null })}
            onSave={handleCouponSave}
          />
        );
      })()}
    </>
  );
}

// === EOD Banner ===
function EodBanner({ report, total, completed, pending, onSubmit, onUnsubmit }) {
  const submitted = !!report;
  const hasPending = pending.length > 0;
  const allDone = total > 0 && completed === total;

  if (submitted) {
    const cleanSubmit = !report.pendingReason;
    return (
      <div className={`eod-banner ${cleanSubmit ? 'submitted' : 'warning'}`}>
        <div className="eod-banner-content">
          <div className="eod-banner-title">
            {cleanSubmit ? '✅ ส่งงานวันนี้แล้ว' : '⚠️ ส่งงานวันนี้ (มีเหตุผล)'}
          </div>
          <div className="eod-banner-meta">
            <span><Icon name="clock" size={11} /> {formatTime(report.submittedAt)}</span>
            <span>·</span>
            <span>{report.taskCompletedCount}/{report.taskTotalCount} task</span>
            {report.pendingReason && (
              <>
                <span>·</span>
                <span style={{ fontStyle: 'italic' }}>"{report.pendingReason}"</span>
              </>
            )}
          </div>
        </div>
        <button className="btn btn-sm" onClick={onUnsubmit}>
          <Icon name="edit" size={12} /> แก้ไข
        </button>
      </div>
    );
  }

  return (
    <div className={`eod-banner ${hasPending ? 'warning' : ''}`}>
      <div className="eod-banner-content">
        <div className="eod-banner-title">
          📋 ส่งสรุปงานวันนี้ให้ Manager
        </div>
        <div className="eod-banner-meta">
          <span>วันนี้ทำเสร็จ <strong style={{color:'var(--text)'}}>{completed}/{total}</strong></span>
          {hasPending && (
            <>
              <span>·</span>
              <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                ค้าง {pending.length} task
              </span>
            </>
          )}
          {total === 0 && <span style={{ color: 'var(--text-subtle)' }}>· ยังไม่มี task ที่ assign</span>}
        </div>
      </div>
      <button
        className={`btn btn-sm ${allDone ? 'btn-approve' : hasPending ? 'btn-warning' : 'btn-primary'}`}
        onClick={onSubmit}
      >
        <Icon name="send" size={12} />
        ส่งงานวันนี้
      </button>
    </div>
  );
}

function TaskCard({ task, submission, onToggle, onStoreToggle, onSubmit, resolveAppliesTo, getPlatform, coupons }) {
  const isCustom = task.kind === 'custom';
  const due = dueStatus(task.dueDate);
  const subStatus = submission?.status;
  const requiresSubmission = task.requiresSubmission;
  const requiresCoupon = task.requiresCoupon;

  // V33: Detect if a coupon already exists for this task (any store)
  const srcId = isCustom ? task.docId : task.taskId;
  const srcInstId = isCustom ? task.docId : task.instanceId;
  const linkedCoupons = (coupons || []).filter(c =>
    c.sourceTaskId === srcId &&
    c.sourceInstanceId === srcInstId
  );
  const hasAnyCoupon = linkedCoupons.length > 0;

  // V29 BUG #1: per-store check support
  // V30: Filter to only the stores I'm assigned to (per-store assign).
  // If task.myStoreIds is set → only show those stores.
  // If null → legacy task assigned to me (whole task) → show all stores.
  const allTaskStores = !isCustom && resolveAppliesTo ? resolveAppliesTo(task.appliesTo) : [];
  const taskStores = task.myStoreIds && task.myStoreIds.length > 0
    ? allTaskStores.filter(s => task.myStoreIds.includes(s.id))
    : allTaskStores;
  const hasMultipleStores = taskStores.length > 1;
  const storeState = task.tasksByStore || {};
  const doneStores = taskStores.filter(s => storeState[s.id] === true).length;

  return (
    <div className={`task-card ${task.completed ? 'completed' : ''}`}>
      <div className="task-card-check">
        {requiresSubmission ? (
          <span className={`status-icon ${
            subStatus === 'approved' ? 'status-approved' :
            subStatus === 'submitted' ? 'status-submitted' :
            subStatus === 'changes_requested' ? 'status-changes' :
            'status-pending'
          }`} title={
            subStatus === 'approved' ? 'Approved' :
            subStatus === 'submitted' ? 'รอตรวจ' :
            subStatus === 'changes_requested' ? 'ต้องแก้' :
            'ยังไม่ส่ง'
          }>
            {subStatus === 'approved' ? '✓' : subStatus === 'submitted' ? '⏳' : subStatus === 'changes_requested' ? '!' : '○'}
          </span>
        ) : hasMultipleStores ? (
          // V29 BUG #1: Multi-store task — checkbox shows aggregate, click → toggle all
          <input
            type="checkbox"
            checked={task.completed}
            ref={el => { if (el) el.indeterminate = doneStores > 0 && doneStores < taskStores.length; }}
            onChange={(e) => {
              const checked = e.target.checked;
              // Toggle all stores at once
              taskStores.forEach(s => onStoreToggle(task, s.id, checked));
            }}
            title={`${doneStores}/${taskStores.length} ร้านเสร็จ — คลิกเพื่อติ๊กทุกร้าน`}
          />
        ) : (
          <input type="checkbox" checked={task.completed}
            onChange={(e) => onToggle(task, e.target.checked)} />
        )}
      </div>
      <div style={{ minWidth: 0 }}>
        <p className="task-card-title">{task.title}</p>
        {task.description && (
          <p className="text-muted" style={{ fontSize: 12, margin: '4px 0 6px' }}>
            {task.description}
          </p>
        )}
        <div className="task-card-meta">
          {task.priority && task.priority !== 'medium' && (
            <span className={`priority-tag priority-${task.priority}`}>{task.priority}</span>
          )}
          {!isCustom && (
            <>
              <span className="task-card-meta-item">
                <Icon name="calendar" size={12} /> {task.typeLabel}
              </span>
              <span className="task-card-meta-item text-mono">{task.instanceId}</span>
              <span className="text-subtle" style={{ fontSize: 11 }}>{task.groupName}</span>
            </>
          )}
          {/* V29 BUG #1: Per-store check summary */}
          {hasMultipleStores && !requiresSubmission && (
            <StoreCheckSummary
              stores={taskStores}
              storeState={storeState}
              getPlatform={getPlatform}
              onToggle={(storeId, checked) => onStoreToggle(task, storeId, checked)}
            />
          )}
          {task.dueDate && (
            <span className={`task-card-meta-item task-due ${due || ''}`}>
              <Icon name="clock" size={12} /> {formatDate(task.dueDate)}
            </span>
          )}
          {/* V32: dueDay for weekly/monthly */}
          {task.dueDay && (task.type === 'weekly' || task.type === 'monthly') && (() => {
            const label = formatDueDay(task.dueDay, task.type);
            const status = dueDayStatus(task.dueDay, task.type);
            if (!label) return null;
            const dueClass = status === 'overdue' ? 'overdue' :
                             status === 'today' ? 'soon' : '';
            return (
              <span className={`task-card-meta-item task-due ${dueClass}`}>
                <Icon name="calendar" size={12} /> {label}
              </span>
            );
          })()}
          {requiresSubmission && (
            <span className="badge-default" style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)' }}>
              ส่งงาน
            </span>
          )}
          {/* V33: Coupon badge */}
          {requiresCoupon && (
            <span className="badge-default" style={{ background: 'var(--info-bg, #E6F1FB)', color: 'var(--info-text, #0C447C)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Icon name="ticket" size={10} /> คูปอง
            </span>
          )}
          {requiresCoupon && hasAnyCoupon && (
            <span className="pill pill-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Icon name="check" size={10} /> บันทึกแล้ว ({linkedCoupons.length})
            </span>
          )}
          {subStatus === 'submitted' && <span className="pill pill-warning">รอตรวจ</span>}
          {subStatus === 'changes_requested' && <span className="pill pill-danger">ต้องแก้</span>}
          {subStatus === 'approved' && <span className="pill pill-success">Approved</span>}
        </div>
        {subStatus === 'changes_requested' && submission?.reviewComment && (
          <div className="comment-box" style={{ marginTop: 8 }}>
            <strong>Manager ขอแก้:</strong> {submission.reviewComment}
          </div>
        )}
      </div>

      {/* Action button */}
      <div>
        {requiresSubmission ? (
          subStatus === 'approved' ? (
            submission?.link ? (
              <a href={normalizeUrl(submission.link)} target="_blank" rel="noopener noreferrer"
                 className="btn btn-sm" style={{ textDecoration: 'none' }}>
                <Icon name="check" /> ดูงาน
              </a>
            ) : <span className="pill pill-success">เสร็จ</span>
          ) : subStatus === 'submitted' ? (
            <span className="pill pill-warning">รอตรวจ</span>
          ) : subStatus === 'changes_requested' ? (
            <button className="submit-btn" onClick={() => onSubmit(null)}>
              <Icon name="send" size={11} /> {requiresCoupon ? 'ส่งใหม่ + คูปอง' : 'ส่งใหม่'}
            </button>
          ) : (
            <button className="submit-btn" onClick={() => onSubmit(null)}>
              <Icon name="send" size={11} /> {requiresCoupon ? 'ส่งงาน + คูปอง' : 'ส่งงาน'}
            </button>
          )
        ) : null}
      </div>

      <span className={`task-source-badge ${isCustom ? 'custom' : ''}`}>
        {isCustom ? 'Custom' : task.typeLabel}
      </span>
    </div>
  );
}

// V35: Date group headline — formats date key into Thai readable label
const TH_MONTHS = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

function DateGroupHeadline({ groupKey, type, count }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let label = groupKey;
  let sub = '';
  let isToday = false;
  let isOverdue = false;

  if (type === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(groupKey)) {
    const [y, m, d] = groupKey.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const diff = Math.round((today - date) / 86400000);
    const thYear = y + 543;
    label = `${d} ${TH_MONTHS[m]} ${thYear}`;
    const dayName = TH_DAYS[date.getDay()];

    if (diff === 0) { sub = `วันนี้ · ${dayName}`; isToday = true; }
    else if (diff === 1) { sub = `เมื่อวาน · ${dayName}`; isOverdue = true; }
    else if (diff > 1) { sub = `${diff} วันก่อน · ${dayName}`; isOverdue = true; }
    else if (diff === -1) { sub = `พรุ่งนี้ · ${dayName}`; }
    else { sub = dayName; }
  } else if (type === 'weekly' && /^\d{4}-W\d+/.test(groupKey)) {
    const wk = groupKey.replace(/^\d{4}-W/, '');
    label = `สัปดาห์ที่ ${wk}`;
    sub = groupKey;
  } else if (type === 'monthly' && /^\d{4}-\d{2}$/.test(groupKey)) {
    const [y, m] = groupKey.split('-').map(Number);
    label = `${TH_MONTHS[m]} ${y + 543}`;
  } else if (type === 'campaign') {
    label = 'Campaign';
    sub = groupKey;
  } else if (groupKey === 'no-date') {
    label = 'ไม่มีกำหนด';
  }

  const countLabel = isOverdue ? `${count} task ค้าง` : `${count} task`;

  return (
    <div className={`date-group-h ${isToday ? 'today' : ''} ${isOverdue ? 'overdue' : ''}`}>
      <span className="date-group-label">{label}</span>
      {sub && <span className="date-group-sub">{sub}</span>}
      <span className={`date-group-count ${isOverdue ? 'danger' : isToday ? 'info' : ''}`}>
        {countLabel}
      </span>
    </div>
  );
}
