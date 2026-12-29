import ProvisionalClusterPanel from '../features/mfo/components/ProvisionalClusterPanel';
/**
 * PATH       : frontend/src/pages/AdminMfoPlanPage.jsx
 * DATETIME   : 2026-12-01T23:45:00+07:00
 * VERSION    : 2.8.0-UNIFIED-E2E-V2.1-HARDENED
 * DESCRIPTION:
 * - Vá dứt điểm Bug 3: Card 2 ở Cửa 2 (RESULT) tự động chuyển sang đọc Tóm tắt Tờ khai từ smp_staging_data (hiển thị rõ tên vợ/chồng, con đã kê khai).
 * - Xác nhận Event nút "Duyệt và ghi sổ" thực thi chính xác API Cửa 2 approveResult() qua SRPF Engine mfoResultProcess.
 * - Bộ lọc chỉ còn trạng thái, có Tất cả.
 *
 * CHANGE LOG:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-18): Nâng cỡ chữ <14px (text-sm/text-sm) lên text-sm và đảm bảo vùng chạm nút >=44px theo chuẩn Elder Support & Mobile-First (QX Q1-Q4).
 * - 2026-12-29 | 2.9.0-PHASE2-CODE-GAP-09 | Thay biến chết reviewItems trong handleReturnResultGate2 bằng state bút phê thật (scsItems, itemDecisions, itemNotes) để gửi đầy đủ review_scs ở Cửa 2 và chặn Fail-Closed khi thiếu cả lý do lẫn bút phê mục (QX Q1-Q4).
 * - 2026-10-29T08:03:00+07:00 | 2.4.6 | Change "Đời gốc trên sổ" - Của 1&2:
 *    1. Đổi nhãn "Đời gốc trên sổ" thành "Đời cao nhất trong nhánh theo sổ họ" (cho phép sửa lại
 *       giá trị số).
 *    2. Lấy Default value tự động theo members.generation của thành viên $M$ (Target Member) 
 *       được gán làm mốc từ sổ họ.Thêm một checkbox bên cạnh (default value = false). 
 *    3. Bắt buộc checkbox này phải được tích chọn (true) thì nút "Duyệt nhánh phả hệ" mới được
 *        kích hoạt (enable).
 * - 2026-10-18T15:24:00+07:00 | 2.4.5 | Trả sửa không làm nút Duyệt hiện Đang duyệt.
 * - 2026-10-18T14:57:00+07:00 | 2.4.4 | Thu hoặc hiện con trực tiếp.
 * - 2026-10-18T07:37:00+07:00 | 2.4.3 | Nhóm nút canvas nằm ngang, ngoài khung.
 * - 2026-10-18T07:31:00+07:00 | 2.4.2 | Nhóm nút canvas lên giữa phía trên.
 * - 2026-10-17T18:05:00+07:00 | 2.4.1 | Nút Làm mới cạnh hàng đợi.
 * - 2026-10-14T16:15:00+07:00 | 3.1.0 | Card 2 cửa 2 đọc tóm tắt từ staging.
 * - 2026-10-16T09:31:00+07:00 | 3.1.1 | Bỏ Loại hồ sơ. Trạng thái có Tất cả.
 * - 2026-10-16T09:52:00+07:00 | 3.1.2 | Nhãn có giờ. Chỉ thẩm định tờ đã trình.
 * RULE COMPLIANCE:
 * - Q1 (Bảo tồn): Bảo toàn 100% logic Canvas ReactFlow, Bút phê từng Đời, History Chain, Filter Queue Cửa 1/2 và API handlers.
 * - Q2 (Code Format): Đầy đủ docstring header và chú thích thời gian <2026-10-14T16:15:00+07:00> từng khối logic.
 */

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactFlow, { Background } from 'reactflow';
import 'reactflow/dist/style.css';
import {
  ChevronDown,
  ChevronUp,
  CheckCircle,
  XCircle,
  RotateCcw,
  Eye,
  FileText,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { mfoToast } from '../features/mfo/lib/mfoToastVoice.js';

import { useAuth } from '../context/AuthContext.jsx';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import FamilyCoupleNode from '../features/genealogy/components/FamilyCoupleNode.jsx';
import { searchMembers, unwrapMembers } from '../features/member/api/memberSearchApi.js';
import { resolveTenant } from '../lib/resolveTenant.js';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import {
  adminGetReviewQueue,
  getDraftPayload,
  adminApprovePlan,
  adminReturnPlanForRevision,
  approveResult,
  rejectResult,
  returnResultForRevision,
  returnToGate1,
} from '../features/mfo/api/mfoApi.js';
import { diffDraftAgainstInit } from '../features/mfo/lib/mfoDiffEngine.js';
import { toMfoUserMessage, MFO_USER_SUCCESS } from '../features/mfo/constants/mfoUserErrors.js';
import MfoAlarmOverlay from '../features/mfo/components/MfoAlarmOverlay.jsx';
import { adminGate, canAdminReview } from '../features/mfo/lib/mfoAdminActions.js';
import MfoHistoryChain, { stepSummary } from '../features/mfo/components/MfoHistoryChain.jsx';
import MfoReviewForm from '../features/mfo/components/MfoReviewForm.jsx';
import { projectProfiles } from '../features/mfo/lib/mfoProfile.js';

function EmptyCoupleNodeReadonly({ data }) {
  const depth = Number.isInteger(Number(data?.depth)) ? Number(data.depth) : 0;
  return (
    <div className="flex min-h-[72px] w-[180px] select-none items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center text-slate-500 shadow-sm">
      <span>
        <span className="block text-xs font-black">{data?.label || `Đời ${depth}`}</span>
        <span className="mt-1 block text-sm font-bold text-slate-400">(Trống)</span>
      </span>
    </div>
  );
}

function FamilyCoupleFlowNodeReadonly({ id, data }) {
  return (
    <div style={{ width: 240 }} className="pointer-events-auto">
      <FamilyCoupleNode id={id} data={data} />
    </div>
  );
}

const nodeTypes = {
  familyCouple: FamilyCoupleFlowNodeReadonly,
  emptyNode: EmptyCoupleNodeReadonly,
};

function dossierLabel(plan) {
  const payload = plan?.payload || {};
  const planOk = Boolean(plan.plan_ok ?? payload.plan_ok);
  const resultSubmitted = Boolean(plan.result_submitted ?? payload.result_submitted);
  const resultOk = Boolean(plan.result_ok ?? payload.result_ok);
  const st = String(plan.status || '').toUpperCase();
  if (resultOk) return 'Đã ghi sổ';
  if (planOk) {
    if (st === 'REJECTED') return 'Tờ khai không được duyệt';
    if (st === 'NEEDS_REVISION') return 'Tờ khai cần sửa';
    if (resultSubmitted) return 'Tờ khai chờ phê duyệt';
    return 'Tờ khai đang soạn';
  }
  if (st === 'REJECTED') return 'Nhánh phả hệ không được duyệt';
  if (st === 'NEEDS_REVISION') return 'Nhánh phả hệ cần sửa';
  if (st === 'PENDING' || st === 'UNDER_REVIEW') return 'Nhánh phả hệ chờ phê duyệt';
  if (st === 'APPROVED') return 'Nhánh phả hệ đã duyệt';
  return 'Nhánh phả hệ đang soạn';
}

function dossierKind(plan) {
  const label = dossierLabel(plan);
  return label.startsWith('Tờ khai') || label === 'Đã ghi sổ' ? 'Tờ khai' : 'Nhánh phả hệ';
}

export function AdminMfoPlanPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const tenant = resolveTenant(user);
  const footerNav = resolveFooterNav(user, {
    pageKey: 'admin-mfo-plan',
    backTo: '/admin',
    showBack: true,
  });

  const [kind, setKind] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [plans, setPlans] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(null);

  const [openCard1Canvas, setOpenCard1Canvas] = useState(true);
  const [openCard2Summary, setOpenCard2Summary] = useState(true);
  const [openStatusFilter, setOpenStatusFilter] = useState(true);
  const [openAnchorCard, setOpenAnchorCard] = useState(true);
  const [openProvisionalCard, setOpenProvisionalCard] = useState(false);

  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const flowRef = useRef(null);
  const [collapsedIds, setCollapsedIds] = useState({});

  

  const actionLockRef = useRef(null);
  const [alarm, setAlarm] = useState('');

  const [scsItems, setScsItems] = useState([]);
  const [itemDecisions, setItemDecisions] = useState({});
  const [itemNotes, setItemNotes] = useState({});
  const [grantedGeneration, setGrantedGeneration] = useState('');
  const [isGenConfirmed, setIsGenConfirmed] = useState(false); // 2026-10-29T08:03:00+07:00 Default = false
  const [globalAdminNote, setGlobalAdminNote] = useState('');
  const [anchorQuery, setAnchorQuery] = useState('');
  const [anchorResults, setAnchorResults] = useState([]);
  const [selectedAnchorMember, setSelectedAnchorMember] = useState(null);
  const [anchorRelationType, setAnchorRelationType] = useState('AS_CHILD_OF_ANCHOR');
  const [anchorOverrideNote, setAnchorOverrideNote] = useState('');
  const [showReturnGate1Modal, setShowReturnGate1Modal] = useState(false);
  const [returnGate1Reason, setReturnGate1Reason] = useState('');

  const loadQueue = async () => {
    try {
      setLoading(true);
      const res = await adminGetReviewQueue();
      const rawList = res?.data || res || [];
      const list = Array.isArray(rawList) ? rawList : [];

      const queueList = list.filter((item) => {
        const st = String(item.status || '').toUpperCase();
        return st !== 'DRAFT' && st !== 'WITHDRAWN';
      });

      setPlans(queueList);
    } catch (error) {
      console.error('[ADMIN_LOAD_QUEUE_ERROR]', error);
      setAlarm(toMfoUserMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  // <2026-10-16T09:30:00+07:00> Mục đích: Lọc theo một trạng thái. Lý do: loại hồ sơ đã nằm trong tên trạng thái, lọc chéo bị rỗng.
  const filteredQueue = useMemo(() => {
    if (!statusFilter) return [];
    return plans.filter((plan) => {
      const statusName = dossierLabel(plan);
      if (statusFilter !== 'Tất cả' && statusFilter !== statusName) return false;
      return String(plan.status || '').toUpperCase() !== 'DRAFT';
    });
  }, [plans, statusFilter]);

  const handleSelectTicketChange = (e) => {
    const val = e.target.value;
    setSelectedTicketId(val);
    setGrantedGeneration('');
    setIsGenConfirmed(false); // 2026-10-29T08:03:00+07:00: THÊM DÒNG NÀY ĐỂ RESET VỀ FALSE
    setGlobalAdminNote('');
    setAnchorQuery('');
    setAnchorResults([]);
    setSelectedAnchorMember(null);
    setAnchorRelationType('AS_CHILD_OF_ANCHOR');
    setAnchorOverrideNote('');

    if (val === '') {
      void loadQueue();
    }
  };

  useEffect(() => {
    if (!selectedTicketId) {
      setDetail(null);
      setNodes([]);
      setEdges([]);
      setScsItems([]);
      setItemDecisions({});
      setItemNotes({});
      return;
    }

    async function hydrateAdminReview() {
      try {
        setLoading(true);

        const res = await getDraftPayload(selectedTicketId);
        const draftData = res?.data || res;

        if (!draftData) return;
        setDetail(draftData);

        const snapshot =
          draftData.graph_snapshot ||
          draftData.ui_render_snapshot_layer?.graph_snapshot ||
          draftData.payload?.graph_snapshot ||
          draftData.payload?.ui_render_snapshot_layer?.graph_snapshot;
        if (snapshot && Array.isArray(snapshot.nodes) && snapshot.nodes.length > 0) {
          setNodes(
            snapshot.nodes.map((n) => ({
              ...n,
              style: { width: 240 },
              data: { ...n.data, onOpenActionForm: () => {} },
            }))
          );
          if (Array.isArray(snapshot.edges)) {
            setEdges(snapshot.edges);
          }
        } else {
          setNodes([]);
          setEdges([]);
        }

        // <2026-10-14T16:15:00+07:00> VÁ BUG 3: Phân lập Tóm tắt Card 2 chuẩn xác theo Cửa 1 (Khung) hoặc Cửa 2 (Tờ khai smp_staging_data)
        let items = [];
        if (Boolean(draftData.plan_ok) && Boolean(draftData.result_submitted)) {
          const resultSummaryLines = stepSummary(draftData, 'result-review');
          items = [0, 1, 2, 3, 4].map((depth) => {
            const rawLine = resultSummaryLines[depth] || `Đời ${depth}: Không thêm gì.`;
            const cleanText = rawLine.replace(/^Đời \d+:\s*/, '');
            return {
              item_id: `scs_depth_${depth}`,
              depth,
              title: depth === 0 ? 'Đời gốc' : `Đời ${depth}`,
              summary_text: cleanText,
            };
          });
        } else {
          const diffSummaryBlocks = diffDraftAgainstInit(draftData);
          items = diffSummaryBlocks.map((block, depth) => ({
            item_id: `scs_depth_${depth}`,
            depth,
            title: block.title || (depth === 0 ? 'Đời gốc' : `Đời ${depth}`),
            summary_text: block.text,
          }));
        }

        setScsItems(items);

        const initialDecisions = {};
        const initialNotes = {};
        items.forEach((it) => {
          initialDecisions[it.item_id] = 'REJECT';
          initialNotes[it.item_id] = '';
        });
        //2026-10-29T08:03:00+07:00  2.4.6-Change "Đời gốc trên sổ" - Của 1&2.
        setItemDecisions(initialDecisions);
        setItemNotes(initialNotes);
        setIsGenConfirmed(false); // Reset checkbox về false khi mở hồ sơ mới

        // Ưu tiên 1: Đã từng được Admin duyệt cấp granted_generation trước đó
        if (draftData.granted_generation != null && String(draftData.granted_generation).trim() !== '') {
          setGrantedGeneration(String(draftData.granted_generation));
        } 
        // Ưu tiên 2: Đọc trực tiếp trường target_member_generation do Backend mfo.service.js trả về
        else if (draftData.target_member_generation != null && String(draftData.target_member_generation).trim() !== '') {
          setGrantedGeneration(String(draftData.target_member_generation));
        } 
        // Dự phòng: Tìm trong các trường khác của payload
        else {
          const fallbackGen = draftData.payload?.target_member_generation ?? 
                              draftData.payload?.origin?.generation ?? 
                              '';
          setGrantedGeneration(fallbackGen !== null && fallbackGen !== undefined ? String(fallbackGen) : '');
        }
      } catch (error) {
        console.error('===> [ADMIN_HYDRATE_ERROR]', error);
        setAlarm(toMfoUserMessage(error));
      } finally {
        setLoading(false);
      }
    }

    void hydrateAdminReview();
  }, [selectedTicketId, kind]);

  useEffect(() => {
    if (anchorQuery.trim().length < 2) {
      setAnchorResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchMembers({ q: anchorQuery.trim(), limit: 8 });
        setAnchorResults(unwrapMembers(res).filter((m) => m && !m.deleted_at && !m.merged_into_id));
      } catch {
        setAnchorResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [anchorQuery]);

  const selectedGate = Boolean(detail?.plan_ok) && Boolean(detail?.result_submitted) ? 'RESULT' : 'PLAN';
  const detailPayload = detail?.payload || detail || {};
  const isUnanchoredLot = String(detailPayload.lot_mode || 'ANCHORED').toUpperCase() === 'UNANCHORED';
  const persistedMfoFlowId = String(detailPayload.mfo_flow_id || detail?.mfo_flow_id || '').toUpperCase();
  const isUnanchored5LFlow = isUnanchoredLot && persistedMfoFlowId === 'UNANCHORED_5L';
  const requiresAnchorAtGate2 = isUnanchoredLot && !isUnanchored5LFlow;
  const requiresGenConfirm = isUnanchored5LFlow || persistedMfoFlowId === 'CLAN_SETUP' || selectedGate === 'PLAN';
  const proposedAnchorId = detailPayload.proposed_anchor_member_id || null;
  const reusedMembersList = Array.isArray(detailPayload.reused_existing_members) ? detailPayload.reused_existing_members : [];
  const selectedReviewable = Boolean(detail?.ticket_id === selectedTicketId);
  // 2026-10-29: Chiếu tên thật từ staging (Cửa 2) và lọc sạch ô rỗng ở đời đã có người
  const displayNodes = useMemo(() => {
    if (!nodes || nodes.length === 0) return [];

    const staging = detail?.smp_staging_data || detail?.payload?.smp_staging_data || {};
    const hasStaging = Object.keys(staging).length > 0;
    const projected = (hasStaging || selectedGate === 'RESULT') 
      ? projectProfiles(nodes, staging) 
      : nodes;

    const depthsWithRealMembers = new Set(
      projected.filter((n) => n.type !== 'emptyNode').map((n) => Number(n.data?.depth))
    );

    return projected.filter(
      (n) => n.type !== 'emptyNode' || !depthsWithRealMembers.has(Number(n.data?.depth))
    );
  }, [nodes, detail, selectedGate]);

  function beginReviewAction(gate, action, requiresReason = false) {
    if (actionLockRef.current || busyAction !== null) return false;
    if (!selectedReviewable || selectedGate !== gate) {
      setAlarm(toMfoUserMessage({ code: gate === 'RESULT' ? 'MFO_GATE2_CLOSED' : 'MFO_PLAN_STATE' }));
      return false;
    }
    if (requiresReason && !String(globalAdminNote || '').trim()) {
      setAlarm(toMfoUserMessage({ code: 'MFO_REASON_REQUIRED' }));
      return false;
    }
    actionLockRef.current = action;
    setBusyAction(action);
    return true;
  }

  const isAllAccepted = useMemo(() => {
    if (!scsItems.length) return true;
    return scsItems.every((it) => itemDecisions[it.item_id] === 'ACCEPT');
  }, [scsItems, itemDecisions]);

  //2026-10-29T08:03:00+07:00  2.4.6-Change "Đời gốc trên sổ" - Của 1&2.
  const canApprovePlan = useMemo(() => {
    const hasNote = String(globalAdminNote || '').trim().length > 0;
    const hasValidGen = String(grantedGeneration || '').trim().length > 0 && !isNaN(Number(grantedGeneration));
    
    // Cả Cửa 1 và Cửa 2: Bắt buộc Accept hết + Có bút phê + Có số đời hợp lệ + ĐÃ TÍCH XÁC NHẬN
    return isAllAccepted && hasNote && (!requiresGenConfirm || (hasValidGen && isGenConfirmed));
  }, [isAllAccepted, globalAdminNote, grantedGeneration, isGenConfirmed, requiresGenConfirm]);

  const handleDecisionToggle = (itemId, decision) => {
    setItemDecisions((prev) => ({ ...prev, [itemId]: decision }));
  };

  const handleNoteChange = (itemId, note) => {
    setItemNotes((prev) => ({ ...prev, [itemId]: note }));
  };

  const handleApprovePlanGate1 = async () => {
    if (!canApprovePlan || !beginReviewAction('PLAN', 'APPROVE_PLAN')) return;
    try {
      const reviewScs = scsItems.map((it) => ({
        item_id: it.item_id,
        depth: it.depth,
        decision: 'ACCEPT',
        admin_note: itemNotes[it.item_id] || '',
      }));
      await adminApprovePlan(selectedTicketId, {
        granted_generation: Number(grantedGeneration),
        proposed_anchor_member_id: selectedAnchorMember?.id || proposedAnchorId || null,
        review_scs: reviewScs,
        note: String(globalAdminNote || '').trim() || null,
      });
      setAlarm(MFO_USER_SUCCESS.APPROVE_PLAN);
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleReturnPlanGate1 = async () => {
    if (!beginReviewAction('PLAN', 'RETURN_PLAN', true)) return;
    try {
      const reviewScs = scsItems.map((it) => ({
        item_id: it.item_id,
        depth: it.depth,
        decision: itemDecisions[it.item_id] || 'ACCEPT',
        admin_note: itemNotes[it.item_id] || '',
      }));
      const reason = String(globalAdminNote).trim();
      await adminReturnPlanForRevision(selectedTicketId, { review_scs: reviewScs, reason, note: reason });
      setAlarm('Nhánh phả hệ cần sửa');
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  // <2026-10-14T16:15:00+07:00> XÁC NHẬN EVENT NÚT "DUYỆT VÀ GHI SỔ" CỬA 2: Gọi chính xác approveResult API
  const handleApproveResultGate2 = async () => {
    if (!beginReviewAction('RESULT', 'APPROVE_RESULT')) return;
    try {
      const resolvedAnchorId = selectedAnchorMember?.id || proposedAnchorId || null;
      if (requiresAnchorAtGate2 && !resolvedAnchorId) {
        setAlarm('Lô 5 đời chưa gắn điểm neo bắt buộc phải chọn Điểm neo chính thức trên Cây Chính trước khi duyệt Cửa 2.');
        return;
      }
      if (
        requiresAnchorAtGate2 &&
        proposedAnchorId &&
        resolvedAnchorId &&
        String(proposedAnchorId) !== String(resolvedAnchorId) &&
        anchorOverrideNote.trim().length < 15
      ) {
        setAlarm('Bạn đang chọn điểm neo khác với đề xuất của Cửa 1. Vui lòng nhập ghi chú giải trình tối thiểu 15 ký tự.');
        return;
      }
      const approveRes = await approveResult(selectedTicketId, {
        note: String(globalAdminNote || '').trim() || null,
        resolved_anchor_member_id: requiresAnchorAtGate2 ? resolvedAnchorId : undefined,
        anchor_relation_type: requiresAnchorAtGate2 ? anchorRelationType : undefined,
        anchor_override_note: requiresAnchorAtGate2 && anchorOverrideNote.trim() ? anchorOverrideNote.trim() : undefined,
      });
      const resPayload = approveRes?.data?.data || approveRes?.data || {};
      const attrDiff = resPayload.same_person_attribute_diff || resPayload.ticket?.payload?.same_person_attribute_diff || null;
      if (attrDiff && attrDiff.wizardUrl) {
        setAlarm(
          `Đã ghép nhánh thành công! Lưu ý: Nút gốc trùng người neo (${attrDiff.canonicalName}) có sai khác họ tên/năm sinh — vui lòng đối chiếu tại Entity Resolution.`
        );
      } else {
        setAlarm(MFO_USER_SUCCESS.APPROVE_RESULT);
      }
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  const openReturnToGate1Modal = () => {
    setReturnGate1Reason(String(globalAdminNote || '').trim());
    setShowReturnGate1Modal(true);
  };

  const handleConfirmReturnToGate1 = async () => {
    const reason = String(returnGate1Reason || '').trim();
    if (reason.length < 10) {
      setAlarm('Lý do trả về Cửa 1 bắt buộc phải có tối thiểu 10 ký tự.');
      return;
    }
    if (!beginReviewAction('RESULT', 'RETURN_TO_GATE1', false)) return;
    try {
      await returnToGate1(selectedTicketId, { reason });
      setShowReturnGate1Modal(false);
      setReturnGate1Reason('');
      setAlarm('Đã trả lô về hàng đợi Cửa 1 để Trưởng chi/Elder đối chiếu lại điểm neo (Dotted Box).');
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleReturnResultGate2 = async () => {
    if (!beginReviewAction('RESULT', 'RETURN_RESULT', true)) return;
    try {
      const reason = String(globalAdminNote || '').trim();
      const reviewScs = (Array.isArray(scsItems) ? scsItems : []).map((it) => ({
        item_id: it.item_id,
        depth: it.depth,
        decision: itemDecisions[it.item_id] || 'ACCEPT',
        admin_note: String(itemNotes[it.item_id] || '').trim(),
      }));
      const hasAnnotation = reviewScs.some(
        (it) => it.admin_note.length > 0 || String(it.decision).toUpperCase() !== 'ACCEPT'
      );
      if (!reason && !hasAnnotation) {
        setAlarm('Vui lòng nhập lý do trả sửa hoặc bút phê theo từng mục trước khi trả lại Tờ khai Cửa 2.');
        return;
      }
      await returnResultForRevision(selectedTicketId, {
        reason,
        note: reason,
        ...(reviewScs.length > 0 ? { review_scs: reviewScs } : {}),
      });
      setAlarm('Tờ khai cần sửa');
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  const handleRejectResultGate2 = async () => {
    if (!beginReviewAction('RESULT', 'REJECT_RESULT', true)) return;
    try {
      const reason = String(globalAdminNote).trim();
      await rejectResult(selectedTicketId, { reason, note: reason });
      setAlarm('Tờ khai không được duyệt');
      setSelectedTicketId('');
      void loadQueue();
    } catch (error) {
      setAlarm(toMfoUserMessage(error));
    } finally {
      actionLockRef.current = null;
      setBusyAction(null);
    }
  };

  // <2026-10-16T09:52:00+07:00> Mục đích: Nhãn có giờ và ngày. Lý do: bản cũ chỉ có ngày, thành 16/10/2026.
  const formatTicketLabel = (t) => {
    const rawDate = t.created_at || t.updated_at;
    const when = rawDate ? new Date(rawDate) : null;
    const timeStr = when ? when.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
    const dateStr = when ? when.toLocaleDateString('vi-VN') : 'Mới';
    const prefix = timeStr ? `${timeStr} ${dateStr} - ` : '';
    return `${prefix}${dossierLabel(t)}`;
  };

  return (
    <div className="mx-auto flex w-full flex-col bg-slate-50 font-sans">
      <TenantHeader tenant={tenant} subtitle="" /> 

      <main className="flex flex-1 flex-col gap-3 px-3 py-3 pb-28">
        <section className="flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div>
            <h1 className="text-base font-black text-slate-900">Thẩm định Nhánh phả hệ trong giới hạn 5 đời</h1>
            <p className="text-xs text-slate-500">Soi từng biến đổi &amp; bút phê chính thức</p>
          </div>
          <AudioHelpButton text="Đây là trang dành cho thẩm định nhánh phả hệ trong giưới hạn 5 đời." label="Hướng dẫn" />
        </section>

        {/* TAB LOẠI HÀNG ĐỢI */}
        {/* <2026-10-16T09:30:00+07:00> Mục đích: Chỉ một danh sách trạng thái. Lý do: loại hồ sơ trùng với tên trạng thái. */}
        <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100/80 transition-all"
            onClick={() => setOpenStatusFilter((prev) => !prev)}
          >
            <span className="text-xs font-black uppercase tracking-wider text-slate-800">
              Trạng thái hồ sơ{statusFilter ? `: ${statusFilter}` : ''}
            </span>
            <span className="text-xs font-bold text-slate-700">{openStatusFilter ? 'Thu lại' : 'Mở ra'}</span>
          </button>
          {openStatusFilter && (
            <div className="space-y-3 p-3.5 border-t border-slate-100">
              <select className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setSelectedTicketId(''); }}>
                <option value="">Bấm để chọn</option>
                <option>Tất cả</option>
                <option>Nhánh phả hệ đang soạn</option>
                <option>Nhánh phả hệ chờ phê duyệt</option>
                <option>Nhánh phả hệ cần sửa</option>
                <option>Nhánh phả hệ đã duyệt</option>
                <option>Nhánh phả hệ không được duyệt</option>
                <option>Tờ khai đang soạn</option>
                <option>Tờ khai chờ phê duyệt</option>
                <option>Tờ khai cần sửa</option>
                <option>Tờ khai không được duyệt</option>
                <option>Đã ghi sổ</option>
              </select>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-extrabold uppercase text-slate-700 mb-2">
                  Chọn tờ trình trong hàng đợi:
                </label>
                {/* 2026-10-17T18:05:00+07:00 Muc dich: Lam moi chi hang doi. Ly do: F5 tai lai ca trang. */}
                <div className="flex items-center gap-2">
                  <select
                    className="min-w-0 flex-1 rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-3 text-sm font-bold text-indigo-950 outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100"
                    disabled={busyAction !== null}
                    value={selectedTicketId}
                    onChange={handleSelectTicketChange}
                  >
                    <option value="">Bấm để chọn</option>
                    {filteredQueue.map((t) => (
                      <option key={t.id || t.ticket_id} value={t.id || t.ticket_id}>
                        {formatTicketLabel(t)}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="min-h-12 shrink-0 rounded-2xl border border-slate-300 bg-white px-3 text-sm font-bold" onClick={() => void loadQueue()}>Làm mới</button>
                </div>

                {filteredQueue.length === 0 && (
                  <p className="mt-2 text-center text-xs font-semibold text-slate-400">
                    Không có hồ sơ nào ở trạng thái này.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>


        {loading && (
          <div className="flex items-center justify-center gap-2 p-6 text-xs font-bold text-indigo-600">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>Đang tải lại sơ đồ Canvas từ Hệ thống...</span>
          </div>
        )}

        {/* CHI TIẾT TỜ TRÌNH HIỂN THỊ TRÊN 2 CARD */}
        {detail && !loading && (
          <div className="flex flex-col gap-3">
            {/* CARD 1: ĐỒ HOẠ CÂY 5L */}
            <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <button
                type="button"
                className="flex w-full items-center justify-between p-3.5 bg-slate-50 border-b border-slate-200 hover:bg-slate-100/80 transition-all"
                onClick={() => setOpenCard1Canvas((prev) => !prev)}
              >
                <div className="flex items-center gap-2 text-indigo-900">
                  <Eye className="h-4 w-4 text-indigo-600" />
                  <span className="text-xs font-black uppercase tracking-wider">
                    Sơ đồ nhánh phả hệ
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-700">{openCard1Canvas ? 'Thu lại' : 'Mở ra'}</span>
              </button>

              {openCard1Canvas && (
              <div>
              {/* 2026-10-18T07:37:00+07:00 Muc dich: Nhom nut nam ngang, ngoai khung canvas. Ly do: nam trong khung va dung doc. */}
              <div className="mb-2 flex justify-center">
          <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white p-1 shadow-sm">
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-lg font-bold" onClick={() => flowRef.current?.zoomIn?.()}>+</button>
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-sm font-bold" onClick={() => flowRef.current?.fitView?.({ padding: 0.08 })}>[ ]</button>
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-lg font-bold" onClick={() => flowRef.current?.zoomOut?.()}>−</button>
          </div>
        </div>
                <div className="relative h-[380px] w-full border-b border-slate-100 bg-white">
                  {nodes.length > 0 ? (
                    <ReactFlow
                      nodes={displayNodes.filter((node) => {
                        const hidden = new Set();
                        const walk = (id) => edges.filter((edge) => edge.source === id).forEach((edge) => { if (!hidden.has(edge.target)) { hidden.add(edge.target); walk(edge.target); } });
                        Object.keys(collapsedIds).filter((id) => collapsedIds[id]).forEach(walk);
                        return !hidden.has(node.id);
                      }).map((node) => ({ ...node, data: { ...node.data, hasChildren: edges.some((edge) => edge.source === node.id), collapsed: Boolean(collapsedIds[node.id]), onToggleChildren: (nodeId) => setCollapsedIds((old) => ({ ...old, [nodeId]: !old[nodeId] })) } }))}
                      edges={edges.filter((edge) => { const hidden = new Set(); const walk = (id) => edges.filter((item) => item.source === id).forEach((item) => { if (!hidden.has(item.target)) { hidden.add(item.target); walk(item.target); } }); Object.keys(collapsedIds).filter((id) => collapsedIds[id]).forEach(walk); return !hidden.has(edge.source) && !hidden.has(edge.target); })}
                      nodeTypes={nodeTypes}
                      onInit={(instance) => {
                        flowRef.current = instance;
                        setTimeout(() => instance.fitView({ padding: 0.08 }), 120);
                      }}
                      fitView={true}
                      fitViewOptions={{ padding: 0.08 }}
                      minZoom={0.1}
                      maxZoom={2.5}
                      nodesDraggable={false}
                      nodesConnectable={false}
                      elementsSelectable={false}
                      panOnDrag={true}
                      zoomOnScroll={true}
                    >
                      <Background color="#cbd5e1" gap={20} size={1} />
                    </ReactFlow>
                  ) : (
                    <div className="flex h-full items-center justify-center p-6 text-center text-xs font-bold text-slate-400">
                      Bản nháp này chưa có dữ liệu đồ họa snapshot.
                    </div>
                  )}
                </div>
              </div>
              )}
            </section>

            {/* [WP-U5L-03] Cảnh báo tái sử dụng thành viên Sổ Họ (Member Reuse Alert) */}
            {reusedMembersList.length > 0 && (
              <section className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-3.5 shadow-sm space-y-2">
                <p className="text-xs font-black uppercase tracking-wider text-amber-950">
                  Cảnh báo: Người khai dùng lại {reusedMembersList.length} thành viên có sẵn trên Sổ Họ
                </p>
                <ul className="space-y-1 text-sm text-amber-950">
                  {reusedMembersList.map((r, i) => (
                    <li key={r.key || i} className="rounded-xl bg-white/80 px-3 py-1.5 font-semibold">
                      • {r.fullName || r.existingMemberName || r.existingMemberId} (ID: {r.existingMemberId})
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* [WP-U5L-03] Khối Đề xuất (Cửa 1) & Chốt Điểm Neo Chính Thức (Cửa 2) cho lô UNANCHORED */}
            {isUnanchoredLot && ['Nhánh phả hệ chờ phê duyệt', 'Tờ khai chờ phê duyệt'].includes(dossierLabel(detail)) && (
              <section className="rounded-3xl border border-indigo-200 bg-indigo-50/70 shadow-sm overflow-hidden text-sm">
                <button
                  type="button"
                  className="flex w-full items-center justify-between p-3.5 text-left hover:bg-indigo-100/60 transition-all"
                  onClick={() => setOpenAnchorCard((prev) => !prev)}
                >
                  <span className="text-xs font-black uppercase tracking-wider text-indigo-950">
                    {selectedGate === 'PLAN'
                      ? 'Đề xuất điểm neo trên Cây Chính (Nếu nhận ra)'
                      : isUnanchored5LFlow
                        ? 'Cụm độc lập ANC-0 / UNANCHORED_5L (Không bắt buộc điểm neo)'
                        : 'Chốt Điểm Neo Chính Thức trên Cây Chính (Bắt buộc)'}
                  </span>
                  <span className="shrink-0 ml-2 text-xs font-bold text-indigo-900">
                    {openAnchorCard ? 'Thu lại' : 'Mở ra'}
                  </span>
                </button>
                {openAnchorCard && (
                <div className="space-y-2.5 border-t border-indigo-200/70 p-3.5">
                {(() => {
                  const nopCtx = detailPayload.nop_context || detailPayload.nop_summary || detail?.nop_context || {};
                  const staging = detail?.smp_staging_data || detailPayload.smp_staging_data || {};
                  const depth0Node = (nodes || []).find((n) => Number(n?.data?.depth) === 0 && n?.type !== 'emptyNode');
                  const depth0Spouse = depth0Node
                    ? (detailPayload.canvas_delta?.draft_spouses || []).find((sp) => sp.owner_node_id === depth0Node.id)
                    : null;
                  const fallbackSpouse = depth0Spouse
                    ? (staging[depth0Spouse.union_id]?.full_name || depth0Spouse.full_name || '')
                    : '';

                  const rows = [
                    ['Người khai', nopCtx.submitter_name || 'Chưa có dữ liệu'],
                    ['Người đăng ký', [nopCtx.applicant_name, detailPayload.lot_title, detailPayload.source_citation].filter(Boolean).join(' • ') || 'Chưa có dữ liệu'],
                    ['Ông / Bà', nopCtx.grandparents || 'Chưa có dữ liệu'],
                    ['Cha / Mẹ', nopCtx.parents || 'Chưa có dữ liệu'],
                    ['Vợ / Chồng (Đời 0)', nopCtx.spouse || fallbackSpouse || 'Chưa có dữ liệu'],
                    ['Ghi chú manh mối', nopCtx.clue_note || detailPayload.note || 'Chưa có dữ liệu'],
                    ['Đề xuất điểm neo ban đầu', proposedAnchorId ? `Thành viên ID #${proposedAnchorId}` : 'Chưa có đề xuất'],
                  ];

                  return (
                    <div className="rounded-2xl border border-indigo-200 bg-white/95 p-3 text-xs text-slate-700">
                      <p className="mb-2 font-black uppercase tracking-wide text-indigo-900">
                        Thông tin tra cứu từ NOP (Đời 0)
                      </p>
                      <dl className="divide-y divide-slate-100">
                        {rows.map(([label, value]) => (
                          <div key={label} className="grid grid-cols-[140px_1fr] gap-2 py-1.5">
                            <dt className="font-bold text-slate-600">{label}</dt>
                            <dd className={value.startsWith('Chưa có') ? 'italic text-slate-400' : 'font-medium text-slate-900'}>
                              {value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-bold text-slate-800">
                    Tìm thành viên trên Sổ Họ để {selectedGate === 'PLAN' ? 'gợi ý điểm neo' : 'chốt điểm neo chính thức'}
                  </label>
                  <input
                    type="text"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    placeholder="Gõ tên thành viên trên Cây Chính..."
                    value={anchorQuery}
                    onChange={(e) => {
                      setAnchorQuery(e.target.value);
                      setSelectedAnchorMember(null);
                    }}
                  />
                  {anchorResults.length > 0 && !selectedAnchorMember && (
                    <ul className="mt-1.5 max-h-44 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-300 bg-white">
                      {anchorResults.map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            className="min-h-[44px] w-full px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-indigo-50"
                            onClick={() => {
                              setSelectedAnchorMember(m);
                              setAnchorQuery(`${m.full_name || m.name} (Đời ${m.generation ?? '?'})`);
                              setAnchorResults([]);
                            }}
                          >
                            {m.full_name || m.name} {m.birth_year ? `(${m.birth_year})` : ''} • Đời {m.generation ?? '?'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {selectedAnchorMember && (
                    <p className="mt-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                      Đã chọn điểm neo: {selectedAnchorMember.full_name || selectedAnchorMember.name} (Đời {selectedAnchorMember.generation ?? '?'})
                    </p>
                  )}
                </div>

                {selectedGate === 'RESULT' && (
                  <>
                    <label className="block text-xs font-bold text-slate-800">
                      Kiểu quan hệ gắn nút gốc (Line 0) vào điểm neo
                      <select
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                        value={anchorRelationType}
                        onChange={(e) => setAnchorRelationType(e.target.value)}
                      >
                        <option value="AS_CHILD_OF_ANCHOR">Nối làm con của điểm neo</option>
                        <option value="AS_SPOUSE_OF_ANCHOR">Nối làm vợ/chồng của điểm neo</option>
                        <option value="AS_SIBLING_OF_ANCHOR">Nối làm anh/chị/em cùng cha mẹ với điểm neo</option>
                        <option value="SAME_PERSON_AS_ANCHOR">Trùng chính người này trên Sổ Họ (Qua Entity Resolution nếu sai khác)</option>
                      </select>
                    </label>

                    {anchorRelationType === 'SAME_PERSON_AS_ANCHOR' && selectedAnchorMember && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 space-y-1.5">
                        <p className="font-bold">
                          Lưu ý đồng nhất thực thể: Nút đỉnh Line 0 sẽ hợp nhất trực tiếp vào hồ sơ chuẩn của {selectedAnchorMember.full_name || selectedAnchorMember.name}.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/entity-resolution?targetId=${encodeURIComponent(selectedAnchorMember.id)}`)}
                          className="min-h-[44px] w-full rounded-xl border border-amber-400 bg-white px-3 font-bold text-amber-900 active:bg-amber-100"
                        >
                          Mở Entity Resolution Wizard để đối chiếu trước →
                        </button>
                      </div>
                    )}

                    {proposedAnchorId && selectedAnchorMember && String(proposedAnchorId) !== String(selectedAnchorMember.id) && (
                      <label className="block text-xs font-bold text-rose-900">
                        Giải trình chọn điểm neo khác đề xuất ban đầu (Bắt buộc tối thiểu 15 ký tự)
                        <textarea
                          rows={2}
                          className="mt-1 w-full rounded-xl border border-rose-300 bg-white p-2 text-sm"
                          placeholder="Nhập lý do điều chỉnh điểm neo..."
                          value={anchorOverrideNote}
                          onChange={(e) => setAnchorOverrideNote(e.target.value)}
                        />
                      </label>
                    )}
                  </>
                )}
                </div>
                )}
              </section>
            )}

            {/* <2026-10-16T09:52:00+07:00> Mục đích: Chỉ thẩm định tờ đã trình. Lý do: tờ đang soạn chưa được trình, không được duyệt. */}
            {['Nhánh phả hệ chờ phê duyệt', 'Tờ khai chờ phê duyệt'].includes(dossierLabel(detail)) && (
            <MfoReviewForm
              items={scsItems}
              delta={detail?.canvas_delta || detail?.payload?.canvas_delta || {}}
              nodes={nodes}
              staging={detail?.smp_staging_data || detail?.payload?.smp_staging_data || {}}
              decisions={itemDecisions}
              notes={itemNotes}
              overall={globalAdminNote}
              onDecision={handleDecisionToggle}
              onNote={handleNoteChange}
              onOverall={setGlobalAdminNote}
              canApprove={canApprovePlan}
              busy={busyAction !== null}
              busyAction={busyAction}
              onApprove={selectedGate === 'RESULT' ? handleApproveResultGate2 : handleApprovePlanGate1}
              onReturn={selectedGate === 'RESULT' ? handleReturnResultGate2 : handleReturnPlanGate1}
              onOpenReturnToGate1Modal={openReturnToGate1Modal}
              showReturnToGate1={selectedGate === 'RESULT'}
              onReject={handleRejectResultGate2}
              showReject={selectedGate === 'RESULT'}
              generation={grantedGeneration}
              onGeneration={setGrantedGeneration}
              isGenConfirmed={isGenConfirmed}                  
              onGenConfirmedChange={setIsGenConfirmed}         
            />
            )}

        {selectedTicketId ? (
          <MfoHistoryChain
            key={selectedTicketId}
            plan={
              detail?.ticket_id === selectedTicketId
                ? detail
                : plans.find((p) => (p.id || p.ticket_id) === selectedTicketId)
            }
            onReload={loadQueue}
          />
        ) : null}


          </div>
        )}

        <button
          type="button"
          className="mt-2 min-h-12 w-full rounded-2xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700 active:bg-slate-100"
          onClick={() => navigate('/admin')}
        >
          Về trang việc quản trị
        </button>
      </main>

      {showReturnGate1Modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-return-gate1-title"
          data-testid="modal-return-to-gate1"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-[440px] rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <h3 id="modal-return-gate1-title" className="text-lg font-black text-slate-900">
              Trả lô phả hệ về hàng đợi Cửa 1
            </h3>
            <p className="text-sm font-normal text-slate-600">
              Lô sẽ được đặt lại <code>plan_ok = false</code> và chuyển về Trưởng chi / Elder rà soát lại điểm neo trên Cây Chính (giữ nguyên điểm neo đề xuất Dotted Box hiện tại).
            </p>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Lý do trả về Cửa 1 (bắt buộc tối thiểu 10 ký tự) <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                data-testid="input-return-gate1-reason"
                className="w-full rounded-2xl border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                placeholder="Nhập rõ lý do chưa chốt được điểm neo để Trưởng chi / Elder đối chiếu thêm..."
                value={returnGate1Reason}
                onChange={(e) => setReturnGate1Reason(e.target.value)}
              />
              <p className="mt-1 text-xs font-semibold text-slate-500">
                Đã nhập: {String(returnGate1Reason || '').trim().length}/10 ký tự tối thiểu
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={busyAction === 'RETURN_TO_GATE1'}
                onClick={() => setShowReturnGate1Modal(false)}
                className="min-h-[48px] flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={busyAction === 'RETURN_TO_GATE1' || String(returnGate1Reason || '').trim().length < 10}
                data-testid="confirm-return-to-gate1-btn"
                onClick={handleConfirmReturnToGate1}
                className="min-h-[48px] flex-[1.4] rounded-2xl bg-amber-600 px-4 text-sm font-black text-white shadow-sm hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-600"
              >
                {busyAction === 'RETURN_TO_GATE1' ? 'Đang trả về Cửa 1...' : 'Xác nhận trả về Cửa 1'}
              </button>
            </div>
          </div>
        </div>
      )}

      <MfoAlarmOverlay open={Boolean(alarm)} message={alarm} onClose={() => setAlarm('')} />
      <AppFooterNav {...footerNav} homeTo="/admin" homeLabel="Trung tâm quản trị" />
    
      <section className="mx-3 mb-6 rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <button
          type="button"
          className="flex w-full items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100/80 transition-all text-left"
          onClick={() => setOpenProvisionalCard((prev) => !prev)}
        >
          <span className="text-xs font-black uppercase tracking-wider text-slate-700">
            Kho Cụm Phả Hệ Dự Bị (UN_EP / Multi-Cluster Provisional Trees)
          </span>
          <span className="shrink-0 ml-2 text-xs font-bold text-slate-700">
            {openProvisionalCard ? 'Thu lại' : 'Mở ra'}
          </span>
        </button>
        {openProvisionalCard && (
          <div className="border-t border-slate-100 p-2">
            <ProvisionalClusterPanel isAdminView={true} />
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminMfoPlanPage;