import { useEffect, useState, useMemo, useRef } from 'react';
import {
  instanceDoc, saveInstanceField, deleteInstance, saveInstanceMeta, saveInstanceTaskByStore,
  instancesCol, onSnapshot, query, orderBy, logActivity,
  addChecklistTask, updateChecklistTask, deleteChecklistTask,
  submitWork, saveCampaignKpi,
} from '../lib/firestore';
import { useChecklistTasks, getTasksByType } from '../lib/checklistTasks';
import { useSubmissions, getSubmissionKey } from '../lib/submissions';
import { useToast } from '../lib/toast';
import { useSeat } from '../lib/seat';
import { useMembers, useMember } from '../lib/members';
import { useStores } from '../lib/stores';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';
import ChecklistTaskModal from '../components/ChecklistTaskModal';
import SubmitWorkModal from '../components/SubmitWorkModal';
import NewInstanceModal from '../components/NewInstanceModal';

// === Helpers ===
function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}
function formatThaiDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}
function daysBetween(start, end) {
  if (!start || !end) return null;
  const s = new Date(start); s.setHours(0, 0, 0, 0);
  const e = new Date(end); e.setHours(0, 0, 0, 0);
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}
function daysUntil(date) {
  if (!date) return null;
  return daysBetween(new Date(), date);
}

// === Default KPIs for Sven Trading ===
const DEFAULT_KPIS = [
  { key: 'gmv', label: 'GMV / Revenue', unit: '฿', target: 0 },
  { key: 'orders', label: 'Total Orders', unit: '', target: 0 },
  { key: 'roas', label: 'ROAS', unit: 'x', target: 0 },
  { key: 'voucher', label: 'Voucher Spend', unit: '฿', target: 0 },
];

export default function CampaignPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { seatId } = useSeat();
  const { members } = useMembers();
  const { stores, resolveAppliesTo, getPlatform } = useStores();
  const me = useMember(seatId);
  const isManager = me?.role === 'manager';

  const { tasks: allTasks } = useChecklistTasks();
  const { submissions } = useSubmissions();
  const [instances, setInstances] = useState([]);
  const [instanceId, setInstanceId] = useState(null);
  const [docData, setDocData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [newInstanceModalOpen, setNewInstanceModalOpen] = useState(false);
  const [taskModal, setTaskModal] = useState({ open: false, editing: null, defaultPhase: null });
  const [submitState, setSubmitState] = useState({ open: false, task: null });
  const [view, setView] = useState('phase'); // 'phase' | 'timeline' | 'person'
  const [storeFilter, setStoreFilter] = useState('all');

  // Subscribe to all campaign instances
  useEffect(() => {
    const q = query(instancesCol(), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.type === 'campaign') list.push({ id: data.instanceId, meta: data.meta });
      });
      setInstances(list);
      // Default to first if not set
      if (list.length > 0 && !instanceId) {
        setInstanceId(list[0].id);
      } else if (list.length === 0) {
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  // Subscribe to current instance
  useEffect(() => {
    if (!instanceId) { setDocData(null); return; }
    setLoading(true);
    const unsub = onSnapshot(instanceDoc('campaign', instanceId), (snap) => {
      if (snap.exists()) setDocData(snap.data());
      else setDocData({ tasks: {}, inputs: {}, assigns: {}, completedBy: {}, meta: {} });
      setLoading(false);
    });
    return unsub;
  }, [instanceId]);

  const campaignTasks = useMemo(
    () => getTasksByType(allTasks, 'campaign', false),
    [allTasks]
  );

  const handleCreateInstance = async (id, meta) => {
    setNewInstanceModalOpen(false);
    setInstanceId(id);
    if (meta) {
      try {
        if (meta.name) await saveInstanceMeta('campaign', id, 'name', meta.name);
        if (meta.startDate) await saveInstanceMeta('campaign', id, 'startDate', meta.startDate);
        if (meta.endDate) await saveInstanceMeta('campaign', id, 'endDate', meta.endDate);
        toast('สร้างแคมเปญแล้ว');
      } catch (e) { toast('Error'); }
    }
  };

  const handleDeleteCampaign = async () => {
    if (!isManager || !instanceId) return;
    const camp = instances.find(i => i.id === instanceId);
    const campaignName = camp?.meta?.name || instanceId;
    const ok = await confirm({
      title: `ลบแคมเปญ "${campaignName}"?`,
      message: 'แคมเปญนี้จะถูกลบทั้งหมด รวมถึง:\n• ข้อมูล meta (ชื่อ, วันเริ่ม, deadline, KPIs)\n• การ assign task\n• Submissions ที่ผูกกับแคมเปญนี้\n• Briefing และ comments',
      warning: 'ลบแล้วกู้คืนไม่ได้ (Task definitions ยังเก็บไว้สำหรับแคมเปญอื่น)',
      variant: 'danger',
      confirmText: 'ลบแคมเปญ',
    });
    if (!ok) return;
    try {
      await deleteInstance('campaign', instanceId);
      toast('ลบแคมเปญแล้ว');
      // Switch to next campaign if any
      const remaining = instances.filter(i => i.id !== instanceId);
      setInstanceId(remaining[0]?.id || null);
    } catch (e) {
      console.error(e);
      toast('Error');
    }
  };

  if (instances.length === 0 && !loading) {
    return (
      <>
        <div className="page-header">
          <p className="page-eyebrow"><Icon name="zap" size={12} /> 04 · Campaign</p>
          <h1 className="page-title">Campaign Execution</h1>
          <p className="page-subtitle">จัดการ Mega Campaign แบบมืออาชีพ</p>
        </div>
        <div className="empty-state">
          <div className="empty-icon"><Icon name="rocket" size={32} /></div>
          <p className="empty-title">ยังไม่มีแคมเปญ</p>
          <p className="empty-desc">{isManager ? 'สร้างแคมเปญใหม่เพื่อเริ่มต้น' : 'รอ Manager สร้างแคมเปญ'}</p>
          {isManager && (
            <button className="btn btn-primary" onClick={() => setNewInstanceModalOpen(true)}>
              <Icon name="plus" size={14} /> สร้างแคมเปญแรก
            </button>
          )}
        </div>
        <NewInstanceModal
          open={newInstanceModalOpen}
          type="campaign"
          existingIds={[]}
          onClose={() => setNewInstanceModalOpen(false)}
          onCreate={handleCreateInstance}
        />
      </>
    );
  }

  if (loading || !docData) {
    return <div className="loading"><div className="spinner" /> Loading campaign...</div>;
  }

  const meta = docData.meta || {};
  const taskState = docData.tasks || {};
  const assigns = docData.assigns || {};
  const kpis = meta.kpis || {};

  const totalTasks = campaignTasks.length;
  const doneTasks = campaignTasks.filter(t => taskState[t.id]).length;
  const progressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const startDate = meta.startDate;
  const endDate = meta.endDate;
  const launchDate = meta.launchDate || endDate;

  const daysToLaunch = launchDate ? daysUntil(launchDate) : null;
  const daysTotal = (startDate && endDate) ? (daysBetween(startDate, endDate) + 1) : null;
  const daysToEnd = endDate ? daysUntil(endDate) : null;
  const daysFromStart = startDate ? daysBetween(startDate, new Date().toISOString().split('T')[0]) : null;
  const elapsedPct = (daysTotal && daysFromStart != null && daysTotal > 0)
    ? Math.max(0, Math.min(100, Math.round((daysFromStart / daysTotal) * 100)))
    : 0;

  // Group tasks by phase
  const phasesConfig = meta.phases && meta.phases.length > 0 ? meta.phases : [
    { id: 'pre', label: 'Pre-Launch Preparation', icon: 'flag' },
    { id: 'launch', label: 'Launch Week', icon: 'rocket' },
    { id: 'post', label: 'Post-Launch Review', icon: 'chart' },
  ];

  const tasksByPhase = phasesConfig.map(phase => {
    const phaseTasks = campaignTasks.filter(t => (t.phase || 'pre') === phase.id);
    const phaseDone = phaseTasks.filter(t => taskState[t.id]).length;
    const phasePct = phaseTasks.length > 0 ? Math.round((phaseDone / phaseTasks.length) * 100) : 0;
    let status = 'upcoming';
    if (phasePct === 100) status = 'done';
    else if (phaseDone > 0 || phase.id === 'launch') status = 'active';
    return { ...phase, tasks: phaseTasks, done: phaseDone, total: phaseTasks.length, pct: phasePct, status };
  });

  // Risk alerts
  const risks = computeRisks(campaignTasks, taskState, assigns, submissions, members, launchDate);

  // Team workload
  const teamWorkload = computeTeamWorkload(campaignTasks, assigns, taskState, members);

  // === Handlers ===
  const handleTaskToggle = async (taskId, checked, task) => {
    if (task?.requiresSubmission && checked) {
      toast('Task นี้ต้องส่งงานก่อน');
      return;
    }
    try {
      await saveInstanceField('campaign', instanceId, 'tasks', taskId, checked);
      if (checked && seatId) {
        await saveInstanceField('campaign', instanceId, 'completedBy', taskId, seatId);
      }
    } catch (e) { toast('Error'); }
  };

  const handleTaskStoreToggle = async (taskId, storeId, checked, task) => {
    if (task?.requiresSubmission && checked) { toast('Task นี้ต้องส่งงาน'); return; }
    try {
      await saveInstanceTaskByStore('campaign', instanceId, taskId, storeId, checked);
      const taskStores = resolveAppliesTo(task.appliesTo);
      const currentStoreState = (docData?.tasksByStore?.[taskId] || {});
      const newState = { ...currentStoreState, [storeId]: checked };
      const allChecked = taskStores.every(s => newState[s.id] === true);
      await saveInstanceField('campaign', instanceId, 'tasks', taskId, allChecked);
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleSaveDate = async (key, value) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    try {
      await saveInstanceMeta('campaign', instanceId, key, value);
      toast('บันทึก');
    } catch (e) { toast('Error'); }
  };

  const handleSaveKpi = async (key, value) => {
    if (!isManager) return;
    try { await saveCampaignKpi(instanceId, key, value); toast('บันทึก KPI'); }
    catch (e) { toast('Error'); }
  };

  const handleSaveTask = async (data) => {
    try {
      if (taskModal.editing) {
        await updateChecklistTask(taskModal.editing.id, data, seatId);
        toast('Updated');
      } else {
        const maxOrder = Math.max(0, ...allTasks.filter(t => t.type === 'campaign').map(t => t.order ?? 0));
        await addChecklistTask({
          ...data,
          type: 'campaign',
          order: maxOrder + 1,
          phase: data.phase || taskModal.defaultPhase || 'pre',
        }, seatId);
        toast('Task added');
      }
      setTaskModal({ open: false, editing: null });
    } catch (e) { toast('Error'); }
  };

  const handleDeleteTask = async (task) => {
    if (!isManager) return;
    const ok = await confirm({
      title: `ลบ task "${task.title}"?`,
      message: 'Task นี้จะถูกลบถาวร',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try { await deleteChecklistTask(task.id); toast('ลบแล้ว'); }
    catch (e) { toast('Error'); }
  };

  const handleAssign = async (taskId, memberId) => {
    if (!isManager) return;
    try {
      await saveInstanceField('campaign', instanceId, 'assigns', taskId, memberId || null);
      toast('Assigned');
    } catch (e) { toast('Error'); }
  };

  const handleSubmitWork = async ({ link, note }) => {
    if (!submitState.task) return;
    try {
      await submitWork('campaign', instanceId, submitState.task.id, submitState.task.title, link, note, seatId);
      toast('ส่งงานแล้ว');
      setSubmitState({ open: false, task: null });
    } catch (e) { toast('Error'); }
  };

  const campaignName = meta.name || instanceId;

  return (
    <>
      {/* === Page Header === */}
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="zap" size={12} /> 04 · Campaign</p>
        <h1 className="page-title">Campaign Execution</h1>
        <p className="page-subtitle">จัดการแคมเปญแบบมืออาชีพ — phase, timeline, KPI, risk</p>
      </div>

      {/* === Toolbar === */}
      <div className="toolbar">
        <div className="toolbar-left">
          <select className="input input-sm" style={{ minWidth: 200 }}
            value={instanceId || ''} onChange={(e) => setInstanceId(e.target.value)}>
            {instances.map(i => (
              <option key={i.id} value={i.id}>{i.meta?.name || i.id}</option>
            ))}
          </select>
          {isManager && (
            <button className="btn btn-sm btn-primary" onClick={() => setNewInstanceModalOpen(true)}>
              <Icon name="plus" size={14} /> สร้างแคมเปญใหม่
            </button>
          )}
          {isManager && instanceId && (
            <button className="btn btn-sm btn-danger" onClick={handleDeleteCampaign} title="ลบแคมเปญนี้">
              <Icon name="trash" size={14} /> ลบแคมเปญนี้
            </button>
          )}
        </div>
      </div>

      {/* === HERO === */}
      <div className="campaign-hero">
        <div className="campaign-hero-content">
          <div className="campaign-hero-eyebrow">Active Campaign</div>
          {isManager ? (
            <input
              className="campaign-hero-name-input"
              value={campaignName}
              onChange={(e) => handleSaveDate('name', e.target.value)}
              placeholder="ชื่อแคมเปญ"
            />
          ) : (
            <h1>{campaignName}</h1>
          )}

          <div className="campaign-hero-meta">
            <div className="campaign-hero-meta-item">
              <span className="campaign-hero-meta-label">เริ่มต้น</span>
              <span className="campaign-hero-meta-value">
                {isManager ? (
                  <input type="date" value={startDate || ''}
                    onChange={(e) => handleSaveDate('startDate', e.target.value)} />
                ) : formatThaiDate(startDate)}
              </span>
            </div>
            <div className="campaign-hero-meta-item">
              <span className="campaign-hero-meta-label">🚀 Launch Day</span>
              <span className="campaign-hero-meta-value">
                {isManager ? (
                  <input type="date" value={launchDate || ''}
                    onChange={(e) => handleSaveDate('launchDate', e.target.value)} />
                ) : formatThaiDate(launchDate)}
              </span>
            </div>
            <div className="campaign-hero-meta-item">
              <span className="campaign-hero-meta-label">Deadline</span>
              <span className="campaign-hero-meta-value">
                {isManager ? (
                  <input type="date" value={endDate || ''}
                    onChange={(e) => handleSaveDate('endDate', e.target.value)} />
                ) : formatThaiDate(endDate)}
              </span>
            </div>
          </div>

          <div className="campaign-progress">
            <div className="campaign-progress-text">
              <div className="campaign-progress-label">ความคืบหน้ารวม</div>
              <div className="campaign-progress-bar">
                <div className="campaign-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <div className="campaign-progress-stat">
              <div className="campaign-progress-num">{progressPct}%</div>
              <div className="campaign-progress-sub">{doneTasks}/{totalTasks} task</div>
            </div>
          </div>

          <div className="countdown-bar">
            <CountdownCell
              num={daysToLaunch != null ? Math.abs(daysToLaunch) : '—'}
              label={daysToLaunch == null ? 'Launch Day' :
                daysToLaunch < 0 ? `เลย Launch แล้ว` :
                daysToLaunch === 0 ? 'Launch วันนี้!' : 'วันก่อน Launch'}
              urgent={daysToLaunch != null && daysToLaunch <= 7 && daysToLaunch >= 0}
              critical={daysToLaunch != null && daysToLaunch <= 2 && daysToLaunch >= 0}
              over={daysToLaunch != null && daysToLaunch < 0}
            />
            <CountdownCell
              num={daysTotal != null ? daysTotal : '—'}
              label="วันรวม Campaign"
            />
            <CountdownCell
              num={daysToEnd != null ? Math.abs(daysToEnd) : '—'}
              label={daysToEnd == null ? 'ยังไม่ตั้ง' :
                daysToEnd < 0 ? 'จบแล้ว' :
                daysToEnd === 0 ? 'จบวันนี้' : 'วันถึงปิด Sale'}
              urgent={daysToEnd != null && daysToEnd <= 3 && daysToEnd >= 0}
              over={daysToEnd != null && daysToEnd < 0}
            />
          </div>
        </div>
      </div>

      {/* === KPI Section === */}
      <div className="section-header">
        <h3><Icon name="chart" size={12} /> Campaign KPIs</h3>
        <span className="spacer" />
      </div>
      <div className="campaign-kpi-row">
        {DEFAULT_KPIS.map(k => {
          const value = kpis[k.key] || '—';
          const target = kpis[`${k.key}_target`] || k.target;
          return (
            <KpiCard
              key={k.key}
              kpiKey={k.key}
              label={k.label}
              unit={k.unit}
              value={value}
              target={target}
              isManager={isManager}
              onSave={handleSaveKpi}
            />
          );
        })}
      </div>

      {/* === Risk Alerts === */}
      {risks.length > 0 && (
        <>
          <div className="section-header">
            <h3><Icon name="shield-alert" size={12} /> ความเสี่ยง · {risks.length} รายการ</h3>
            <span className="spacer" />
          </div>
          <div className="risk-alert-list">
            {risks.map((risk, i) => (
              <div key={i} className="risk-alert-item">
                <div className={`risk-alert-icon ${risk.severity}`}>
                  <Icon name={risk.severity === 'critical' ? 'alert' : risk.severity === 'warning' ? 'clock' : 'pulse'} size={14} />
                </div>
                <div>
                  <div className="risk-alert-text" dangerouslySetInnerHTML={{ __html: risk.text }} />
                  {risk.meta && <div className="risk-alert-meta">{risk.meta}</div>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* === Team Workload === */}
      {teamWorkload.length > 0 && (
        <>
          <div className="section-header">
            <h3><Icon name="users" size={12} /> Team Workload</h3>
            <span className="spacer" />
          </div>
          <div className="team-workload-grid">
            {teamWorkload.map(member => (
              <div key={member.id} className="team-workload-card">
                <div className="team-avatar-lg" style={{ background: member.color }}>
                  {getInitials(member.name)}
                </div>
                <div className="team-name">{member.name}</div>
                <div className="team-role">{member.role}</div>
                <div className="team-workload-stats">
                  <span>{member.done}/{member.total} done</span>
                  <span>{member.pct}%</span>
                </div>
                <div className="team-workload-bar">
                  <div className={`team-workload-fill ${member.pct === 0 && member.total > 0 ? 'danger' : member.pct < 50 ? 'warning' : ''}`}
                    style={{ width: `${member.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* === Tasks Section === */}
      <div className="section-header">
        <h3><Icon name="list" size={12} /> Tasks</h3>
        <span className="spacer" />
      </div>

      {/* View Toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div className="view-toggle">
          <button className={view === 'phase' ? 'active' : ''} onClick={() => setView('phase')}>
            <Icon name="layers" size={14} /> By Phase
          </button>
          <button className={view === 'timeline' ? 'active' : ''} onClick={() => setView('timeline')}>
            <Icon name="calendar" size={14} /> Timeline
          </button>
          <button className={view === 'person' ? 'active' : ''} onClick={() => setView('person')}>
            <Icon name="users" size={14} /> By Person
          </button>
        </div>
        {isManager && (
          <button className="btn btn-sm btn-primary"
            onClick={() => setTaskModal({ open: true, editing: null, defaultPhase: 'pre' })}>
            <Icon name="plus" size={14} /> เพิ่ม task
          </button>
        )}
      </div>

      {/* Store filter bar */}
      {stores.length > 0 && (
        <div className="store-filter-bar">
          <span className="store-filter-label">
            <Icon name="store" size={11} style={{ marginRight: 4 }} /> ดูร้าน
          </span>
          <button
            className={`store-filter-pill ${storeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStoreFilter('all')}
          >
            ทั้งหมด
          </button>
          {stores.filter(s => s.active).map(s => {
            const platform = getPlatform(s.platformId);
            return (
              <button
                key={s.id}
                className={`store-filter-pill ${storeFilter === s.id ? 'active' : ''}`}
                onClick={() => setStoreFilter(s.id)}
                title={`${platform?.name || ''} · ${s.name}`}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.color, display: 'inline-block' }} />
                <span style={{ opacity: 0.65, fontSize: 10, marginRight: 2 }}>{platform?.name || ''} ·</span>
                {s.name}
              </button>
            );
          })}
        </div>
      )}

      {view === 'phase' && (
        <PhaseView
          phases={tasksByPhase}
          taskState={taskState}
          assigns={assigns}
          members={members}
          submissions={submissions}
          instanceId={instanceId}
          isManager={isManager}
          seatId={seatId}
          onToggle={handleTaskToggle}
          onAssign={handleAssign}
          onEdit={(t) => setTaskModal({ open: true, editing: t })}
          onDelete={handleDeleteTask}
          onSubmit={(t) => setSubmitState({ open: true, task: t })}
          onAddTask={(phaseId) => setTaskModal({ open: true, editing: null, defaultPhase: phaseId })}
          onTaskStoreToggle={handleTaskStoreToggle}
          resolveAppliesTo={resolveAppliesTo}
          docData={docData}
          storeFilter={storeFilter}
        />
      )}

      {view === 'timeline' && (
        <TimelineView
          tasks={campaignTasks}
          taskState={taskState}
          assigns={assigns}
          members={members}
          submissions={submissions}
          instanceId={instanceId}
          startDate={startDate}
          endDate={endDate}
          launchDate={launchDate}
        />
      )}

      {view === 'person' && (
        <PersonView
          tasks={campaignTasks}
          taskState={taskState}
          assigns={assigns}
          members={members}
          submissions={submissions}
          instanceId={instanceId}
          isManager={isManager}
          seatId={seatId}
          onToggle={handleTaskToggle}
          onSubmit={(t) => setSubmitState({ open: true, task: t })}
        />
      )}

      {/* === Modals === */}
      <NewInstanceModal
        open={newInstanceModalOpen}
        type="campaign"
        existingIds={instances.map(i => i.id)}
        onClose={() => setNewInstanceModalOpen(false)}
        onCreate={handleCreateInstance}
      />

      <ChecklistTaskModal
        open={taskModal.open}
        type="campaign"
        existingGroups={phasesConfig.map(p => ({ key: p.id, label: p.label, order: 0 }))}
        initial={taskModal.editing || (taskModal.defaultPhase ? { group: taskModal.defaultPhase } : null)}
        onClose={() => setTaskModal({ open: false, editing: null })}
        onSave={(data) => handleSaveTask({ ...data, phase: data.group })}
      />

      <SubmitWorkModal
        open={submitState.open}
        task={submitState.task}
        existingSubmission={submitState.task ? submissions[getSubmissionKey('campaign', instanceId, submitState.task.id)] : null}
        onClose={() => setSubmitState({ open: false, task: null })}
        onSubmit={handleSubmitWork}
      />
    </>
  );
}

// === Sub-components ===

function CountdownCell({ num, label, urgent, critical, over }) {
  const cls = critical ? 'critical' : urgent ? 'urgent' : over ? 'over' : '';
  return (
    <div className={`countdown-cell ${cls}`}>
      <div className="countdown-cell-num">{num}</div>
      <div className="countdown-cell-label">{label}</div>
    </div>
  );
}

function KpiCard({ kpiKey, label, unit, value, target, isManager, onSave }) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(value === '—' ? '' : value);

  const handleSave = () => {
    setEditing(false);
    if (editValue !== '' && editValue !== value) {
      onSave(kpiKey, editValue);
    }
  };

  const display = value === '—' ? '—' : (unit === '฿' ? `฿${formatNum(value)}` : unit === 'x' ? `${value}x` : formatNum(value));
  const targetDisplay = target ? (unit === '฿' ? `฿${formatNum(target)}` : unit === 'x' ? `≥ ${target}x` : formatNum(target)) : 'ยังไม่ตั้ง';

  return (
    <div className="campaign-kpi-card">
      <div className="campaign-kpi-label">{label}</div>
      {editing && isManager ? (
        <input
          type="text"
          className="input input-sm"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setEditing(false); }}
          autoFocus
          style={{ fontSize: 20, fontWeight: 700, padding: 4 }}
        />
      ) : (
        <div className="campaign-kpi-value"
          onClick={() => isManager && setEditing(true)}
          style={{ cursor: isManager ? 'pointer' : 'default' }}
          title={isManager ? 'คลิกเพื่อแก้' : ''}>
          {display}
        </div>
      )}
      <div className="campaign-kpi-target">Target: {targetDisplay}</div>
    </div>
  );
}

function formatNum(v) {
  const n = parseFloat(v);
  if (isNaN(n)) return v;
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toLocaleString();
}

// === Phase View ===
function PhaseView({ phases, taskState, assigns, members, submissions, instanceId, isManager, seatId, onToggle, onAssign, onEdit, onDelete, onSubmit, onAddTask, onTaskStoreToggle, resolveAppliesTo, docData, storeFilter }) {
  const [openPhases, setOpenPhases] = useState(() => Object.fromEntries(phases.map(p => [p.id, true])));
  const [assignOpenFor, setAssignOpenFor] = useState(null);
  const [assignAnchor, setAssignAnchor] = useState(null);

  const togglePhase = (id) => setOpenPhases({ ...openPhases, [id]: !openPhases[id] });

  let counter = 0;

  return (
    <>
      {phases.map((phase) => {
        const isOpen = openPhases[phase.id];
        return (
          <div key={phase.id} className={`phase-card ${phase.status}`}>
            <div className="phase-header" onClick={() => togglePhase(phase.id)}>
              <div className={`phase-icon ${phase.status}`}>
                {phase.status === 'done' ? <Icon name="check" size={16} /> : phases.indexOf(phase) + 1}
              </div>
              <div>
                <h3 className="phase-title">{phase.label}</h3>
                <div className="phase-dates">
                  <span>{phase.total} task</span>
                </div>
              </div>
              <div className="phase-progress-mini">
                <div className={`phase-progress-mini-fill ${phase.status === 'done' ? 'done' : ''}`}
                  style={{ width: `${phase.pct}%` }} />
              </div>
              <span className={`phase-status ${phase.status}`}>
                {phase.status === 'done' ? 'เสร็จ 100%' : phase.status === 'active' ? `กำลังทำ ${phase.pct}%` : 'รอเริ่ม'}
              </span>
            </div>

            {isOpen && (
              <div className="phase-tasks">
                {phase.tasks.length === 0 ? (
                  <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    ยังไม่มี task ใน phase นี้
                  </div>
                ) : phase.tasks.map(task => {
                  counter++;
                  const checked = !!taskState[task.id];
                  const assignedTo = assigns[task.id];
                  const assignedMember = members.find(m => m.id === assignedTo);
                  const sub = submissions[getSubmissionKey('campaign', instanceId, task.id)];
                  const subStatus = sub?.status;
                  const isMyTask = assignedTo === seatId;

                  return (
                    <div key={task.id} className={`phase-task ${checked ? 'done' : ''}`}>
                      <div className="task-num">{String(counter).padStart(2, '0')}</div>
                      <div className="task-check">
                        <input type="checkbox" checked={checked}
                          disabled={task.requiresSubmission}
                          onChange={(e) => onToggle(task.id, e.target.checked, task)} />
                      </div>
                      <div className="task-text-col">
                        {task.title}
                        {task.requiresSubmission && (
                          <span className="badge-default" style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)', marginLeft: 6 }}>
                            ส่งงาน
                          </span>
                        )}
                        {/* Per-store checks */}
                        {(() => {
                          const taskStores = resolveAppliesTo(task.appliesTo);
                          if (taskStores.length === 0) return null;
                          if (storeFilter !== 'all' && !taskStores.find(s => s.id === storeFilter)) return null;
                          const visibleStores = storeFilter === 'all' ? taskStores : taskStores.filter(s => s.id === storeFilter);
                          const storeState = docData?.tasksByStore?.[task.id] || {};
                          return (
                            <div className="store-checks" style={{ marginTop: 6 }}>
                              {visibleStores.map(s => {
                                const isChecked = storeState[s.id] === true;
                                return (
                                  <label key={s.id} className={`store-check ${isChecked ? 'checked' : ''}`}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      disabled={task.requiresSubmission}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        onTaskStoreToggle(task.id, s.id, e.target.checked, task);
                                      }}
                                    />
                                    <span className="store-check-dot" style={{ background: s.color }} />
                                    <span>{s.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                      <DueCell dueDate={task.dueDate} />
                      <div style={{ position: 'relative' }}>
                        <button className="assign-btn" style={{ width: '100%', borderLeft: 'none' }}
                          onClick={(e) => {
                            if (assignOpenFor === task.id) {
                              setAssignOpenFor(null);
                            } else {
                              setAssignOpenFor(task.id);
                              setAssignAnchor(e.currentTarget);
                            }
                          }}
                          disabled={!isManager}>
                          {assignedMember ? (
                            <span className="assign-pill">
                              <span className="avatar avatar-xs" style={{ background: assignedMember.color }}>
                                {getInitials(assignedMember.name)}
                              </span>
                              {assignedMember.name}
                            </span>
                          ) : <span className="assign-empty">ยังไม่ assign</span>}
                        </button>
                        {assignOpenFor === task.id && isManager && (
                          <AssignDropdown members={members} currentId={assignedTo}
                            anchorEl={assignAnchor}
                            onSelect={(id) => { onAssign(task.id, id); setAssignOpenFor(null); }}
                            onClose={() => setAssignOpenFor(null)} />
                        )}
                      </div>
                      <SubmissionPill task={task} sub={sub} isMyTask={isMyTask} onSubmit={() => onSubmit(task)} />
                      {isManager && (
                        <div style={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                          <button className="btn btn-ghost btn-icon btn-xs" onClick={() => onEdit(task)} title="แก้">
                            <Icon name="edit" size={12} />
                          </button>
                          <button className="btn btn-ghost btn-icon btn-xs btn-icon-danger" onClick={() => onDelete(task)} title="ลบ">
                            <Icon name="trash" size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {isManager && (
                  <button className="add-task-row" onClick={() => onAddTask(phase.id)}
                    style={{ margin: '8px 16px 12px' }}>
                    <Icon name="plus" size={14} /> เพิ่ม task ใน {phase.label}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function DueCell({ dueDate }) {
  if (!dueDate) return <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>—</span>;
  const days = daysUntil(dueDate);
  const cls = days < 0 ? 'overdue' : days <= 2 ? 'urgent' : '';
  return (
    <span className={`task-due-pill ${cls}`}>
      <Icon name="clock" size={11} />
      {days < 0 ? `เลย ${Math.abs(days)} วัน` : days === 0 ? 'วันนี้' : `${formatThaiDate(dueDate)}`}
    </span>
  );
}

function SubmissionPill({ task, sub, isMyTask, onSubmit }) {
  if (!task.requiresSubmission) {
    return <span style={{ fontSize: 10, color: 'var(--text-subtle)', textAlign: 'center' }}>—</span>;
  }
  if (sub?.status === 'approved') return <span className="task-status-pill approved">✓ Approved</span>;
  if (sub?.status === 'submitted') return <span className="task-status-pill submitted">รอตรวจ</span>;
  if (sub?.status === 'changes_requested') {
    return isMyTask
      ? <button className="submit-btn" onClick={onSubmit}><Icon name="send" size={11} /> ส่งใหม่</button>
      : <span className="task-status-pill changes">ต้องแก้</span>;
  }
  return isMyTask
    ? <button className="submit-btn" onClick={onSubmit}><Icon name="send" size={11} /> ส่งงาน</button>
    : <span className="task-status-pill pending">ยังไม่ส่ง</span>;
}

function AssignDropdown({ members, currentId, onSelect, onClose, anchorEl }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const POPOVER_WIDTH = 240;
    const POPOVER_HEIGHT = Math.min(60 + members.length * 36 + 24, 320);
    const margin = 4;
    let top = rect.bottom + margin;
    let left = rect.right - POPOVER_WIDTH;
    if (top + POPOVER_HEIGHT > window.innerHeight - 8) {
      top = rect.top - POPOVER_HEIGHT - margin;
    }
    if (left < 8) left = 8;
    if (left + POPOVER_WIDTH > window.innerWidth - 8) {
      left = window.innerWidth - POPOVER_WIDTH - 8;
    }
    setPos({ top, left });
  }, [anchorEl, members.length]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target) && anchorEl && !anchorEl.contains(e.target)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();
    const handleKeydown = (e) => { if (e.key === 'Escape') onClose(); };
    const timer = setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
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
      style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999 }}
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

// === Timeline View ===
function TimelineView({ tasks, taskState, assigns, members, submissions, instanceId, startDate, endDate, launchDate }) {
  if (!startDate || !endDate) {
    return (
      <div className="empty-state">
        <p className="empty-title">ตั้งวันเริ่ม + Deadline ก่อน</p>
        <p className="empty-desc">Timeline ต้องการช่วงเวลาในการแสดงผล</p>
      </div>
    );
  }

  const totalDays = daysBetween(startDate, endDate) + 1;
  if (totalDays <= 0 || totalDays > 365) {
    return <div className="empty-state"><p className="empty-title">ช่วงเวลาไม่ถูกต้อง</p></div>;
  }

  const today = new Date().toISOString().split('T')[0];
  const todayOffset = daysBetween(startDate, today);
  const launchOffset = launchDate ? daysBetween(startDate, launchDate) : null;

  // Generate axis labels (show ~7-8 dates)
  const labelStep = Math.max(1, Math.floor(totalDays / 7));
  const axisLabels = [];
  for (let i = 0; i < totalDays; i += labelStep) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    axisLabels.push({
      offset: i,
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      isToday: i === todayOffset,
      isLaunch: launchOffset != null && i === launchOffset,
    });
  }

  return (
    <div className="timeline-view">
      <div className="timeline-header">
        <div></div>
        <div className="timeline-axis">
          {axisLabels.map((a, i) => (
            <div key={i}
              className={`timeline-day ${a.isToday ? 'today' : ''} ${a.isLaunch ? 'launch' : ''}`}>
              {a.label}{a.isLaunch ? ' 🚀' : ''}
            </div>
          ))}
        </div>
      </div>

      <div style={{ position: 'relative' }}>
        {todayOffset >= 0 && todayOffset <= totalDays && (
          <div className="timeline-marker timeline-marker-today"
            style={{ left: `calc(220px + 16px + ${(todayOffset / totalDays) * 100}% * (100% - 220px - 16px) / 100%)` }}>
            <div className="timeline-marker-label">วันนี้</div>
          </div>
        )}

        {tasks.map(task => {
          const checked = !!taskState[task.id];
          const assignedTo = assigns[task.id];
          const member = members.find(m => m.id === assignedTo);
          const sub = submissions[getSubmissionKey('campaign', instanceId, task.id)];

          // Compute bar position from dueDate
          let barStart = 0, barEnd = 100;
          if (task.dueDate) {
            const dueOffset = daysBetween(startDate, task.dueDate);
            if (dueOffset != null) {
              barEnd = Math.max(5, Math.min(100, (dueOffset / totalDays) * 100));
              barStart = Math.max(0, barEnd - 12); // 12% width default
            }
          }

          let cls = 'navy';
          if (checked || sub?.status === 'approved') cls = 'green';
          else if (sub?.status === 'submitted') cls = 'amber';
          else if (sub?.status === 'changes_requested') cls = 'red';
          else if (task.dueDate && daysUntil(task.dueDate) < 0) cls = 'red';
          else if (task.dueDate && daysUntil(task.dueDate) <= 2) cls = 'amber';
          else if (!assignedTo) cls = 'gray';

          return (
            <div key={task.id} className="timeline-row">
              <div className="timeline-row-label">
                {task.title}
              </div>
              <div className="timeline-bars">
                <div className={`timeline-bar ${cls}`}
                  style={{ left: `${barStart}%`, width: `${barEnd - barStart}%` }}
                  title={`${task.title} · ${member?.name || 'Unassigned'}`}>
                  {member ? member.name : 'Unassigned'}
                  {checked && ' ✓'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// === Person View ===
function PersonView({ tasks, taskState, assigns, members, submissions, instanceId, isManager, seatId, onToggle, onSubmit }) {
  // Group tasks by assignee
  const grouped = {};
  members.forEach(m => { grouped[m.id] = []; });
  grouped['_unassigned'] = [];

  tasks.forEach(t => {
    const aid = assigns[t.id];
    if (aid && grouped[aid]) grouped[aid].push(t);
    else grouped['_unassigned'].push(t);
  });

  return (
    <>
      {members.map(member => {
        const myTasks = grouped[member.id];
        if (myTasks.length === 0) return null;
        const done = myTasks.filter(t => taskState[t.id]).length;

        return (
          <div key={member.id} className="person-section">
            <div className="person-section-header">
              <div className="avatar avatar-md" style={{ background: member.color }}>
                {getInitials(member.name)}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{member.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {done}/{myTasks.length} done · {Math.round(done / myTasks.length * 100)}%
                </div>
              </div>
            </div>
            {myTasks.map(task => {
              const checked = !!taskState[task.id];
              const sub = submissions[getSubmissionKey('campaign', instanceId, task.id)];
              const isMyTask = member.id === seatId;
              return (
                <div key={task.id} style={{
                  display: 'grid',
                  gridTemplateColumns: '32px 1fr 120px 100px',
                  alignItems: 'center', gap: 12, padding: '8px 0', borderTop: '1px solid var(--border-subtle)'
                }}>
                  <input type="checkbox" checked={checked}
                    disabled={task.requiresSubmission}
                    onChange={(e) => onToggle(task.id, e.target.checked, task)} />
                  <div style={{ fontSize: 13, textDecoration: checked ? 'line-through' : 'none', color: checked ? 'var(--text-subtle)' : 'var(--text)' }}>
                    {task.title}
                  </div>
                  <DueCell dueDate={task.dueDate} />
                  <SubmissionPill task={task} sub={sub} isMyTask={isMyTask} onSubmit={() => onSubmit(task)} />
                </div>
              );
            })}
          </div>
        );
      })}

      {grouped['_unassigned'].length > 0 && (
        <div className="person-section" style={{ borderStyle: 'dashed' }}>
          <div className="person-section-header">
            <div className="avatar avatar-md" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px dashed var(--border-strong)' }}>—</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: 'var(--text-muted)' }}>ยังไม่ assign</div>
              <div style={{ fontSize: 11, color: 'var(--text-subtle)' }}>{grouped['_unassigned'].length} task รอคนรับ</div>
            </div>
          </div>
          {grouped['_unassigned'].map(task => (
            <div key={task.id} style={{ padding: '8px 0', borderTop: '1px solid var(--border-subtle)', fontSize: 13 }}>
              {task.title}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// === Risk computation ===
function computeRisks(tasks, taskState, assigns, submissions, members, launchDate) {
  const risks = [];
  const today = new Date().toISOString().split('T')[0];

  // 1) Overdue tasks
  tasks.forEach(t => {
    if (taskState[t.id]) return; // done
    if (!t.dueDate) return;
    const days = daysBetween(today, t.dueDate);
    if (days < 0) {
      const member = members.find(m => m.id === assigns[t.id]);
      risks.push({
        severity: 'critical',
        text: `<strong>"${t.title}"</strong> เลย deadline แล้ว ${Math.abs(days)} วัน`,
        meta: `${member?.name || 'Unassigned'} · Due ${formatThaiDate(t.dueDate)}`,
      });
    } else if (days <= 2) {
      const member = members.find(m => m.id === assigns[t.id]);
      risks.push({
        severity: 'warning',
        text: `<strong>"${t.title}"</strong> ใกล้ deadline (เหลือ ${days === 0 ? 'วันนี้' : `${days} วัน`})`,
        meta: `${member?.name || 'Unassigned'} · Due ${formatThaiDate(t.dueDate)}`,
      });
    }
  });

  // 2) Unassigned tasks before launch
  if (launchDate && daysUntil(launchDate) >= 0 && daysUntil(launchDate) <= 14) {
    const unassigned = tasks.filter(t => !assigns[t.id] && !taskState[t.id]);
    if (unassigned.length > 0) {
      risks.push({
        severity: 'warning',
        text: `มี <strong>${unassigned.length} task</strong> ยังไม่ assign — ก่อน Launch อีก ${daysUntil(launchDate)} วัน`,
        meta: `แนะนำ: assign ทุก task ให้ครบเร็วๆ`,
      });
    }
  }

  // 3) Submissions awaiting review
  const pendingReviews = Object.values(submissions).filter(s =>
    s.type === 'campaign' && s.status === 'submitted'
  ).length;
  if (pendingReviews > 0) {
    risks.push({
      severity: 'info',
      text: `มี <strong>${pendingReviews} งาน</strong> รอ Manager ตรวจ`,
      meta: 'ไปที่เมนู Reviews เพื่อตรวจ',
    });
  }

  return risks.slice(0, 5);
}

// === Team workload ===
function computeTeamWorkload(tasks, assigns, taskState, members) {
  return members.map(m => {
    const myTasks = tasks.filter(t => assigns[t.id] === m.id);
    const done = myTasks.filter(t => taskState[t.id]).length;
    return {
      ...m,
      total: myTasks.length,
      done,
      pct: myTasks.length > 0 ? Math.round((done / myTasks.length) * 100) : 0,
    };
  }).filter(m => m.total > 0);
}
