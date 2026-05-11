import { useEffect, useState } from 'react';
import { instancesCol, customTasksCol, onSnapshot, query, orderBy } from './firestore';
import { useChecklistTasks } from './checklistTasks';

// Aggregator: pending + done tasks for given seat
// Combines:
//   1. Checklist task instances where assignee = seat
//   2. Custom one-off tasks where assignee = seat
export function useMyTasks(seatId) {
  const { tasks: checklistDefs } = useChecklistTasks();
  const [instances, setInstances] = useState([]);
  const [customTasks, setCustomTasks] = useState([]);

  useEffect(() => {
    if (!seatId) {
      setInstances([]);
      setCustomTasks([]);
      return;
    }

    const unsub1 = onSnapshot(instancesCol(), (snap) => {
      const list = [];
      snap.forEach(d => list.push({ docId: d.id, ...d.data() }));
      setInstances(list);
    });

    const unsub2 = onSnapshot(query(customTasksCol(), orderBy('createdAt', 'desc')), (snap) => {
      const list = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.assignedTo !== seatId) return;
        list.push({
          kind: 'custom',
          id: d.id,
          docId: d.id,
          title: data.title,
          description: data.description,
          priority: data.priority || 'medium',
          dueDate: data.dueDate,
          requiresSubmission: !!data.requiresSubmission,
          requiresCoupon: !!data.requiresCoupon,
          couponTemplate: data.couponTemplate || null,
          completed: data.status === 'done',
          createdBy: data.createdBy,
        });
      });
      setCustomTasks(list);
    });

    return () => { unsub1(); unsub2(); };
  }, [seatId]);

  // Build checklist tasks from instances + checklistDefs
  // V30: Use assignsByStore (per-store) when present; fallback to legacy assigns (whole-task).
  const checklistTasks = [];
  if (seatId && checklistDefs.length > 0) {
    const taskMap = new Map(checklistDefs.map(t => [t.id, t]));

    instances.forEach(inst => {
      const assigns = inst.assigns || {};
      const assignsByStore = inst.assignsByStore || {};
      const completedState = inst.tasks || {};

      // V30: Determine which tasks the seat is assigned to.
      // A task is "mine" if:
      //   (a) assignsByStore[taskId] has any storeId mapped to me, OR
      //   (b) assigns[taskId] === me AND no per-store assign exists (legacy fallback)
      const candidateTaskIds = new Set();
      Object.entries(assignsByStore).forEach(([taskId, perStore]) => {
        if (perStore && Object.values(perStore).some(mid => mid === seatId)) {
          candidateTaskIds.add(taskId);
        }
      });
      Object.entries(assigns).forEach(([taskId, mid]) => {
        if (mid !== seatId) return;
        if (assignsByStore[taskId] && Object.keys(assignsByStore[taskId]).length > 0) return;
        candidateTaskIds.add(taskId);
      });

      candidateTaskIds.forEach(taskId => {
        const def = taskMap.get(taskId);
        if (!def) return;
        if (def.hidden) return;

        // Determine which stores belong to me for this task
        const perStore = assignsByStore[taskId] || {};
        const myStoreIds = Object.entries(perStore)
          .filter(([_, mid]) => mid === seatId)
          .map(([sid]) => sid);

        // V30: list of storeIds that I (the seat) am responsible for
        // Empty = legacy assign covers all stores of the task
        const myStoreList = myStoreIds.length > 0 ? myStoreIds : null;

        // V30: "completed for me" = either task globally done, or all my stores done
        const tasksByStoreThis = (inst.tasksByStore && inst.tasksByStore[taskId]) || {};
        const myStoresAllDone = myStoreList
          ? myStoreList.every(sid => tasksByStoreThis[sid] === true)
          : !!completedState[taskId];

        checklistTasks.push({
          kind: 'checklist',
          id: `${inst.type}_${inst.instanceId}_${taskId}`,
          taskId,
          type: inst.type,
          typeLabel: titleCase(inst.type),
          instanceId: inst.instanceId,
          groupName: def.groupLabel,
          title: def.title,
          description: def.description,
          priority: def.priority || 'medium',
          dueDate: def.dueDate || null,
          dueDay: def.dueDay || null,
          requiresSubmission: !!def.requiresSubmission,
          requiresCoupon: !!def.requiresCoupon,
          couponTemplate: def.couponTemplate || null,
          completed: myStoresAllDone || !!completedState[taskId],
          // V30: per-store check support
          appliesTo: def.appliesTo,
          tasksByStore: tasksByStoreThis,
          // V30: list of storeIds that I (the seat) am responsible for
          // Empty = legacy assign covers all stores of the task
          myStoreIds: myStoreList,
        });
      });
    });
  }

  const all = [...customTasks, ...checklistTasks];
  const pending = all.filter(t => !t.completed);
  const done = all.filter(t => t.completed);

  return { pending, done, all, customTasks, checklistTasks };
}

function titleCase(s) {
  return (s || '').charAt(0).toUpperCase() + s.slice(1);
}
