import { useEffect, useState, useMemo, useRef } from 'react';
import {
  instanceDoc, saveInstanceField, deleteInstance, saveInstanceMeta, saveInstanceTaskByStore,
  saveAssignByStore,
  instancesCol, onSnapshot, query, orderBy, logActivity,
  addChecklistTask, updateChecklistTask, deleteChecklistTask,
  submitWork, deleteSubmission,
  createInstanceWithAssigns,
} from '../lib/firestore';
import { useChecklistTasks, getTasksByType, groupTasks } from '../lib/checklistTasks';
import { useSubmissions, getSubmissionKey, normalizeUrl } from '../lib/submissions';
import { formatDueDay, dueDayStatus } from '../lib/dueDay';
import { useToast } from '../lib/toast';
import { useSeat } from '../lib/seat';
import { useMembers, useMember } from '../lib/members';
import { useStores } from '../lib/stores';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';
import ChecklistTaskModal from '../components/ChecklistTaskModal';
import SubmitWorkModal from '../components/SubmitWorkModal';
import NewInstanceModal from '../components/NewInstanceModal';
import DailyBriefing from '../components/DailyBriefing';
import StoreCheckSummary from '../components/StoreCheckSummary';

const TYPE_META = {
  daily: { label: 'Daily', title: 'Daily operations checklist', subtitle: 'งานประจำวันสำหรับทีมดูแลร้าน Shopee', num: '01' },
  weekly: { label: 'Weekly', title: 'Weekly operations review', subtitle: 'ทบทวนผลและวางแผนรายสัปดาห์', num: '02' },
  monthly: { label: 'Monthly', title: 'Monthly strategic review', subtitle: 'ทบทวนรายเดือน + วางกลยุทธ์', num: '03' },
  campaign: { label: 'Campaign', title: 'Campaign execution', subtitle: 'จัดการ Mega Campaign', num: '04' },
};

function todayId() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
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
function thisMonthId() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function defaultInstanceId(type) {
  if (type === 'daily') return todayId();
  if (type === 'weekly') return thisWeekId();
  if (type === 'monthly') return thisMonthId();
  if (type === 'campaign') return `campaign-${Date.now()}`;
  return 'default';
}
function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}
function formatThaiDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}
function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const target = new Date(dateStr); target.setHours(0,0,0,0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export default function ChecklistPage({ type }) {
  const meta = TYPE_META[type];
  const toast = useToast();
  const confirm = useConfirm();
  const { seatId } = useSeat();
  const { members } = useMembers();
  const { stores, platforms, resolveAppliesTo, getStore, getPlatform } = useStores();
  const me = useMember(seatId);
  const isManager = me?.role === 'manager';
  const isCampaign = type === 'campaign';

  const { tasks: allTasks, loading: tasksLoading } = useChecklistTasks();
  const { submissions } = useSubmissions();
  const [instanceId, setInstanceId] = useState(() => defaultInstanceId(type));
  const [instances, setInstances] = useState([]);
  const [docData, setDocData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [assignOpenFor, setAssignOpenFor] = useState(null);
  const [assignAnchor, setAssignAnchor] = useState(null);
  const [showHidden, setShowHidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [storeFilter, setStoreFilter] = useState('all'); // 'all' | storeId
  const [viewMode, setViewMode] = useState('group'); // 'group' | 'store' | 'person'
  const [modalState, setModalState] = useState({ open: false, editing: null });
  const [submitState, setSubmitState] = useState({ open: false, task: null });
  const [newInstanceModalOpen, setNewInstanceModalOpen] = useState(false);

  // V8: When type changes, default to TODAY (not last viewed) + auto-create if needed
  useEffect(() => {
    const todayInstanceId = defaultInstanceId(type);
    setInstanceId(todayInstanceId);

    // Auto-create only Daily/Weekly/Monthly (not Campaign — those need manual setup)
    if (type !== 'campaign') {
      createInstanceWithAssigns(type, todayInstanceId, true).catch(e => {
        console.warn('Auto-create skipped:', e?.message);
      });
    }
  }, [type]);

  useEffect(() => {
    const q = query(instancesCol(), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.type === type) list.push({ id: data.instanceId });
      });
      setInstances(list);
    });
    return unsub;
  }, [type]);

  useEffect(() => {
    if (!type || !instanceId) return;
    setLoading(true);
    const unsub = onSnapshot(instanceDoc(type, instanceId), (snap) => {
      if (snap.exists()) setDocData(snap.data());
      else setDocData({ tasks: {}, inputs: {}, summaries: {}, assigns: {}, completedBy: {}, meta: {} });
      setLoading(false);
    });
    return unsub;
  }, [type, instanceId]);

  const typeTasks = useMemo(
    () => getTasksByType(allTasks, type, isManager && showHidden),
    [allTasks, type, isManager, showHidden]
  );

  const filteredTasks = useMemo(() => {
    let result = typeTasks;

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.groupLabel || '').toLowerCase().includes(q)
      );
    }

    // Filter by selected store
    if (storeFilter !== 'all') {
      result = result.filter(t => {
        const taskStores = resolveAppliesTo(t.appliesTo);
        return taskStores.some(s => s.id === storeFilter);
      });
    }

    return result;
  }, [typeTasks, searchQuery, storeFilter, resolveAppliesTo]);

  const groups = useMemo(() => groupTasks(filteredTasks), [filteredTasks]);

  if (!meta) return <div className="empty-state">ไม่พบหมวด</div>;
  if (tasksLoading || loading || !docData) {
    return <div className="loading"><div className="spinner" /> Loading...</div>;
  }

  const taskState = docData.tasks || {};
  const inputs = docData.inputs || {};
  const assigns = docData.assigns || {};
  const assignsByStore = docData.assignsByStore || {};
  const instanceMeta = docData.meta || {};

  const visibleTasks = typeTasks.filter(t => !t.hidden);
  const totalTasks = visibleTasks.length;
  const doneTasks = visibleTasks.filter(t => taskState[t.id]).length;
  const progressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  // Campaign countdown
  const campaignEnd = instanceMeta.endDate;
  const daysToDeadline = daysUntil(campaignEnd);

  const handleTaskToggle = async (taskId, checked, task) => {
    // If task requires submission, can't just check it
    if (task?.requiresSubmission && checked) {
      toast('Task นี้ต้องส่งงานก่อน คลิก "ส่งงาน"');
      return;
    }
    try {
      await saveInstanceField(type, instanceId, 'tasks', taskId, checked);
      if (checked && seatId) {
        await saveInstanceField(type, instanceId, 'completedBy', taskId, seatId);
        await logActivity(seatId, 'completed', `${type}/${instanceId}/${taskId}`);
      }
    } catch (e) { toast('Error'); }
  };

  // Per-store task toggle
  const handleTaskStoreToggle = async (taskId, storeId, checked, task) => {
    if (task?.requiresSubmission && checked) {
      toast('Task นี้ต้องส่งงานก่อน');
      return;
    }
    try {
      await saveInstanceTaskByStore(type, instanceId, taskId, storeId, checked);
      // Auto: if all stores done, mark task done. If any store not done, mark task not done.
      const taskStores = resolveAppliesTo(task.appliesTo);
      const currentStoreState = (docData?.tasksByStore?.[taskId] || {});
      const newState = { ...currentStoreState, [storeId]: checked };
      const allChecked = taskStores.every(s => newState[s.id] === true);
      await saveInstanceField(type, instanceId, 'tasks', taskId, allChecked);
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleInput = async (top, key, value) => {
    try { await saveInstanceField(type, instanceId, top, key, value); }
    catch (e) { toast('Error'); }
  };

  const handleAssign = async (taskId, memberId) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    try {
      // V30: write to legacy assigns AND assignsByStore for all stores of this task
      await saveInstanceField(type, instanceId, 'assigns', taskId, memberId || null);
      // Also propagate to per-store
      const task = typeTasks.find(t => t.id === taskId);
      if (task) {
        const taskStores = resolveAppliesTo(task.appliesTo);
        // Sequential to keep simple; sets all stores to this member or clears all
        for (const s of taskStores) {
          await saveAssignByStore(type, instanceId, taskId, s.id, memberId || null);
        }
      }
      if (memberId && seatId) {
        await logActivity(seatId, 'assigned', `${type}/${instanceId}/${taskId} -> ${memberId}`);
      }
      toast('Assigned');
      setAssignOpenFor(null);
    } catch (e) { console.error(e); toast('Error'); }
  };

  // V30: Per-store assign — assign one specific store of a task to a member
  const handleAssignStore = async (taskId, storeId, memberId) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    try {
      await saveAssignByStore(type, instanceId, taskId, storeId, memberId || null);
      if (memberId && seatId) {
        await logActivity(seatId, 'assigned_store', `${type}/${instanceId}/${taskId}/${storeId} -> ${memberId}`);
      }
      toast(memberId ? 'Assigned' : 'Cleared');
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleNewInstance = () => {
    setNewInstanceModalOpen(true);
  };

  const handleCreateInstance = async (id, meta) => {
    setNewInstanceModalOpen(false);
    setInstanceId(id);
    // If campaign, save startDate/endDate to instance meta
    if (type === 'campaign' && meta) {
      try {
        if (meta.name) await saveInstanceMeta(type, id, 'name', meta.name);
        if (meta.startDate) await saveInstanceMeta(type, id, 'startDate', meta.startDate);
        if (meta.endDate) await saveInstanceMeta(type, id, 'endDate', meta.endDate);
        toast('สร้างแคมเปญแล้ว');
      } catch (e) { console.error(e); toast('Error saving meta'); }
    } else {
      toast('สร้างแล้ว');
    }
  };

  const handleDeleteInstance = async () => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    const ok = await confirm({
      title: `ลบ ${meta.label} "${instanceId}"?`,
      message: 'ข้อมูลทั้งหมดของ instance นี้จะถูกลบ (checkbox, หมายเหตุ, assignment, submissions)',
      warning: 'ลบแล้วกู้คืนไม่ได้',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try {
      await deleteInstance(type, instanceId);
      toast('ลบแล้ว');
      setInstanceId(defaultInstanceId(type));
    } catch (e) { toast('Error'); }
  };

  const handleSaveDate = async (key, value) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    try {
      await saveInstanceMeta(type, instanceId, key, value);
      toast('Saved');
    } catch (e) { toast('Error'); }
  };

  const openAddModal = (groupKey) => {
    if (!isManager) return;
    setModalState({ open: true, editing: null, defaultGroup: groupKey });
  };

  const openEditModal = (task) => {
    if (!isManager) return;
    setModalState({ open: true, editing: task });
  };

  const handleSaveTask = async (data) => {
    try {
      if (modalState.editing) {
        await updateChecklistTask(modalState.editing.id, data, seatId);
        toast('Updated');
      } else {
        const maxOrder = Math.max(0, ...allTasks.filter(t => t.type === type).map(t => t.order ?? 0));
        await addChecklistTask({ ...data, type, order: maxOrder + 1 }, seatId);
        toast('Task added');
      }
      setModalState({ open: false, editing: null });
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleDeleteTask = async (task) => {
    if (!isManager) return;
    const ok = await confirm({
      title: `ลบ task "${task.title}"?`,
      message: 'Task นี้จะถูกลบออกถาวรจากทุก instance',
      warning: task.isDefault ? 'Task นี้เป็น default — ถ้าลบจะหายถาวร พิจารณาใช้ "ซ่อน" แทนถ้าแค่ไม่อยากให้ทำ' : null,
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try {
      await deleteChecklistTask(task.id);
      toast('ลบแล้ว');
    } catch (e) { toast('Error'); }
  };

  const handleHideTask = async (task) => {
    if (!isManager) return;
    const ok = await confirm({
      title: `ซ่อน task "${task.title}"?`,
      message: 'Task จะหายจาก checklist แต่ข้อมูลยังอยู่ — เลิกซ่อนได้ภายหลัง',
      variant: 'warning',
      confirmText: 'ซ่อน',
      icon: 'eye-off',
    });
    if (!ok) return;
    try { await updateChecklistTask(task.id, { hidden: true }, seatId); toast('ซ่อนแล้ว'); }
    catch (e) { toast('Error'); }
  };

  const handleUnhideTask = async (task) => {
    try { await updateChecklistTask(task.id, { hidden: false }, seatId); toast('Restored'); }
    catch (e) { toast('Error'); }
  };

  const handleSubmitWork = async ({ link, note }) => {
    if (!submitState.task) return;
    try {
      await submitWork(type, instanceId, submitState.task.id, submitState.task.title, link, note, seatId);
      await logActivity(seatId, 'submit_work', `${type}/${instanceId}/${submitState.task.id}`);
      toast('ส่งงานแล้ว — รอ Manager ตรวจ');
      setSubmitState({ open: false, task: null });
    } catch (e) { console.error(e); toast('Error'); }
  };

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow">
          <Icon name={type === 'campaign' ? 'zap' : 'calendar'} size={12} /> {meta.num} · {meta.label}
        </p>
        <h1 className="page-title">{meta.title}</h1>
        <p className="page-subtitle">{meta.subtitle}</p>
      </div>

      {/* === Toolbar Card: Row 1 (actions) + Row 2 (view/filter) in single box === */}
      <div className="toolbar-card">
        <div className="toolbar-row-actions">
          <select className="input input-sm input-instance"
            value={instanceId} onChange={(e) => setInstanceId(e.target.value)}>
            {!instances.find(i => i.id === instanceId) && (
              <option value={instanceId}>{instanceId} (current)</option>
            )}
            {instances.map(i => <option key={i.id} value={i.id}>{i.id}</option>)}
          </select>
          {!isCampaign && instanceId !== defaultInstanceId(type) && (
            <button className="btn btn-sm btn-accent"
              onClick={() => {
                const today = defaultInstanceId(type);
                setInstanceId(today);
                createInstanceWithAssigns(type, today, true).catch(() => {});
              }}
              title="กลับไปวันปัจจุบัน">
              <Icon name="calendar" size={14} /> {type === 'daily' ? 'วันนี้' : type === 'weekly' ? 'สัปดาห์นี้' : 'เดือนนี้'}
            </button>
          )}
          <button className="btn btn-sm" onClick={handleNewInstance} title="สร้าง instance ใหม่">
            <Icon name="plus" size={14} /> สร้าง
          </button>
          {isManager && instances.find(i => i.id === instanceId) && (
            <button className="btn btn-sm btn-icon btn-icon-danger" onClick={handleDeleteInstance} title="ลบ instance นี้">
              <Icon name="trash" size={14} />
            </button>
          )}
          {isManager && (
            <button className={`btn btn-sm btn-icon ${showHidden ? 'btn-accent' : ''}`}
              onClick={() => setShowHidden(!showHidden)}
              title={showHidden ? 'ซ่อน task ที่ถูกซ่อน' : 'แสดง task ที่ซ่อน'}>
              <Icon name="eye-off" size={14} />
            </button>
          )}
          <div className="search-wrap">
            <Icon name="search" size={14} />
            <input
              type="text"
              className="input input-sm search-input"
              placeholder="ค้นหา task, ผู้รับผิดชอบ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="search-clear" onClick={() => setSearchQuery('')} title="ล้าง">
                <Icon name="x" size={10} />
              </button>
            )}
          </div>
          <div className="progress-card-v3">
            <span className="progress-text">{doneTasks}/{totalTasks}</span>
            <div className="progress-track">
              <div className={`progress-fill ${progressPct === 100 ? 'complete' : ''}`}
                style={{ width: `${progressPct}%` }} />
            </div>
            <span className="progress-pct">{progressPct}%</span>
          </div>
        </div>

        {!isCampaign && stores.length > 0 && (
          <div className="toolbar-row-filters">
            <div className="toolbar-group">
              <span className="toolbar-group-label">View</span>
              <div className="view-toggle-v2">
                <button className={viewMode === 'group' ? 'active' : ''} onClick={() => setViewMode('group')}>
                  <Icon name="layers" size={12} /> Group
                </button>
                <button className={viewMode === 'store' ? 'active' : ''} onClick={() => setViewMode('store')}>
                  <Icon name="store" size={12} /> Store
                </button>
                <button className={viewMode === 'person' ? 'active' : ''} onClick={() => setViewMode('person')}>
                  <Icon name="users" size={12} /> Person
                </button>
              </div>
            </div>

            <div className="toolbar-divider" />

            <div className="toolbar-group">
              <span className="toolbar-group-label">Filter</span>
              <select
                className="store-filter-select-v3"
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
              >
                <option value="all">ทุกร้าน ({stores.filter(s => s.active).length})</option>
                {stores.filter(s => s.active).map(s => {
                  const platform = getPlatform(s.platformId);
                  return (
                    <option key={s.id} value={s.id}>
                      {platform?.name ? `${platform.name} · ` : ''}{s.name}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        )}
      </div>

      {isCampaign && (
        <CampaignDateRange
          meta={instanceMeta}
          isManager={isManager}
          onSave={handleSaveDate}
          daysToDeadline={daysToDeadline}
        />
      )}

      <DailyBriefing
        briefing={instanceMeta.briefing}
        isManager={isManager}
        type={type}
        onSave={(v) => saveInstanceMeta(type, instanceId, 'briefing', v)}
      />

      {groups.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="list" size={24} /></div>
          <p className="empty-title">ยังไม่มี task</p>
          <p className="empty-desc">{isManager ? 'คลิก "+ เพิ่ม task" เพื่อสร้าง' : 'รอ Manager เพิ่ม task'}</p>
          {isManager && (
            <button className="btn btn-accent" onClick={() => setModalState({ open: true, editing: null })}>
              <Icon name="plus" /> เพิ่ม task แรก
            </button>
          )}
        </div>
      ) : (() => {
        // === Render helper for a single task row (reused across all view modes) ===
        let taskCounter = 0;
        // currentStoreId: optional — when in "By Store" view, this is the store of current section
        // It's used to: (1) hide per-store pills (redundant in store section), (2) show single check for that store only
        const renderTaskRow = (task, currentStoreId = null) => {
          taskCounter++;
          const taskId = task.id;
          const noteKey = `note_${taskId}`;
          const resultKey = `result_${taskId}`;
          const checked = !!taskState[taskId];
          const assignedTo = assigns[taskId];
          const assignedMember = members.find(m => m.id === assignedTo);
          const isHidden = task.hidden;
          const isMyTask = assignedTo === seatId;

          const subKey = getSubmissionKey(type, instanceId, taskId);
          const submission = submissions[subKey];
          const subStatus = submission?.status;

          // Per-store state for this task
          const storeState = docData?.tasksByStore?.[taskId] || {};
          const taskStores = resolveAppliesTo(task.appliesTo);

          // In "By Store" view, the row's check represents that ONE store only
          const isByStoreContext = !!currentStoreId;
          const storeChecked = isByStoreContext ? storeState[currentStoreId] === true : checked;

          // Priority dot color (instead of text badge)
          const priorityColor = task.priority === 'high' ? 'var(--danger)' :
                                task.priority === 'low' ? 'var(--text-subtle)' :
                                null;

          return (
            <div key={taskId} className={`task-row-v2 ${storeChecked ? 'done' : ''} ${isHidden ? 'hidden-task' : ''}`}>
              <div className="task-num">
                {priorityColor && <span className="priority-dot" style={{ background: priorityColor }} />}
                {String(taskCounter).padStart(2, '0')}
              </div>
              <div className="task-check">
                <input type="checkbox"
                  checked={storeChecked}
                  disabled={isHidden || task.requiresSubmission}
                  onChange={(e) => {
                    if (isByStoreContext) {
                      handleTaskStoreToggle(taskId, currentStoreId, e.target.checked, task);
                    } else {
                      handleTaskToggle(taskId, e.target.checked, task);
                    }
                  }} />
              </div>
              <div className="task-text">
                <div className="task-text-main">
                  {task.title}
                  {task.requiresSubmission && (
                    <span className="badge-submit-req">ส่งงาน</span>
                  )}
                  {subStatus && <SubmissionBadge status={subStatus} />}
                  {task.dueDate && (
                    <span className="task-due-meta">
                      <Icon name="clock" size={10} /> {formatThaiDate(task.dueDate)}
                    </span>
                  )}
                  {/* V32: dueDay display for weekly/monthly */}
                  {task.dueDay && (type === 'weekly' || type === 'monthly') && (() => {
                    const label = formatDueDay(task.dueDay, type);
                    const status = dueDayStatus(task.dueDay, type);
                    if (!label) return null;
                    const cls = status === 'overdue' ? 'task-due-meta task-due-overdue' :
                                status === 'today' ? 'task-due-meta task-due-today' :
                                'task-due-meta';
                    return (
                      <span className={cls}>
                        <Icon name="calendar" size={10} /> {label}
                      </span>
                    );
                  })()}
                  {/* Per-store summary — inline with title */}
                  {!isByStoreContext && taskStores.length > 0 && (() => {
                    if (storeFilter !== 'all' && !taskStores.find(s => s.id === storeFilter)) return null;
                    const visibleStores = storeFilter === 'all' ? taskStores : taskStores.filter(s => s.id === storeFilter);
                    return (
                      <StoreCheckSummary
                        stores={visibleStores}
                        storeState={storeState}
                        getPlatform={getPlatform}
                        onToggle={(storeId, val) => handleTaskStoreToggle(taskId, storeId, val, task)}
                        disabled={isHidden || task.requiresSubmission}
                      />
                    );
                  })()}
                </div>
                {task.description && (
                  <div className="task-desc">{task.description}</div>
                )}
                {subStatus === 'changes_requested' && submission?.reviewComment && (
                  <div className="comment-box-inline">
                    <strong>Manager ขอแก้:</strong> {submission.reviewComment}
                  </div>
                )}
              </div>

              <div className="task-assign-cell">
                <AssignByStoreCell
                  taskId={taskId}
                  taskStores={taskStores}
                  assignsByStore={assignsByStore[taskId] || {}}
                  legacyAssign={assignedTo}
                  members={members}
                  isManager={isManager}
                  isHidden={isHidden}
                  currentStoreId={currentStoreId}
                  onAssignStore={handleAssignStore}
                  onAssignAll={handleAssign}
                  getPlatform={getPlatform}
                />
              </div>

              {task.requiresSubmission ? (
                <SubmissionCell
                  task={task}
                  submission={submission}
                  isMyTask={isMyTask}
                  onSubmit={() => setSubmitState({ open: true, task })}
                />
              ) : (
                <DebouncedInput
                  placeholder="หมายเหตุ"
                  initialValue={inputs[noteKey] || ''}
                  onBlur={(v) => handleInput('inputs', noteKey, v)}
                  className="task-input task-input-v2"
                  disabled={isHidden}
                />
              )}
              <DebouncedInput
                placeholder="ผลลัพธ์"
                initialValue={inputs[resultKey] || ''}
                onBlur={(v) => handleInput('inputs', resultKey, v)}
                className="task-input task-input-v2"
                disabled={isHidden}
              />

              {isManager && (
                <div className="row-actions-v2">
                  {isHidden ? (
                    <button className="btn btn-ghost btn-icon btn-xs"
                      onClick={() => handleUnhideTask(task)} title="เลิกซ่อน">
                      <Icon name="check" size={12} />
                    </button>
                  ) : (
                    <>
                      <button className="btn btn-ghost btn-icon btn-xs"
                        onClick={() => openEditModal(task)} title="แก้ไข">
                        <Icon name="edit" size={12} />
                      </button>
                      <button className="btn btn-ghost btn-icon btn-xs"
                        onClick={() => handleHideTask(task)} title="ซ่อน">
                        <Icon name="eye-off" size={12} />
                      </button>
                      <button className="btn btn-ghost btn-icon btn-xs btn-icon-danger"
                        onClick={() => handleDeleteTask(task)} title="ลบ">
                        <Icon name="trash" size={12} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        };

        // === BY STORE VIEW ===
        if (viewMode === 'store') {
          // Build list of stores to render (filter by storeFilter, group by platform)
          const activeStores = stores.filter(s => s.active);
          const visibleStores = storeFilter === 'all' ? activeStores : activeStores.filter(s => s.id === storeFilter);

          return (
            <>
              {visibleStores.length === 0 && (
                <div className="empty-state">
                  <p className="empty-title">ไม่มีร้าน</p>
                </div>
              )}
              {visibleStores.map(store => {
                const platform = getPlatform(store.platformId);
                // Tasks that apply to this store
                const storeTasks = filteredTasks.filter(t => {
                  const ts = resolveAppliesTo(t.appliesTo);
                  return ts.some(s => s.id === store.id);
                });
                const doneInStore = storeTasks.filter(t => {
                  const sState = docData?.tasksByStore?.[t.id] || {};
                  return sState[store.id] === true || taskState[t.id] === true;
                }).length;
                const pct = storeTasks.length > 0 ? Math.round((doneInStore / storeTasks.length) * 100) : 0;

                return (
                  <div key={store.id} style={{ marginBottom: 0 }}>
                    <div className={`store-section-bar platform-${platform?.id || 'default'}`}>
                      <div className="store-section-bar-icon">
                        {(store.name || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="store-section-bar-info">
                        {platform?.name && <span className="store-section-bar-platform">{platform.name}</span>}
                        <span className="store-section-bar-name">{store.name}</span>
                        <span className="store-section-bar-meta">
                          {storeTasks.length} task · {doneInStore} เสร็จ · {storeTasks.length - doneInStore} ค้าง
                        </span>
                      </div>
                      <div className="store-section-bar-progress">
                        <div className="store-section-bar-progress-track">
                          <div className="store-section-bar-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="store-section-bar-pct">{pct}%</span>
                      </div>
                    </div>

                    <div className="task-table-header">
                      <div>#</div>
                      <div></div>
                      <div>Task</div>
                      <div>Assign</div>
                      <div>หมายเหตุ</div>
                      <div>ผลลัพธ์</div>
                      <div></div>
                    </div>

                    <div className="task-list">
                      {storeTasks.length === 0 ? (
                        <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-subtle)', fontSize: 12, fontStyle: 'italic' }}>
                          ไม่มี task ที่ผูกกับร้านนี้
                        </div>
                      ) : storeTasks.map(t => renderTaskRow(t, store.id))}
                    </div>
                  </div>
                );
              })}
            </>
          );
        }

        // === BY PERSON VIEW ===
        if (viewMode === 'person') {
          // Group tasks by assignee
          const groupedByMember = {};
          members.forEach(m => { groupedByMember[m.id] = []; });
          const unassigned = [];

          filteredTasks.forEach(t => {
            const aid = assigns[t.id];
            if (aid && groupedByMember[aid]) {
              groupedByMember[aid].push(t);
            } else {
              unassigned.push(t);
            }
          });

          return (
            <>
              {members.map(m => {
                const myTasks = groupedByMember[m.id];
                if (myTasks.length === 0) return null;
                const done = myTasks.filter(t => taskState[t.id]).length;
                const pct = myTasks.length > 0 ? Math.round((done / myTasks.length) * 100) : 0;
                return (
                  <div key={m.id}>
                    <div className="store-section-bar person-bar" style={{ '--member-color': m.color, background: `linear-gradient(135deg, ${m.color}, ${m.color}dd)` }}>
                      <div className="store-section-bar-icon" style={{ background: 'rgba(255,255,255,0.2)' }}>{getInitials(m.name)}</div>
                      <div className="store-section-bar-info">
                        <span className="store-section-bar-platform">{m.role}</span>
                        <span className="store-section-bar-name">{m.name}</span>
                        <span className="store-section-bar-meta">
                          {myTasks.length} task · {done} เสร็จ · {myTasks.length - done} ค้าง
                        </span>
                      </div>
                      <div className="store-section-bar-progress">
                        <div className="store-section-bar-progress-track">
                          <div className="store-section-bar-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="store-section-bar-pct">{pct}%</span>
                      </div>
                    </div>
                    <div className="task-table-header">
                      <div>#</div>
                      <div></div>
                      <div>Task</div>
                      <div>Assign</div>
                      <div>หมายเหตุ</div>
                      <div>ผลลัพธ์</div>
                      <div></div>
                    </div>
                    <div className="task-list">
                      {myTasks.map(t => renderTaskRow(t))}
                    </div>
                  </div>
                );
              })}

              {unassigned.length > 0 && (
                <div>
                  <div className="store-section-bar person-bar" style={{ background: 'linear-gradient(135deg, #71717A, #52525B)' }}>
                    <div className="store-section-bar-icon" style={{ background: 'rgba(255,255,255,0.15)', border: '1px dashed rgba(255,255,255,0.3)' }}>—</div>
                    <div className="store-section-bar-info">
                      <span className="store-section-bar-platform">Unassigned</span>
                      <span className="store-section-bar-name">ยังไม่ assign</span>
                      <span className="store-section-bar-meta">
                        {unassigned.length} task รอคน assign
                      </span>
                    </div>
                  </div>
                  <div className="task-table-header">
                    <div>#</div>
                    <div></div>
                    <div>Task</div>
                    <div>Assign</div>
                    <div>หมายเหตุ</div>
                    <div>ผลลัพธ์</div>
                    <div></div>
                  </div>
                  <div className="task-list">
                    {unassigned.map(t => renderTaskRow(t))}
                  </div>
                </div>
              )}
            </>
          );
        }

        // === BY GROUP VIEW (default) ===
        return groups.map(group => (
        <div key={group.key}>
          <div className="group-header-bar">
            <h3>{group.label}</h3>
            <span className="section-count">{group.tasks.filter(t => !t.hidden).length}</span>
            <div className="spacer" />
          </div>

          <div className="task-table-header">
            <div>#</div>
            <div></div>
            <div>Task</div>
            <div>Assign</div>
            <div>หมายเหตุ</div>
            <div>ผลลัพธ์</div>
            <div></div>
          </div>

          <div className="task-list">
            {group.tasks.map(task => renderTaskRow(task))}
          </div>

          {isManager && (
            <button className="add-task-row"
              onClick={() => setModalState({ open: true, editing: null, defaultGroup: { key: group.key, label: group.label, order: group.order } })}>
              <Icon name="plus" size={14} />
              เพิ่ม task ใน "{group.label}"
            </button>
          )}
        </div>
      ));
      })()}

      {isManager && groups.length > 0 && (
        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <button className="btn btn-ghost"
            onClick={() => setModalState({ open: true, editing: null })}>
            <Icon name="plus" /> เพิ่ม task ใน group ใหม่
          </button>
        </div>
      )}

      <ChecklistTaskModal
        open={modalState.open}
        type={type}
        existingGroups={groups}
        initial={modalState.editing || (modalState.defaultGroup ? { group: modalState.defaultGroup.key } : null)}
        onClose={() => setModalState({ open: false, editing: null })}
        onSave={handleSaveTask}
      />

      <SubmitWorkModal
        open={submitState.open}
        task={submitState.task}
        existingSubmission={submitState.task ? submissions[getSubmissionKey(type, instanceId, submitState.task.id)] : null}
        onClose={() => setSubmitState({ open: false, task: null })}
        onSubmit={handleSubmitWork}
      />

      <NewInstanceModal
        open={newInstanceModalOpen}
        type={type}
        existingIds={instances.map(i => i.id)}
        onClose={() => setNewInstanceModalOpen(false)}
        onCreate={handleCreateInstance}
      />
    </>
  );
}

function CampaignDateRange({ meta, isManager, onSave, daysToDeadline }) {
  const start = meta.startDate;
  const end = meta.endDate;

  return (
    <div className="date-range">
      <div className="date-range-item">
        <span className="date-range-label">เริ่มต้น</span>
        {isManager ? (
          <input type="date" className="input input-sm" style={{ minWidth: 140 }}
            value={start || ''} onChange={(e) => onSave('startDate', e.target.value)} />
        ) : (
          <span className="date-range-value">{formatThaiDate(start) || '—'}</span>
        )}
      </div>

      <div className="date-range-divider" />

      <div className="date-range-item">
        <span className="date-range-label">Deadline</span>
        {isManager ? (
          <input type="date" className="input input-sm" style={{ minWidth: 140 }}
            value={end || ''} onChange={(e) => onSave('endDate', e.target.value)} />
        ) : (
          <span className="date-range-value">{formatThaiDate(end) || '—'}</span>
        )}
      </div>

      {daysToDeadline !== null && end && (
        <div className="countdown">
          <span className={`countdown-num ${daysToDeadline < 0 ? 'overdue' : daysToDeadline <= 3 ? 'urgent' : ''}`}>
            {Math.abs(daysToDeadline)}
          </span>
          <span className="countdown-label">
            {daysToDeadline < 0 ? 'วันล่วงเลย' : daysToDeadline === 0 ? 'วันนี้!' : 'วันก่อนถึง'}
          </span>
        </div>
      )}
    </div>
  );
}

function SubmissionCell({ task, submission, isMyTask, onSubmit }) {
  const status = submission?.status;

  if (status === 'approved') {
    return (
      <div style={{ borderLeft: '1px solid var(--border)', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
        <span className="pill pill-success">✓ Approved</span>
        {submission.link && (
          <a href={normalizeUrl(submission.link)} target="_blank" rel="noopener noreferrer"
             className="submission-link" style={{ fontSize: 11 }}>
            ดูงาน
          </a>
        )}
      </div>
    );
  }

  if (status === 'submitted') {
    return (
      <div style={{ borderLeft: '1px solid var(--border)', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
        <span className="pill pill-warning">รอตรวจ</span>
        {submission.link && (
          <a href={normalizeUrl(submission.link)} target="_blank" rel="noopener noreferrer"
             className="submission-link" style={{ fontSize: 11 }}>
            ดู
          </a>
        )}
      </div>
    );
  }

  if (status === 'changes_requested') {
    return (
      <div style={{ borderLeft: '1px solid var(--border)', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span className="pill pill-danger" style={{ fontSize: 10 }}>ต้องแก้</span>
        {isMyTask && (
          <button className="submit-btn" onClick={onSubmit}>
            <Icon name="send" size={11} /> ส่งใหม่
          </button>
        )}
      </div>
    );
  }

  // No submission yet
  if (isMyTask) {
    return (
      <div style={{ borderLeft: '1px solid var(--border)', padding: '8px 12px', display: 'flex', alignItems: 'center' }}>
        <button className="submit-btn" onClick={onSubmit}>
          <Icon name="send" size={11} /> ส่งงาน
        </button>
      </div>
    );
  }

  return (
    <div style={{ borderLeft: '1px solid var(--border)', padding: '8px 12px', fontSize: 11, color: 'var(--text-subtle)' }}>
      ยังไม่ส่ง
    </div>
  );
}

function SubmissionBadge({ status }) {
  if (status === 'submitted') return <span className="pill pill-warning" style={{ marginLeft: 8, fontSize: 10 }}>รอตรวจ</span>;
  if (status === 'approved') return <span className="pill pill-success" style={{ marginLeft: 8, fontSize: 10 }}>Approved</span>;
  if (status === 'changes_requested') return <span className="pill pill-danger" style={{ marginLeft: 8, fontSize: 10 }}>ต้องแก้</span>;
  return null;
}

function AssignDropdown({ members, currentId, onSelect, onClose, anchorEl }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, placement: 'bottom' });

  // Calculate position based on anchor element
  useEffect(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const POPOVER_WIDTH = 240;
    const POPOVER_HEIGHT = Math.min(60 + members.length * 36 + 24, 320); // header + items + footer
    const margin = 4;

    // Default: below anchor, right-aligned to anchor
    let top = rect.bottom + margin;
    let left = rect.right - POPOVER_WIDTH;
    let placement = 'bottom';

    // Flip if would go off bottom of viewport
    if (top + POPOVER_HEIGHT > window.innerHeight - 8) {
      top = rect.top - POPOVER_HEIGHT - margin;
      placement = 'top';
    }

    // Don't go off left edge
    if (left < 8) left = 8;
    // Don't go off right edge
    if (left + POPOVER_WIDTH > window.innerWidth - 8) {
      left = window.innerWidth - POPOVER_WIDTH - 8;
    }

    setPos({ top, left, placement });
  }, [anchorEl, members.length]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target) && anchorEl && !anchorEl.contains(e.target)) {
        onClose();
      }
    };
    const handleScroll = () => onClose(); // close on scroll to avoid stale position
    const handleKeydown = (e) => { if (e.key === 'Escape') onClose(); };

    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('keydown', handleKeydown);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('keydown', handleKeydown);
    };
  }, [onClose, anchorEl]);

  return (
    <div
      ref={ref}
      className="assign-popover"
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        zIndex: 9999,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="assign-popover-header">Assign to</div>
      <div className="assign-popover-list">
        <button
          className={`assign-popover-item ${!currentId ? 'active' : ''}`}
          onClick={() => onSelect(null)}
        >
          <span className="assign-popover-avatar unassigned">—</span>
          <span className="assign-popover-name">Unassign</span>
        </button>
        {members.map(m => (
          <button
            key={m.id}
            className={`assign-popover-item ${currentId === m.id ? 'active' : ''}`}
            onClick={() => onSelect(m.id)}
          >
            <span className="assign-popover-avatar" style={{ background: m.color }}>
              {getInitials(m.name)}
            </span>
            <span className="assign-popover-name">{m.name}</span>
            {m.role === 'manager' && (
              <span className="assign-popover-role">Manager</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// V31: Per-store assign cell — shows an avatar-stack summary button.
// Click → opens "Assign per store" popover with full mapping table.
// In "By Store" view (currentStoreId set), shows a single chip for that store only.
function AssignByStoreCell({
  taskId, taskStores, assignsByStore, legacyAssign,
  members, isManager, isHidden, currentStoreId,
  onAssignStore, onAssignAll, getPlatform,
}) {
  const [openMode, setOpenMode] = useState(null); // null | 'single' | 'split'
  const [anchor, setAnchor] = useState(null);

  // ====== By Store view: show only that store's assignee ======
  if (currentStoreId) {
    const memberId = assignsByStore[currentStoreId] || legacyAssign || null;
    const member = memberId ? members.find(m => m.id === memberId) : null;
    return (
      <>
        <button
          className="assign-btn"
          onClick={(e) => {
            if (isHidden || !isManager) return;
            if (openMode === 'single') setOpenMode(null);
            else { setOpenMode('single'); setAnchor(e.currentTarget); }
          }}
          disabled={isHidden || !isManager}
          title={isManager ? 'Assign ร้านนี้' : 'เฉพาะ Manager'}
        >
          {member ? (
            <span className="assign-pill">
              <span className="avatar avatar-xs" style={{ background: member.color }}>
                {getInitials(member.name)}
              </span>
              {member.name}
            </span>
          ) : (
            <span className="assign-empty">+ assign</span>
          )}
        </button>
        {openMode === 'single' && isManager && (
          <AssignDropdown
            members={members}
            currentId={memberId}
            anchorEl={anchor}
            onSelect={(id) => { onAssignStore(taskId, currentStoreId, id); setOpenMode(null); }}
            onClose={() => setOpenMode(null)}
          />
        )}
      </>
    );
  }

  // ====== Group/Person view: avatar-stack summary ======
  // Compute summary state
  const assignedStoreIds = taskStores.filter(s => assignsByStore[s.id]);
  const assignedCount = assignedStoreIds.length;
  const totalStores = taskStores.length;

  // Unique members assigned across stores
  const uniqueMemberIds = Array.from(new Set(assignedStoreIds.map(s => assignsByStore[s.id])));
  const uniqueMembers = uniqueMemberIds.map(id => members.find(m => m.id === id)).filter(Boolean);

  // Determine state
  let state, badge, badgeClass;
  if (totalStores === 0) {
    state = 'no-stores';
  } else if (assignedCount === 0) {
    state = 'empty';
  } else if (uniqueMemberIds.length === 1 && assignedCount === totalStores) {
    state = 'all-same';
    badge = 'ทุกร้าน';
    badgeClass = '';
  } else if (assignedCount === totalStores) {
    state = 'all-split';
    badge = 'แยกร้าน';
    badgeClass = '';
  } else {
    state = 'partial';
    badge = `${assignedCount}/${totalStores} ร้าน`;
    badgeClass = 'badge-warn';
  }

  // ====== Empty state ======
  if (state === 'empty' || state === 'no-stores') {
    return (
      <>
        <button
          className="assign-empty-btn"
          onClick={(e) => {
            if (isHidden || !isManager || totalStores === 0) return;
            if (openMode === 'split') setOpenMode(null);
            else { setOpenMode('split'); setAnchor(e.currentTarget); }
          }}
          disabled={isHidden || !isManager || totalStores === 0}
          title={totalStores === 0 ? 'ไม่มีร้าน' : (isManager ? 'มอบหมาย' : 'เฉพาะ Manager')}
        >
          <Icon name="plus" size={11} /> assign
        </button>
        {openMode === 'split' && isManager && (
          <AssignSplitPopover
            taskStores={taskStores}
            assignsByStore={assignsByStore}
            members={members}
            getPlatform={getPlatform}
            anchorEl={anchor}
            onAssignStore={(sid, mid) => onAssignStore(taskId, sid, mid)}
            onAssignAll={(mid) => onAssignAll(taskId, mid)}
            onClose={() => setOpenMode(null)}
          />
        )}
      </>
    );
  }

  // ====== Has assigns: render summary button ======
  // Build avatars: max 4 visible, rest as +N
  const MAX_AV = 4;
  const visibleMembers = uniqueMembers.slice(0, MAX_AV);
  const overflow = uniqueMembers.length - visibleMembers.length;
  const showName = uniqueMembers.length === 1;

  return (
    <>
      <button
        className="assign-summary-btn"
        onClick={(e) => {
          if (isHidden || !isManager) return;
          if (openMode === 'split') setOpenMode(null);
          else { setOpenMode('split'); setAnchor(e.currentTarget); }
        }}
        disabled={isHidden || !isManager}
        title={isManager ? 'จัดการ assign per store' : 'เฉพาะ Manager'}
      >
        <span className="asum-stack">
          {visibleMembers.map((m, i) => (
            <span
              key={m.id}
              className={`asum-avatar ${visibleMembers.length > 1 ? 'stacked' : ''}`}
              style={{ background: m.color, zIndex: visibleMembers.length - i }}
            >
              {getInitials(m.name)}
            </span>
          ))}
          {overflow > 0 && (
            <span className="asum-avatar stacked asum-overflow">+{overflow}</span>
          )}
        </span>
        {showName ? (
          <span className="asum-name">{visibleMembers[0]?.name}</span>
        ) : (
          <span className="asum-count">{uniqueMembers.length} คน</span>
        )}
        {badge && <span className={`asum-badge ${badgeClass}`}>{badge}</span>}
        <Icon name="chevron-down" size={12} className="asum-chev" />
      </button>
      {openMode === 'split' && isManager && (
        <AssignSplitPopover
          taskStores={taskStores}
          assignsByStore={assignsByStore}
          members={members}
          getPlatform={getPlatform}
          anchorEl={anchor}
          onAssignStore={(sid, mid) => onAssignStore(taskId, sid, mid)}
          onAssignAll={(mid) => onAssignAll(taskId, mid)}
          onClose={() => setOpenMode(null)}
        />
      )}
    </>
  );
}

// V31: Polished split-assign popover.
// Shows a list of stores with a member picker per row, plus bulk action buttons.
// Each row's pill is itself a click trigger that opens an inline AssignDropdown.
function AssignSplitPopover({
  taskStores, assignsByStore, members, getPlatform,
  anchorEl, onAssignStore, onAssignAll, onClose,
}) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [openRowStoreId, setOpenRowStoreId] = useState(null); // null | storeId | '__BULK__'
  const [rowAnchor, setRowAnchor] = useState(null);

  useEffect(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const W = 340;
    const H = Math.min(96 + taskStores.length * 48 + 50, 460);
    let top = rect.bottom + 6;
    let left = rect.right - W;
    if (top + H > window.innerHeight - 8) top = rect.top - H - 6;
    if (left < 8) left = 8;
    if (left + W > window.innerWidth - 8) left = window.innerWidth - W - 8;
    setPos({ top, left });
  }, [anchorEl, taskStores.length]);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target) && anchorEl && !anchorEl.contains(e.target)) {
        onClose();
      }
    };
    const onScroll = () => onClose();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const t = setTimeout(() => document.addEventListener('mousedown', onClick), 0);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchorEl, onClose]);

  return (
    <div
      ref={ref}
      className="assign-split-popover"
      style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 9990 }}
    >
      <div className="asp-head">
        <span className="asp-head-title">Assign per store</span>
      </div>
      <div className="asp-list">
        {taskStores.map(s => {
          const memberId = assignsByStore[s.id];
          const member = memberId ? members.find(m => m.id === memberId) : null;
          const platform = getPlatform ? getPlatform(s.platformId) : null;
          return (
            <div key={s.id} className="asp-row">
              <span className="asp-row-dot" style={{ background: s.color }} />
              <span className="asp-row-store">
                <span className="asp-row-platform">{platform?.name || ''}</span>
                <span className="asp-row-name">{s.name}</span>
              </span>
              <button
                className={`asp-row-pill ${member ? 'assigned' : 'empty'}`}
                onClick={(e) => {
                  if (openRowStoreId === s.id) setOpenRowStoreId(null);
                  else { setOpenRowStoreId(s.id); setRowAnchor(e.currentTarget); }
                }}
              >
                {member ? (
                  <>
                    <span className="asp-row-pill-avatar" style={{ background: member.color }}>
                      {getInitials(member.name)}
                    </span>
                    <span className="asp-row-pill-name">{member.name}</span>
                  </>
                ) : (
                  <>
                    <Icon name="plus" size={10} />
                    <span>assign</span>
                  </>
                )}
                <Icon name="chevron-down" size={10} className="asp-row-pill-chev" />
              </button>
              {openRowStoreId === s.id && (
                <AssignDropdown
                  members={members}
                  currentId={memberId}
                  anchorEl={rowAnchor}
                  onSelect={(id) => { onAssignStore(s.id, id); setOpenRowStoreId(null); }}
                  onClose={() => setOpenRowStoreId(null)}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="asp-foot">
        <button
          className="asp-foot-btn"
          onClick={(e) => {
            if (openRowStoreId === '__BULK__') setOpenRowStoreId(null);
            else { setOpenRowStoreId('__BULK__'); setRowAnchor(e.currentTarget); }
          }}
        >
          <Icon name="users" size={11} /> Assign ทุกร้านคนเดียว
        </button>
        <button
          className="asp-foot-btn asp-foot-btn-danger"
          onClick={() => {
            // Clear all stores
            taskStores.forEach(s => onAssignStore(s.id, null));
          }}
        >
          ล้างทั้งหมด
        </button>
        {openRowStoreId === '__BULK__' && (
          <AssignDropdown
            members={members}
            currentId={null}
            anchorEl={rowAnchor}
            onSelect={(id) => { onAssignAll(id); setOpenRowStoreId(null); onClose(); }}
            onClose={() => setOpenRowStoreId(null)}
          />
        )}
      </div>
    </div>
  );
}

function DebouncedInput({ initialValue, onBlur, ...props }) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => { setValue(initialValue); }, [initialValue]);
  return (
    <input {...props} type="text" value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => { if (value !== initialValue) onBlur(value); }} />
  );
}
