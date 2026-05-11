import { useEffect, useState } from 'react';
import {
  checklistTasksCol, onSnapshot, query, orderBy,
  seedDefaultTasksIfNeeded, migrateDailyTimeSlots,
} from './firestore';

// Returns all checklist tasks across all types (Daily/Weekly/Monthly/Campaign)
// Auto-seeds defaults on first load + migrates old time slots
export function useChecklistTasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await seedDefaultTasksIfNeeded();
        await migrateDailyTimeSlots(); // V23: consolidate time slots
      } catch (e) {
        console.error('Seed/migrate failed:', e);
      }
      if (mounted) setSeeded(true);
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!seeded) return;
    const q = query(checklistTasksCol(), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      setTasks(list);
      setLoading(false);
    });
    return unsub;
  }, [seeded]);

  return { tasks, loading };
}

// Filter to specific type and group for display
export function getTasksByType(allTasks, type, includeHidden = false) {
  return allTasks
    .filter(t => t.type === type && (includeHidden || !t.hidden))
    .sort((a, b) => (a.groupOrder ?? 0) - (b.groupOrder ?? 0) || (a.order ?? 0) - (b.order ?? 0));
}

export function groupTasks(tasks) {
  // Group by groupLabel preserving order
  const groups = [];
  const seenGroups = new Map();

  tasks.forEach(t => {
    const key = t.group || 'default';
    if (!seenGroups.has(key)) {
      const g = {
        key,
        label: t.groupLabel || 'Other',
        order: t.groupOrder ?? 999,
        tasks: [],
      };
      seenGroups.set(key, g);
      groups.push(g);
    }
    seenGroups.get(key).tasks.push(t);
  });

  groups.sort((a, b) => a.order - b.order);
  groups.forEach(g => g.tasks.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));

  return groups;
}
