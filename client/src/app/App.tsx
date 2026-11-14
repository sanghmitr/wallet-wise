import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BootScreen } from '@/components/app/BootScreen';
import { AuthGate } from '@/components/auth/AuthGate';
import { AppShell } from '@/components/layout/AppShell';
import { useAppData } from '@/store/AppDataContext';

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((module) => ({
    default: module.DashboardPage,
  })),
);
const PaymentsPage = lazy(() => import('@/pages/PaymentsPage').then((module) => ({ default: module.PaymentsPage })));
const BudgetsPage = lazy(() =>
  import('@/pages/BudgetsPage').then((module) => ({
    default: module.BudgetsPage,
  })),
);
const ChatPage = lazy(() =>
  import('@/pages/ChatPage').then((module) => ({
    default: module.ChatPage,
  })),
);
const ProfilePage = lazy(() =>
  import('@/pages/ProfilePage').then((module) => ({
    default: module.ProfilePage,
  })),
);
function LegacyCardsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/payments${search}`} replace />;
}
function LegacyPaymentRedirect() {
  const { paymentMethodId = '' } = useParams();
  return <Navigate to={`/payments?method=${encodeURIComponent(paymentMethodId)}&view=transactions`} replace />;
}

export function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    isBootstrapping,
    bootstrapStage,
    bootstrapError,
    hasCompletedInitialSync,
    isAuthenticated,
    retryBootstrap,
    signInWithGoogle,
    continueAsGuest,
  } = useAppData();

  if (isBootstrapping) {
    return <BootScreen variant={bootstrapStage} />;
  }

  if (isAuthenticated && !hasCompletedInitialSync) {
    return (
      <BootScreen
        variant="error"
        errorMessage={bootstrapError}
        onRetry={retryBootstrap}
      />
    );
  }

  if (!isAuthenticated || pathname === '/welcome') {
    return (
      <AuthGate
        bootstrapError={bootstrapError}
        onGoogleSignIn={signInWithGoogle}
        onContinueAsGuest={continueAsGuest}
        onOpenWallet={isAuthenticated ? () => navigate('/') : undefined}
      />
    );
  }

  return (
    <Suspense fallback={<BootScreen variant="loading" />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/cards" element={<LegacyCardsRedirect />} />
          <Route path="/budgets" element={<BudgetsPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/categories" element={<Navigate to="/budgets?view=categories" replace />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route
            path="/profile/payment-methods/:paymentMethodId"
            element={<LegacyPaymentRedirect />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
