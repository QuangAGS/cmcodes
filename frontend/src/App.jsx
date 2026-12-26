/**
 * =============================================================================
 * PATH        : frontend/src/App.jsx
 * DATETIME    : 2026-12-25T20:15:38+07:00
 * VERSION     : 3.11.0-ADMIN-SHELL-LAYOUT-SSOT
 * CHANGELOGS  :
 * - 2026-11-30T12:45:00+07:00 | 3.10.0 | Hợp nhất Single 5L Pipeline: chuyển hướng toàn bộ tuyến /op/mfo/small-trees* và /op/small-trees* sang /op/mfo/plan theo SSOT V2.3.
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
import AdminShellLayout from './features/admin/components/AdminShellLayout.jsx';
import OpShellLayout from './features/op/components/OpShellLayout.jsx';

// --- Membership (P0 + Multi-Home C1 / C1-S) ---
import { ClaimMemberPage } from './features/membership/pages/ClaimMemberPage';
import { MembershipStatusPage } from './features/membership/pages/MembershipStatusPage';
import { ClanSetupPage } from './features/membership/pages/ClanSetupPage';

// --- Entity Resolution integrated (Small Trees hợp nhất về Single 5L Pipeline /op/mfo/plan) ---
import { EntityResolutionWizardPage } from './features/mfo/entity-resolution/EntityResolutionWizardPage';
import NopOnboardingPage from './features/nop-onboarding/pages/NopOnboardingPage.jsx';
import NopConnectPage from './features/nop-onboarding/pages/NopConnectPage.jsx';
import NopClanSearchPage from './features/nop-onboarding/pages/NopClanSearchPage.jsx';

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
const AdminMemberDetailPage = lazy(() => import('./pages/AdminMemberDetailPage.jsx'));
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
          <Route path="/onboarding/nop" element={<NopOnboardingPage />} />
          <Route path="/onboarding/connect" element={<NopConnectPage />} />
          <Route path="/onboarding/nop/select-clan" element={<NopClanSearchPage />} />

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
              <OpShellLayout level={2} backTo="/op" subtitle="Hồ sơ thành viên">
                <MemberProfilePage />
              </OpShellLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <OpShellLayout level={1} backTo="/op" subtitle="Hồ sơ cá nhân">
                <MemberProfilePage />
              </OpShellLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/address"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <OpShellLayout level={2} backTo="/me/profile" subtitle="Cập nhật địa chỉ">
                <AddressFormPage />
              </OpShellLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/achievement/:id/proof"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <OpShellLayout level={2} backTo="/me/profile" subtitle="Minh chứng thành tựu">
                <ProofUploadPage />
              </OpShellLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/document"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <OpShellLayout level={2} backTo="/me/profile" subtitle="Tài liệu hồ sơ">
                <DocumentUploadPage />
              </OpShellLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/me/profile/biography/:topic/file"
          element={
            <ProtectedRoute allowedStatus="DA_DUYET">
              <OpShellLayout level={2} backTo="/me/profile" subtitle="Tệp tiểu sử">
                <BioFileUploadPage />
              </OpShellLayout>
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
              <OpShellLayout level={0} subtitle="Hồ sơ dòng họ">
                <OpHubPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/base-profile"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={1} backTo="/op" subtitle="Hồ sơ cơ bản">
                <OpBaseProfilePage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plans/new"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={1} backTo="/op" wide subtitle="Tạo nhánh phả hệ">
                <OpMfoPlanPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plan"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={1} backTo="/op" wide subtitle="Tạo nhánh phả hệ">
                <OpMfoPlanPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />

        {/* Entity Resolution Wizard & Small Trees integrated */}
        <Route
          path="/admin/entity-resolution"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" wide subtitle="Gộp hồ sơ trùng lặp">
                <EntityResolutionWizardPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />

        {/* Tuyến tương thích ngược Small Trees -> hợp nhất về Single 5L Pipeline (/op/mfo/plan) */}
        <Route
          path="/op/mfo/small-trees"
          element={<Navigate to="/op/mfo/plan" replace />}
        />
        <Route
          path="/op/mfo/small-trees/*"
          element={<Navigate to="/op/mfo/plan" replace />}
        />
        <Route
          path="/op/small-trees"
          element={<Navigate to="/op/mfo/plan" replace />}
        />
        <Route
          path="/op/small-trees/*"
          element={<Navigate to="/op/mfo/plan" replace />}
        />
        <Route
          path="/op/mfo/plans/:id/work"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={2} backTo="/op/mfo/plan" wide subtitle="Bàn làm việc phả hệ">
                <OpMfoWorkbenchPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/plans/:id"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={2} backTo="/op/mfo/plan" subtitle="Chi tiết phiếu">
                <OpMfoPlanTicketPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/mfo/members/:id"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={2} backTo="/op/members/search" subtitle="Xem người trên sổ">
                <OpMfoMemberPreviewPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/members/search"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={1} backTo="/op" subtitle="Tìm người trên sổ">
                <OpMemberSearchPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />
        <Route
          path="/op/tree/pick-origin"
          element={
            <OpProtectedRoute>
              <OpShellLayout level={1} backTo="/op" subtitle="Chọn đời gốc trên cây họ">
                <OpGflPickPage />
              </OpShellLayout>
            </OpProtectedRoute>
          }
        />

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={0} subtitle="Trang quản trị">
                <AdminWorkSelectorPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/activate"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" subtitle="Kích hoạt dòng họ">
                <AdminTenantActivatePage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/mfo/plans"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" wide subtitle="Hồ sơ nhánh phả đồ 5 đời">
                <AdminMfoPlanPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/approval"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" wide subtitle="Phê duyệt hồ sơ gia nhập">
                <AdminUserApprovalPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/approval/op/:caseId"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={2} backTo="/admin/approval" wide subtitle="Chi tiết hồ sơ">
                <OpCaseDetailPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/origin"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={2} backTo="/admin/tenant/settings" subtitle="Nơi phát tích">
                <AdminTenantOriginPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenant/settings"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" subtitle="Cài đặt dòng họ">
                <AdminTenantSettingsPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/tenants"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" wide subtitle="Danh sách dòng họ">
                <AdminTenantDirectoryPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/branches"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" subtitle="Quản lý chi ngành">
                <AdminBranchesPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/members/vital"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={1} backTo="/admin" subtitle="Tình trạng sống / mất">
                <AdminMemberVitalPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/members/:id/vital"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={2} backTo="/admin/members/vital" subtitle="Cập nhật tình trạng sống">
                <AdminMemberVitalPage />
              </AdminShellLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/admin/members/:id"
          element={
            <AdminProtectedRoute>
              <AdminShellLayout level={2} backTo="/admin/members/vital" subtitle="Chi tiết thành viên">
                <AdminMemberDetailPage />
              </AdminShellLayout>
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