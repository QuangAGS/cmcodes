/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/SmallTreesPage.jsx
 * DATETIME    : 2026-11-27T15:52:00+07:00
 * VERSION     : 1.5.2-PHASE15-NAV-CONNECTED
 * DESCRIPTION : Màn hình trung tâm Quản lý Nhánh Cây nhỏ (/op/mfo/small-trees):
 *               - Kết nối AuthContext (tenantId, currentUserId, roleInTenant).
 *               - Bổ sung thanh điều hướng đầu trang có nút [< Quay lại] (/op) chuẩn >= 44px
 *                 và nút [Nghe] đọc hướng dẫn quy trình 2 cửa cho người cao tuổi.
 *               - Hiển thị InlineNoticeBanner nếu người dùng bị SmallTreeEditRouteGuard
 *                 chuyển hướng về kèm guardMessage.
 *               - Truyền đầy đủ currentUserId sang SmallTreesList và currentUserRole sang
 *                 SmallTreeMergePanel để mở khóa thao tác soạn nháp NHAP và thẩm định Cửa 1.
 * CHANGELOGS  :
 * - 2026-11-26T09:10:00+07:00 | v1.1.0-FE02-INTEGRATED | Khởi tạo SmallTreesPage nối AuthContext.
 * - 2026-11-27T15:52:00+07:00 | v1.5.2-PHASE15-NAV-CONNECTED | Bổ sung nút Quay lại /op,
 *   nút [Nghe] hướng dẫn, nhận guardMessage từ Router và nối đủ props cho Phase 1.5.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Volume2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { CreateSmallTreeForm } from './CreateSmallTreeForm';
import { SmallTreesList } from './SmallTreesList';
import { SmallTreeMergePanel } from './SmallTreeMergePanel';
import { InlineNoticeBanner } from '../components/shared/ElderAlertOverlay';
import { triggerVietnameseSpeech } from '../components/shared/CollapsibleCard';

const ADMIN_ROLES = new Set([
  'SYSTEM_ADMIN',
  'CLAN_ADMIN',
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
]);

const PAGE_VOICE_GUIDE =
  'Màn hình đóng góp nhánh phả đồ cây nhỏ. Bạn có thể tạo một nhánh cây nhỏ mới từ người gốc có sẵn trên sổ họ, tiếp tục soạn bản nháp, hoặc xem chi tiết và thẩm định hai cửa.';

export function SmallTreesPage() {
  const { user, activeContext, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [selected, setSelected] = useState(null);
  const [guardNotice, setGuardNotice] = useState(
    location.state?.guardMessage || ''
  );

  const tenantId = activeContext?.activeTenantId || null;

  useEffect(() => {
    setSelected(null);
  }, [tenantId]);

  useEffect(() => {
    if (location.state?.guardMessage) {
      setGuardNotice(location.state.guardMessage);
    }
  }, [location.state]);

  const currentUserId = user?.id || null;
  const ownerUserId = currentUserId;
  const role = String(
    activeContext?.roleInTenant || user?.roleInTenant || user?.role || 'USER'
  ).toUpperCase();
  const isAdmin = ADMIN_ROLES.has(role);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-4 text-base text-slate-600">
        Đang tải không gian đóng góp nhánh phả đồ...
      </div>
    );
  }

  if (!tenantId) {
    return (
      <div className="mx-auto max-w-3xl p-4 space-y-4">
        <InlineNoticeBanner
          variant="warning"
          message="Chưa chọn dòng họ. Vui lòng chọn dòng họ ở thanh trên cùng trước khi sử dụng."
        />
        <button
          type="button"
          onClick={() => navigate('/op')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Quay lại Cổng tác nghiệp</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-4 pb-16 space-y-5">
      {/* Thanh điều hướng đầu trang chuẩn Mobile-First & Elder Support */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/op')}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-medium text-slate-700 active:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" />
            <span className="hidden sm:inline">Cổng tác nghiệp</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
              Đóng góp nhánh phả đồ
            </h1>
            <p className="text-sm text-slate-600">
              Quản lý Cây nhỏ &amp; Thẩm định 2 Cửa
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => triggerVietnameseSpeech(PAGE_VOICE_GUIDE)}
          aria-label="Nghe hướng dẫn trang đóng góp nhánh phả đồ"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] font-medium text-slate-800 active:bg-slate-100"
        >
          <Volume2 className="h-5 w-5 shrink-0 text-blue-700" />
          <span>Nghe</span>
        </button>
      </div>

      {/* Thông báo nếu bị chặn từ Route Guard sửa bản nháp */}
      {guardNotice && (
        <InlineNoticeBanner
          variant="warning"
          message={guardNotice}
          onClose={() => setGuardNotice('')}
        />
      )}

      <CreateSmallTreeForm
        tenantId={tenantId}
        ownerUserId={ownerUserId}
        onCreated={() => setSelected(null)}
      />

      <SmallTreesList
        tenantId={tenantId}
        currentUserId={currentUserId}
        selectedId={selected?.id}
        onSelect={setSelected}
      />

      {selected && (
        <SmallTreeMergePanel
          smallTree={selected}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          currentUserRole={role}
          onStatusChange={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export default SmallTreesPage;
