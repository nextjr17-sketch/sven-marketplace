import { useState, useMemo } from 'react';
import { useSubmissions, normalizeUrl } from '../lib/submissions';
import { useChecklistTasks } from '../lib/checklistTasks';
import { useMembers, useMember } from '../lib/members';
import { useSeat } from '../lib/seat';
import { reviewSubmission, saveInstanceField, logActivity, completeCustomTask } from '../lib/firestore';
import { useToast } from '../lib/toast';
import Icon from '../components/Icon';
import ReviewSubmissionModal from '../components/ReviewSubmissionModal';

function getInitials(name) {
  return (name || '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleString('th-TH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}

const STATUS_FILTERS = [
  { id: 'submitted', label: 'รอตรวจ' },
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'approved', label: 'Approved' },
  { id: 'changes_requested', label: 'Changes requested' },
];

export default function PendingReviewsPage() {
  const { submissions, loading } = useSubmissions();
  const { tasks } = useChecklistTasks();
  const { members } = useMembers();
  const { seatId } = useSeat();
  const me = useMember(seatId);
  const toast = useToast();
  const [filter, setFilter] = useState('submitted');
  const [reviewing, setReviewing] = useState(null);

  const isManager = me?.role === 'manager';

  const taskMap = useMemo(() => {
    const map = new Map();
    tasks.forEach(t => map.set(t.id, t));
    return map;
  }, [tasks]);

  const items = useMemo(() => {
    const list = Object.values(submissions);
    return list.filter(s => filter === 'all' ? true : s.status === filter);
  }, [submissions, filter]);

  const handleReview = async (decision, comment) => {
    if (!reviewing) return;
    try {
      await reviewSubmission(reviewing.type, reviewing.instanceId, reviewing.taskId, decision, comment, seatId);

      const isCustomSubmission = reviewing.type === 'custom';

      if (decision === 'approved') {
        if (isCustomSubmission) {
          // Mark custom task as done
          await completeCustomTask(reviewing.taskId, reviewing.submittedBy, true);
        } else {
          // Mark instance task as done
          await saveInstanceField(reviewing.type, reviewing.instanceId, 'tasks', reviewing.taskId, true);
          await saveInstanceField(reviewing.type, reviewing.instanceId, 'completedBy', reviewing.taskId, reviewing.submittedBy);
        }
      } else {
        // Request changes — uncheck task
        if (isCustomSubmission) {
          await completeCustomTask(reviewing.taskId, null, false);
        } else {
          await saveInstanceField(reviewing.type, reviewing.instanceId, 'tasks', reviewing.taskId, false);
        }
      }

      await logActivity(seatId, decision === 'approved' ? 'approved_submission' : 'requested_changes', reviewing.taskId);
      toast(decision === 'approved' ? 'Approved' : 'ส่งกลับให้แก้แล้ว');
      setReviewing(null);
    } catch (e) {
      console.error(e);
      toast('Error');
    }
  };

  if (!isManager) {
    return (
      <>
        <div className="page-header">
          <p className="page-eyebrow"><Icon name="check" size={12} /> Reviews</p>
          <h1 className="page-title">Pending Reviews</h1>
          <p className="page-subtitle">เฉพาะ Manager เท่านั้นที่เข้าใช้</p>
        </div>
        <div className="empty-state">
          <div className="empty-icon"><Icon name="shield" size={24} /></div>
          <p className="empty-title">ไม่มีสิทธิ์เข้าใช้</p>
          <p className="empty-desc">เฉพาะ Manager ตรวจงานได้</p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="check" size={12} /> Reviews</p>
        <h1 className="page-title">Pending Reviews</h1>
        <p className="page-subtitle">งานที่ทีมส่งมารอตรวจ</p>
      </div>

      <div className="subtabs">
        {STATUS_FILTERS.map(s => {
          const count = Object.values(submissions).filter(sub =>
            s.id === 'all' ? true : sub.status === s.id
          ).length;
          return (
            <button key={s.id} className={`subtab ${filter === s.id ? 'active' : ''}`}
              onClick={() => setFilter(s.id)}>
              {s.label}
              {count > 0 && <span className="subtab-count">{count}</span>}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="loading"><div className="spinner" /> Loading...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="inbox" size={24} /></div>
          <p className="empty-title">
            {filter === 'submitted' ? 'ไม่มีงานรอตรวจ' : 'ไม่มีรายการ'}
          </p>
          <p className="empty-desc">
            {filter === 'submitted' ? 'ทีมยังไม่ได้ส่งงานมา หรือตรวจครบแล้ว' : 'ลองเปลี่ยน filter อื่น'}
          </p>
        </div>
      ) : (
        <div>
          {items.map(sub => {
            const task = taskMap.get(sub.taskId);
            const submitter = members.find(m => m.id === sub.submittedBy);
            const reviewer = members.find(m => m.id === sub.reviewedBy);

            return (
              <div key={sub.id} className="review-card">
                <div className="review-card-header">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'var(--text)' }}>
                      {sub.taskTitle || task?.title || '—'}
                    </h3>
                    <div className="review-card-meta">
                      <span className="task-card-meta-item">
                        <Icon name="calendar" size={12} /> {sub.type} · {sub.instanceId}
                      </span>
                      {submitter && (
                        <span className="task-card-meta-item">
                          <span className="avatar avatar-xs" style={{ background: submitter.color }}>
                            {getInitials(submitter.name)}
                          </span>
                          {submitter.name}
                        </span>
                      )}
                      <span className="task-card-meta-item text-subtle">
                        <Icon name="clock" size={12} /> {formatTime(sub.submittedAt)}
                      </span>
                      {sub.submissionCount > 1 && (
                        <span className="pill pill-warning">resubmit #{sub.submissionCount}</span>
                      )}
                    </div>
                  </div>

                  <StatusBadge status={sub.status} />
                </div>

                {sub.link && (
                  <div style={{ marginBottom: 8 }}>
                    <a href={normalizeUrl(sub.link)} target="_blank" rel="noopener noreferrer"
                       className="submission-link"
                       style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Icon name="arrowRight" size={12} />
                      เปิดงาน {sub.link.length > 60 ? sub.link.substring(0, 60) + '...' : sub.link}
                    </a>
                  </div>
                )}

                {sub.note && (
                  <div className="review-card-content">
                    {sub.note}
                  </div>
                )}

                {sub.status === 'changes_requested' && sub.reviewComment && (
                  <div className="comment-box">
                    <strong>Manager ขอแก้:</strong>
                    <div style={{ marginTop: 4 }}>{sub.reviewComment}</div>
                    {reviewer && (
                      <div style={{ fontSize: 10, marginTop: 4, color: 'var(--text-muted)' }}>
                        — {reviewer.name} · {formatTime(sub.reviewedAt)}
                      </div>
                    )}
                  </div>
                )}

                {sub.status === 'approved' && reviewer && (
                  <div style={{ fontSize: 11, color: 'var(--success)', marginTop: 8 }}>
                    ✓ Approved by {reviewer.name} · {formatTime(sub.reviewedAt)}
                    {sub.reviewComment && (
                      <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>"{sub.reviewComment}"</div>
                    )}
                  </div>
                )}

                {sub.status === 'submitted' && (
                  <div className="review-card-actions">
                    <button className="btn btn-sm" onClick={() => setReviewing(sub)}>
                      <Icon name="check" /> ตรวจงาน
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ReviewSubmissionModal
        open={!!reviewing}
        onClose={() => setReviewing(null)}
        onReview={handleReview}
        submission={reviewing}
        task={reviewing ? taskMap.get(reviewing.taskId) : null}
      />
    </>
  );
}

function StatusBadge({ status }) {
  if (status === 'submitted') return <span className="pill pill-warning">รอตรวจ</span>;
  if (status === 'approved') return <span className="pill pill-success">Approved</span>;
  if (status === 'changes_requested') return <span className="pill pill-danger">Changes requested</span>;
  return <span className="pill pill-neutral">{status}</span>;
}
