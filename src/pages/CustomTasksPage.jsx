import { useEffect, useState, useMemo } from 'react';
import {
  customTasksCol, createCustomTask, updateCustomTask, completeCustomTask, deleteCustomTask,
  onSnapshot, query, orderBy, logActivity,
} from '../lib/firestore';
import { useToast } from '../lib/toast';
import { useSeat } from '../lib/seat';
import { useMembers, useMember } from '../lib/members';
import { useConfirm } from '../lib/confirm';
import Icon from '../components/Icon';
import CustomTaskModal from '../components/CustomTaskModal';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}
function formatDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString('th-TH', { month: 'short', day: 'numeric' });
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

export default function CustomTasksPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filterAssignee, setFilterAssignee] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const toast = useToast();
  const confirm = useConfirm();
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const { members } = useMembers();
  const isManager = me?.role === 'manager';

  useEffect(() => {
    const q = query(customTasksCol(), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      setItems(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = useMemo(() => items.filter(t => {
    if (filterAssignee !== 'all' && t.assignedTo !== filterAssignee) return false;
    if (filterStatus === 'pending' && t.status === 'done') return false;
    if (filterStatus === 'done' && t.status !== 'done') return false;
    return true;
  }), [items, filterAssignee, filterStatus]);

  const handleSave = async (data) => {
    try {
      if (editing) {
        await updateCustomTask(editing.id, data, seatId);
        toast('Updated');
      } else {
        const ref = await createCustomTask(data, seatId);
        await logActivity(seatId, 'create_task', ref.id);
        toast('Task created');
      }
      setModalOpen(false); setEditing(null);
    } catch (e) { console.error(e); toast('Error'); }
  };

  const handleToggle = async (task) => {
    try {
      const isDone = task.status === 'done';
      await completeCustomTask(task.id, seatId, !isDone);
      await logActivity(seatId, isDone ? 'reopen_task' : 'complete_task', task.id);
    } catch (e) { toast('Error'); }
  };

  const handleDelete = async (task) => {
    if (!isManager) { toast('เฉพาะ Manager'); return; }
    const ok = await confirm({
      title: `ลบ task "${task.title}"?`,
      message: 'Custom task นี้จะถูกลบออกถาวร',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try { await deleteCustomTask(task.id); toast('ลบแล้ว'); }
    catch (e) { toast('Error'); }
  };

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="list" size={12} /> Custom tasks</p>
        <h1 className="page-title">Custom tasks</h1>
        <p className="page-subtitle">งานเฉพาะกิจ — ไม่ใช่ checklist ประจำวัน</p>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <select className="input input-sm" style={{ width: 180 }}
            value={filterAssignee} onChange={(e) => setFilterAssignee(e.target.value)}>
            <option value="all">ทุกคน</option>
            <option value="">ยังไม่ assign</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="input input-sm" style={{ width: 140 }}
            value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="all">ทุกสถานะ</option>
            <option value="pending">ค้าง</option>
            <option value="done">เสร็จแล้ว</option>
          </select>
        </div>
        <div className="toolbar-right">
          {isManager && (
            <button className="btn btn-primary" onClick={() => { setEditing(null); setModalOpen(true); }}>
              <Icon name="plus" /> สร้าง task
            </button>
          )}
        </div>
      </div>

      {loading ? <div className="loading"><div className="spinner" /> Loading...</div>
        : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Icon name="list" size={24} /></div>
            <p className="empty-title">ยังไม่มี custom task</p>
            <p className="empty-desc">{isManager ? 'คลิก "สร้าง task" เพื่อเริ่ม' : 'รอ Manager มอบหมายงาน'}</p>
          </div>
        ) : (
          <div>
            {filtered.map(task => {
              const assignee = members.find(m => m.id === task.assignedTo);
              const creator = members.find(m => m.id === task.createdBy);
              const isDone = task.status === 'done';
              const due = dueStatus(task.dueDate);
              return (
                <div key={task.id} className={`task-card ${isDone ? 'completed' : ''}`}>
                  <div className="task-card-check">
                    <input type="checkbox" checked={isDone} onChange={() => handleToggle(task)} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p className="task-card-title">{task.title}</p>
                    {task.description && (
                      <p className="text-muted" style={{ fontSize: 12, margin: '4px 0 6px' }}>{task.description}</p>
                    )}
                    <div className="task-card-meta">
                      <span className={`priority-tag priority-${task.priority || 'medium'}`}>{task.priority || 'medium'}</span>
                      {assignee ? (
                        <span className="task-card-meta-item">
                          <span className="avatar avatar-xs" style={{ background: assignee.color }}>
                            {getInitials(assignee.name)}
                          </span>
                          {assignee.name}
                        </span>
                      ) : (
                        <span className="task-card-meta-item text-subtle">
                          <Icon name="user" size={12} /> ยังไม่ assign
                        </span>
                      )}
                      {task.dueDate && (
                        <span className={`task-card-meta-item task-due ${due || ''}`}>
                          <Icon name="clock" size={12} /> {formatDate(task.dueDate)}
                        </span>
                      )}
                      {creator && <span className="task-card-meta-item text-subtle">by {creator.name}</span>}
                    </div>
                  </div>
                  <span className="task-source-badge custom">Custom</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {isManager && (
                      <>
                        <button className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => { setEditing(task); setModalOpen(true); }}>
                          <Icon name="edit" />
                        </button>
                        <button className="btn btn-ghost btn-icon btn-sm" onClick={() => handleDelete(task)}>
                          <Icon name="trash" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      <CustomTaskModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditing(null); }}
        onSave={handleSave}
        initial={editing}
      />
    </>
  );
}
