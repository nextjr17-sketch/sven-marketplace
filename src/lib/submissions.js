import { useEffect, useState } from 'react';
import { submissionsCol, onSnapshot, query, orderBy } from './firestore';

// Subscribe to all submissions, return as keyed map
export function useSubmissions() {
  const [submissions, setSubmissions] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(submissionsCol(), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const map = {};
      snap.forEach(d => {
        const data = d.data();
        const key = `${data.type}_${data.instanceId}_${data.taskId}`;
        map[key] = { id: d.id, ...data };
      });
      setSubmissions(map);
      setLoading(false);
    });
    return unsub;
  }, []);

  return { submissions, loading };
}

export function getSubmissionKey(type, instanceId, taskId) {
  return `${type}_${instanceId}_${taskId}`;
}

// Get count of submissions awaiting review (for manager badge)
export function countPendingReviews(submissions) {
  return Object.values(submissions).filter(s => s.status === 'submitted').length;
}

// V28: Normalize URL — auto-prefix with https:// if missing
// Handles cases where user pastes link without protocol
// e.g. "drive.google.com/..." → "https://drive.google.com/..."
export function normalizeUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\/\//.test(trimmed)) return 'https:' + trimmed;
  return 'https://' + trimmed;
}
