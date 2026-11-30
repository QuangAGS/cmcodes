/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/SmallTreesList.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.2-PHASE15-UAT-BUG1-FIX
 * DESCRIPTION : Danh sách các Nhánh Cây nhỏ (/op/mfo/small-trees) chuẩn Mobile-First:
 *               - Chuẩn hóa extractItems(raw) xử lý an toàn mọi cấu trúc bọc payload API
 *                 và lọc bỏ các bản ghi/node đã bị xóa mềm (deleted_at != null).
 *               - Hiển thị nhãn chuẩn cho cả trạng thái rút yêu cầu USER_WITHDRAWN.
 * CHANGELOGS  :
 * - 2026-11-26T08:00:00+07:00 | v1.0.0-FE02 | Tạo mới SmallTreesList.jsx.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Thay thế normalizeList bằng extractItems(raw),
 *   nâng cấp UI sang CollapsibleCard, bộ lọc 5 tab và nút điều hướng sửa nháp.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED | Truyền cancelReason vào getStatusLabel()
 *   và đếm chính xác số thành viên đang hoạt động (loại bỏ node soft-delete).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  GitBranch,
  XCircle,
} from 'lucide-react';
import CollapsibleCard from '../components/shared/CollapsibleCard';
import { formatDisplayValue } from '../utils/formatDisplayValue';
import {
  getStatusLabel,
  SMALL_TREE_FILTER_TABS,
  SMALL_TREE_STATUS,
} from './constants';
import { useSmallTreesList, usePendingSmallTrees } from './hooks/useSmallTrees';

export function extractItems(raw) {
  if (!raw) return [];
  let list = [];

  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'object') {
    const candidates = [
      raw.items,
      raw.smallTrees,
      raw.content,
      raw.rows,
      raw.results,
      raw.data,
      raw.data?.items,
      raw.data?.smallTrees,
      raw.data?.content,
      raw.data?.rows,
    ];
    const found = candidates.find((candidate) => Array.isArray(candidate));
    list = found || [];
  }

  return list.filter((item) => item && !item.deleted_at && !item.deletedAt);
}

function StatusBadge({ status, cancelReason }) {
  const normalized = status || SMALL_TREE_STATUS.CHO_GHEP;
  const label = getStatusLabel(normalized, cancelReason);

  const configMap = {
    [SMALL_TREE_STATUS.NHAP]: {
      cls: 'bg-slate-100 text-slate-800 border-slate-300',
      Icon: FileText,
    },
    [SMALL_TREE_STATUS.CHO_GHEP]: {
      cls: 'bg-amber-50 text-amber-900 border-amber-300',
      Icon: Clock,
    },
    [SMALL_TREE_STATUS.DA_GHEP]: {
      cls: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      Icon: CheckCircle2,
    },
    [SMALL_TREE_STATUS.HUY]: {
      cls: 'bg-red-50 text-red-900 border-red-300',
      Icon: XCircle,
    },
  };

  const { cls, Icon } = configMap[normalized] || configMap[SMALL_TREE_STATUS.CHO_GHEP];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${cls}`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

function Gate1Badge({ tree }) {
  const isVerified = Boolean(
    tree?.gate1_verified_at || tree?.gate1VerifiedAt || tree?.gate1_verified_by
  );

  if (isVerified) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-900">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
        <span>Đã qua Cửa 1 (Trưởng chi xác nhận)</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900">
      <Clock className="h-4 w-4 shrink-0 text-amber-700" />
      <span>Chờ Trưởng chi xác nhận Cửa 1</span>
    </span>
  );
}

export function SmallTreesList({ tenantId, currentUserId, selectedId, onSelect }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('ALL');

  const listParams = { tenant_id: tenantId };
  const { data: allData, isLoading: loadingAll } = useSmallTreesList(listParams);
  const { data: pendingData, isLoading: loadingPending } = usePendingSmallTrees(listParams);

  const allItems = useMemo(() => {
    const base = extractItems(allData);
    const pending = extractItems(pendingData);
    const map = new Map();
    base.forEach((item) => {
      if (item?.id) map.set(String(item.id), item);
    });
    pending.forEach((item) => {
      if (item?.id && !map.has(String(item.id))) {
        map.set(String(item.id), item);
      }
    });
    return Array.from(map.values());
  }, [allData, pendingData]);

  const counts = useMemo(() => {
    const map = {
      ALL: allItems.length,
      [SMALL_TREE_STATUS.NHAP]: 0,
      [SMALL_TREE_STATUS.CHO_GHEP]: 0,
      [SMALL_TREE_STATUS.DA_GHEP]: 0,
      [SMALL_TREE_STATUS.HUY]: 0,
    };
    allItems.forEach((item) => {
      const st = item.status || SMALL_TREE_STATUS.CHO_GHEP;
      if (typeof map[st] === 'number') {
        map[st] += 1;
      }
    });
    return map;
  }, [allItems]);

  const items = useMemo(() => {
    if (filter === 'ALL') return allItems;
    return allItems.filter(
      (item) => (item.status || SMALL_TREE_STATUS.CHO_GHEP) === filter
    );
  }, [allItems, filter]);

  const isLoading = filter === 'CHO_GHEP' ? loadingPending && loadingAll : loadingAll;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Lọc danh sách nhánh cây nhỏ theo trạng thái"
        className="flex items-center gap-3 overflow-x-auto pb-1"
      >
        {SMALL_TREE_FILTER_TABS.map((tab) => {
          const isActive = filter === tab.key;
          const count = counts[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilter(tab.key)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 text-[15px] font-medium transition-colors ${
                isActive
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-300 bg-white text-slate-700 active:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-base text-slate-600">
          Đang tải danh sách nhánh cây nhỏ...
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-2">
          <p className="text-lg font-semibold text-slate-900">
            Chưa có nhánh cây nhỏ nào trong mục này
          </p>
          <p className="text-base text-slate-600">
            Hãy tạo nhánh cây nhỏ mới ở biểu mẫu phía trên để bắt đầu đóng góp.
          </p>
        </div>
      )}

      {!isLoading && items.length > 0 && (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const treeId = item.id || item._id;
            const status = item.status || SMALL_TREE_STATUS.CHO_GHEP;
            const cancelReason = item.cancel_reason || item.cancelReason;
            const rawMembersList = Array.isArray(item.members)
              ? item.members
              : Array.isArray(item.nodes)
              ? item.nodes
              : [];
            const activeMembersList = rawMembersList.filter(
              (m) => m && !m.deleted_at && !m.deletedAt
            );
            const memberCount =
              activeMembersList.length > 0
                ? activeMembersList.length
                : item.memberCount ?? item.members_count ?? 0;

            const titleText = formatDisplayValue(
              item.title || item.name,
              'short',
              `Nhánh đóng góp #${idx + 1}`
            );
            const rootName = formatDisplayValue(
              item.rootMemberName ||
                item.root_member_name ||
                item.rootMember?.fullName ||
                item.rootMember?.full_name,
              'short'
            );
            const ownerName = formatDisplayValue(
              item.ownerName ||
                item.owner_name ||
                item.createdByName ||
                item.owner?.fullName,
              'short'
            );

            const ownerId =
              item.ownerUserId ||
              item.owner_user_id ||
              item.createdByUserId ||
              item.created_by_user_id ||
              item.created_by ||
              item.user_id ||
              item.userId ||
              item.owner?.id;
            const isOwner =
              Boolean(currentUserId) &&
              (!ownerId || String(ownerId) === String(currentUserId));

            const isGate1Passed = Boolean(
              item.gate1_verified_at ||
                item.gate1VerifiedAt ||
                item.gate1_verified_by
            );

            // [UAT-Bug1 Fix] Cho phép chủ sở hữu vào trang soạn thảo thành viên khi:
            // - Đang ở trạng thái NHAP, HOẶC
            // - Mới tạo gốc xong (BE trả về CHO_GHEP nhưng chưa qua Cửa 1 và chưa có thành viên con)
            const canEditMembers =
              isOwner &&
              (status === SMALL_TREE_STATUS.NHAP ||
                (status === SMALL_TREE_STATUS.CHO_GHEP &&
                  !isGate1Passed &&
                  memberCount === 0));

            const summaryLine = `Gốc nối: ${rootName} • ${
              memberCount > 0 ? `${memberCount} thành viên` : 'Chưa thêm thành viên'
            }${
              status === SMALL_TREE_STATUS.CHO_GHEP
                ? isGate1Passed
                  ? ' • Đã qua Cửa 1'
                  : ' • Chờ Cửa 1'
                : ''
            }`;

            const isSelected = Boolean(selectedId) && selectedId === treeId;

            return (
              <CollapsibleCard
                key={treeId || idx}
                title={titleText}
                summary={summaryLine}
                icon={<GitBranch className="h-5 w-5 text-slate-700" />}
                badge={<StatusBadge status={status} cancelReason={cancelReason} />}
                tone={
                  isSelected
                    ? 'info'
                    : status === SMALL_TREE_STATUS.CHO_GHEP && !isGate1Passed
                    ? 'warning'
                    : 'default'
                }
                defaultOpen={idx === 0 || isSelected}
                voiceText={`${titleText}. Trạng thái: ${getStatusLabel(
                  status,
                  cancelReason
                )}. Người gửi: ${ownerName}. Điểm nối trên cây chính: ${rootName}.`}
              >
                <div className="space-y-3">
                  <dl className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-base">
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-slate-600">Người đóng góp:</dt>
                      <dd className="font-medium text-slate-900">{ownerName}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-slate-600">Điểm nối Cây Chính:</dt>
                      <dd className="font-medium text-slate-900">{rootName}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-slate-600">Số lượng thành viên:</dt>
                      <dd className="font-medium text-slate-900">
                        {memberCount > 0
                          ? `${memberCount} người`
                          : 'Chưa có thành viên'}
                      </dd>
                    </div>
                  </dl>

                  {(status === SMALL_TREE_STATUS.CHO_GHEP ||
                    status === SMALL_TREE_STATUS.DA_GHEP) && (
                    <div>
                      <Gate1Badge tree={item} />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {canEditMembers && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/op/mfo/small-trees/${treeId}/edit`)
                        }
                        className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-[15px] font-semibold text-white active:bg-emerald-800"
                      >
                        <Edit3 className="h-5 w-5 shrink-0" />
                        <span>
                          {memberCount === 0
                            ? '+ Thêm vợ/chồng, con cháu'
                            : 'Tiếp tục soạn bản nháp'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelect?.(item)}
                      className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-800 active:bg-slate-100"
                    >
                      <span>
                        {status === SMALL_TREE_STATUS.CHO_GHEP
                          ? 'Xem chi tiết & Thẩm định'
                          : 'Xem chi tiết nhánh'}
                      </span>
                    </button>
                  </div>
                </div>
              </CollapsibleCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default SmallTreesList;
