import { useEffect, useState } from 'react';
import { dailyReportsCol, onSnapshot, query, orderBy, where } from './firestore';

// Subscribe to daily reports — returns map keyed by `seatId_date`
export function useDailyReports(date) {
  const [reports, setReports] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!date) { setReports({}); setLoading(false); return; }
    const q = query(dailyReportsCol(), where('date', '==', date));
    const unsub = onSnapshot(q, (snap) => {
      const map = {};
      snap.forEach(d => {
        const data = d.data();
        map[data.seatId] = { id: d.id, ...data };
      });
      setReports(map);
      setLoading(false);
    });
    return unsub;
  }, [date]);

  return { reports, loading };
}

// For a single seat — used in My Tasks page
export function useMyDailyReport(seatId, date) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!seatId || !date) { setReport(null); setLoading(false); return; }
    const q = query(dailyReportsCol(), where('seatId', '==', seatId), where('date', '==', date));
    const unsub = onSnapshot(q, (snap) => {
      if (snap.empty) {
        setReport(null);
      } else {
        const d = snap.docs[0];
        setReport({ id: d.id, ...d.data() });
      }
      setLoading(false);
    });
    return unsub;
  }, [seatId, date]);

  return { report, loading };
}

// Today's date as YYYY-MM-DD
export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
