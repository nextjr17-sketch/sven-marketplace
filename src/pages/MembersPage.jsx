import { useState } from 'react';
import { useMembers } from '../lib/members';
import { upsertMember, deleteMemberWithCleanup } from '../lib/firestore';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import { useSeat } from '../lib/seat';
import { DEFAULT_MEMBERS } from '../lib/config';
import Icon from '../components/Icon';
import CleanupDuplicates from '../components/CleanupDuplicates';
import CleanupCenter from '../components/CleanupCenter';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

function slugify(s) {
  return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `m_${Date.now()}`;
}

const COLORS = ['#18181B', '#0D9488', '#2563EB', '#7C3AED', '#DC2626', '#D97706', '#16A34A', '#DB2777', '#0891B2', '#65A30D'];

export default function MembersPage() {
  const { members, loading } = useMembers();
  const { seatId } = useSeat();
  const me = members.find(m => m.id === seatId);
  const isManager = me?.role === 'manager';
  const toast = useToast();
  const confirm = useConfirm();

  const [editing, setEditing] = useState(null);

  const handleNew = () => {
    setEditing({ id: '', name: '', role: 'member', color: COLORS[Math.floor(Math.random() * COLORS.length)], isNew: true });
  };

  const handleSave = async () => {
    if (!editing.name.trim()) { toast('ใส่ชื่อ'); return; }
    try {
      const data = {
        id: editing.isNew ? slugify(editing.name) : editing.id,
        name: editing.name.trim(),
        role: editing.role,
        color: editing.color,
      };
      await upsertMember(data);
      toast(editing.isNew ? 'Added' : 'Saved');
      setEditing(null);
    } catch (e) { toast('Error'); }
  };

  const handleDelete = async (id) => {
    const member = members.find(m => m.id === id);
    const ok = await confirm({
      title: `ลบสมาชิก "${member?.name || id}"?`,
      message: 'Task ที่ assign ให้คนนี้จะกลายเป็น unassigned',
      warning: 'ลบแล้วกู้คืนไม่ได้ — assigns ทั้งหมดของคนนี้จะถูกกวาดออกพร้อมกัน',
      variant: 'danger',
      confirmText: 'ลบทิ้ง',
    });
    if (!ok) return;
    try {
      const result = await deleteMemberWithCleanup(id);
      toast(`ลบ ${member?.name || id} แล้ว ${result.instancesUpdated > 0 ? `· ล้าง assign ${result.instancesUpdated} instance` : ''}`);
    }
    catch (e) { console.error(e); toast('Error'); }
  };

  const handleRestoreDefaults = async () => {
    const existing = new Set(members.map(m => m.id));
    const missing = DEFAULT_MEMBERS.filter(d => !existing.has(d.id));
    if (missing.length === 0) {
      toast('ทีม default ครบแล้ว ไม่มีอะไรต้องเพิ่ม');
      return;
    }
    const ok = await confirm({
      title: `เพิ่มสมาชิก default ที่ขาด ${missing.length} คน?`,
      message: 'จะเพิ่ม: ' + missing.map(m => m.name).join(', '),
      variant: 'info',
      confirmText: 'เพิ่มทั้งหมด',
    });
    if (!ok) return;
    try {
      await Promise.all(missing.map(m => upsertMember(m)));
      toast(`เพิ่ม ${missing.length} คนแล้ว`);
    } catch (e) { console.error(e); toast('Error'); }
  };

  if (loading) return <div className="loading"><div className="spinner" /> Loading...</div>;

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="users" size={12} /> Workspace · Members</p>
        <h1 className="page-title">จัดการสมาชิก</h1>
        <p className="page-subtitle">รายชื่อทีม Marketplace · เพิ่ม / แก้ / ลบ</p>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <span className="text-muted" style={{ fontSize: 12 }}>
            ทั้งหมด {members.length} คน
            {!isManager && ' · เฉพาะ Manager แก้ได้'}
          </span>
        </div>
        {isManager && (
          <div className="toolbar-right">
            <button className="btn btn-sm" onClick={handleRestoreDefaults} title="เพิ่มสมาชิก default ที่ถูกลบกลับมา">
              <Icon name="users" /> เพิ่มทีม default ที่ขาด
            </button>
            <button className="btn btn-primary" onClick={handleNew}>
              <Icon name="plus" /> เพิ่มสมาชิก
            </button>
          </div>
        )}
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th style={{ width: 60 }}></th>
            <th>ชื่อ</th>
            <th style={{ width: 120 }}>Role</th>
            <th style={{ width: 100 }}>สี</th>
            <th style={{ width: 140 }}>ID</th>
            {isManager && <th style={{ width: 120 }}></th>}
          </tr>
        </thead>
        <tbody>
          {members.map(m => (
            <tr key={m.id}>
              <td style={{ padding: 8, textAlign: 'center' }}>
                <span className="avatar avatar-md" style={{ background: m.color || '#18181B', margin: '0 auto', display: 'inline-flex' }}>
                  {getInitials(m.name)}
                </span>
              </td>
              <td style={{ padding: '12px 14px', fontWeight: 500 }}>{m.name}</td>
              <td style={{ padding: '12px 14px' }}>
                {m.role === 'manager' ? (
                  <span className="pill pill-info">Manager</span>
                ) : (
                  <span className="pill pill-neutral">Member</span>
                )}
              </td>
              <td style={{ padding: 8, textAlign: 'center' }}>
                <div style={{
                  width: 24, height: 24, background: m.color, borderRadius: 6,
                  margin: '0 auto', border: '1px solid var(--border)',
                }} />
              </td>
              <td className="text-mono text-subtle" style={{ padding: '12px 14px' }}>{m.id}</td>
              {isManager && (
                <td style={{ padding: 8, textAlign: 'center', display: 'flex', gap: 4, justifyContent: 'center' }}>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setEditing({ ...m })}>
                    <Icon name="edit" />
                  </button>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={() => handleDelete(m.id)}>
                    <Icon name="trash" />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {isManager && (
        <div style={{ marginTop: 32 }}>
          <div className="section-header">
            <h3>เครื่องมือ Manager</h3>
            <span className="section-count">Admin tools</span>
          </div>
          <CleanupDuplicates />
          <div style={{ marginTop: 16 }}>
            <CleanupCenter />
          </div>
        </div>
      )}

      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editing.isNew ? 'เพิ่มสมาชิก' : 'แก้ไขสมาชิก'}</h3>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">ชื่อ</label>
                <input
                  type="text"
                  className="input"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  autoFocus
                />
              </div>
              <div className="field">
                <label className="field-label">Role</label>
                <select
                  className="input"
                  value={editing.role}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                >
                  <option value="manager">Manager — สร้าง/มอบหมาย task</option>
                  <option value="member">Member — รับงาน + ทำงาน</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">สี avatar</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      onClick={() => setEditing({ ...editing, color: c })}
                      style={{
                        width: 32, height: 32, background: c,
                        border: editing.color === c ? '2px solid var(--text)' : '1px solid var(--border)',
                        borderRadius: 6, cursor: 'pointer', padding: 0,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setEditing(null)}>ยกเลิก</button>
              <button className="btn btn-primary" onClick={handleSave}>
                <Icon name="check" /> บันทึก
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
