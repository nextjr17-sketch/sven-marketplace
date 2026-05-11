import { db } from './firebase';
import { WORKSPACE_ID } from './config';
import {
  doc, setDoc, getDoc, getDocs, onSnapshot,
  collection, query, orderBy, where, addDoc, deleteDoc,
  serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';

// === Members ===
export const membersCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'members');
export const memberDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'members', id);

export async function upsertMember(member) {
  await setDoc(memberDoc(member.id), { ...member, updatedAt: serverTimestamp() }, { merge: true });
}
export async function deleteMember(id) { await deleteDoc(memberDoc(id)); }

// V29 BUG #3 fix: Delete member AND sweep all assigns referencing this member
// across all instances (daily/weekly/monthly/campaign).
// V30: Also sweep assignsByStore[*][*] = memberId
export async function deleteMemberWithCleanup(memberId) {
  // 1. Scan all instances to find docs that reference this member
  const instancesSnap = await getDocs(instancesCol());
  const batch = writeBatch(db);
  let touched = 0;
  let opCount = 0;

  instancesSnap.forEach(d => {
    const data = d.data();
    const assigns = data.assigns || {};
    const completedBy = data.completedBy || {};
    const assignsByStore = data.assignsByStore || {};
    let needsUpdate = false;
    const newAssigns = { ...assigns };
    const newCompletedBy = { ...completedBy };
    const newAssignsByStore = {};

    Object.entries(assigns).forEach(([taskId, mid]) => {
      if (mid === memberId) {
        delete newAssigns[taskId];
        needsUpdate = true;
      }
    });
    Object.entries(completedBy).forEach(([taskId, mid]) => {
      if (mid === memberId) {
        delete newCompletedBy[taskId];
        needsUpdate = true;
      }
    });
    // V30: sweep per-store assigns
    Object.entries(assignsByStore).forEach(([taskId, perStore]) => {
      if (!perStore || typeof perStore !== 'object') {
        newAssignsByStore[taskId] = perStore;
        return;
      }
      const cleaned = {};
      let storeChanged = false;
      Object.entries(perStore).forEach(([sid, mid]) => {
        if (mid === memberId) {
          storeChanged = true;
        } else {
          cleaned[sid] = mid;
        }
      });
      if (storeChanged) {
        needsUpdate = true;
        if (Object.keys(cleaned).length > 0) newAssignsByStore[taskId] = cleaned;
      } else {
        newAssignsByStore[taskId] = perStore;
      }
    });

    if (needsUpdate) {
      batch.update(d.ref, {
        assigns: newAssigns,
        completedBy: newCompletedBy,
        assignsByStore: newAssignsByStore,
        updatedAt: serverTimestamp(),
      });
      touched++;
      opCount++;
      if (opCount >= 400) {
        // fail-safe — current scale unlikely to reach
      }
    }
  });

  if (touched > 0) {
    await batch.commit();
  }

  // 2. Delete the member doc itself
  await deleteDoc(memberDoc(memberId));

  return { instancesUpdated: touched };
}

// ============================================================
// CHECKLIST TASKS (NEW v4)
// ============================================================
// Single source of truth — แทนที่ template tatovat ใน templates.js
//
// path: workspaces/{wid}/checklistTasks/{taskId}
// Schema:
//   type: 'daily' | 'weekly' | 'monthly' | 'campaign'
//   group: 'morning' | 'midday' | 'evening' | 'performance_review' | etc.
//   groupLabel: 'Morning · 09:00 – 10:00'
//   order: number (sort within group)
//   title: string
//   description: string
//   priority: 'low' | 'medium' | 'high' | 'critical'
//   defaultDueTime: '10:00' (optional)
//   isDefault: true if seeded from templates, false if added by manager
//   hidden: true if manager hid this default task
//   createdAt, updatedAt, lastEditBy

export const checklistTasksCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'checklistTasks');
export const checklistTaskDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'checklistTasks', id);

export async function addChecklistTask(data, byMember) {
  return addDoc(checklistTasksCol(), {
    ...data,
    isDefault: false,
    hidden: false,
    createdBy: byMember || null,
    lastEditBy: byMember || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateChecklistTask(id, data, byMember) {
  return updateDoc(checklistTaskDoc(id), {
    ...data,
    lastEditBy: byMember || null,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteChecklistTask(id) {
  return deleteDoc(checklistTaskDoc(id));
}

// ============================================================
// CHECKLIST INSTANCES (per-day/week/month/campaign)
// ============================================================
// path: workspaces/{wid}/checklistInstances/{type}_{instanceId}
// Schema:
//   type, instanceId
//   tasks: { [taskId]: true/false }      ← checked state
//   inputs: { note_{taskId}: '...', result_{taskId}: '...' }
//   summaries: { summary_0: '...' }
//   assigns: { [taskId]: memberId }       ← per-instance assignment
//   completedBy: { [taskId]: memberId }
//   summaryLabels: optional override

export const instanceDoc = (type, instanceId) =>
  doc(db, 'workspaces', WORKSPACE_ID, 'checklistInstances', `${type}_${instanceId}`);

export const instancesCol = () =>
  collection(db, 'workspaces', WORKSPACE_ID, 'checklistInstances');

export async function saveInstanceField(type, instanceId, top, key, value) {
  const ref = instanceDoc(type, instanceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      type,
      instanceId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      tasks: top === 'tasks' ? { [key]: value } : {},
      inputs: top === 'inputs' ? { [key]: value } : {},
      summaries: top === 'summaries' ? { [key]: value } : {},
      assigns: top === 'assigns' ? { [key]: value } : {},
      completedBy: top === 'completedBy' ? { [key]: value } : {},
    });
  } else {
    await updateDoc(ref, {
      [`${top}.${key}`]: value,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function deleteInstance(type, instanceId) {
  await deleteDoc(instanceDoc(type, instanceId));
}

// ============================================================
// CUSTOM TASKS (one-off tasks not tied to checklist)
// ============================================================
// Used for ad-hoc work: "ทำคอนเทนต์ ZUBB 5 ตัว"
export const customTasksCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'customTasks');
export const customTaskDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'customTasks', id);

export async function createCustomTask(data, byMember) {
  return addDoc(customTasksCol(), {
    title: data.title || '',
    description: data.description || '',
    assignedTo: data.assignedTo || null,
    priority: data.priority || 'medium',
    dueDate: data.dueDate || null,
    requiresSubmission: !!data.requiresSubmission,
    requiresCoupon: !!data.requiresCoupon,
    couponTemplate: data.couponTemplate || null,
    status: 'pending',
    createdBy: byMember || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    completedAt: null,
    completedBy: null,
  });
}

export async function updateCustomTask(id, data, byMember) {
  return updateDoc(customTaskDoc(id), {
    ...data,
    updatedAt: serverTimestamp(),
    ...(byMember ? { lastEditBy: byMember } : {}),
  });
}

export async function completeCustomTask(id, byMember, isComplete = true) {
  return updateDoc(customTaskDoc(id), {
    status: isComplete ? 'done' : 'pending',
    completedAt: isComplete ? serverTimestamp() : null,
    completedBy: isComplete ? byMember : null,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCustomTask(id) { return deleteDoc(customTaskDoc(id)); }

// === Vouchers ===
export const vouchersCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'vouchers');
export const voucherDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'vouchers', id);

export async function addVoucher(data, byMember) {
  return addDoc(vouchersCol(), {
    ...data, lastEditBy: byMember || null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}
export async function updateVoucher(id, data, byMember) {
  return updateDoc(voucherDoc(id), { ...data, lastEditBy: byMember || null, updatedAt: serverTimestamp() });
}
export async function deleteVoucher(id) { return deleteDoc(voucherDoc(id)); }

// === Coupons (V33) ===
// A coupon record represents a discount voucher created on a marketplace.
// Linked to source task (when a member completes a `requiresCoupon` task,
// they fill a coupon form which creates this record).
//
// Schema:
//   name, code, storeId, platformId (denormalized)
//   discountType: 'percent' | 'amount'
//   discountValue: number (e.g. 20 for 20%, 700 for ฿700)
//   minSpend: number | null (yodขั้นต่ำ)
//   maxUsage: number | null (จำนวนคูปองจำกัด)
//   scope: 'shop' | 'products' (ทั้งร้าน vs สินค้าระบุ)
//   productSkus: string (free text, comma-separated when scope='products')
//   startDate: 'yyyy-mm-dd'
//   endDate: 'yyyy-mm-dd'
//   sourceTaskId, sourceInstanceId, sourceType (link back to task that created it)
//   createdBy, lastEditBy, createdAt, updatedAt
export const couponsCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'coupons');
export const couponDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'coupons', id);

export async function addCoupon(data, byMember) {
  return addDoc(couponsCol(), {
    ...data,
    createdBy: byMember || null,
    lastEditBy: byMember || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
export async function updateCoupon(id, data, byMember) {
  return updateDoc(couponDoc(id), {
    ...data,
    lastEditBy: byMember || null,
    updatedAt: serverTimestamp(),
  });
}
export async function deleteCoupon(id) { return deleteDoc(couponDoc(id)); }

// === Competitors ===
export const competitorsCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'competitors');
export const competitorDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'competitors', id);

export async function addCompetitor(data, byMember) {
  return addDoc(competitorsCol(), {
    ...data, lastEditBy: byMember || null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}
export async function updateCompetitor(id, data, byMember) {
  return updateDoc(competitorDoc(id), { ...data, lastEditBy: byMember || null, updatedAt: serverTimestamp() });
}
export async function deleteCompetitor(id) { return deleteDoc(competitorDoc(id)); }

// === KPI ===
export const kpiDoc = () => doc(db, 'workspaces', WORKSPACE_ID, 'meta', 'kpi');
export async function saveKpiValue(key, value) {
  const snap = await getDoc(kpiDoc());
  if (!snap.exists()) await setDoc(kpiDoc(), { [key]: value, updatedAt: serverTimestamp() });
  else await updateDoc(kpiDoc(), { [key]: value, updatedAt: serverTimestamp() });
}

// === Activity ===
export const activityCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'activity');
export async function logActivity(memberId, action, target) {
  try {
    return addDoc(activityCol(), { memberId, action, target, at: serverTimestamp() });
  } catch (e) { console.error('Activity log failed:', e); }
}

// === Meta (for tracking seed status) ===
export const metaDoc = (key) => doc(db, 'workspaces', WORKSPACE_ID, 'meta', key);

// ============================================================
// SEED DEFAULT TASKS
// ============================================================
// One-time setup: when checklistTasks is empty, seed from templates.js
import { CHECKLIST_TEMPLATES } from './templates';

export async function seedDefaultTasksIfNeeded() {
  // Check meta to see if already seeded
  const seedMeta = await getDoc(metaDoc('seed_status'));
  if (seedMeta.exists() && seedMeta.data().checklistTasksSeeded) return;

  // Double-check: query existing tasks
  const existing = await getDocs(checklistTasksCol());
  if (!existing.empty) {
    // Already has data, mark as seeded
    await setDoc(metaDoc('seed_status'), { checklistTasksSeeded: true, seededAt: serverTimestamp() });
    return;
  }

  // Seed!
  const batch = writeBatch(db);
  let order = 0;

  Object.values(CHECKLIST_TEMPLATES).forEach(tpl => {
    tpl.groups.forEach((group, gi) => {
      const groupKey = `g${gi}`;
      group.tasks.forEach((taskText, ti) => {
        const ref = doc(checklistTasksCol());
        batch.set(ref, {
          type: tpl.id,
          group: groupKey,
          groupLabel: group.name,
          groupOrder: gi,
          order: order++,
          title: taskText,
          description: '',
          priority: 'medium',
          isDefault: true,
          hidden: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });
  });

  await batch.commit();
  await setDoc(metaDoc('seed_status'), { checklistTasksSeeded: true, seededAt: serverTimestamp() });
}

export { onSnapshot, query, orderBy, where, getDoc, getDocs };

// ============================================================
// V5: Instance metadata (for campaign start/end dates)
// ============================================================
// Stored within instance doc as: meta: { startDate, endDate, ... }
export async function saveInstanceMeta(type, instanceId, key, value) {
  const ref = instanceDoc(type, instanceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      type, instanceId,
      tasks: {}, inputs: {}, summaries: {}, assigns: {}, completedBy: {},
      meta: { [key]: value },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      [`meta.${key}`]: value,
      updatedAt: serverTimestamp(),
    });
  }
}

// ============================================================
// V5: Submissions (for tasks that require review)
// ============================================================
// path: workspaces/{wid}/submissions/{type}_{instanceId}_{taskId}
// Status: pending → submitted → approved/changes_requested
//
// Schema:
//   type, instanceId, taskId
//   taskTitle (denormalized for review page)
//   submittedBy, submittedAt
//   link, note
//   status: 'submitted' | 'approved' | 'changes_requested'
//   reviewedBy, reviewedAt
//   reviewComment
//   submissionCount (incremented on each resubmit)

import { } from 'firebase/firestore';

export const submissionDoc = (type, instanceId, taskId) =>
  doc(db, 'workspaces', WORKSPACE_ID, 'submissions', `${type}_${instanceId}_${taskId}`);

export const submissionsCol = () =>
  collection(db, 'workspaces', WORKSPACE_ID, 'submissions');

export async function submitWork(type, instanceId, taskId, taskTitle, link, note, byMember) {
  const ref = submissionDoc(type, instanceId, taskId);
  const snap = await getDoc(ref);
  const submissionCount = snap.exists() ? (snap.data().submissionCount || 1) + 1 : 1;

  const data = {
    type, instanceId, taskId, taskTitle: taskTitle || '',
    submittedBy: byMember,
    submittedAt: serverTimestamp(),
    link: link || '',
    note: note || '',
    status: 'submitted',
    submissionCount,
    reviewedBy: null,
    reviewedAt: null,
    reviewComment: '',
    updatedAt: serverTimestamp(),
  };

  if (snap.exists()) {
    await updateDoc(ref, data);
  } else {
    await setDoc(ref, { ...data, createdAt: serverTimestamp() });
  }
  return ref;
}

export async function reviewSubmission(type, instanceId, taskId, decision, comment, byMember) {
  // decision: 'approved' | 'changes_requested'
  const ref = submissionDoc(type, instanceId, taskId);
  await updateDoc(ref, {
    status: decision,
    reviewedBy: byMember,
    reviewedAt: serverTimestamp(),
    reviewComment: comment || '',
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSubmission(type, instanceId, taskId) {
  await deleteDoc(submissionDoc(type, instanceId, taskId));
}

// ============================================================
// V8: Auto-create instance + copy assignments from prior
// ============================================================
// Get most recent instance of given type (excluding the current one)
export async function getMostRecentInstance(type, excludeId) {
  const snap = await getDocs(instancesCol());
  const candidates = [];
  snap.forEach(d => {
    const data = d.data();
    if (data.type !== type) return;
    if (data.instanceId === excludeId) return;
    candidates.push({ id: d.id, ...data });
  });
  // Sort by updatedAt desc — most recent first
  candidates.sort((a, b) => {
    const aTime = a.updatedAt?.seconds || 0;
    const bTime = b.updatedAt?.seconds || 0;
    return bTime - aTime;
  });
  return candidates[0] || null;
}

// Create new instance with optional assignment copy from prior
export async function createInstanceWithAssigns(type, instanceId, copyAssignsFromPrior = true, meta = null) {
  const ref = instanceDoc(type, instanceId);
  const existing = await getDoc(ref);
  if (existing.exists()) return; // Don't overwrite

  let assigns = {};
  let assignsByStore = {};
  if (copyAssignsFromPrior) {
    const prior = await getMostRecentInstance(type, instanceId);
    if (prior?.assigns) {
      assigns = { ...prior.assigns };
    }
    // V30: also copy per-store assigns from prior instance
    if (prior?.assignsByStore) {
      assignsByStore = { ...prior.assignsByStore };
    }
  }

  await setDoc(ref, {
    type,
    instanceId,
    tasks: {},
    inputs: {},
    summaries: {},
    assigns,
    assignsByStore,
    completedBy: {},
    tasksByStore: {},
    meta: meta || {},
    autoCreated: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// ============================================================
// V10: Campaign phases
// ============================================================
// Each campaign instance has phases stored in meta.phases:
//   meta.phases = [
//     { id: 'pre', label: 'Pre-Launch', startDate: '...', endDate: '...' },
//     { id: 'launch', label: 'Launch Week', startDate: '...', endDate: '...' },
//     { id: 'post', label: 'Post-Launch', startDate: '...', endDate: '...' },
//   ]
// Tasks reference phase by phase field on checklistTask (when type='campaign')

export async function saveCampaignPhases(instanceId, phases) {
  await saveInstanceMeta('campaign', instanceId, 'phases', phases);
}

export async function saveCampaignKpi(instanceId, kpiKey, value) {
  const ref = instanceDoc('campaign', instanceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      type: 'campaign',
      instanceId,
      tasks: {}, inputs: {}, summaries: {}, assigns: {}, completedBy: {},
      meta: { kpis: { [kpiKey]: value } },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      [`meta.kpis.${kpiKey}`]: value,
      updatedAt: serverTimestamp(),
    });
  }
}

// ============================================================
// V11: Daily Reports (End-of-day confirmation)
// ============================================================
// path: workspaces/{wid}/dailyReports/{seatId}_{date}
// Schema:
//   seatId, date (YYYY-MM-DD)
//   submittedAt: timestamp
//   taskTotalCount, taskCompletedCount
//   pendingReason: '' (note when submitting with pending tasks)
//   pendingTasks: [{ id, title, type }] (snapshot at submit time)

export const dailyReportsCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'dailyReports');
export const dailyReportDoc = (seatId, date) =>
  doc(db, 'workspaces', WORKSPACE_ID, 'dailyReports', `${seatId}_${date}`);

export async function submitDailyReport(seatId, date, data) {
  const ref = dailyReportDoc(seatId, date);
  await setDoc(ref, {
    seatId,
    date,
    submittedAt: serverTimestamp(),
    taskTotalCount: data.taskTotalCount || 0,
    taskCompletedCount: data.taskCompletedCount || 0,
    pendingReason: data.pendingReason || '',
    pendingTasks: data.pendingTasks || [],
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return ref;
}

export async function unsubmitDailyReport(seatId, date) {
  await deleteDoc(dailyReportDoc(seatId, date));
}

// ============================================================
// V14: Platforms & Stores
// ============================================================
// Path:
//   workspaces/{wid}/platforms/{platformId}
//   workspaces/{wid}/stores/{storeId}
//
// Platform schema:
//   { id, name, color, icon, order, active }
// Store schema:
//   { id, platformId, name, color, active, order }
//
// Tasks reference stores via `appliesTo` field:
//   - undefined or 'all' → applies to all active stores
//   - array of storeIds → only those stores
//
// Instance task state per-store:
//   tasks: { [taskId]: boolean }              // legacy: applies to all
//   tasksByStore: { [taskId]: { [storeId]: boolean } }   // NEW: per-store check

export const platformsCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'platforms');
export const storesCol = () => collection(db, 'workspaces', WORKSPACE_ID, 'stores');
export const platformDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'platforms', id);
export const storeDoc = (id) => doc(db, 'workspaces', WORKSPACE_ID, 'stores', id);

export async function upsertPlatform(p) {
  await setDoc(platformDoc(p.id), {
    name: p.name,
    color: p.color || '#18181B',
    icon: p.icon || 'shopping-bag',
    order: p.order ?? 0,
    active: p.active !== false,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
export async function deletePlatform(id) {
  await deleteDoc(platformDoc(id));
}

export async function upsertStore(s) {
  await setDoc(storeDoc(s.id), {
    platformId: s.platformId,
    name: s.name,
    color: s.color || '#18181B',
    active: s.active !== false,
    order: s.order ?? 0,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
export async function deleteStore(id) {
  await deleteDoc(storeDoc(id));
}

// V29 BUG #4 fix: Delete store AND sweep references in:
// 1. Tasks with appliesTo containing this store (remove storeId from array)
// 2. Instance docs with tasksByStore[*][storeId] entries
export async function deleteStoreWithCleanup(storeId) {
  const batch = writeBatch(db);
  let tasksUpdated = 0;
  let instancesUpdated = 0;

  // 1. Sweep tasks that include this store in appliesTo
  const tasksSnap = await getDocs(checklistTasksCol());
  tasksSnap.forEach(d => {
    const data = d.data();
    const appliesTo = data.appliesTo;
    // Skip if appliesTo is undefined or 'all' string — those don't reference specific stores
    if (!appliesTo || appliesTo === 'all' || !Array.isArray(appliesTo)) return;
    if (appliesTo.includes(storeId)) {
      const newAppliesTo = appliesTo.filter(s => s !== storeId);
      // If the resulting list is empty, fall back to "applies to all" using legacy 'all' string
      const finalAppliesTo = newAppliesTo.length === 0 ? 'all' : newAppliesTo;
      batch.update(d.ref, {
        appliesTo: finalAppliesTo,
        updatedAt: serverTimestamp(),
      });
      tasksUpdated++;
    }
  });

  // 2. Sweep instance docs — remove tasksByStore[*][storeId] AND assignsByStore[*][storeId]
  const instancesSnap = await getDocs(instancesCol());
  instancesSnap.forEach(d => {
    const data = d.data();
    const tasksByStore = data.tasksByStore || {};
    const assignsByStore = data.assignsByStore || {};
    let needsUpdate = false;
    const newTasksByStore = {};
    const newAssignsByStore = {};

    Object.entries(tasksByStore).forEach(([taskId, perStore]) => {
      if (perStore && Object.prototype.hasOwnProperty.call(perStore, storeId)) {
        const cleaned = { ...perStore };
        delete cleaned[storeId];
        if (Object.keys(cleaned).length > 0) {
          newTasksByStore[taskId] = cleaned;
        }
        needsUpdate = true;
      } else {
        newTasksByStore[taskId] = perStore;
      }
    });

    // V30: sweep per-store assigns
    Object.entries(assignsByStore).forEach(([taskId, perStore]) => {
      if (perStore && Object.prototype.hasOwnProperty.call(perStore, storeId)) {
        const cleaned = { ...perStore };
        delete cleaned[storeId];
        if (Object.keys(cleaned).length > 0) {
          newAssignsByStore[taskId] = cleaned;
        }
        needsUpdate = true;
      } else {
        newAssignsByStore[taskId] = perStore;
      }
    });

    if (needsUpdate) {
      batch.update(d.ref, {
        tasksByStore: newTasksByStore,
        assignsByStore: newAssignsByStore,
        updatedAt: serverTimestamp(),
      });
      instancesUpdated++;
    }
  });

  if (tasksUpdated > 0 || instancesUpdated > 0) {
    await batch.commit();
  }

  // 3. Delete the store doc
  await deleteDoc(storeDoc(storeId));

  return { tasksUpdated, instancesUpdated };
}

// Save per-store task state
export async function saveInstanceTaskByStore(type, instanceId, taskId, storeId, value) {
  const ref = instanceDoc(type, instanceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      type, instanceId,
      tasks: {}, inputs: {}, summaries: {}, assigns: {}, completedBy: {},
      tasksByStore: { [taskId]: { [storeId]: value } },
      meta: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      [`tasksByStore.${taskId}.${storeId}`]: value,
      updatedAt: serverTimestamp(),
    });
  }
}

// V23: Migration — consolidate daily time slots to 2 (Morning + Afternoon)
export async function migrateDailyTimeSlots() {
  const metaRef = metaDoc('migrate_v23_time_slots');
  const meta = await getDoc(metaRef);
  if (meta.exists() && meta.data().done) return { skipped: true };

  const allTasks = await getDocs(checklistTasksCol());
  const batch = writeBatch(db);
  let updated = 0;

  allTasks.forEach(d => {
    const data = d.data();
    if (data.type !== 'daily') return;
    const oldLabel = data.groupLabel || '';

    let newLabel = null;
    let newGroup = null;
    let newGroupOrder = null;

    // Morning · 09:00 – 10:00 → Morning · 08:30 – 12:00 (group g0)
    if (oldLabel.includes('Morning') || oldLabel.includes('09:00')) {
      newLabel = 'Morning · 08:30 – 12:00';
      newGroup = 'g0';
      newGroupOrder = 0;
    }
    // Midday · 13:00 – 15:00 OR Evening · 17:00 – 18:00 → Afternoon · 13:00 – 17:30 (group g1)
    else if (oldLabel.includes('Midday') || oldLabel.includes('Evening') ||
             oldLabel.includes('13:00') || oldLabel.includes('17:00')) {
      newLabel = 'Afternoon · 13:00 – 17:30';
      newGroup = 'g1';
      newGroupOrder = 1;
    }

    if (newLabel && newLabel !== oldLabel) {
      batch.update(d.ref, {
        groupLabel: newLabel,
        group: newGroup,
        groupOrder: newGroupOrder,
        updatedAt: serverTimestamp(),
      });
      updated++;
    }
  });

  if (updated > 0) {
    await batch.commit();
  }
  await setDoc(metaRef, { done: true, updated, ranAt: serverTimestamp() });
  return { updated };
}

// V30: Per-store assign — save who is assigned to a specific store of a task
// Storage: assignsByStore[taskId][storeId] = memberId
// Pass null/undefined memberId to clear (uses deleteField via dot path delete)
export async function saveAssignByStore(type, instanceId, taskId, storeId, memberId) {
  const ref = instanceDoc(type, instanceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const initial = memberId ? { [taskId]: { [storeId]: memberId } } : {};
    await setDoc(ref, {
      type, instanceId,
      tasks: {}, inputs: {}, summaries: {}, assigns: {}, completedBy: {},
      tasksByStore: {}, assignsByStore: initial,
      meta: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }

  if (memberId) {
    await updateDoc(ref, {
      [`assignsByStore.${taskId}.${storeId}`]: memberId,
      updatedAt: serverTimestamp(),
    });
  } else {
    // Read current and remove the key cleanly (Firestore can't delete a single map key easily without FieldValue.delete)
    const data = snap.data();
    const cur = (data.assignsByStore && data.assignsByStore[taskId]) || {};
    const next = { ...cur };
    delete next[storeId];
    if (Object.keys(next).length === 0) {
      // Remove the whole task entry
      const allAssigns = { ...(data.assignsByStore || {}) };
      delete allAssigns[taskId];
      await updateDoc(ref, {
        assignsByStore: allAssigns,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        [`assignsByStore.${taskId}`]: next,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

// V30: Migration — convert legacy assigns to assignsByStore.
// For each task: if assigns[taskId] = X (a memberId), then for every store
// the task applies to, set assignsByStore[taskId][storeId] = X.
// Keeps the legacy `assigns` field intact as fallback (don't delete).
// Idempotent via metaDoc flag.
export async function migratePerStoreAssigns(resolveAppliesTo) {
  const metaRef = metaDoc('migrate_v30_per_store_assigns');
  const meta = await getDoc(metaRef);
  if (meta.exists() && meta.data().done) return { skipped: true };

  const allTasks = await getDocs(checklistTasksCol());
  const taskMap = new Map();
  allTasks.forEach(d => taskMap.set(d.id, { id: d.id, ...d.data() }));

  const instances = await getDocs(instancesCol());
  const batch = writeBatch(db);
  let updated = 0;

  instances.forEach(d => {
    const data = d.data();
    const legacyAssigns = data.assigns || {};
    if (Object.keys(legacyAssigns).length === 0) return;

    const existingByStore = data.assignsByStore || {};
    const newByStore = { ...existingByStore };
    let touched = false;

    Object.entries(legacyAssigns).forEach(([taskId, memberId]) => {
      if (!memberId) return;
      // If already migrated for this task, don't overwrite
      if (newByStore[taskId] && Object.keys(newByStore[taskId]).length > 0) return;

      const task = taskMap.get(taskId);
      const stores = resolveAppliesTo(task?.appliesTo);
      if (!stores || stores.length === 0) return;

      const perStore = {};
      stores.forEach(s => { perStore[s.id] = memberId; });
      newByStore[taskId] = perStore;
      touched = true;
    });

    if (touched) {
      batch.update(d.ref, {
        assignsByStore: newByStore,
        updatedAt: serverTimestamp(),
      });
      updated++;
    }
  });

  if (updated > 0) {
    await batch.commit();
  }
  await setDoc(metaRef, { done: true, updated, ranAt: serverTimestamp() });
  return { updated };
}
