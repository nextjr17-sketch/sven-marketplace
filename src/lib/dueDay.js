// V32: Due day helpers for weekly/monthly recurring tasks
// dueDay format:
//   - weekly: 1..7 (Mon=1, Sun=7) | null
//   - monthly: 1..31 | 'last' | null

const WEEKDAY_TH = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];

// Returns display label for due day, e.g. "ภายในวันพุธ", "ภายในวันที่ 28", "สิ้นเดือน"
export function formatDueDay(dueDay, type) {
  if (!dueDay) return null;
  if (type === 'weekly') {
    const n = parseInt(dueDay, 10);
    if (n >= 1 && n <= 7) return `ภายในวัน${WEEKDAY_TH[n]}`;
    return null;
  }
  if (type === 'monthly') {
    if (dueDay === 'last') return 'สิ้นเดือน';
    const n = parseInt(dueDay, 10);
    if (n >= 1 && n <= 31) return `ภายในวันที่ ${n}`;
    return null;
  }
  return null;
}

// Returns 'overdue' | 'today' | 'upcoming' | null based on current date
export function dueDayStatus(dueDay, type, now = new Date()) {
  if (!dueDay) return null;
  if (type === 'weekly') {
    const target = parseInt(dueDay, 10);
    if (!(target >= 1 && target <= 7)) return null;
    // ISO weekday: Mon=1..Sun=7
    const todayDow = now.getDay() === 0 ? 7 : now.getDay();
    if (todayDow > target) return 'overdue';
    if (todayDow === target) return 'today';
    return 'upcoming';
  }
  if (type === 'monthly') {
    let target;
    if (dueDay === 'last') {
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      target = lastDay;
    } else {
      target = parseInt(dueDay, 10);
      if (!(target >= 1 && target <= 31)) return null;
      // Cap to last day of current month if target > days in month
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      if (target > lastDay) target = lastDay;
    }
    const todayDom = now.getDate();
    if (todayDom > target) return 'overdue';
    if (todayDom === target) return 'today';
    return 'upcoming';
  }
  return null;
}
