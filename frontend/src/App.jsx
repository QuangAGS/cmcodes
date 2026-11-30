/**
 * =============================================================================
 * PATH        : frontend/src/App.jsx
 * DATETIME    : 2026-11-26T11:40:00+07:00
 * VERSION     : 3.9.4-FE-PHASE-1.5-NAV-CONNECTED
 * DESCRIPTION : Định tuyến ứng dụng Gia Phả Số chuẩn AMEND-RP-OP-2026-02 V1.5.0
 *               & IMPL-PLAN-FE-PHASE2-V1.8-ISO29148:
 *               - AdminProtectedRoute: Thẩm định quyền theo activeContext.roleInTenant
 *                 (hoặc role trên token của link), không bị trói buộc bởi user.role cũ.
 *               - Mount HeaderClanSwitcher và SandboxModeBanner trên AppLayout.
 *               - Khai tử SelectTenantPage: Chuyển hướng vĩnh viễn về /op.
 *               - Bổ sung route /membership/setup cho luồng lập dòng họ mới (C1-S).
 *               - [Sprint FE-3, FUNC-01, FUNC-10] Đăng ký route công khai 1 lần dùng
 *                 /onboarding/beneficiary-consent và /onboarding/beneficiary-consent/:token
 *                 cho BeneficiaryConsentPage.jsx.
 *               - Gắn QueryClientProvider cho @tanstack/react-query và chuẩn hóa comment JSX.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OpProtectedRoute } from './components/routes/OpProtectedRoute.jsx';
import { SandboxModeBanner } from './components/common/SandboxModeBanner';
import { HeaderClanSwitcher } from './features/membership/components/HeaderClanSwitcher';
import MfoAlarmHost from './features/mfo/components/MfoAlarmHost.jsx';

// --- Membership (P0 + Multi-Home C1 / C1-S) ---
import { ClaimMemberPage } from './features/membership/pages/ClaimMemberPage';
import { MembershipStatusPage } from './features/membership/pages/MembershipStatusPage';
import { ClanSetupPage } from './features/membership/pages/ClanSetupPage';

// --- Entity Resolution & Small Trees integrated ---
import { EntityResolutionWizardPage } from './features/mfo/entity-resolution/EntityResolutionWizardPage';
import { SmallTreesPage } from './features/mfo/small-trees/SmallTreesPage';
import { SmallTreeEditPage, SmallTreeEditRouteGuard } from './features/mfo/small-trees/SmallTreeEditPage';

// --- Lazy pages ---
const HomePage = lazy(() => import('./pages/HomePage.jsx'));
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const TreePage = lazy(() => import('./pages/TreePage.jsx'));
const WaitingPage = lazy(() => import('./pages/WaitingPage.jsx'));
const BeneficiaryConsentPage = lazy(() => import('./pages/BeneficiaryConsentPage.jsx'));
const AdminUserApprovalPage = lazy(() => import('./pages/AdminUserApprovalPage.jsx'));
const AdminMfoPlanPage = lazy(() => import('./pages/AdminMfoPlanPage.jsx'));
const AdminWorkSelectorPage = lazy(() => import('./pages/AdminWorkSelectorPage.jsx'));
const AdminTenantActivatePage = lazy(() => import('./pages/AdminTenantActivatePage.jsx'));
const OpHubPage = lazy(() => import('./pages/OpHubPage.jsx'));
const OpBaseProfilePage = lazy(() => import('./pages/OpBaseProfilePage.jsx'));
const OpMfoPlanPage = lazy(() => import('./pages/OpMfoPlanPage.jsx'));
const OpMfoPlanTicketPage = lazy(() => import('./pages/OpMfoPlanTicketPage.jsx'));
const OpMfoWorkbenchPage = lazy(() => import('./pages/OpMfoWorkbenchPage.jsx'));
const OpMfoMemberPreviewPage = lazy(() => import('./pages/OpMfoMemberPreviewPage.jsx'));
const OpMemberSearchPage = lazy(() => import('./pages/OpMemberSearchPage.jsx'));
const OpGflPickPage = lazy(() => import('./pages/OpGflPickPage.jsx'));
const OpCaseDetailPage = lazy(() => import('./pages/OpCaseDetailPage.jsx'));
const AdminTenantSettingsPage = lazy(() => import('./pages/AdminTenantSettingsPage.jsx'));
const AdminTenantOriginPage = lazy(() => import('./pages/AdminTenantOriginPage.jsx'));
const AdminTenantDirectoryPage = lazy(() => import('./pages/AdminTenantDirectoryPage.jsx'));
const MemberProfilePage = lazy(() => import('./pages/MemberProfilePage.jsx'));
const AddressFormPage = lazy(() => import('./pages/AddressFormPage.jsx'));
const ProofUploadPage = lazy(() => import('./pages/ProofUploadPage.jsx'));
const DocumentUploadPage = lazy(() => import('./pages/DocumentUploadPage.jsx'));
const BioFileUploadPage = lazy(() => import('./pages/BioFileUploadPage.jsx'));
const AdminMemberVitalPage = lazy(() => import('./pages/AdminMemberVitalPage.jsx'));
const AdminBranchesPage = lazy(() => import('./pages/AdminBranchesPage.jsx'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ADMIN_ROLES = new Set([
  'SYSTEM_ADMIN',
  'CLAN_ADMIN',
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
]);

const ProtectedRoute = ({ children, allowedStatus = 'DA_DUYET' }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="flex h-screen items-center justify-center font-sans">Đang tải...</div>;
  }
  if (!user) return <Navigate to="/auth" replace />;

  if (user.status !== allowedStatus) {
    return <Navigate to={user.status === 'CHO_DUYET' ? '/waiting' : '/auth'} replace />;
  }

  return children;
};

/**
 * Route Guard cho phân hệ Quản trị (/admin):
 * Thẩm định quyền dựa trên roleInTenant của dòng họ đang chọn
 */
const AdminProtectedRoute = ({ children }) => {
  const { user, activeContext, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="flex h-screen items-center justify-center font-sans">Đang tải...</div>;
  }
  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  const effectiveRole = String(
    activeContext?.roleInTenant ||
    user?.roleInTenant ||
    user?.role ||
    'USER'
  ).toUpperCase();

  if (!ADMIN_ROLES.has(effectiveRole)) {
    return <Navigate to="/op" replace />;
  }

  return children;
};

const AppLayout = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <SandboxModeBanner />
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 min-h-[64px] py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center shrink-0">
            <span className="text-base sm:text-lg font-black tracking-tight text-slate-800 whitespace-nowrap">
              Gia Phả Số
            </span>
          </div>
          <HeaderClanSwitcher />
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
};

const AppRouter = () => {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center font-sans text-slate-400 font-bold uppercase tracking-widest animate-pulse">
          Khởi động hệ thống...
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/auth" element={<AuthPage />} />

        {/* Đồng thuận Người được khai hộ (Magic Link 1 lần dùng - UC-03) */}
        <Route
          path="/onboarding/beneficiary-consent"
          element={<BeneficiaryConsentPage />}
        />
        <Route
          path="/onboarding/beneficiary-consent/:token"
          element={<BeneficiaryConsentPage />}
        />

        {/* Membership */}
        <Route
          path="/membership/claim"
          element={
            <OpProtectedRoute>
              <ClaimMemberPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/membership/status"
          element={
            <OpProtectedRoute>
              <MembershipStatusPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/membership/setup"
          element={
            <OpProtectedRoute>
              <ClanSetupPage />
            </OpProtectedRoute>
          }
        />

        {/* SelectTenantPage đã gỡ khỏi luồng: chuyển hướng vĩnh viễn về /op */}
        <Route
          path="/membership/select-tenant"
          element={<Navigate to="/op" replace />}
        />

        {/* Tree */}
        <Route
          path="/tree"
          element={
            <OpProtectedRoute allowedStatuses={['DA_DUYET']}>
              <TreePage />
            </OpProtectedRoute>
          }
        />

        {/* Profile & Media */}
        <Route
          path="/members/:id/profile"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <MemberProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <MemberProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/address"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <AddressFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/achievement/:id/proof"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <ProofUploadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/document"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <DocumentUploadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/biography/:topic/file"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <BioFileUploadPage />
            </ProtectedRoute>
          }
        />

        {/* Waiting */}
        <Route
          path="/waiting"
          element={
            <ProtectedRoute allowedStatus="CHO_DUYET">
              <WaitingPage />
            </ProtectedRoute>
          }
        />

        {/* OP / MFO */}
        <Route
          path="/op"
          element={
            <OpProtectedRoute>
              <OpHubPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/base-profile"
          element={
            <OpProtectedRoute>
              <OpBaseProfilePage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plans/new"
          element={
            <OpProtectedRoute>
              <OpMfoPlanPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plan"
          element={
            <OpProtectedRoute>
              <OpMfoPlanPage />
            </OpProtectedRoute>
          }
        />

        {/* Entity Resolution Wizard & Small Trees integrated */}
        <Route
          path="/admin/entity-resolution"
          element={
            <AdminProtectedRoute>
              <EntityResolutionWizardPage />
            </AdminProtectedRoute>
          }
        />

        {/* --- Thêm vào nhóm OP routes --- */}
        <Route
          path="/op/mfo/small-trees"
          element={
            <OpProtectedRoute>
              <SmallTreesPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/small-trees/:id/edit"
          element={
            <OpProtectedRoute>
              <SmallTreeEditRouteGuard>
                <SmallTreeEditPage />
              </SmallTreeEditRouteGuard>
            </OpProtectedRoute>
          }
        />
        {/* Alias tương thích đường dẫn ngắn /op/small-trees -> /op/mfo/small-trees */}
        <Route
          path="/op/small-trees"
          element={<Navigate to="/op/mfo/small-trees" replace />}
        />
        <Route
          path="/op/small-trees/*"
          element={<Navigate to="/op/mfo/small-trees" replace />}
        />
        <Route
          path="/op/mfo/plans/:id/work"
          element={
            <OpProtectedRoute>
              <OpMfoWorkbenchPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plans/:id"
          element={
            <OpProtectedRoute>
              <OpMfoPlanTicketPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/members/:id"
          element={
            <OpProtectedRoute>
              <OpMfoMemberPreviewPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/members/search"
          element={
            <OpProtectedRoute>
              <OpMemberSearchPage />
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/tree/pick-origin"
          element={
            <OpProtectedRoute>
              <OpGflPickPage />
            </OpProtectedRoute>
          }
        />

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <AdminProtectedRoute>
              <AdminWorkSelectorPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/activate"
          element={
            <AdminProtectedRoute>
              <AdminTenantActivatePage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/mfo/plans"
          element={
            <AdminProtectedRoute>
              <AdminMfoPlanPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/approval"
          element={
            <AdminProtectedRoute>
              <AdminUserApprovalPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/approval/op/:caseId"
          element={
            <AdminProtectedRoute>
              <OpCaseDetailPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/origin"
          element={
            <AdminProtectedRoute>
              <AdminTenantOriginPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/settings"
          element={
            <AdminProtectedRoute>
              <AdminTenantSettingsPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenants"
          element={
            <AdminProtectedRoute>
              <AdminTenantDirectoryPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/branches"
          element={
            <AdminProtectedRoute>
              <AdminBranchesPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/members/vital"
          element={
            <AdminProtectedRoute>
              <AdminMemberVitalPage />
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/members/:id/vital"
          element={
            <AdminProtectedRoute>
              <AdminMemberVitalPage />
            </AdminProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MfoAlarmHost />
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{ style: { borderRadius: '20px', padding: '16px' } }}
        />
        <BrowserRouter>
          <AppLayout>
            <AppRouter />
          </AppLayout>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}