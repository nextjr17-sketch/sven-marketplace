import { useState } from 'react';
import { checklistTasksCol, getDocs } from '../lib/firestore';
import { db } from '../lib/firebase';
import { WORKSPACE_ID } from '../lib/config';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import { writeBatch, doc } from 'firebase/firestore';
import Icon from './Icon';

// Utility tool for Manager: detect and remove duplicate checklist tasks
// Duplicates = same (type, group, title) — keep first, delete rest
export default function CleanupDuplicates() {
  const toast = useToast();
  const confirm = useConfirm();
  const [scanning, setScanning] = useState(false);
  const [duplicates, setDuplicates] = useState(null);
  const [running, setRunning] = useState(false);

  const handleScan = async () => {
    setScanning(true);
    setDuplicates(null);
    try {
      const snap = await getDocs(checklistTasksCol());
      const all = [];
      snap.forEach(d => all.push({ id: d.id, ...d.data() }));

      // Group by (type, group, title) - duplicates only when all 3 match
      const groups = new Map();
      all.forEach(t => {
        const key = `${t.type}__${t.group || ''}__${(t.title || '').trim().toLowerCase()}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      });

      // Find groups with > 1 entry
      const dups = [];
      groups.forEach((items, key) => {
        if (items.length > 1) {
          // Sort: keep oldest (createdAt) or first found
          items.sort((a, b) => {
            const aTime = a.createdAt?.seconds || 0;
            const bTime = b.createdAt?.seconds || 0;
            return aTime - bTime;
          });
          dups.push({
            key,
            type: items[0].type,
            title: items[0].title,
            group: items[0].groupLabel || items[0].group,
            keep: items[0],
            remove: items.slice(1),
          });
        }
      });

      setDuplicates(dups);
      if (dups.length === 0) {
        toast('ไม่เจอ duplicate ใน checklist tasks');
      } else {
        toast(`เจอ ${dups.length} กลุ่ม duplicate`);
      }
    } catch (e) {
      console.error(e);
      toast('Error scanning');
    } finally {
      setScanning(false);
    }
  };

  const handleClean = async () => {
    if (!duplicates || duplicates.length === 0) return;
    const totalToDelete = duplicates.reduce((sum, d) => sum + d.remove.length, 0);
    const ok = await confirm({
      title: `ลบ task ซ้ำ ${totalToDelete} รายการ?`,
      message: 'ระบบจะเก็บไว้ 1 ตัวต่อกลุ่ม (ตัวที่สร้างก่อนสุด) — ลบที่เหลือ',
      warning: 'ลบแล้วกู้คืนไม่ได้',
      variant: 'danger',
      confirmText: `ลบ ${totalToDelete} รายการ`,
    });
    if (!ok) return;

    setRunning(true);
    try {
      // Use batched writes (max 500 per batch)
      const allToDelete = duplicates.flatMap(d => d.remove);
      const chunks = [];
      for (let i = 0; i < allToDelete.length; i += 400) {
        chunks.push(allToDelete.slice(i, i + 400));
      }

      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach(t => {
          batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'checklistTasks', t.id));
        });
        await batch.commit();
      }

      toast(`ลบสำเร็จ ${totalToDelete} รายการ`);
      setDuplicates([]);
    } catch (e) {
      console.error(e);
      toast('Error cleaning');
    } finally {
      setRunning(false);
    }
  };

  const totalToDelete = duplicates ? duplicates.reduce((sum, d) => sum + d.remove.length, 0) : 0;

  return (
    <div className="cleanup-card">
      <div className="cleanup-card-header">
        <Icon name="alert" size={16} />
        <h3>Cleanup duplicate tasks</h3>
      </div>
      <p>
        ตรวจหา task ซ้ำใน checklist (Daily/Weekly/Monthly/Campaign)
        — ถ้าเคย deploy หลายเวอร์ชัน อาจมี default tasks ซ้ำ
      </p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button className="btn btn-sm" onClick={handleScan} disabled={scanning}>
          {scanning ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name="check" size={14} />}
          {scanning ? 'กำลังสแกน...' : 'สแกน duplicates'}
        </button>

        {duplicates && duplicates.length > 0 && (
          <button className="btn btn-sm btn-danger" onClick={handleClean} disabled={running}>
            {running ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name="trash" size={14} />}
            {running ? 'กำลังลบ...' : `ลบ ${totalToDelete} รายการ`}
          </button>
        )}
      </div>

      {duplicates && duplicates.length > 0 && (
        <div className="cleanup-list">
          <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            พบ {duplicates.length} กลุ่ม · จะลบ {totalToDelete} รายการ:
          </div>
          {duplicates.slice(0, 30).map((d, i) => (
            <div key={i} className="cleanup-list-item">
              <span style={{ flex: 1, color: 'var(--text)' }}>
                <strong>[{d.type}]</strong> {d.title}
                {d.group && <span style={{ color: 'var(--text-subtle)' }}> · {d.group}</span>}
              </span>
              <span style={{ color: 'var(--danger)', fontWeight: 600 }}>
                ซ้ำ {d.remove.length + 1} ตัว → ลบ {d.remove.length}
              </span>
            </div>
          ))}
          {duplicates.length > 30 && (
            <div style={{ marginTop: 8, color: 'var(--text-subtle)', fontSize: 11 }}>
              ...และอีก {duplicates.length - 30} กลุ่ม
            </div>
          )}
        </div>
      )}

      {duplicates && duplicates.length === 0 && (
        <div className="alert alert-success" style={{ fontSize: 12 }}>
          <Icon name="check" size={14} />
          <span>ไม่พบ duplicate — checklist สะอาดดี</span>
        </div>
      )}
    </div>
  );
}
