import DelegatedGrantQuickBox from '../features/governance/components/DelegatedGrantQuickBox';
/**
 * =============================================================================
 * PATH       : frontend/src/pages/AdminUserApprovalPage.jsx
 * DATETIME   : 2026-12-25T09:50:44+07:00
 * VERSION    : 25.11.0-MOBILE-FIRST-RESPONSIVE
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 1]:
 *   + Truyền tiếp `confirmDistinctPerson` và `grantUnanchored` trong `handleApprovalSubmit`
 *     xuống `/auth/process-approval` (C2/C2-S) và `membershipApi.approveCase` (C1/C1-S).
 *   + Giữ nguyên `selectedUser` (Keep State) và bật cảnh báo đỏ trên `UserApprovalForm`
 *     nếu Backend trả về HTTP 422 (`DEDUP_CONFIRMATION_REQUIRED`).
 *   + Ánh xạ thêm `rapSeed` và `dedupCheck` trong `fetchReviewableUsers`.
 * - [AMEND-RP-OP-2026-02 V1.5.0 Lát 4] Trang danh sách & điều phối xét duyệt hồ sơ Admin.
 * =============================================================================
 * CHANGELOGS:
 * - 2026-12-25T09:50:44+07:00 (25.11.0-MOBILE-FIRST-RESPONSIVE): Chuẩn hóa Mobile-First Responsive (max-w-4xl / max-w-3xl) và đưa DelegatedGrantQuickBox vào trong container chính.
 * - 2026-12-11T16:45:00+07:00 (UAT-BUG13-FIX-INFINITE-LOOP-JOIN-REQUEST-EFFECT): Bổ sung useRef guard (appliedJoinReqSyncKeyRef) trong useEffect đồng bộ ?joinRequestId & ?mergedTargetId để ngắt triệt để vòng lặp vô hạn Maximum update depth exceeded (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-11-23 (25.9.1): Phase 1.5 FE-01 bridge hardened.
 * - 2026-12-01 (25.10.0): Hỗ trợ Deduplication 422 & Pre-checked UNANCHORED_GRANT (V2.1).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  UserX,
  ShieldAlert,
  RefreshCw,
  GitMerge,
  CheckCircle2
} from 'lucide-react';
import UserApprovalForm from '../features/admin/components/UserApprovalForm.jsx';
import CollapsibleDetailCard from '../components/common/CollapsibleDetailCard.jsx';
import AdminClanLookupDrawer from '../features/admin/components/AdminClanLookupDrawer.jsx';
import apiClient from '../lib/apiClient.js';
import { membershipApi } from '../features/membership/api/membershipApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import OpApprovalPanel from '../features/admin/components/OpApprovalPanel.jsx';
import AdminDoublePersonAnchorComparator from '../features/admin/components/AdminDoublePersonAnchorComparator.jsx';
import DedupCheckCard from '../features/admin/components/DedupCheckCard.jsx';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';
import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import { ADMIN_APPROVAL_RP_HELP } from '../features/admin/constants/adminMessages.js';
import PersistentMessageBanner from '../components/common/PersistentMessageBanner.jsx';
import BlockingLoadingOverlay from '../components/common/BlockingLoadingOverlay.jsx';
import { extractApiErrorInfo } from '../shared/hooks/useTurnstileFailClosed.js';
import { enqueueMfoAlarm } from '../features/mfo/lib/mfoAlarmStore.js';

const STATUS_BADGES = {
  CHO_DUYET: 'bg-amber-50 text-amber-700 border-amber-200',
  NEEDS_REVISION: 'bg-sky-50 text-sky-800 border-sky-300',
  DA_DUYET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TU_CHOI: 'bg-rose-50 text-rose-700 border-rose-200',
  BI_KHOA: 'bg-slate-100 text-slate-700 border-slate-300 font-black',
};

const STATUS_LABELS = {
  CHO_DUYET: 'Chờ duyệt',
  NEEDS_REVISION: 'Yêu cầu bổ sung',
  DA_DUYET: 'Đang hoạt động',
  TU_CHOI: 'Bị từ chối',
  BI_KHOA: 'Đang bị khóa',
};

const getStatusLabel = (item) => {
  if (item.status === 'TU_CHOI' && item.isFinalRejection) {
    return 'Từ chối lần cuối';
  }
  if (
    item.caseStatus === 'NEEDS_REVISION' &&
    item.status !== 'DA_DUYET' &&
    item.status !== 'TU_CHOI'
  ) {
    return STATUS_LABELS.NEEDS_REVISION;
  }
  return STATUS_LABELS[item.status] || item.status;
};

const getStatusBadgeClass = (item) => {
  if (item.status === 'TU_CHOI' && item.isFinalRejection) {
    return 'bg-rose-100 text-rose-900 border-rose-400';
  }
  if (
    item.caseStatus === 'NEEDS_REVISION' &&
    item.status !== 'DA_DUYET' &&
    item.status !== 'TU_CHOI'
  ) {
    return STATUS_BADGES.NEEDS_REVISION;
  }
  return STATUS_BADGES[item.status] || 'bg-slate-50';
};

const CASE_CATEGORY_META = {
  CLAIM_EM: {
    label: '[NHẬN NGƯỜI TRÊN CÂY - EM]',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  NEW_MEMBER_21_FIELDS: {
    label: '[KHAI BÁO MỚI - 21 TRƯỜNG]',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  CLAN_SETUP_C2S: {
    label: '[LẬP DÒNG HỌ MỚI - CLAN SETUP (C2-S)]',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  CLAN_SETUP_C1S: {
    label: '[LẬP DÒNG HỌ MỚI - CLAN SETUP (C1-S)]',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
  },
  MULTIHOME_C1: {
    label: '[GIA NHẬP HỌ THỨ HAI - C1]',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
};

const getCaseCategoryMeta = (item) => {
  const cat = item?.claimCategory;
  if (cat && CASE_CATEGORY_META[cat]) {
    return CASE_CATEGORY_META[cat];
  }
  if (item?.caseType === 'CLAN_SETUP') {
    return item?.isMultiHomeCase
      ? CASE_CATEGORY_META.CLAN_SETUP_C1S
      : CASE_CATEGORY_META.CLAN_SETUP_C2S;
  }
  if (item?.isMultiHomeCase) {
    return CASE_CATEGORY_META.MULTIHOME_C1;
  }
  const snap = item?.temp_snapshot || {};
  const meta = item?.caseMetadata || {};
  if (snap.claimed_member_id || meta.claimed_member_id || meta.registration_profile?.claimed_member_id) {
    return CASE_CATEGORY_META.CLAIM_EM;
  }
  return CASE_CATEGORY_META.NEW_MEMBER_21_FIELDS;
};

const AdminUserApprovalPage = () => {
  const { user: currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionTenant = resolveTenant(currentUser);
  const footerNav = resolveFooterNav(currentUser, {
    pageKey: 'admin-approval',
    backTo: '/admin',
    showBack: true,
  });
  const handleLogout = () => {
    logout();
    navigate('/auth', { replace: true });
  };

  const [usersList, setUsersList] = useState([]);
  const [pagination, setPagination] = useState({ total_records: 0, current_page: 1, total_pages: 1 });

  const [selectedUser, setSelectedUser] = useState(null);
  const [serverDedupAlert, setServerDedupAlert] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [bannerState, setBannerState] = useState(null);
  const [isClanLookupOpen, setIsClanLookupOpen] = useState(false);
  const [clanLookupInitialQuery, setClanLookupInitialQuery] = useState('');
  const [clanLookupMode, setClanLookupMode] = useState('MEMBERS');

  const [filters, setFilters] = useState({
    status: 'CHO_DUYET',
    role: '',
    caseType: '',
    searchKeyword: '',
    page: 1,
    limit: 10
  });

  // [UAT-Bug13-QX-GUARD] Chốt khóa useRef ngăn vòng lặp vô hạn setUsersList -> usersList dependency
  const appliedJoinReqSyncKeyRef = useRef('');

  useEffect(() => {
    const returnedJoinReqId = searchParams.get('joinRequestId') || '';
    const mergedTargetId = searchParams.get('mergedTargetId') || '';
    if (!returnedJoinReqId && !mergedTargetId) {
      appliedJoinReqSyncKeyRef.current = '';
      return;
    }

    const syncKey = `${returnedJoinReqId}::${mergedTargetId}`;
    if (appliedJoinReqSyncKeyRef.current === syncKey) return;

    const patchCanonicalMember = (record) => {
      if (!record || !mergedTargetId) return record;
      return {
        ...record,
        memberId: mergedTargetId,
        targetMemberId: mergedTargetId,
        mergedCanonicalMemberId: mergedTargetId,
        claimCategory: 'CLAIM_EM',
        userData: {
          ...(record.userData || {}),
          member_id: mergedTargetId,
          target_member_id: mergedTargetId,
        },
        memberData: {
          ...(record.memberData || {}),
          id: mergedTargetId,
          branch_name:
            record.memberData?.branch_name || 'Hồ sơ chuẩn sau hợp nhất',
          generation: record.memberData?.generation || 1,
        },
      };
    };

    if (returnedJoinReqId) {
      const matched = usersList.find(
        (u) =>
          String(u.caseId || '') === String(returnedJoinReqId) ||
          String(u.id || '') === String(returnedJoinReqId)
      );
      if (!matched) return;

      appliedJoinReqSyncKeyRef.current = syncKey;

      if (mergedTargetId) {
        setUsersList((prev) =>
          prev.map((u) =>
            String(u.caseId || '') === String(returnedJoinReqId) ||
            String(u.id || '') === String(returnedJoinReqId)
              ? patchCanonicalMember(u)
              : u
          )
        );
      }

      setSelectedUser((prev) => patchCanonicalMember(prev || matched));
    } else if (mergedTargetId && selectedUser) {
      appliedJoinReqSyncKeyRef.current = syncKey;
      setSelectedUser((prev) => patchCanonicalMember(prev));
    } else {
      return;
    }

    if (mergedTargetId) {
      setBannerState({
        type: 'success',
        mode: 'inline',
        title: 'Đã hợp nhất hồ sơ trùng trên phả đồ',
        message: `Hồ sơ trùng đã được gộp vào bản chuẩn (Canonical ID: ${mergedTargetId}). Trường liên kết thành viên đã được điền sẵn bên dưới để bạn hoàn tất phê duyệt gia nhập.`,
        correlationId: 'Không có',
      });
    }
  }, [searchParams, usersList, selectedUser]);

  const fetchReviewableUsers = useCallback(async (currentFilters) => {
    setLoading(true);
    try {
      const params = {};
      Object.keys(currentFilters).forEach(key => {
        if (key === 'caseType') return;
        if (currentFilters[key] !== '') params[key] = currentFilters[key];
      });

      const response = await apiClient.post('/auth/query-reviewable-users', params);

      const rawData = response.data?.data || response.data || [];
      const rawUsersArray = Array.isArray(rawData) ? rawData : (rawData.data || []);
      const serverPagination = rawData.pagination || { total_records: rawUsersArray.length, current_page: 1, total_pages: 1 };

      const normalizedUsers = rawUsersArray
        .map(item => {
          if (!item) return item;

          const actualUser = item.userData || item;
          const snapshot = actualUser.temp_snapshot || item.temp_snapshot || {};
          const actualTenant = actualUser.tenant || item.tenant || null;
          const actualMember = actualUser.member_profile || item.memberData || null;

          const registrationFullName = snapshot.full_name || item.temp_full_name || actualUser.name || 'Thành viên chưa đặt tên';
          const registrationBirthYear = snapshot.birth_year || actualUser.birth_year || 'Chưa cập nhật';
          const registrationFatherName = snapshot.father_name || actualUser.father_name || 'Chưa rõ';
          const registrationMotherName = snapshot.mother_name || actualUser.mother_name || 'Chưa rõ';
          const registrationRelationship = snapshot.relationship_to_clan || actualUser.relationship_to_clan || 'Thành viên đăng ký mới';

          return {
            id: actualUser.id || item.id,
            caseId: item.caseId || actualUser.caseId || null,
            isMultiHomeCase:
              item.isMultiHomeCase === true ||
              actualUser.isMultiHomeCase === true,
            claimCategory:
              item.claimCategory || actualUser.claimCategory || null,
            caseType: item.caseType || actualUser.caseType || null,
            caseStatus: item.caseStatus || actualUser.caseStatus || null,
            reviewNote:
              item.reviewNote ||
              actualUser.reviewNote ||
              item.caseMetadata?.review_note ||
              null,
            caseMetadata:
              item.caseMetadata || actualUser.caseMetadata || {},
            rapSeed: item.rapSeed || actualUser.rapSeed || null,
            dedupCheck: item.dedupCheck || actualUser.dedupCheck || {
              maxScore: 0,
              requiresConfirmation: false,
              candidates: [],
            },
            name: registrationFullName,
            temp_full_name: registrationFullName,
            phone: actualUser.phone || item.phone || 'Chưa có số',
            email: actualUser.email || item.email || 'Chưa có email',
            status:
              (item.isMultiHomeCase === true || actualUser.isMultiHomeCase === true) &&
              (item.caseStatus || actualUser.caseStatus)
                ? (item.caseStatus || actualUser.caseStatus) === 'REJECTED'
                  ? 'TU_CHOI'
                  : (item.caseStatus || actualUser.caseStatus) === 'APPROVED' ||
                    (item.caseStatus || actualUser.caseStatus) === 'MERGED'
                  ? 'DA_DUYET'
                  : 'CHO_DUYET'
                : actualUser.status || item.status || 'CHO_DUYET',
            role: actualUser.role || item.role || 'MEMBER',
            isFinalRejection:
              actualUser.isFinalRejection === true ||
              item.isFinalRejection === true,

            birth_year: registrationBirthYear,
            father_name: registrationFatherName,
            mother_name: registrationMotherName,
            relationship_to_clan: registrationRelationship,

            userData: {
              ...actualUser,
              id: actualUser.id || item.id,
              temp_full_name: registrationFullName,
              birth_year: registrationBirthYear,
              father_name: registrationFatherName,
              mother_name: registrationMotherName,
              relationship_to_clan: registrationRelationship
            },

            tenantData: actualTenant ? {
              id: actualTenant.id,
              clan_name: actualTenant.name || 'Dòng họ chưa đặt tên',
              status: actualTenant.status || 'CHO_DUYET',
              description: actualTenant.description || actualTenant.notes || 'Hệ thống dữ liệu tộc hệ chính thức',
              slug: actualTenant.slug || '',
              ...actualTenant
            } : null,

            memberData: actualMember ? {
              id: actualMember.id,
              branch_name: actualMember.branch_name || snapshot.branch_name || 'Chi cành chủ quản',
              generation: actualMember.generation || 1,
              ...actualMember
            } : null,

            temp_snapshot: snapshot,
            tenant: actualTenant,
            member_profile: actualMember
          };
        })
        .filter(u => u && (u.isMultiHomeCase === true || u.role !== 'SYSTEM_ADMIN'))
        .filter(u => {
          if (!currentFilters.caseType) return true;
          const isSetup =
            u.caseType === 'CLAN_SETUP' ||
            String(u.claimCategory || '').startsWith('CLAN_SETUP') ||
            u.role === 'CLAN_ADMIN';
          if (currentFilters.caseType === 'CLAN_SETUP') return isSetup;
          if (currentFilters.caseType === 'MEMBER_JOIN') return !isSetup;
          return true;
        });

      setUsersList(normalizedUsers);
      setPagination(serverPagination);
    } catch (err) {
      console.error('❌ [Fetch Users Error]:', err);

      const code = err?.response?.data?.code || err?.code;
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể tải danh sách tài khoản theo bộ lọc.';

      if (code === 'TENANT_NOT_ACTIVATED') {
        setBannerState({
          type: 'warning',
          mode: 'inline',
          title: 'Dòng họ chưa kích hoạt chính thức',
          message:
            msg ||
            'Dòng họ đang tạm ngưng hoặc chưa kích hoạt. Vui lòng hoàn thiện thông tin dòng họ trước khi duyệt thành viên.',
          correlationId: 'Không có',
        });
        setUsersList([]);
        return;
      }

      setBannerState({
        type: 'error',
        mode: 'inline',
        title: 'Không thể tải danh sách hồ sơ',
        message: msg,
        correlationId: 'Không có',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReviewableUsers(filters);
  }, [filters.page, fetchReviewableUsers]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters(prev => ({ ...prev, page: 1 }));
    fetchReviewableUsers({ ...filters, page: 1 });
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.total_pages) {
      setFilters(prev => ({ ...prev, page: newPage }));
    }
  };

  const handleApprovalSubmit = async (formData) => {
    setSubmitting(true);
    setBannerState(null);
    setServerDedupAlert(null);
    try {
      const userId = selectedUser.id;
      const caseId = selectedUser.caseId || null;
      const isMultiHome = selectedUser.isMultiHomeCase === true && Boolean(caseId);
      const sectionNotes =
        formData.sectionNotes && typeof formData.sectionNotes === 'object'
          ? formData.sectionNotes
          : {};
      const sectionLines = Object.entries(sectionNotes)
        .filter(([, val]) => String(val || '').trim() !== '')
        .map(([label, val]) => `[${label}]: ${String(val).trim()}`);
      const rawOverallNote = (formData.adminNote || '').trim();
      const adminNote = [rawOverallNote, ...sectionLines]
        .filter(Boolean)
        .join(' | ');

      if (!adminNote) {
        setBannerState({
          type: 'warning',
          mode: 'inline',
          title: 'Thiếu bút phê quản trị',
          message: 'Vui lòng nhập bút phê tổng thể hoặc bút phê tại chỉ mục cần sửa.',
          correlationId: 'Không có',
        });
        return;
      }

      if (isMultiHome) {
        if (formData.newStatus === 'RETURN_FOR_REVISION') {
          await membershipApi.returnForRevision(caseId, { adminNote });
          enqueueMfoAlarm('Đã yêu cầu bổ sung hồ sơ Multi-Home (trả về sửa).', {
            kind: 'success',
            type: 'SUCCESS',
            code: 'RETURN_FOR_REVISION_SUCCESS',
          });
        } else {
          await membershipApi.approveCase(caseId, {
            newStatus: formData.newStatus,
            adminNote,
            isFinalRejection: formData.isFinalRejection === true,
            targetMemberId: formData.targetMemberId || undefined,
            confirmDistinctPerson: formData.confirmDistinctPerson === true,
            grantUnanchored: formData.grantUnanchored,
          });
          enqueueMfoAlarm(
            formData.isFinalRejection
              ? 'Đã gắn từ chối lần cuối cho hồ sơ Multi-Home.'
              : formData.newStatus === 'DA_DUYET'
                ? 'Đã duyệt hồ sơ gia nhập dòng họ (Multi-Home) thành công!'
                : 'Đã từ chối hồ sơ Multi-Home.',
            {
              kind: 'success',
              type: 'SUCCESS',
              code: 'MULTIHOME_APPROVAL_SUCCESS',
            }
          );
        }
      } else {
        if (formData.newStatus === 'RETURN_FOR_REVISION') {
          await apiClient.post('/auth/return-for-revision', {
            userId,
            caseId: caseId || undefined,
            adminNote: rawOverallNote || adminNote,
            sectionNotes,
          });
          enqueueMfoAlarm('Đã yêu cầu bổ sung hồ sơ (trả về sửa).', {
            kind: 'success',
            type: 'SUCCESS',
            code: 'RETURN_FOR_REVISION_SUCCESS',
          });
        } else {
          await apiClient.post('/auth/process-approval', {
            userId,
            caseId: caseId || undefined,
            newStatus: formData.newStatus,
            adminNote,
            targetMemberId: formData.targetMemberId || undefined,
            confirmDistinctPerson: formData.confirmDistinctPerson === true,
            grantUnanchored: formData.grantUnanchored,
            isFinalRejection: formData.isFinalRejection === true,
          });
          enqueueMfoAlarm(
            formData.isFinalRejection
              ? 'Đã gắn từ chối lần cuối.'
              : 'Cập nhật trạng thái tài khoản thành công!',
            {
              kind: 'success',
              type: 'SUCCESS',
              code: 'USER_APPROVAL_SUCCESS',
            }
          );
        }
      }

      setSelectedUser(null);
      fetchReviewableUsers(filters);
    } catch (err) {
      console.error('❌ [Submit Approval Error]:', err);
      const info = extractApiErrorInfo(err);

      // [UNIFIED-E2E-V2.1 Lát 1] HTTP 422 DEDUP_CONFIRMATION_REQUIRED: giữ nguyên form & hiện ô xác nhận trùng
      if (info.status === 422 && info.code === 'DEDUP_CONFIRMATION_REQUIRED') {
        setServerDedupAlert(info.details || { dedup_score: 75, candidates: [] });
        setBannerState({
          type: 'warning',
          mode: 'inline',
          title: 'Cần xác nhận nhân vật trùng lặp trên Sổ Họ',
          message: info.message,
          correlationId: info.correlationId,
        });
        return;
      }

      if (info.status === 400 && info.code === 'REFERRER_DECEASED') {
        setSelectedUser(null);
        setBannerState({
          type: 'warning',
          mode: 'modal',
          title: 'Hồ sơ lùi về NEEDS_REVISION',
          message: `Hồ sơ lùi về NEEDS_REVISION. ${info.message}`,
          correlationId: info.correlationId,
        });
        fetchReviewableUsers(filters);
        return;
      }

      const userFriendlyMsg =
        info.status >= 500
          ? 'Hệ thống đang gặp sự cố khi lưu quyết định. Vui lòng thử lại sau hoặc báo bộ phận kỹ thuật.'
          : info.message || 'Thao tác xử lý hồ sơ thất bại. Vui lòng thử lại.';
      enqueueMfoAlarm(
        userFriendlyMsg,
        {
          kind: info.status === 409 ? 'warning' : 'error',
          type: info.status === 409 ? 'WARNING' : 'ERROR',
          code: info.code || 'APPROVAL_SUBMIT_ERROR',
          correlationId: info.correlationId,
        }
      );
      if (info.status === 409) {
        setBannerState({
          type: 'warning',
          mode: 'inline',
          title: 'Hồ sơ đang được xử lý đồng thời',
          message: info.message,
          correlationId: info.correlationId,
          actionButton: (
            <button
              type="button"
              onClick={() => handleApprovalSubmit(formData)}
              className="min-h-[48px] rounded-xl bg-amber-600 px-4 py-2 text-base font-bold text-white"
            >
              Thử lại ngay
            </button>
          ),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isOpProcess =
    String(searchParams.get('process') || '').toUpperCase() === 'OP';
  if (isOpProcess) {
    return <OpApprovalPanel />;
  }

  if (selectedUser) {
    const activeClanName =
      selectedUser?.tenantData?.clan_name ||
      selectedUser?.tenant?.name ||
      sessionTenant?.name ||
      '';
    const targetTenantId =
      selectedUser?.tenantData?.id ||
      selectedUser?.tenant?.id ||
      '';
    const isSelectedClanSetup =
      selectedUser?.caseType === 'CLAN_SETUP' ||
      String(selectedUser?.claimCategory || '').startsWith('CLAN_SETUP');

    return (
      <div className="bg-slate-50">
        <BlockingLoadingOverlay
          isOpen={submitting}
          message="Đang lưu quyết định phê duyệt vào Sổ Cái..."
        />
        <AdminClanLookupDrawer
          isOpen={isClanLookupOpen}
          onClose={() => setIsClanLookupOpen(false)}
          initialQuery={clanLookupInitialQuery}
          clanName={activeClanName}
          mode={clanLookupMode}
          targetTenantId={targetTenantId}
        />
        <div className="mx-auto w-full max-w-3xl">
          <TenantHeader
            tenant={sessionTenant}
            subtitle={
              isSelectedClanSetup
                ? 'SYSTEM_ADMIN · Duyệt lập dòng họ'
                : 'Phê duyệt người dùng · RP'
            }
          />
          <div className="px-4 py-5">
            <div className="mb-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setBannerState(null);
                  setServerDedupAlert(null);
                  setIsClanLookupOpen(false);
                  setSelectedUser(null);
                }}
                className="min-h-[48px] h-12 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-800 whitespace-nowrap hover:bg-slate-50 transition"
              >
                <ChevronLeft size={18} />
                <span>Danh sách</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isSelectedClanSetup) {
                    setClanLookupMode('CLAN_DIRECTORY');
                    setClanLookupInitialQuery(activeClanName);
                  } else {
                    setClanLookupMode('MEMBERS');
                    setClanLookupInitialQuery('');
                  }
                  setIsClanLookupOpen(true);
                }}
                className="min-h-[48px] h-12 inline-flex items-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 text-base font-bold text-blue-800 whitespace-nowrap hover:bg-blue-100 transition"
              >
                <Search size={18} />
                <span>
                  {isSelectedClanSetup
                    ? 'Kiểm tra trùng dòng họ'
                    : 'Tra cứu sổ họ'}
                </span>
              </button>
            </div>

            {bannerState && (
              <PersistentMessageBanner
                type={bannerState.type}
                mode={bannerState.mode}
                title={bannerState.title}
                message={bannerState.message}
                correlationId={bannerState.correlationId}
                actionButton={bannerState.actionButton}
                onClose={() => setBannerState(null)}
              />
            )}

            {!isSelectedClanSetup && (
              <div className="mb-4">
                <DedupCheckCard
                  dedupCheck={selectedUser.dedupCheck}
                  dedupStatus={selectedUser.dedupStatus || 'COMPLETED'}
                  mergedCanonicalMemberId={selectedUser.mergedCanonicalMemberId || ''}
                  mergeLogId={selectedUser.mergeLogId || ''}
                  unmergeExpiresAt={selectedUser.unmergeExpiresAt || null}
                  tenantId={selectedUser.tenantId || selectedUser.tenant?.id || ''}
                  applicant={selectedUser}
                  onConfirmMergeMember={(member) => {
                    const reqId = selectedUser.caseId || selectedUser.id || '';
                    const srcId = selectedUser.draftMemberId || selectedUser.sourceMemberId || '';
                    const tgtId = member?.id || member?.memberId || selectedUser.mergedCanonicalMemberId || '';
                    navigate(
                      `/admin/entity-resolution?fromJoinRequest=${encodeURIComponent(reqId)}&sourceId=${encodeURIComponent(srcId)}&targetId=${encodeURIComponent(tgtId)}`
                    );
                  }}
                  onOpenDpfDedup={() => {
                    const reqId = selectedUser.caseId || selectedUser.id || '';
                    const srcId = selectedUser.draftMemberId || selectedUser.sourceMemberId || '';
                    const tgtId = selectedUser.mergedCanonicalMemberId || '';
                    navigate(
                      `/admin/entity-resolution?fromJoinRequest=${encodeURIComponent(reqId)}&sourceId=${encodeURIComponent(srcId)}&targetId=${encodeURIComponent(tgtId)}`
                    );
                  }}
                  onUnmergeSuccess={() => fetchReviewableUsers(filters)}
                />
              </div>
            )}

            {Array.isArray(selectedUser.caseMetadata?.revision_history) &&
              selectedUser.caseMetadata.revision_history.length > 0 && (
                <div className="mb-4 rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-extrabold text-slate-900">
                      Lịch sử Bút phê &amp; Giải trình ({selectedUser.caseMetadata.revision_history.length} vòng)
                    </h3>
                    {selectedUser.caseMetadata?.revision_deadline_at && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        Hạn: {new Date(selectedUser.caseMetadata.revision_deadline_at).toLocaleString('vi-VN')}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {selectedUser.caseMetadata.revision_history
                      .slice(-5)
                      .reverse()
                      .map((entry, idx) => (
                        <details
                          key={entry.round || idx}
                          open={idx === 0}
                          className="group rounded-xl border border-slate-200 bg-slate-50 text-[13px] overflow-hidden"
                        >
                          <summary className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 font-extrabold text-slate-800 cursor-pointer select-none hover:bg-slate-100 list-none">
                            <span className="inline-flex items-center gap-2">
                              <span>Vòng {entry.round || idx + 1}</span>
                              {idx === 0 ? (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                                  Mới nhất
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-sky-700 underline">
                                  Bấm để xem lại
                                </span>
                              )}
                            </span>
                            {entry.admin_reviewed_at && (
                              <span className="text-[11px] font-semibold text-slate-500">
                                Admin: {new Date(entry.admin_reviewed_at).toLocaleString('vi-VN')}
                              </span>
                            )}
                          </summary>
                          <div className="border-t border-slate-200 p-3 space-y-1.5">
                          {entry.admin_overall_note && (
                            <p className="text-slate-800">
                              <strong>Bút phê chung:</strong> {entry.admin_overall_note}
                            </p>
                          )}
                          {entry.admin_section_notes &&
                            Object.keys(entry.admin_section_notes).length > 0 && (
                              <div className="pl-2 border-l-2 border-amber-400 space-y-0.5">
                                {Object.entries(entry.admin_section_notes).map(([k, v]) => (
                                  <p key={k} className="text-rose-800">
                                    <strong>{k}:</strong> <span className="text-slate-900">{v}</span>
                                  </p>
                                ))}
                              </div>
                            )}
                          {(entry.guest_overall_reply ||
                            (entry.guest_section_replies &&
                              Object.keys(entry.guest_section_replies).length > 0)) && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-200 space-y-0.5">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-bold text-emerald-800">Giải trình từ Guest:</span>
                                {entry.guest_submitted_at && (
                                  <span className="text-[11px] text-slate-500">
                                    {new Date(entry.guest_submitted_at).toLocaleString('vi-VN')}
                                  </span>
                                )}
                              </div>
                              {entry.guest_overall_reply && (
                                <p className="text-slate-800">{entry.guest_overall_reply}</p>
                              )}
                              {entry.guest_section_replies &&
                                Object.entries(entry.guest_section_replies).map(([k, v]) => (
                                  <p key={k} className="text-emerald-900">
                                    <strong>{String(k || '').includes('__') ? String(k).split('__').slice(1).join('__') : ({ MUC_1: 'Mục I', MUC_2: 'Mục II', MUC_3: 'Mục III', MUC_4: 'Mục IV' }[k] || k)}:</strong> {v}
                                  </p>
                                ))}
                            </div>
                          )}
                          </div>
                        </details>
                      ))}
                  </div>
                </div>
              )}

            <UserApprovalForm
              userData={selectedUser}
              loading={submitting}
              serverDedupAlert={serverDedupAlert}
              onOpenClanLookup={(queryText = '', opts = {}) => {
                setClanLookupMode(
                  opts.mode ||
                    (isSelectedClanSetup ? 'CLAN_DIRECTORY' : 'MEMBERS')
                );
                setClanLookupInitialQuery(queryText);
                setIsClanLookupOpen(true);
              }}
              onCancel={() => {
                setIsClanLookupOpen(false);
                setServerDedupAlert(null);
                setSelectedUser(null);
              }}
              onSubmit={handleApprovalSubmit}
            />

            <div className="mt-8">
              <AppFooterNav {...footerNav} onLogout={handleLogout} homeTo="/admin" homeLabel="Trung tâm quản trị" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 text-slate-900 font-sans">
      <div className="mx-auto w-full max-w-4xl">
        <TenantHeader
          tenant={sessionTenant}
          subtitle="Phê duyệt người dùng · RP"
        />

        <div className="px-4 py-6">
        {bannerState && (
          <PersistentMessageBanner
            type={bannerState.type}
            mode={bannerState.mode}
            title={bannerState.title}
            message={bannerState.message}
            correlationId={bannerState.correlationId}
            actionButton={bannerState.actionButton}
            onClose={() => setBannerState(null)}
          />
        )}

        <div className="mb-8 text-center">
          <div className="mb-2 flex justify-end">
            <AudioHelpButton text={ADMIN_APPROVAL_RP_HELP} />
          </div>
          <h1 className="text-3xl font-black tracking-tight">Phê duyệt người dùng</h1>
          <p className="mt-2 text-sm font-medium text-slate-600">Tìm kiếm, điều phối vòng đời tài khoản</p>
        </div>

        <form onSubmit={handleSearchSubmit} className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm tên, email, số điện thoại..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm font-medium outline-none transition focus:border-indigo-50 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                value={filters.searchKeyword}
                onChange={(e) => setFilters(prev => ({ ...prev, searchKeyword: e.target.value }))}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center justify-center rounded-2xl border p-3.5 transition ${showFilters ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600'}`}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>

          {showFilters && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-4 animate-fadeIn">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Mối quan tâm Trạng thái</label>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold"
                  value={filters.status}
                  onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
                >
                  <option value="">-- Tất cả trạng thái vòng đời --</option>
                  <option value="CHO_DUYET">Hồ sơ chờ duyệt &amp; chờ bổ sung</option>
                  <option value="NEEDS_REVISION">Đã trả yêu cầu bổ sung (Chờ sửa)</option>
                  <option value="DA_DUYET">Tài khoản đang hoạt động bình thường</option>
                  <option value="TU_CHOI">Hồ sơ đăng ký bị từ chối</option>
                  <option value="BI_KHOA">Tài khoản bị khóa (Bảo mật/Kỷ luật)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Loại hồ sơ đăng ký</label>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold"
                  value={filters.caseType}
                  onChange={(e) => setFilters(prev => ({ ...prev, caseType: e.target.value }))}
                >
                  <option value="">-- Tất cả loại hồ sơ --</option>
                  <option value="CLAN_SETUP">Lập dòng họ mới (CLAN_SETUP)</option>
                  <option value="MEMBER_JOIN">Gia nhập dòng họ (MEMBER_JOIN)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Vai trò nghiệp vụ</label>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold"
                  value={filters.role}
                  onChange={(e) => setFilters(prev => ({ ...prev, role: e.target.value }))}
                >
                  <option value="">-- Tất cả vai trò --</option>
                  <option value="USER">Thành viên liên kết họ (USER)</option>
                  <option value="CLAN_ADMIN">Quản trị viên dòng họ (CLAN_ADMIN)</option>
                </select>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="w-full sm:w-auto rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-black text-white shadow-sm hover:bg-slate-800 transition"
                >
                  Áp dụng bộ lọc
                </button>
              </div>
            </div>
          )}
        </form>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 rounded-2xl border border-dashed border-slate-200 bg-white">
            <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin" />
            <p className="mt-3 text-sm font-black text-slate-600">Đang quét sổ cái cơ sở dữ liệu...</p>
          </div>
        ) : usersList.length === 0 ? (
          <div className="text-center py-12 rounded-2xl border border-dashed border-slate-200 bg-white p-6">
            <ShieldAlert className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-sm font-black text-slate-900">Không tìm thấy tài khoản nào</h3>
            <p className="mt-1 text-xs text-slate-500">Mối quan tâm hiện tại của bạn không khớp với dữ liệu biến động nào trong dòng họ.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {usersList.map((item) => {
              const catMeta = getCaseCategoryMeta(item);
              return (
              <div
                key={item.caseId || item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-black tracking-tight text-slate-900">
                      {item.temp_full_name}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${getStatusBadgeClass(item)}`}
                    >
                      {getStatusLabel(item)}
                    </span>
                    {item.dedupCheck?.requiresConfirmation && item.status === 'CHO_DUYET' && (
                      <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-800">
                        Nghi trùng ({item.dedupCheck.maxScore}đ)
                      </span>
                    )}
                  </div>

                  <div className="text-xs font-medium text-slate-500 space-y-0.5">
                    <p>Liên hệ: <span className="font-bold text-slate-700">{item.phone || item.email}</span></p>
                    <p>Dòng họ: <span className="font-bold text-indigo-900">{item.tenantData?.clan_name || 'Chưa phân bổ tộc hệ'}</span></p>

                    {item.caseStatus === 'NEEDS_REVISION' && item.reviewNote && (
                      <p className="mt-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1.5 text-xs font-semibold text-sky-900">
                        Bút phê trả sửa: {item.reviewNote}
                      </p>
                    )}

                    {item.memberData && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-50/70 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700">
                        🔗 Đã liên kết cây: {item.memberData.branch_name} (Đời {item.memberData.generation})
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end border-t border-slate-50 pt-3 sm:border-none sm:pt-0">
                  <button
                    onClick={() => {
                      setServerDedupAlert(null);
                      setSelectedUser(item);
                    }}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black border shadow-sm transition ${
                      item.status === 'CHO_DUYET'
                        ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                        : item.status === 'BI_KHOA'
                        ? 'bg-white border-slate-200 text-emerald-700 hover:bg-slate-50'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.status === 'CHO_DUYET' && <UserCheck size={14} />}
                    {item.status === 'BI_KHOA' && <UserCheck size={14} />}
                    {item.status === 'DA_DUYET' && <UserX size={14} />}

                    {item.status === 'CHO_DUYET' ? 'Xét duyệt hồ sơ' : item.status === 'BI_KHOA' ? 'Mở khóa tài khoản' : 'Điều chỉnh quyền'}
                  </button>
                </div>
              </div>
              );
            })}

            {pagination.total_pages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-4 px-2">
                <span className="text-xs font-bold text-slate-500">
                  Trang {pagination.current_page} / {pagination.total_pages} ({pagination.total_records} hồ sơ)
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.current_page === 1 || loading}
                    onClick={() => handlePageChange(pagination.current_page - 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={pagination.current_page === pagination.total_pages || loading}
                    onClick={() => handlePageChange(pagination.current_page + 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

          <div className="mt-6">
            <DelegatedGrantQuickBox />
          </div>

          <div className="mt-6">
            <AppFooterNav {...footerNav} onLogout={handleLogout} homeTo="/admin" homeLabel="Trung tâm quản trị" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminUserApprovalPage;
