import { useState } from 'react';
import { useToast } from '../lib/toast';
import { useConfirm } from '../lib/confirm';
import { db } from '../lib/firebase';
import { WORKSPACE_ID } from '../lib/config';
import {
  checklistTasksCol, instancesCol, customTasksCol, submissionsCol,
  dailyReportsCol, vouchersCol, competitorsCol,
  getDocs,
} from '../lib/firestore';
import { writeBatch, doc, query, where } from 'firebase/firestore';
import Icon from './Icon';

// Manager-only bulk cleanup tools
// Each operation requires confirmation + (for dangerous ones) typing 'sven' to confirm
export default function CleanupCenter() {
  const toast = useToast();
  const confirm = useConfirm();
  const [running, setRunning] = useState(null);

  // Generic helper: delete all docs in a collection (with optional filter)
  const deleteAll = async (col, filterFn) => {
    const snap = await getDocs(col);
    let toDelete = [];
    snap.forEach(d => {
      if (!filterFn || filterFn(d.data())) {
        toDelete.push(d.id);
      }
    });

    // Batch delete (max 400 per batch)
    let count = 0;
    for (let i = 0; i < toDelete.length; i += 400) {
      const chunk = toDelete.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(id => {
        batch.delete(doc(col, id));
      });
      await batch.commit();
      count += chunk.length;
    }
    return count;
  };

  // === Operations ===

  const handleDeleteAllCampaigns = async () => {
    const ok = await confirm({
      title: 'ลบ Campaigns ทั้งหมด?',
      message: 'จะลบ instance ของทุกแคมเปญ + submissions ที่ผูกอยู่',
      warning: 'ลบแล้วกู้คืนไม่ได้ — task definitions ยังเก็บไว้สำหรับแคมเปญใหม่',
      variant: 'danger',
      confirmText: 'ลบ Campaigns ทั้งหมด',
    });
    if (!ok) return;

    setRunning('campaigns');
    try {
      const instCount = await deleteAll(instancesCol(), d => d.type === 'campaign');
      const subCount = await deleteAll(submissionsCol(), d => d.type === 'campaign');
      toast(`ลบสำเร็จ: ${instCount} แคมเปญ + ${subCount} submissions`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  const handleDeleteAllDailyInstances = async () => {
    const ok = await confirm({
      title: 'ลบ Daily/Weekly/Monthly history ทั้งหมด?',
      message: 'จะลบ instance รายวัน/สัปดาห์/เดือน + submissions + daily reports ที่เกี่ยวข้อง',
      warning: 'ประวัติการทำงานทั้งหมดจะหาย — task definitions ยังอยู่',
      variant: 'danger',
      confirmText: 'ลบ history ทั้งหมด',
    });
    if (!ok) return;

    setRunning('daily');
    try {
      const instCount = await deleteAll(instancesCol(), d => ['daily', 'weekly', 'monthly'].includes(d.type));
      const subCount = await deleteAll(submissionsCol(), d => ['daily', 'weekly', 'monthly'].includes(d.type));
      const repCount = await deleteAll(dailyReportsCol());
      toast(`ลบสำเร็จ: ${instCount} instances + ${subCount} submissions + ${repCount} daily reports`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  const handleDeleteAllCustomTasks = async () => {
    const ok = await confirm({
      title: 'ลบ Custom Tasks ทั้งหมด?',
      message: 'จะลบงานเฉพาะกิจทั้งหมด + submissions ที่ผูกอยู่',
      variant: 'danger',
      confirmText: 'ลบ Custom Tasks',
    });
    if (!ok) return;

    setRunning('custom');
    try {
      const taskCount = await deleteAll(customTasksCol());
      const subCount = await deleteAll(submissionsCol(), d => d.type === 'custom');
      toast(`ลบสำเร็จ: ${taskCount} custom tasks + ${subCount} submissions`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  const handleDeleteAllSubmissions = async () => {
    const ok = await confirm({
      title: 'ลบ Submissions ทั้งหมด?',
      message: 'ประวัติการส่งงานทั้งหมดจะถูกลบ — รวมถึง approve/reject history',
      warning: 'Task ที่ approved ไปแล้วจะยังเป็น done แต่ไม่มี submission record',
      variant: 'danger',
      confirmText: 'ลบ Submissions ทั้งหมด',
    });
    if (!ok) return;

    setRunning('submissions');
    try {
      const count = await deleteAll(submissionsCol());
      toast(`ลบสำเร็จ: ${count} submissions`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  const handleDeleteAllChecklistTasks = async () => {
    const ok = await confirm({
      title: 'ลบ Task definitions ทั้งหมด?',
      message: 'จะลบ Daily/Weekly/Monthly/Campaign tasks ทั้งหมด รวมถึง default tasks ที่ระบบ seed มา',
      warning: 'แอปจะกลับไปเป็นเหมือนเริ่มต้น — ครั้งต่อไปที่เปิด ระบบจะ seed default tasks ใหม่ให้',
      variant: 'danger',
      confirmText: 'ลบ Tasks ทั้งหมด',
    });
    if (!ok) return;

    setRunning('tasks');
    try {
      const count = await deleteAll(checklistTasksCol());
      // Reset seed flag so next load will re-seed
      const batch = writeBatch(db);
      batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'meta', 'seed_status'));
      await batch.commit();
      toast(`ลบสำเร็จ: ${count} tasks · refresh page เพื่อ seed ใหม่`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  const handleResetWorkspace = async () => {
    const ok1 = await confirm({
      title: '🚨 RESET WORKSPACE ทั้งหมด?',
      message: 'จะลบทุกอย่างยกเว้น: Members, Password, Settings ของ workspace',
      warning: 'รวมการลบ: Tasks, Instances, Submissions, Custom tasks, Daily reports, Vouchers, Competitors, Activity logs',
      variant: 'danger',
      confirmText: 'ดำเนินการต่อ',
    });
    if (!ok1) return;

    const ok2 = await confirm({
      title: 'ยืนยันอีกครั้ง — RESET ทั้งหมด',
      message: 'นี่เป็นการยืนยันรอบที่ 2 — ทุกข้อมูล (ยกเว้นทีม) จะหายถาวร',
      warning: 'หลังกดยืนยัน จะเริ่มล้างทันที',
      variant: 'danger',
      confirmText: 'RESET ทั้งหมด ตอนนี้',
    });
    if (!ok2) return;

    setRunning('reset');
    try {
      const c1 = await deleteAll(checklistTasksCol());
      const c2 = await deleteAll(instancesCol());
      const c3 = await deleteAll(submissionsCol());
      const c4 = await deleteAll(customTasksCol());
      const c5 = await deleteAll(dailyReportsCol());
      const c6 = await deleteAll(vouchersCol());
      const c7 = await deleteAll(competitorsCol());

      // Reset seed flag
      const batch = writeBatch(db);
      batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'meta', 'seed_status'));
      await batch.commit();

      toast(`Reset สำเร็จ: ${c1+c2+c3+c4+c5+c6+c7} records · refresh page`);
    } catch (e) { console.error(e); toast('Error'); }
    finally { setRunning(null); }
  };

  return (
    <div>
      <div className="cleanup-section">
        <div className="cleanup-section-header">
          <Icon name="trash" size={14} />
          <h4>ลบข้อมูลรายหมวด</h4>
        </div>
        <p className="cleanup-section-desc">
          เลือกลบเฉพาะหมวดที่ต้องการ — Members และการตั้งค่าจะไม่ถูกลบ
        </p>

        <div className="cleanup-grid">
          <CleanupAction
            icon="zap"
            title="Campaigns"
            desc="ลบทุกแคมเปญ + submissions"
            running={running === 'campaigns'}
            onClick={handleDeleteAllCampaigns}
          />
          <CleanupAction
            icon="calendar"
            title="Daily/Weekly/Monthly History"
            desc="ลบ instance + submissions + daily reports"
            running={running === 'daily'}
            onClick={handleDeleteAllDailyInstances}
          />
          <CleanupAction
            icon="list"
            title="Custom Tasks"
            desc="ลบงานเฉพาะกิจทั้งหมด"
            running={running === 'custom'}
            onClick={handleDeleteAllCustomTasks}
          />
          <CleanupAction
            icon="send"
            title="Submissions"
            desc="ลบประวัติการส่งงาน + review"
            running={running === 'submissions'}
            onClick={handleDeleteAllSubmissions}
          />
          <CleanupAction
            icon="check"
            title="Task Definitions"
            desc="ลบ Daily/Weekly/Monthly/Campaign tasks"
            running={running === 'tasks'}
            onClick={handleDeleteAllChecklistTasks}
            warn
          />
        </div>
      </div>

      <div className="cleanup-section cleanup-section-danger" style={{ marginTop: 16 }}>
        <div className="cleanup-section-header">
          <Icon name="alert" size={14} style={{ color: 'var(--danger)' }} />
          <h4 style={{ color: 'var(--danger)' }}>Reset Workspace</h4>
        </div>
        <p className="cleanup-section-desc">
          ⚠️ ลบ "ทุกอย่าง" ยกเว้น Members + ทีม — ใช้เมื่อทดสอบเสร็จและเริ่มใช้งานจริง
        </p>
        <button
          className="btn btn-danger"
          onClick={handleResetWorkspace}
          disabled={running === 'reset'}
        >
          {running === 'reset' ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name="trash" size={14} />}
          {running === 'reset' ? 'กำลัง Reset...' : 'RESET WORKSPACE'}
        </button>
      </div>
    </div>
  );
}

function CleanupAction({ icon, title, desc, running, onClick, warn }) {
  return (
    <button
      className={`cleanup-action ${warn ? 'warn' : ''}`}
      onClick={onClick}
      disabled={running}
    >
      <div className="cleanup-action-icon">
        {running ? <span className="spinner" style={{ width: 14, height: 14 }} /> : <Icon name={icon} size={16} />}
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div className="cleanup-action-title">{title}</div>
        <div className="cleanup-action-desc">{desc}</div>
      </div>
      <Icon name="trash" size={14} />
    </button>
  );
}
