import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './lib/toast';
import { SeatProvider, useSeat } from './lib/seat';
import { MembersProvider, useMember, useMembers } from './lib/members';
import { StoresProvider } from './lib/stores';
import { ConfirmProvider } from './lib/confirm';
import Shell from './components/Shell';
import PasswordGate from './pages/PasswordGate';
import SeatSelector from './pages/SeatSelector';
import ChecklistPage from './pages/ChecklistPage';
import VoucherAuditPage from './pages/VoucherAuditPage';
import CompetitorPage from './pages/CompetitorPage';
import KpiDashboardPage from './pages/KpiDashboardPage';
import MyTasksPage from './pages/MyTasksPage';
import CustomTasksPage from './pages/CustomTasksPage';
import MembersPage from './pages/MembersPage';
import PendingReviewsPage from './pages/PendingReviewsPage';
import CampaignPage from './pages/CampaignPage';
import AuditPage from './pages/AuditPage';
import ManagerDashboard from './pages/ManagerDashboard';
import StoresSettingsPage from './pages/StoresSettingsPage';
import CouponsPage from './pages/CouponsPage';

function Gate({ children }) {
  const { passOk, seatId, selectSeat } = useSeat();
  // V29 BUG #7 fix: validate seatId against members list
  // If user's seat (member) was deleted, clear seatId to force re-select
  // This prevents stale localStorage seatId from causing silent failures
  // (role checks return undefined, manager actions don't work, etc.)
  const { loading: membersLoading, members } = useMembers();

  useEffect(() => {
    if (!passOk || !seatId) return;
    if (membersLoading) return;
    const found = members.some(m => m.id === seatId);
    if (!found) {
      selectSeat(null);
    }
  }, [passOk, seatId, membersLoading, members, selectSeat]);

  if (!passOk) return <PasswordGate />;
  if (!seatId) return <SeatSelector />;
  return children;
}

// Role-aware home: Manager → Dashboard, Member → MyTasks
function HomeRoute() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  if (!me) return <Navigate to="/mytasks" replace />;
  return me.role === 'manager'
    ? <Navigate to="/dashboard" replace />
    : <Navigate to="/mytasks" replace />;
}

// Role-aware dashboard route — only managers see ManagerDashboard
function DashboardRoute() {
  const { seatId } = useSeat();
  const me = useMember(seatId);
  if (me?.role !== 'manager') return <Navigate to="/mytasks" replace />;
  return <ManagerDashboard />;
}

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <SeatProvider>
          <MembersProvider>
            <StoresProvider>
              <Routes>
                <Route element={<Gate><Shell /></Gate>}>
                  <Route path="/" element={<HomeRoute />} />
                  <Route path="/dashboard" element={<DashboardRoute />} />
                  <Route path="/mytasks" element={<MyTasksPage />} />
                  <Route path="/reviews" element={<PendingReviewsPage />} />
                  <Route path="/audit" element={<AuditPage />} />
                  <Route path="/daily" element={<ChecklistPage type="daily" />} />
                  <Route path="/weekly" element={<ChecklistPage type="weekly" />} />
                  <Route path="/monthly" element={<ChecklistPage type="monthly" />} />
                  <Route path="/campaign" element={<CampaignPage />} />
                  <Route path="/custom" element={<CustomTasksPage />} />
                  <Route path="/voucher" element={<VoucherAuditPage />} />
                  <Route path="/coupons" element={<CouponsPage />} />
                  <Route path="/competitor" element={<CompetitorPage />} />
                  <Route path="/kpi" element={<KpiDashboardPage />} />
                  <Route path="/members" element={<MembersPage />} />
                  <Route path="/stores" element={<StoresSettingsPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </StoresProvider>
          </MembersProvider>
        </SeatProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
