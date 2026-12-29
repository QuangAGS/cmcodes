import MfoSeedModeBanner from '../features/mfo/components/MfoSeedModeBanner';
import ProvisionalClusterPanel from '../features/mfo/components/ProvisionalClusterPanel';
/**
 * PATH       : frontend/src/pages/OpMfoPlanPage.jsx  
 * DATETIME   : 2026-12-04T16:25:00+07:00
 * VERSION    : 1.17.0-ISO29148-SSOT-V2.1-UAT-BUG8
 * DESCRIPTION:
 * - Vá dứt điểm Bug 19: Khôi phục nút +/- (thu/hiện con trực tiếp) trên Node Box sau khi duyệt Cửa 1 (khi mở Xưởng Cửa 2).
 * - Bổ sung hasChildren, collapsed, và onToggleChildren vào profileDisplayNodes khi isGate2 === true.
 * - Bảo tồn 100% logic Canvas ReactFlow, Active Form catalog, Staging profile sheet và AppFooterNav.
 *
 * CHANGE LOG:
 * - 2026-12-04T16:25:00+07:00 | 1.17.0-ISO29148-SSOT-V2.1-UAT-BUG8 | Vá UAT-Bug8: cấm khai khuyết danh trên ô trống ở Đời 1..4 (tránh nút khuyết danh lơ lửng không có quan hệ cha-con); chỉ cho phép khai khuyết danh tại Đời 0 khởi thủy (nếu không khóa EP_LOCKED) hoặc trên node con nháp đã nối với cha/mẹ.
 * - 2026-12-04T16:02:00+07:00 | 1.16.1-ISO29148-QX-UAT-BUG7-KEEP-SEED-CONTEXT | Vá hồi quy UAT-Q1/Bug4 khi khôi phục Canvas từ mfo.workingCanvasBackup: lưu và khôi phục kèm seedContextInfo và grantInfo để giữ nguyên khóa cứng Đời 0 (EP_LOCKED).
 * - 2026-12-04T15:52:00+07:00 | 1.16.0-ISO29148-QX-UAT-BUG7-CANVAS-BACKUP | Vá UAT-Bug7: tự động lưu ảnh chụp phiên soạn thảo Canvas (mfo.workingCanvasBackup) vào sessionStorage trước khi sang trang tìm kiếm và khôi phục nguyên vẹn khi bấm "Quay lại việc đang làm".
 * - 2026-12-04T14:55:00+07:00 | 1.15.0-ISO29148-SSOT-V2.1-UAT-BUG6 | Vá UAT-Bug6: truyền danh sách excludeIds (Đời 0 và các thành viên đã có trên nhánh) sang trang tìm kiếm và chặn gán trùng thành viên Đời 0 vào Đời 1..4.
 * - 2026-12-04T14:40:00+07:00 | 1.14.0-ISO29148-SSOT-V2.1-UAT-BUG5 | Vá UAT-Bug5: cấm Khai khuyết danh trên Đời 0 bị khóa (EP_LOCKED) và trên thành viên có sẵn trên Sổ Họ; giữ nguyên node ID và toàn bộ kết nối cha-con (edges) khi đánh dấu/huỷ khuyết danh cho con nháp.
 * - 2026-12-04T11:36:00+07:00 | 1.13.1-ISO29148-SSOT-V2.1-UAT-IMP2 | Nâng cấp cột 2 modal Thêm vợ/chồng thành bộ bấm tăng/giảm bước nhảy +/-1 kèm ô nhập số tự nhiên (maxLength=2) thân thiện cho EU.
 * - 2026-12-04T11:30:00+07:00 | 1.13.0-ISO29148-SSOT-V2.1-UAT-IMP2 | Cải tiến modal Thêm vợ/chồng: bỏ giới hạn dropdown 1-2 con, bố trí 2 cột nhập số tự nhiên (maxLength=2) cho Lần kết hôn thứ và Sinh ra bao nhiêu con?, thêm dòng ghi chú "Số con này được thêm vào Đời dưới!".
 * - 2026-12-04T11:10:00+07:00 | 1.12.0-ISO29148-SSOT-V2.1-UAT-Q1 | Thực thi Context-Locked Canvas theo PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Mục 5.1 & QA-E2E-07/08: ẩn radio đổi chế độ khi EP_LOCKED/UN_EP/CLAN_SETUP.
 * - 2026-12-04T10:48:00+07:00 | 1.11.3-ISO29148-UAT-IMP1-BUG4 | Đặt switchLotMode sau khai báo handleOpenActionForm để xử lý triệt để TDZ ReferenceError.
 * - 2026-12-04T10:45:00+07:00 | 1.11.2-ISO29148-UAT-IMP1-BUG4 | Di chuyển switchLotMode xuống sau khai báo fullSet/draftSet để sửa lỗi TDZ ReferenceError.
 * - 2026-12-04T10:40:00+07:00 | 1.11.1-ISO29148-UAT-IMP1-BUG4 | Vá dứt điểm UAT-Bug4 (lưu & khôi phục snapshot Canvas Đời 0 khi đảo chế độ ANCHORED <-> UNANCHORED qua switchLotMode) và chuẩn hóa thuật ngữ EU (UAT-IMP1).
 * - 2026-10-30T23:15:00+07:00 | 4.9.39 | Vá Bug 19: Đồng bộ hasChildren, collapsed, onToggleChildren vào profileDisplayNodes để không bị mất nút +/- ở Cửa 2.
 * - 2026-10-18T15:49:00+07:00 | 4.9.38 | Sửa tờ cần sửa không sinh tờ đang soạn mới.
 * - 2026-10-18T14:57:00+07:00 | 4.9.37 | Thu hoặc hiện con trực tiếp của từng ô.
 * - 2026-10-18T14:52:00+07:00 | 4.9.36 | Vừa khung một lần lúc mở. Bấm chấm không vừa khung.
 * - 2026-10-18T14:48:00+07:00 | 4.9.35 | Bấm chấm không vừa khung.
 * - 2026-10-18T07:37:00+07:00 | 4.9.34 | Nhóm nút canvas nằm ngang, ngoài khung.
 * - 2026-10-18T07:31:00+07:00 | 4.9.33 | Nhóm nút canvas lên giữa phía trên.
 * - 2026-10-17T15:04:00+07:00 | 4.9.32 | Con mới mang mã hai người của cặp, không mang thứ tự lần.
 * - 2026-10-17T14:31:00+07:00 | 4.9.31 | Nút Lưu bật khi hồ sơ đang sửa khác hồ sơ đã lưu.
 * - 2026-10-17T14:18:00+07:00 | 4.9.30 | Payload giữ sibling_seq và assigned_children.
 * - 2026-10-15T15:05:00+07:00 | 4.9.5 | Giữ cạnh cũ rồi mới chuyển, không xoá trước.
 * - 2026-10-16T07:22:00+07:00 | 4.9.18 | Nhánh đang soạn không mở cửa 2 chỉ vì cờ plan_ok.
 * - 2026-10-16T07:35:00+07:00 | 4.9.19 | Nạp nháp không hiện Alarm. Cùng một tờ chỉ nạp một lần.
 * - 2026-10-16T08:05:00+07:00 | 4.9.20 | Lần đang mở vẽ nét liền. Con của lần khác vẫn hiện, bằng nét đứt. Không giấu.
 * - 2026-10-16T09:13:00+07:00 | 4.9.21 | Sau khi gán người, không gọi lại full-set. Cùng một câu chỉ một Alarm.
 * RULE COMPLIANCE:
 * - Q1 (Bảo tồn): Bảo toàn 100% logic Canvas ReactFlow, Active Form catalog, Staging profile sheet và AppFooterNav.
 * - Q2 (Code Format): Đầy đủ docstring header và chú thích thời gian từng khối logic.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { mfoToast } from '../features/mfo/lib/mfoToastVoice.js';
import ReactFlow, { Background, useEdgesState, useNodesState } from 'reactflow';
import 'reactflow/dist/style.css';
import {
  UserCheck,
  Plus,
  Heart,
  X,
  Move,
  ZoomIn,
  ZoomOut,
  Save,
  Lock,
  XOctagon,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext.jsx';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import { useOpShell } from '../features/op/context/OpShellContext.jsx';

import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import FamilyCoupleNode from '../features/genealogy/components/FamilyCoupleNode.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import { MFO_VOICE_SELF } from '../features/mfo/constants/mfoVoiceHelp.self.js';
import { toMfoUserMessage, MFO_USER_SUCCESS } from '../features/mfo/constants/mfoUserErrors.js';
import { saveStaging, submitResult, createPlan, getFullMfoSet, savePlanDraft, getDraftPayload, getMyUnanchoredGrantStatus, getSeedContext } from '../features/mfo/api/mfoApi.js';
import { buildMfoGraph } from '../features/mfo/lib/mfoGraphAdapter.js';
import { fulfillViewFocus5L, getOriginMemberIdForSubmission } from '../shared/services/genealogyViewFocusService.js';
import { sanitizeLines } from '../features/mfo/lib/sanitizeLines.js';
import { clearPickCache } from '../features/mfo/lib/mfoDraftStore.js';
import { diffDraftAgainstInit } from '../features/mfo/lib/mfoDiffEngine.js';
import MfoPersonProfileSheet from '../features/mfo/components/MfoPersonProfileSheet.jsx';
import MfoAlarmOverlay from '../features/mfo/components/MfoAlarmOverlay.jsx';
import { getProfileItems, profileError, cleanProfile, submissionError, projectProfiles, stagingDataOf } from '../features/mfo/lib/mfoProfile.js';

function empty5Lines() {
  return [0, 1, 2, 3, 4].map((line) => ({
    line,
    op: 'EMPTY',
    is_empty: true,
    member_id: null,
    hint: '',
    gender: '',
    is_clan: true,
    siblings: [],
    clusters: [],
  }));
}

function EmptyCoupleNode({ id, data }) {
  const nodeRef = useRef(null);
  const depth = Number.isInteger(Number(data?.depth)) ? Number(data.depth) : 0;

  function handleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (data?.isReadOnly) return;
    if (nodeRef.current) {
      const rect = nodeRef.current.getBoundingClientRect();
      data?.onOpenActionForm?.({
        nodeId: id || `empty-${depth}`,
        treeId: null,
        isEmptyNode: true,
        depth,
        clanName: `Đời ${depth}`,
        unassignedCount: 0,
        hasPartner: false,
        rect,
        clanMember: null,
        isAnonymous: false,
        originSource: 'from_empty',
      });
    }
  }

  return (
    <div
      ref={nodeRef}
      role="button"
      tabIndex={0}
      className={`mfo-empty-lane-button nopan flex min-h-[72px] w-[180px] select-none items-center justify-center rounded-2xl border-2 border-dashed border-slate-400 bg-slate-50 px-4 py-3 text-center text-slate-700 shadow-sm ${
        data?.isReadOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer touch-manipulation active:bg-slate-100'
      }`}
      style={{ touchAction: 'manipulation', pointerEvents: 'auto' }}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleClick(event);
        }
      }}
    >
      <span>
        <span className="block text-sm font-extrabold">{data?.label || `Đời ${depth}`}</span>
        <span className="mt-1 block text-xs font-semibold text-slate-600">
          {data?.isReadOnly ? '(Chế độ xem đóng băng)' : 'Bấm để thao tác đời này'}
        </span>
      </span>
    </div>
  );
}

function FamilyCoupleFlowNode({ id, data }) {
  return (
    <div className="nopan cursor-grab active:cursor-grabbing touch-manipulation" style={{ width: 240, pointerEvents: 'auto' }}>
      <FamilyCoupleNode id={id} data={data} />
    </div>
  );
}

const nodeTypes = { familyCouple: FamilyCoupleFlowNode, emptyNode: EmptyCoupleNode };

function emptyGraphNodes(onOpenActionForm, fullSet, isReadOnly = false) {
  const rootDepth = Number(fullSet?.origin?.root_canvas_depth);
  return [0, 1, 2, 3, 4].map((depth) => ({
    id: `empty-${depth}`,
    type: 'emptyNode',
    position: { x: 40, y: depth * 310 },
    style: { width: 180, height: 80 },
    data: {
      depth,
      onOpenActionForm,
      isReadOnly,
      label: Number.isInteger(rootDepth) && depth < rootDepth ? 'Chưa có dữ liệu tổ tiên' : `Đời ${depth}`,
    },
  }));
}

export function OpMfoPlanPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const inOpShell = useOpShell();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { id: routeTicketId } = useParams();
  const tenant = resolveTenant(user);
  const footerNav = resolveFooterNav(user, { pageKey: 'op-mfo-plan', backTo: '/op' });
  const myMemberId = user?.member_id || user?.memberId || null;

  const [originId, setOriginId] = useState(null);
  const [targetMemberId, setTargetMemberId] = useState(null);
  const [k, setK] = useState('0');
  const [lines, setLines] = useState(empty5Lines);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingTree, setLoadingTree] = useState(false);
  const [viewFocusResult, setViewFocusResult] = useState(null);

  const [currentDraftTicketId, setCurrentDraftTicketId] = useState(null);
  const [currentDraftUpdatedAt, setCurrentDraftUpdatedAt] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [proposalStatus, setProposalStatus] = useState('DRAFT');
  const [adminNote, setAdminNote] = useState('');
  const [lotMode, setLotMode] = useState('ANCHORED');
  // <2026-12-04T10:40:00+07:00> UAT-Bug4: Lưu toàn bộ snapshot Canvas & Đời 0 theo từng chế độ để khôi phục nguyên vẹn khi đảo qua lại
  const modeSnapshotsRef = useRef({ ANCHORED: null, UNANCHORED: null });
  const [grantInfo, setGrantInfo] = useState({ canCreateUnanchored: false, remainingQuota: 0, grant: null });
  const [seedContextInfo, setSeedContextInfo] = useState(null);
  const [sourceOnboardingCaseId, setSourceOnboardingCaseId] = useState(null);
  const [lotTitle, setLotTitle] = useState('');
  const [sourceCitation, setSourceCitation] = useState('');
  const [line0Draft, setLine0Draft] = useState({ full_name: '', gender: 'NAM', is_alive: true, birth_year: '', note: '' });

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const [profileFlags, setProfileFlags] = useState({ plan_ok: false, result_submitted: false, result_ok: false });
  const [profileDelta, setProfileDelta] = useState({});
  const [profileStaging, setProfileStaging] = useState({});
  const [savedProfileStaging, setSavedProfileStaging] = useState({});
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [profileChoices, setProfileChoices] = useState([]);
  const [profileAlarm, setProfileAlarm] = useState('');
  const hydratedDraftRef = useRef(null);
  const seedAppliedRef = useRef(false);
  const profileOpenRef = useRef(null);
  const handleOpenActionFormRef = useRef(null);

  // <2026-12-04T15:52:00+07:00> Mục đích: Khôi phục nguyên vẹn phiên soạn thảo Canvas khi quay lại từ trang tìm kiếm (UAT-Bug7).
  const restoredFromBackupRef = useRef(false);
  useEffect(() => {
    if (restoredFromBackupRef.current) return;
    try {
      const raw = sessionStorage.getItem('mfo.workingCanvasBackup');
      if (!raw) return;
      const snap = JSON.parse(raw);
      sessionStorage.removeItem('mfo.workingCanvasBackup');
      if (!snap || !Array.isArray(snap.nodes) || snap.nodes.length === 0) return;

      restoredFromBackupRef.current = true;
      seedAppliedRef.current = true;
      isUserMutatedRef.current = Boolean(snap.isUserMutated ?? true);
      if (snap.draftTicketId) hydratedDraftRef.current = snap.draftTicketId;

      if (snap.draftTicketId) setCurrentDraftTicketId(snap.draftTicketId);
      if (snap.targetMemberId !== undefined) setTargetMemberId(snap.targetMemberId);
      if (snap.originId !== undefined) setOriginId(snap.originId);
      if (snap.k !== undefined) setK(String(snap.k));
      if (Array.isArray(snap.lines)) setLines(snap.lines);
      if (snap.lotMode) setLotMode(snap.lotMode);
      if (snap.lotTitle !== undefined) setLotTitle(snap.lotTitle);
      if (snap.sourceCitation !== undefined) setSourceCitation(snap.sourceCitation);
      if (snap.line0Draft) setLine0Draft(snap.line0Draft);
      if (snap.seedContextInfo) setSeedContextInfo(snap.seedContextInfo);
      if (snap.grantInfo) setGrantInfo(snap.grantInfo);
      if (snap.fullSet) setFullSet(snap.fullSet);
      if (snap.draftSet) setDraftSet(snap.draftSet);
      if (snap.activeUnionByTreeId) setActiveUnionByTreeId(snap.activeUnionByTreeId);
      if (snap.collapsedIds) setCollapsedIds(snap.collapsedIds);

      setNodes(
        snap.nodes.map((n) => ({
          ...n,
          style: n.style || { width: n.type === 'emptyNode' ? 180 : 240 },
          data: {
            ...n.data,
            onOpenActionForm: (...args) => handleOpenActionFormRef.current?.(...args),
            onTabChange: (treeId, unionId) =>
              setActiveUnionByTreeId((old) =>
                old[treeId] === unionId ? old : { ...old, [treeId]: unionId }
              ),
          },
        }))
      );
      if (Array.isArray(snap.edges)) setEdges(snap.edges);

      window.setTimeout(() => {
        flowRef.current?.fitView?.({ padding: 0.08, includeHiddenNodes: true, duration: 150 });
      }, 120);
    } catch (err) {
      console.warn('[MFO_RESTORE_WORKING_CANVAS_ERROR]', err);
    }
  }, [setEdges, setNodes]);

  useEffect(() => {
    let cancelled = false;
    if (!user) return undefined;
    const openingDraftId = searchParams.get('draft') || searchParams.get('ticket_id') || routeTicketId;

    Promise.all([
      getMyUnanchoredGrantStatus().catch(() => null),
      !openingDraftId ? getSeedContext().catch(() => null) : Promise.resolve(null),
    ]).then(([grantRes, seedCtx]) => {
      if (cancelled) return;
      if (grantRes) {
        const d = grantRes?.data?.data || grantRes?.data || {};
        setGrantInfo({
          canCreateUnanchored: Boolean(d.canCreateUnanchored),
          remainingQuota: Number(d.remainingQuota || 0),
          grant: d.grant || null,
        });
      }

      if (seedCtx && seedCtx.seedAvailable && !seedCtx.seedConsumed && !seedAppliedRef.current) {
        seedAppliedRef.current = true;
        setSeedContextInfo(seedCtx);
        if (seedCtx.sourceOnboardingCaseId) {
          setSourceOnboardingCaseId(seedCtx.sourceOnboardingCaseId);
        }

        const p0 = seedCtx.line0Prefill || {};
        if (p0.lotTitle) setLotTitle(p0.lotTitle);
        if (p0.sourceCitation) setSourceCitation(p0.sourceCitation);

        const injectLine0CanvasNode = (labelSuffix) => {
          if (!p0.fullName) return;
          setLine0Draft({
            full_name: p0.fullName,
            gender: p0.gender || 'NAM',
            is_alive: p0.isAlive !== false,
            birth_year: p0.birthYear != null ? String(p0.birthYear) : '',
            note: '',
          });
          isUserMutatedRef.current = true;
          setNodes((prev) => {
            const line0Node = {
              id: 'line-0',
              type: 'familyCouple',
              position: { x: 40, y: 0 },
              style: { width: 240 },
              data: {
                id: 'line-0',
                treeId: 'line-0',
                depth: 0,
                clanName: `${p0.fullName} ${labelSuffix}`,
                partnerName: null,
                unassignedCount: 0,
                tabs: [],
                isAnonymous: false,
                originSource: 'from_unanchored_line0',
                onOpenActionForm: (...args) => handleOpenActionFormRef.current?.(...args),
              },
            };
            return [
              line0Node,
              ...prev.filter((n) => !(n.type === 'emptyNode' && Number(n.data?.depth) === 0)),
            ];
          });
        };

        if (seedCtx.mode === 'UN_EP') {
          setLotMode('UNANCHORED');
          setTargetMemberId(null);
          injectLine0CanvasNode('(Gốc chưa neo)');
        } else if (seedCtx.mode === 'CLAN_SETUP') {
          setLotMode('CLAN_SETUP');
          if (p0.originMemberId) {
            setTargetMemberId(p0.originMemberId);
          } else {
            injectLine0CanvasNode('(Tiền nhân / Trưởng họ)');
          }
        } else if (seedCtx.mode === 'EP_LOCKED' && p0.originMemberId) {
          setLotMode('ANCHORED');
          setTargetMemberId(p0.originMemberId);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, routeTicketId, searchParams, setNodes]);

  const urlGate = searchParams.get('gate');
  const isGate2 = urlGate === '2' || (proposalStatus === 'APPROVED' && profileFlags.plan_ok === true);
  
  const profileModeRef = useRef(false);
  profileModeRef.current = isGate2;
  const profileLocked = profileFlags.result_ok === true || ['PENDING','UNDER_REVIEW','REJECTED'].includes(proposalStatus) || (profileFlags.result_submitted === true && proposalStatus !== 'NEEDS_REVISION');

  const isReadOnly = useMemo(() => {
    const st = String(proposalStatus || 'DRAFT').toUpperCase();
    if (profileFlags.result_ok || st === 'REJECTED' || st === 'PENDING' || st === 'UNDER_REVIEW') return true;
    return false;
  }, [proposalStatus, profileFlags.result_ok]);

  const [showSpouseOrderModal, setShowSpouseOrderModal] = useState(false);
  const [relationMode, setRelationMode] = useState('spouse');
  const [relationCouple, setRelationCouple] = useState('unknown');
  const [relationSibling, setRelationSibling] = useState(1);
  const [relationPicked, setRelationPicked] = useState([]);
  const [relationNewCount, setRelationNewCount] = useState('0');
  const [pendingSpouseNodeInfo, setPendingSpouseNodeInfo] = useState(null);
  const [selectedSpouseOrder, setSelectedSpouseOrder] = useState('1');

  const [fullSet, setFullSet] = useState(null);
  const [draftSet, setDraftSet] = useState(null);
  const [activeUnionByTreeId, setActiveUnionByTreeId] = useState({});
  const [collapsedIds, setCollapsedIds] = useState({});

  const isUserMutatedRef = useRef(false);

  const [activeActionNode, setActiveActionNode] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [zoomScale, setZoomScale] = useState(1);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  const flowRef = useRef(null);

  const remeasure = () => {
    window.setTimeout(() => {
      const flow = flowRef.current;
      if (!flow) return;
      nodes.forEach((node) => flow.updateNodeInternals?.(node.id));
      const view = flow.getViewport?.() || { x: 0, y: 0, zoom: 1 };
      flow.setViewport?.({ x: view.x, y: view.y, zoom: Number(view.zoom) + 0.001 });
      window.setTimeout(() => {
        nodes.forEach((node) => flow.updateNodeInternals?.(node.id));
        flow.setViewport?.(view);
      }, 40);
    }, 60);
  };
  const fulfilledPickRef = useRef(null);
  const requestRef = useRef(0);

  const handleOpenActionForm = useCallback(
    (payload) => {
      if (profileModeRef.current) { profileOpenRef.current?.(payload); return; }
      if (isReadOnly) return;
      setActiveActionNode(payload);
      setDragOffset({ x: 0, y: 0 });
      setZoomScale(1);
    },
    [isReadOnly]
  );
  handleOpenActionFormRef.current = handleOpenActionForm;



  // <2026-12-04T10:40:00+07:00> UAT-Bug4: Hàm chuyển đổi chế độ ANCHORED <-> UNANCHORED có bảo toàn trạng thái Đời 0 và toàn bộ Canvas
  // <2026-12-04T11:10:00+07:00> SSOT SPEC V2.1 Mục 5.1: Xác định trạng thái khóa ngữ cảnh từ rap_seed
  const activeSeedMode =
    seedContextInfo?.seedAvailable && !seedContextInfo?.seedConsumed
      ? String(seedContextInfo.mode || '').toUpperCase()
      : null;
  const isContextLockedSeed = ['EP_LOCKED', 'UN_EP', 'CLAN_SETUP'].includes(activeSeedMode);

  const switchLotMode = useCallback(
    (nextMode) => {
      if (!nextMode || nextMode === lotMode) return;
      if (isContextLockedSeed) return;

      modeSnapshotsRef.current[lotMode] = {
        targetMemberId,
        originId,
        k,
        lines: Array.isArray(lines) ? JSON.parse(JSON.stringify(lines)) : empty5Lines(),
        nodes: Array.isArray(nodes) ? [...nodes] : [],
        edges: Array.isArray(edges) ? [...edges] : [],
        viewFocusResult,
        fullSet,
        draftSet,
        line0Draft: { ...line0Draft },
        isUserMutated: isUserMutatedRef.current,
      };

      const saved = modeSnapshotsRef.current[nextMode];
      setLotMode(nextMode);

      if (saved) {
        setTargetMemberId(saved.targetMemberId ?? null);
        setOriginId(saved.originId ?? null);
        setK(saved.k ?? '0');
        setLines(saved.lines || empty5Lines());
        setViewFocusResult(saved.viewFocusResult ?? null);
        setFullSet(saved.fullSet ?? null);
        setDraftSet(saved.draftSet ?? null);
        if (saved.line0Draft) setLine0Draft(saved.line0Draft);
        isUserMutatedRef.current = Boolean(saved.isUserMutated);
        setNodes(saved.nodes || []);
        setEdges(saved.edges || []);
      } else if (nextMode === 'UNANCHORED') {
        setTargetMemberId(null);
        setOriginId(null);
        setViewFocusResult(null);
        setFullSet(null);
        setDraftSet(null);
        setLines(empty5Lines());
        if (String(line0Draft.full_name || '').trim()) {
          const trimmed = String(line0Draft.full_name || '').trim();
          setNodes([
            {
              id: 'line-0',
              type: 'familyCouple',
              position: { x: 40, y: 0 },
              style: { width: 240 },
              data: {
                id: 'line-0',
                treeId: 'line-0',
                depth: 0,
                clanName: `${trimmed} (Nhánh riêng chưa nối Sổ Họ)`,
                partnerName: null,
                unassignedCount: 0,
                tabs: [],
                isAnonymous: false,
                originSource: 'from_unanchored_line0',
                onOpenActionForm: handleOpenActionForm,
              },
            },
            ...emptyGraphNodes(handleOpenActionForm, null, false).filter((n) => Number(n.data?.depth) !== 0),
          ]);
        } else {
          setNodes(emptyGraphNodes(handleOpenActionForm, null, false));
        }
        setEdges([]);
      }

      window.setTimeout(() => {
        flowRef.current?.fitView?.({ padding: 0.08, includeHiddenNodes: true, duration: 200 });
      }, 80);
    },
    [lotMode, isContextLockedSeed, targetMemberId, originId, k, lines, nodes, edges, viewFocusResult, fullSet, draftSet, line0Draft, handleOpenActionForm, setNodes, setEdges]
  );

  const rebuildGraph = useCallback(
    (payload, activeMap) => {
      if (!payload) return;
      const built = buildMfoGraph(payload, { activeUnionByTreeId: activeMap });
      const occupied = new Set((built.nodes || []).map((node) => Number(node?.data?.depth)));
      const rootDepth = Number(
        payload?.resolved_root?.root_canvas_depth ?? payload?.origin?.root_canvas_depth
      );
      const emptyNodes = [0, 1, 2, 3, 4]
        .filter((depth) => !occupied.has(depth))
        .map((depth) => ({
          id: 'empty-' + depth,
          type: 'emptyNode',
          position: { x: 40, y: depth * 310 },
          style: { width: 180, height: 80 },
          data: {
            depth,
            isReadOnly,
            onOpenActionForm: isReadOnly ? () => {} : handleOpenActionForm,
            label:
              Number.isInteger(rootDepth) && depth < rootDepth
                ? 'Chưa có tổ tiên'
                : 'Chưa có người',
          },
        }));

      setNodes([
        ...built.nodes.map((node) => ({
          ...node,
          style: { width: 240 },
          data: {
            ...node.data,
            isReadOnly,
            onOpenActionForm: isReadOnly ? () => {} : handleOpenActionForm,
            onTabChange: (treeId, unionId) =>
              setActiveUnionByTreeId((old) =>
                old[treeId] === unionId ? old : { ...old, [treeId]: unionId }
              ),
          },
        })),
        ...emptyNodes,
      ]);
      setEdges(built.edges);
    },
    [handleOpenActionForm, isReadOnly, setEdges, setNodes]
  );

  const fulfill = useCallback(async (memberId, line) => {
    const sequence = ++requestRef.current;
    const depth = Number(line);
    const selected = Number.isInteger(depth) && depth >= 0 && depth <= 4 ? depth : 0;
    try {
      setLoadingTree(true);
      setErr('');
      setK(String(selected));

      const result = await fulfillViewFocus5L(memberId, selected);
      if (sequence !== requestRef.current) return;

      setViewFocusResult(result);
      setTargetMemberId(memberId);
      setOriginId(result?.resolvedRootMemberId || result?.originId || null);
      setLines(result?.lines || empty5Lines());

      const payload = await getFullMfoSet(memberId, selected);
      if (sequence === requestRef.current) {
        setFullSet(payload);
        setDraftSet(JSON.parse(JSON.stringify(payload)));
        rebuildGraph(payload, {});
        isUserMutatedRef.current = true;
        mfoToast.success(`Đã gán người vào đời ${selected}.`);
      }
    } catch (error) {
      if (sequence === requestRef.current) {
        const message = toMfoUserMessage(error);
        setErr(message);
        mfoToast.error(message);
      }
    } finally {
      if (sequence === requestRef.current) setLoadingTree(false);
    }
  }, [rebuildGraph]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth?mode=login', { replace: true });
      return;
    }

    let pick = location.state?.originPick || location.state?.linePick;
    if (!pick) {
      try {
        pick =
          JSON.parse(sessionStorage.getItem('mfo.originPick') || 'null') ||
          JSON.parse(sessionStorage.getItem('mfo.linePick') || 'null');
      } catch {
        pick = null;
      }
    }

    if (pick?.id) {
      const raw =
        sessionStorage.getItem('mfo.assignLine') ??
        searchParams.get('line') ??
        searchParams.get('k') ??
        pick.line;
      const depth = Number(raw);
      const line = Number.isInteger(depth) && depth >= 0 && depth <= 4 ? depth : 0;
      const key = `${pick.id}:${line}`;

      if (fulfilledPickRef.current !== key) {
        fulfilledPickRef.current = key;
        clearPickCache();
        const existingIds = new Set(
          [
            targetMemberId,
            originId,
            seedContextInfo?.line0Prefill?.originMemberId,
            ...nodes.map((n) => n?.data?.clan?.id).filter(Boolean),
          ]
            .filter(Boolean)
            .map(String)
        );
        if (line >= 1 && existingIds.has(String(pick.id))) {
          mfoToast.warning('Người này đã có mặt trên nhánh phả hệ (hoặc đang là người gốc ở Đời 0), không thể chọn lại vào Đời dưới.');
          return;
        }
        const openTicket = searchParams.get('draft') || searchParams.get('ticket_id') || routeTicketId;
        if (openTicket) setCurrentDraftTicketId(openTicket);
        void fulfill(pick.id, line);
        return;
      }
    }

    const draftTicketId = searchParams.get('draft') || searchParams.get('ticket_id') || routeTicketId;

    if (draftTicketId) {
      if (hydratedDraftRef.current === draftTicketId) return;
      hydratedDraftRef.current = draftTicketId;

      async function hydrateDraftPayload() {
        try {
          setLoadingTree(true);
          const res = await getDraftPayload(draftTicketId);
          const draftData = res?.data || res;

          if (!draftData) { hydratedDraftRef.current = null; return; }
          
          const isPlanApproved = draftData.plan_ok === true;
          setProfileFlags({
            plan_ok: isPlanApproved,
            result_submitted: draftData.result_submitted === true,
            result_ok: draftData.result_ok === true
          });
          setProfileDelta(draftData.canvas_delta || {});
          setProfileStaging(draftData.smp_staging_data || {});
          setSavedProfileStaging(draftData.smp_staging_data || {});
          if (!isPlanApproved) { setSelectedProfile(null); setProfileChoices([]); }

          const st = String(draftData.status || 'DRAFT').toUpperCase();
          const readOnlyFlag = st === 'PENDING' || st === 'UNDER_REVIEW' || st === 'REJECTED';

          if (draftData.ticket_id) setCurrentDraftTicketId(draftData.ticket_id);
          if (draftData.updated_at) setCurrentDraftUpdatedAt(draftData.updated_at);
          setExpiresAt(draftData.expires_at || draftData.ticket?.expires_at || null);
          setProposalStatus(st);

          const noteText =
            draftData.admin_note ||
            draftData.payload?.admin_note ||
            draftData.payload?.revision_request ||
            draftData.payload?.reject_reason ||
            '';
          if (noteText) setAdminNote(noteText);

          if (draftData.target_member_id) setTargetMemberId(draftData.target_member_id);
          const hydratedMode = String(draftData.lot_mode || draftData.payload?.lot_mode || 'ANCHORED').toUpperCase();
          setLotMode(hydratedMode);
          if (draftData.lot_title || draftData.payload?.lot_title) setLotTitle(draftData.lot_title || draftData.payload?.lot_title || '');
          if (draftData.source_citation || draftData.payload?.source_citation) setSourceCitation(draftData.source_citation || draftData.payload?.source_citation || '');
          const l0 = draftData.line0_draft_node || draftData.payload?.line0_draft_node;
          if (l0 && typeof l0 === 'object') {
            setLine0Draft({
              full_name: l0.full_name || '',
              gender: l0.gender || 'NAM',
              is_alive: l0.is_alive !== false,
              birth_year: l0.birth_year ?? '',
              note: l0.note || '',
            });
          }
          if (draftData.selected_canvas_depth != null) setK(String(draftData.selected_canvas_depth));
          if (Array.isArray(draftData.lines)) setLines(draftData.lines);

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
                data: {
                  ...n.data,
                  isReadOnly: readOnlyFlag,
                  onOpenActionForm: readOnlyFlag ? () => {} : handleOpenActionForm,
                  onTabChange: (treeId, unionId) =>
                    setActiveUnionByTreeId((old) =>
                      old[treeId] === unionId ? old : { ...old, [treeId]: unionId }
                    ),
                },
              }))
            );

            if (Array.isArray(snapshot.edges)) {
              setEdges(snapshot.edges);
            }

            setTimeout(() => {
              if (flowRef.current) {
                if (snapshot.viewport) {
                  flowRef.current.setViewport(snapshot.viewport);
                } else {
                  flowRef.current.fitView({ padding: 0.08 });
                }
              }
            }, 150);
          }

          if (isPlanApproved) {
            // Cửa 2 nạp im lặng
          } else if (st === 'REJECTED') {
            mfoToast.error('🛑 Hồ sơ nhánh phả hệ đã bị Ban Quản trị Bác bỏ vĩnh viễn!');
          } else if (readOnlyFlag) {
            mfoToast.warning(`Hồ sơ nhánh phả hệ đang ở trạng thái [${st}]. Giao diện đóng băng Read-Only!`);
          } else if (st === 'NEEDS_REVISION') {
            mfoToast.info('Hồ sơ nhánh phả hệ bị trả về sửa. Hãy chỉnh sửa theo Bút phê rồi Trình lại!');
          }
        } catch (error) {
          console.error('[FE_HYDRATE_DRAFT_ERROR]', error);
          hydratedDraftRef.current = null;
          setProfileAlarm(toMfoUserMessage(error));
        } finally {
          setLoadingTree(false);
        }
      }

      void hydrateDraftPayload();
    } else {
      hydratedDraftRef.current = null;
      if (!targetMemberId && !isUserMutatedRef.current) {
        setCurrentDraftTicketId(null);
        setCurrentDraftUpdatedAt(null);
        setProposalStatus('DRAFT');
        setNodes(emptyGraphNodes(handleOpenActionForm, null, false));
        setEdges([]);

        setTimeout(() => {
          if (flowRef.current) {
            flowRef.current.fitView({ padding: 0.08 });
          }
        }, 100);
      } else if (targetMemberId && !isUserMutatedRef.current && !fulfilledPickRef.current) {
        const selected = Number(k);
        getFullMfoSet(
          targetMemberId,
          Number.isInteger(selected) && selected >= 0 && selected <= 4 ? selected : 0
        )
          .then((payload) => {
            setFullSet(payload);
            setDraftSet(JSON.parse(JSON.stringify(payload)));
            rebuildGraph(payload, {});
          })
          .catch((error) => {
            const message = toMfoUserMessage(error);
            setErr(message);
            mfoToast.error(message);
          });
      }
    }
  }, [authLoading, fulfill, handleOpenActionForm, k, location.key, location.state, navigate, rebuildGraph, searchParams, routeTicketId, targetMemberId, user, setEdges, setNodes]);

  const handleNodeDragStop = useCallback(
    (event, draggedNode) => {
      if (isReadOnly || profileModeRef.current) return;
      const depth = Number(draggedNode?.data?.depth ?? 0);
      const lockedY = depth * 310;

      setNodes((prevNodes) =>
        prevNodes.map((n) => {
          if (n.id === draggedNode.id) {
            return {
              ...n,
              position: {
                x: draggedNode.position.x,
                y: lockedY,
              },
            };
          }
          return n;
        })
      );
    },
    [isReadOnly, setNodes]
  );

  const triggerAddSpouseDialog = (payloadInfo) => {
    const targetNodeId = payloadInfo?.nodeId;
    const currentNode = nodes.find((n) => n.id === targetNodeId);
    const currentTabs = Array.isArray(currentNode?.data?.tabs) ? currentNode.data.tabs : [];
    
    const existingOrders = currentTabs.map((t) => Number(t.order ?? 1));
    let suggestedOrder = 1;
    while (existingOrders.includes(suggestedOrder)) {
      suggestedOrder += 1;
    }

    setSelectedSpouseOrder(String(suggestedOrder));
    setRelationMode('spouse');
    setRelationPicked([]);
    setRelationNewCount('0');
    setPendingSpouseNodeInfo(payloadInfo);
    setShowSpouseOrderModal(true);
  };

  const executeAddChildWithRelation = () => {
    if (!pendingSpouseNodeInfo) return;
    const targetDepth = Number(pendingSpouseNodeInfo.depth);
    const targetNodeId = pendingSpouseNodeInfo.nodeId;
    const childDepth = targetDepth + 1;
    if (childDepth > 4) { mfoToast.error('Khung chỉ có năm đời.'); return; }
    const parentNode = nodes.find((n) => n.id === targetNodeId);
    const newChildId = `draft-child-${Date.now()}`;
    const known = relationCouple && relationCouple !== 'unknown';
    const coupleTab = (parentNode?.data?.tabs || []).find((tab) => tab.unionId === relationCouple);
    const newChildNode = {
      id: newChildId, type: 'familyCouple', position: { x: (parentNode?.position?.x ?? 40) + 30, y: childDepth * 310 }, style: { width: 240 },
      data: { id: newChildId, treeId: newChildId, depth: childDepth, clanName: `Con đời ${childDepth} (Xin tạo)`, partnerName: null, unassignedCount: 0, tabs: [], isAnonymous: false, originSource: 'from_draft_child', parentUnionKey: relationCouple || 'unknown', parentMemberId: parentNode?.data?.clan?.id || null, spouseMemberId: coupleTab?.partner?.id || null, siblingSeq: relationSibling || 1, onOpenActionForm: handleOpenActionForm },
    };
    const sourceHandle = known ? `union:${relationCouple}:children` : 'owner:unassigned';
    setNodes((prev) => [
      ...prev.filter((n) => !(n.type === 'emptyNode' && Number(n.data?.depth) === childDepth)),
      newChildNode,
    ]);
    if (targetNodeId) requestAnimationFrame(() => setEdges((prev) => [...prev, { id: `edge-${targetNodeId}-${newChildId}`, type: 'smoothstep', source: targetNodeId, target: newChildId, sourceHandle, style: known ? { stroke: '#6366f1', strokeWidth: 2 } : { stroke: '#f59e0b', strokeWidth: 2, strokeDasharray: '4 4' } }]));
    setShowSpouseOrderModal(false);
    setPendingSpouseNodeInfo(null);
  };

  const executeAddSpouseWithOrder = () => {
    if (!pendingSpouseNodeInfo) return;
    const { nodeId: targetNodeId, treeId: targetTreeId } = pendingSpouseNodeInfo;
    const newUnionId = `union-draft-${Date.now()}`;
    const parsedOrder = parseInt(String(selectedSpouseOrder || "").replace(/\D/g, ""), 10);
    const chosenOrder = Number.isInteger(parsedOrder) && parsedOrder >= 1 ? parsedOrder : 1;

    isUserMutatedRef.current = true;

    setNodes((prevNodes) =>
      prevNodes.map((n) => {
        if (n.id === targetNodeId || (targetTreeId && n.data?.treeId === targetTreeId)) {
          const currentTabs = Array.isArray(n.data?.tabs) ? n.data.tabs : [];
          const newTab = {
            unionId: newUnionId,
            order: chosenOrder,
            status: 'DANG_KET_HON',
            partnerName: `Vợ/Chồng lần ${chosenOrder} (Xin tạo)`,
            childCount: 0,
          };

          const updatedTabs = [...currentTabs, newTab].sort(
            (a, b) => Number(a.order ?? 99) - Number(b.order ?? 99)
          );

          return {
            ...n,
            data: {
              ...n.data,
              activeUnionId: newUnionId,
              tabs: updatedTabs,
              hasPartner: true,
            },
          };
        }
        return n;
      })
    );

    const parent = nodes.find((n) => n.id === targetNodeId);
    const childDepth = Number(parent?.data?.depth || 0) + 1;
    const parsedNewCount = parseInt(String(relationNewCount || "").replace(/\D/g, ""), 10);
    const safeNewCount = Number.isInteger(parsedNewCount) && parsedNewCount > 0 ? Math.min(parsedNewCount, 99) : 0;
    if (safeNewCount > 0 && childDepth > 4) {
      mfoToast.warning('Người này đang ở Đời 4 (đời cuối của khung 5 đời) nên không thể thêm con ở Đời dưới.');
    }
    if (childDepth <= 4 && safeNewCount > 0) {
      const made = Array.from({ length: safeNewCount }, (_, index) => {
        const id = `draft-child-${Date.now()}-${index}`;
        return { id, type: 'familyCouple', position: { x: (parent?.position?.x ?? 40) + 30 + index * 40, y: childDepth * 310 }, style: { width: 240 }, data: { id, treeId: id, depth: childDepth, clanName: `Con đời ${childDepth} (Xin tạo)`, partnerName: null, unassignedCount: 0, tabs: [], isAnonymous: false, originSource: 'from_draft_child', parentUnionKey: newUnionId, siblingSeq: index + 1, onOpenActionForm: handleOpenActionForm } };
      });
      setNodes((prev) => [
        ...prev.filter((n) => !(n.type === 'emptyNode' && Number(n.data?.depth) === childDepth)),
        ...made,
      ]);
      requestAnimationFrame(() => requestAnimationFrame(() => { setEdges((prev) => [...prev, ...made.map((child) => ({ id: `edge-${targetNodeId}-${child.id}`, type: 'smoothstep', source: targetNodeId, target: child.id, sourceHandle: `union:${newUnionId}:children`, style: { stroke: '#6366f1', strokeWidth: 2 } }))]); remeasure(targetNodeId); }));
    }

    if (relationPicked.length) {
      setNodes((prev) => prev.map((node) => relationPicked.includes(node.id) ? { ...node, data: { ...node.data, parentUnionKey: newUnionId } } : node));
      setActiveUnionByTreeId((old) => ({ ...old, [targetTreeId || targetNodeId]: newUnionId }));
      window.setTimeout(() => {
        setEdges((prev) => {
          const extra = relationPicked.filter((childId) => !prev.some((edge) => edge.target === childId && edge.sourceHandle === `union:${newUnionId}:children`)).map((childId) => ({
            id: `edge-${targetNodeId}-${childId}-${newUnionId}`,
            type: 'smoothstep',
            source: targetNodeId,
            target: childId,
            sourceHandle: `union:${newUnionId}:children`,
            data: { unionId: newUnionId },
            style: { stroke: '#6366f1', strokeWidth: 2 },
          }));
          return extra.length ? [...prev, ...extra] : prev;
        });
        remeasure(targetNodeId);
      }, 200);
    }
    mfoToast.success(`Đã bổ sung cụm hôn phối lần thứ ${chosenOrder}.`);
    setShowSpouseOrderModal(false);
    setPendingSpouseNodeInfo(null);
  };

  const handleNodeAction = useCallback(
    (actionType, payloadInfo) => {
      if (isReadOnly) {
        mfoToast.warning('Hồ sơ nhánh phả hệ đã đóng băng. Không thể thực hiện thao tác!');
        return;
      }

      const targetDepth = Number(payloadInfo?.depth);
      const targetNodeId = payloadInfo?.nodeId;
      setActiveActionNode(null);

      isUserMutatedRef.current = true;

      switch (actionType) {
        // <2026-12-04T14:55:00+07:00> UAT-Bug6: Khóa Đời 0 khi EP_LOCKED và truyền excludeIds cấm chọn lại Đời 0 / thành viên đã có trên cây
        case 'SELECT_MEMBER': {
          if ((isContextLockedSeed || seedContextInfo?.mode === 'EP_LOCKED') && Number(targetDepth) === 0) {
            mfoToast.warning('Đời 0 đã được khóa cố định vào hồ sơ của bác trên Sổ Họ.');
            return;
          }
          const excludedIds = Array.from(
            new Set(
              [
                targetMemberId,
                originId,
                seedContextInfo?.line0Prefill?.originMemberId,
                ...nodes.map((n) => n?.data?.clan?.id).filter(Boolean),
              ]
                .filter(Boolean)
                .map(String)
            )
          );
          // <2026-12-04T15:52:00+07:00> Mục đích: Sao lưu toàn bộ trạng thái Canvas đang vẽ trước khi điều hướng sang trang tìm kiếm (UAT-Bug7).
          try {
            sessionStorage.setItem('mfo.assignLine', String(targetDepth));
            sessionStorage.setItem('mfo.excludeMemberIds', JSON.stringify(excludedIds));
            sessionStorage.setItem(
              'mfo.workingCanvasBackup',
              JSON.stringify({
                draftTicketId: currentDraftTicketId || searchParams.get('draft') || searchParams.get('ticket_id') || routeTicketId || null,
                targetMemberId,
                originId,
                k,
                lines,
                lotMode,
                lotTitle,
                sourceCitation,
                line0Draft,
                seedContextInfo,
                grantInfo,
                fullSet,
                draftSet,
                activeUnionByTreeId,
                collapsedIds,
                isUserMutated: isUserMutatedRef.current,
                nodes: nodes.map((n) => ({
                  id: n.id,
                  type: n.type,
                  position: n.position,
                  style: n.style,
                  data: {
                    ...n.data,
                    onOpenActionForm: undefined,
                    onTabChange: undefined,
                  },
                })),
                edges,
              })
            );
          } catch {}
          const openTicket = currentDraftTicketId || searchParams.get('draft') || searchParams.get('ticket_id') || routeTicketId;
          const back = '/op/mfo/plans/new?line=' + targetDepth + (openTicket ? '&draft=' + openTicket : '');
          const excludeParam = excludedIds.length ? `&excludeIds=${encodeURIComponent(excludedIds.join(','))}` : '';
          navigate(
            `/op/members/search?preset=origin&line=${targetDepth}${excludeParam}&returnTo=${encodeURIComponent(back)}`
          );
          break;
        }

        case 'ADD_CHILD': {
          const parentForChild = nodes.find((n) => n.id === targetNodeId);
          const childTabs = Array.isArray(parentForChild?.data?.tabs) ? parentForChild.data.tabs : [];
          setRelationMode('child');
          setRelationCouple(parentForChild?.data?.activeUnionId || childTabs[0]?.unionId || 'unknown');
          setRelationSibling(1);
          setPendingSpouseNodeInfo(payloadInfo);
          setShowSpouseOrderModal(true);
          return;
        }

        case 'CANCEL_CHILD': {
          if (!String(targetNodeId || '').startsWith('draft-child-')) {
            mfoToast.warning('Chỉ huỷ được con nháp vừa xin tạo.');
            return;
          }
          const hasLower = edges.some((e) => e.source === targetNodeId && String(e.target).startsWith('draft-child-'));
          if (hasLower) {
            mfoToast.warning('Hãy huỷ con nháp phía dưới trước.');
            return;
          }
          setNodes((prev) => {
            const nextNodes = prev.filter((n) => n.id !== targetNodeId);
            const remainingAtDepth = nextNodes.filter(
              (n) => n.type !== 'emptyNode' && Number(n.data?.depth) === targetDepth
            );
            if (remainingAtDepth.length === 0) {
              const rootDepth = Number(
                fullSet?.resolved_root?.root_canvas_depth ?? fullSet?.origin?.root_canvas_depth
              );
              nextNodes.push({
                id: `empty-${targetDepth}`,
                type: 'emptyNode',
                position: { x: 40, y: targetDepth * 310 },
                style: { width: 180, height: 80 },
                data: {
                  depth: targetDepth,
                  isReadOnly: false,
                  onOpenActionForm: handleOpenActionForm,
                  label:
                    Number.isInteger(rootDepth) && targetDepth < rootDepth
                      ? 'Chưa có tổ tiên'
                      : `Đời ${targetDepth}`,
                },
              });
            }
            return nextNodes;
          });
          setEdges((prev) => prev.filter((e) => e.source !== targetNodeId && e.target !== targetNodeId));
          mfoToast.success('Đã huỷ con nháp và gỡ cạnh.');
          break;
        }

        case 'CANCEL_SPOUSE': {
          const owner = nodes.find((n) => n.id === targetNodeId);
          const tabs = Array.isArray(owner?.data?.tabs) ? owner.data.tabs : [];
          const draftTabs = tabs.filter((tab) => String(tab.unionId).startsWith('union-draft-'));
          if (!draftTabs.length) {
            mfoToast.warning('Node này không có vợ/chồng xin tạo để huỷ.');
            return;
          }
          const removeId = draftTabs[draftTabs.length - 1].unionId;
          setNodes((prev) => prev.map((n) => {
            if (n.id === targetNodeId) {
              const nextTabs = (n.data?.tabs || []).filter((tab) => tab.unionId !== removeId);
              const nextActive = n.data?.activeUnionId === removeId ? (nextTabs[0]?.unionId || null) : n.data?.activeUnionId;
              return { ...n, data: { ...n.data, tabs: nextTabs, activeUnionId: nextActive, hasPartner: nextTabs.length > 0 } };
            }
            if (n.data?.parentUnionKey === removeId) return { ...n, data: { ...n.data, parentUnionKey: 'unknown' } };
            return n;
          }));
          setEdges((prev) => prev.map((edge) => {
            if (edge.source !== targetNodeId || edge.sourceHandle !== `union:${removeId}:children`) return edge;
            return { ...edge, sourceHandle: 'owner:unassigned', style: { stroke: '#f59e0b', strokeWidth: 2, strokeDasharray: '4 4' } };
          }));
          const backTo = (tabs.filter((tab) => tab.unionId !== removeId)[0] || {}).unionId || null;
          const treeKey = owner?.data?.treeId || targetNodeId;
          setActiveUnionByTreeId((old) => ({ ...old, [treeKey]: backTo }));
          mfoToast.success('Đã huỷ vợ/chồng xin tạo.');
          break;
        }

        // <2026-12-04T14:40:00+07:00> UAT-Bug5: Chỉ cho phép khai khuyết danh trên ô trống hoặc con nháp (giữ nguyên node ID & edges)
        case 'MARK_ANONYMOUS': {
          if (Number(targetDepth) === 0 && (isContextLockedSeed || seedContextInfo?.mode === 'EP_LOCKED')) {
            mfoToast.warning('Đời 0 đã được khóa cố định vào hồ sơ trên Sổ Họ, không thể đặt khuyết danh.');
            return;
          }
          const targetNode = nodes.find((n) => n.id === targetNodeId);
          const isTargetEmpty = payloadInfo?.isEmptyNode || targetNode?.type === 'emptyNode';
          const isTargetDraftChild = String(targetNodeId || '').startsWith('draft-child-');

          if (!isTargetEmpty && !isTargetDraftChild) {
            mfoToast.warning('Không thể đặt khuyết danh đè lên thành viên đã có trên Sổ Họ.');
            return;
          }

          // <2026-12-04T16:25:00+07:00> UAT-Bug8: Cấm khai khuyết danh trên ô trống ở Đời 1..4 (chỉ Đời 0 khởi thủy hoặc node con đã có cha/mẹ)
          if (isTargetEmpty && Number(targetDepth) >= 1) {
            mfoToast.warning('Không thể khai khuyết danh trên ô trống ở Đời 1–4. Bác hãy thêm con từ cha/mẹ ở đời trên trước, rồi mới đánh dấu khuyết danh cho người con đó.');
            return;
          }

          if (isTargetDraftChild && targetNode) {
            setNodes((prev) => prev.map((n) => {
              if (n.id !== targetNodeId) return n;
              return {
                ...n,
                data: {
                  ...n.data,
                  prevClanName: n.data?.clanName || `Con đời ${targetDepth} (Xin tạo)`,
                  clanName: 'Khuyết danh',
                  isAnonymous: true,
                },
              };
            }));
            mfoToast.success(`Đã đánh dấu khuyết danh ở Đời ${targetDepth} và giữ nguyên kết nối gia đình.`);
            break;
          }

          const emptyId = targetNodeId || `empty-${targetDepth}`;
          const kdId = `kd-${targetDepth}-${Date.now()}`;
          setNodes((prev) => prev.map((n) => {
            if (n.id !== emptyId && !(n.type === 'emptyNode' && Number(n.data?.depth) === targetDepth)) return n;
            return {
              id: kdId,
              type: 'familyCouple',
              position: { x: n.position?.x ?? 40, y: targetDepth * 310 },
              style: { width: 240 },
              data: {
                id: kdId,
                treeId: kdId,
                depth: targetDepth,
                clanName: 'Khuyết danh',
                partnerName: null,
                unassignedCount: 0,
                tabs: [],
                isAnonymous: true,
                originSource: 'from_empty',
                onOpenActionForm: handleOpenActionForm,
              },
            };
          }));
          mfoToast.success(`Đã khai khuyết danh ở Đời ${targetDepth}.`);
          break;
        }

        // <2026-12-04T14:40:00+07:00> UAT-Bug5: Huỷ khuyết danh an toàn cho cả con nháp (giữ edges) và ô trống
        case 'CANCEL_ANONYMOUS': {
          const node = nodes.find((n) => n.id === targetNodeId);
          const isDraftChildNode = String(targetNodeId || '').startsWith('draft-child-');
          if (!node?.data?.isAnonymous || (node.data.originSource !== 'from_empty' && !isDraftChildNode)) {
            mfoToast.warning('Chỉ huỷ được khuyết danh vừa khai báo.');
            return;
          }

          if (isDraftChildNode) {
            setNodes((prev) => prev.map((n) => {
              if (n.id !== targetNodeId) return n;
              return {
                ...n,
                data: {
                  ...n.data,
                  clanName: n.data?.prevClanName || `Con đời ${targetDepth} (Xin tạo)`,
                  isAnonymous: false,
                },
              };
            }));
            mfoToast.success('Đã huỷ trạng thái khuyết danh và giữ nguyên kết nối.');
            break;
          }

          const hasDependentChildren = edges.some((e) => e.source === targetNodeId);
          if (hasDependentChildren) {
            mfoToast.warning('Đang có con nối phía dưới ô khuyết danh này. Hãy gỡ con phía dưới trước.');
            return;
          }

          setNodes((prev) => prev.map((n) => {
            if (n.id !== targetNodeId) return n;
            return {
              id: `empty-${targetDepth}`,
              type: 'emptyNode',
              position: { x: 40, y: targetDepth * 310 },
              style: { width: 180, height: 80 },
              data: {
                depth: targetDepth,
                isReadOnly: false,
                onOpenActionForm: handleOpenActionForm,
                label: `Đời ${targetDepth}`,
              },
            };
          }));
          setEdges((prev) => prev.filter((e) => e.source !== targetNodeId && e.target !== targetNodeId));
          mfoToast.success('Đã huỷ khai khuyết danh.');
          break;
        }

        case 'ADD_SPOUSE':
          triggerAddSpouseDialog(payloadInfo);
          break;

        default:
          break;
      }
    },
    [activeUnionByTreeId, collapsedIds, currentDraftTicketId, draftSet, edges, fullSet, grantInfo, handleOpenActionForm, isContextLockedSeed, isReadOnly, k, line0Draft, lines, lotMode, lotTitle, navigate, nodes, originId, routeTicketId, searchParams, seedContextInfo, setEdges, setNodes, sourceCitation, targetMemberId]
  );

  const handlePointerDown = (e) => {
    e.stopPropagation();
    isDraggingRef.current = true;
    dragStartRef.current = { x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y };
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    setDragOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handlePointerUp = (e) => {
    if (isDraggingRef.current) {
      e.stopPropagation();
      isDraggingRef.current = false;
    }
  };

  const fittedOnceRef = useRef(false);
  useEffect(() => {
    if (fittedOnceRef.current || profileModeRef.current || !nodes.length || !flowRef.current) return;
    fittedOnceRef.current = true;
    const timer = setTimeout(() => {
      flowRef.current?.fitView({ padding: 0.08, duration: 300, includeHiddenNodes: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [nodes]);

  const extractCurrentPayload = () => {
    const draftChildren = nodes
      .filter((n) => n.id && String(n.id).startsWith('draft-child-'))
      .map((n) => {
        const parentEdge = edges.find((e) => e.target === n.id);
        return {
          id: n.id,
          parent_node_id: parentEdge ? parentEdge.source : '',
          depth: Number(n.data?.depth ?? 0),
          label: n.data?.clanName || 'Con nháp',
          link: parentEdge ? parentEdge.sourceHandle : 'owner:unassigned',
          parent_union_key: n.data?.parentUnionKey || null,
          parent_member_id: n.data?.parentMemberId || null,
          spouse_member_id: n.data?.spouseMemberId || null,
          sibling_seq: 
            n.data?.siblingSeq || 
            (profileDelta.draft_children || []).find(c => c.id === n.id)?.sibling_seq || 
            profileStaging[n.id]?.sibling_seq || 
            profileStaging[n.id]?.child_order || 
            null,
        };
      });

    const draftSpouses = [];
    nodes.forEach((n) => {
      const tabs = Array.isArray(n.data?.tabs) ? n.data.tabs : [];
      tabs.forEach((tab) => {
        if (String(tab.unionId).startsWith('union-draft-')) {
          draftSpouses.push({
            union_id: tab.unionId,
            owner_node_id: n.id,
            partner_name: tab.partnerName || 'Vợ/Chồng (Xin tạo)',
            owner_marriage_order: Number(tab.order ?? 1),
          });
        }
      });
    });

    const nodePositionsX = {};
    nodes.forEach((n) => {
      if (n.position && typeof n.position.x === 'number') {
        nodePositionsX[n.id] = n.position.x;
      }
    });

    const graphSnapshot = {
      full_set_revision: fullSet?.revision || '',
      viewport: flowRef.current ? flowRef.current.getViewport() : { x: 0, y: 0, zoom: 1 },
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: {
          depth: n.data?.depth,
          clanName: n.data?.clanName,
          clan: n.data?.clan ? { id: n.data.clan.id } : null,
          partnerName: n.data?.partnerName,
          activeUnionId: n.data?.activeUnionId,
          unassignedCount: n.data?.unassignedCount,
          isTarget: n.data?.isTarget,
          isAnonymous: n.data?.isAnonymous,
          originSource: n.data?.originSource,
          tabs: n.data?.tabs,
          siblingSeq: n.data?.siblingSeq || null,
        },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        type: e.type,
        style: e.style,
      })),
    };

    const draftPayloadTemp = {
      target_member_id: targetMemberId,
      selected_canvas_depth: Number(k),
      lines,
      canvas_delta: {
        draft_children: draftChildren,
        draft_spouses: draftSpouses,
        assigned_children: edges
          .filter((edge) => String(edge.sourceHandle || '').startsWith('union:union-draft-'))
          .map((edge) => {
            const child = nodes.find((node) => node.id === edge.target);
            if (!child || String(child.id).startsWith('draft-child-')) return null;
            return {
              member_id: child.data?.clan?.id || child.id,
              union_id: String(edge.sourceHandle).split(':')[1],
              sibling_seq: child.data?.siblingSeq || null,
            };
          })
          .filter(Boolean),
        node_positions_x: nodePositionsX,
      },
    };

    const initScs = diffDraftAgainstInit(draftPayloadTemp);

    return {
      target_member_id: targetMemberId,
      selected_canvas_depth: Number(k),
      lines,
      canvas_delta: draftPayloadTemp.canvas_delta,
      graph_snapshot: graphSnapshot,
      hold_member_ids: Array.isArray(fullSet?.hold_member_ids) && fullSet.hold_member_ids.length
        ? fullSet.hold_member_ids
        : (Array.isArray(fullSet?.nodes) ? fullSet.nodes.map((node) => node && node.id).filter(Boolean) : []),
      init_scs: initScs,
      diff_summary: initScs,
      updated_at: currentDraftUpdatedAt || null,
    };
  };

  const hasCanvasChanges = useMemo(() => {
    if (isReadOnly) return false;
    if (isUserMutatedRef.current) return true;
    if (targetMemberId) return true;
    if (lotMode !== 'ANCHORED' && String(line0Draft.full_name || '').trim()) return true;

    try {
      const payload = extractCurrentPayload();
      const diffs = diffDraftAgainstInit(payload);
      return diffs.some((d) => d.text && d.text !== 'Không thêm gì.');
    } catch {
      return false;
    }
  }, [nodes, edges, lines, targetMemberId, isReadOnly]);

  async function handleSaveDraft() {
    if (isGate2) { await handleSaveProfile(); return; }
    if (isReadOnly) {
      mfoToast.warning('Hồ sơ nhánh phả hệ ở trạng thái đóng băng. Không thể lưu nháp!');
      return;
    }
    if (!hasCanvasChanges) {
      mfoToast.warning('Khung ban đầu chưa có biến động mới để lưu nháp!');
      return;
    }
    if (lotMode === 'ANCHORED' && !targetMemberId) {
      mfoToast.error('Hãy bấm một ô và chọn người từ sổ trước khi lưu.');
      return;
    }
    if ((lotMode === 'UNANCHORED' || lotMode === 'CLAN_SETUP') && !String(line0Draft.full_name || '').trim()) {
      mfoToast.error('Vui lòng nhập họ tên người đứng đầu nhánh (Đời 0) trước khi lưu.');
      return;
    }

    try {
      setBusy(true);
      const payload = extractCurrentPayload();
      const res = await savePlanDraft({
        ...payload,
        source_onboarding_case_id: sourceOnboardingCaseId || undefined,
        lot_mode: lotMode,
        lot_title: lotTitle.trim() || null,
        source_citation: sourceCitation.trim() || null,
        line0_draft_node: lotMode === 'ANCHORED' ? null : {
          ...line0Draft,
          full_name: String(line0Draft.full_name || '').trim(),
          birth_year: line0Draft.birth_year ? Number(line0Draft.birth_year) : null,
        },
        ticket_id: currentDraftTicketId || searchParams.get('draft') || null,
      });

      const returnedTicket = res?.data?.ticket || res?.ticket;
      const returnedUpdatedAt = res?.data?.updated_at || res?.updated_at;

      if (returnedTicket?.id) {
        setCurrentDraftTicketId(returnedTicket.id);
        navigate(`/op/mfo/plans/new?draft=${returnedTicket.id}`, { replace: true });
      }
      if (returnedUpdatedAt) setCurrentDraftUpdatedAt(returnedUpdatedAt);
      if (returnedTicket?.expires_at) setExpiresAt(returnedTicket.expires_at);

      mfoToast.success(MFO_USER_SUCCESS.SAVE_PLAN);
    } catch (error) {
      mfoToast.error(toMfoUserMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitPlan() {
    const isAlreadyApprovedGate1 = profileFlags.plan_ok === true || String(proposalStatus).toUpperCase() === 'APPROVED';
    
    if (isGate2 || isAlreadyApprovedGate1) { 
      await handleSubmitProfiles(); 
      return; 
    }

    if (isReadOnly) {
      mfoToast.warning('Hồ sơ nhánh phả hệ ở trạng thái đóng băng. Không thể gửi lại!');
      return;
    }
    if (lotMode === 'ANCHORED' && !hasCanvasChanges) {
      mfoToast.warning('Khung ban đầu chưa có biến động mới để trình duyệt!');
      return;
    }
    if ((lotMode === 'UNANCHORED' || lotMode === 'CLAN_SETUP') && !String(line0Draft.full_name || '').trim()) {
      setErr('Vui lòng nhập họ tên người đứng đầu nhánh (Đời 0) cho lô 5 đời chưa gắn điểm neo.');
      return;
    }

    const effectiveOriginId = lotMode === 'ANCHORED'
      ? (getOriginMemberIdForSubmission(viewFocusResult) ||
        originId ||
        lines.find((line) => line?.member_id)?.member_id ||
        myMemberId)
      : null;

    const parsedK = Number(k);
    if ((lotMode === 'ANCHORED' && !effectiveOriginId) || !Number.isInteger(parsedK) || parsedK < 0 || parsedK > 4) {
      setErr('Chưa xác định đủ thành viên gốc hoặc đời đã chọn.');
      return;
    }

    try {
      setBusy(true);
      setErr('');

      const fullPayload = extractCurrentPayload();
      const normalizedLine0Draft = lotMode === 'ANCHORED' ? null : {
        ...line0Draft,
        full_name: String(line0Draft.full_name || '').trim(),
        birth_year: line0Draft.birth_year ? Number(line0Draft.birth_year) : null,
      };

      const response = await createPlan({
        ticket_id: currentDraftTicketId || searchParams.get('draft') || null,
        source_onboarding_case_id: sourceOnboardingCaseId || undefined,
        lot_mode: lotMode,
        lot_title: lotTitle.trim() || null,
        source_citation: sourceCitation.trim() || null,
        line0_draft_node: normalizedLine0Draft,
        target_member_id: lotMode === 'ANCHORED' ? targetMemberId : null,
        requester_user_id: user?.id || null,
        origin_member_id: effectiveOriginId,
        k: parsedK,
        note: null,
        lines: lotMode === 'ANCHORED'
          ? sanitizeLines(lines, { originId: effectiveOriginId, k: parsedK })
          : empty5Lines(),
        canvas_delta: fullPayload.canvas_delta,
        hold_member_ids: fullPayload.hold_member_ids,
        graph_snapshot: fullPayload.graph_snapshot,
        init_scs: fullPayload.init_scs,
        diff_summary: fullPayload.diff_summary,
      });

      const resData = response?.data?.data || response?.data || response;
      const isSuccess = response?.status === 'success' || response?.status === 200 || response?.status === 201 || resData?.ticket?.id;

      if (isSuccess) {
        const ticketId = resData?.ticket?.id || resData?.id || currentDraftTicketId;
        mfoToast.success(MFO_USER_SUCCESS.SUBMIT_PLAN);
        clearPickCache();
        navigate(ticketId ? `/op/mfo/plans/${ticketId}` : '/op', { replace: true });
      } else {
        setErr(resData?.message || 'Có lỗi xảy ra khi nộp hồ sơ nhánh phả hệ.');
      }
    } catch (error) {
      const message = toMfoUserMessage(error);
      setErr(message);
      mfoToast.error(message);
    } finally {
      setBusy(false);
    }
  }

  const profileItems = useMemo(() => getProfileItems(profileDelta), [profileDelta]);

  profileOpenRef.current = (payload) => {
    const childId = payload.nodeId;
    const parentEdge = edges.find((e) => e.target === childId);
    const siblingsOfSameParent = edges
      .filter((e) => e.source === parentEdge?.source && String(e.target).startsWith('draft-child-'))
      .map((e) => e.target);
    const autoIndex = siblingsOfSameParent.indexOf(childId);

    const calculatedSeq =
      profileStaging[childId]?.sibling_seq ||
      profileStaging[childId]?.child_order ||
      (profileDelta.draft_children || []).find((c) => String(c.id) === String(childId))?.sibling_seq ||
      payload.siblingSeq ||
      nodes.find((n) => n.id === childId)?.data?.siblingSeq ||
      (autoIndex >= 0 ? autoIndex + 1 : 1);

    const choices = profileItems.filter((item) => String(item.nodeId) === String(payload.nodeId));
    if (choices.length === 1) {
      const activeChoice = { 
        ...choices[0], 
        siblingSeq: choices[0].siblingSeq || calculatedSeq 
      };
      
      if (!profileStaging[childId]?.sibling_seq && !profileStaging[childId]?.child_order) {
        setProfileStaging((old) => ({
          ...old,
          [childId]: {
            ...(old[childId] || {}),
            sibling_seq: calculatedSeq,
            child_order: calculatedSeq,
          },
        }));
      }

      setSelectedProfile(activeChoice);
    } else if (choices.length > 1) {
      setProfileChoices(
        choices.map((item) => ({
          ...item,
          siblingSeq: item.siblingSeq || calculatedSeq,
          label: profileStaging[item.key]?.full_name || item.label,
        }))
      );
    } else if (payload.isAnonymous) {
      setProfileAlarm(toMfoUserMessage({ code: 'MFO_SMP_INCOMPLETE' }));
    }
  };

  const canvasNodes = useMemo(() => nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      isReadOnly,
      onOpenActionForm: isReadOnly ? () => {} : (node.data?.onOpenActionForm || handleOpenActionForm),
      activeUnionId: activeUnionByTreeId[node.data?.treeId] || node.data?.activeUnionId,
      onTabChange: (treeId, unionId) => { setActiveUnionByTreeId((old) => old[treeId] === unionId ? old : { ...old, [treeId]: unionId }); remeasure(treeId); },
      hasChildren: edges.some((edge) => edge.source === node.id),
      collapsed: Boolean(collapsedIds[node.id]),
      onToggleChildren: (nodeId) => setCollapsedIds((old) => ({ ...old, [nodeId]: !old[nodeId] })),
    },
  })), [nodes, edges, activeUnionByTreeId, collapsedIds, isReadOnly, handleOpenActionForm]);

  const hiddenChildIds = useMemo(() => {
    const hidden = new Set();
    const walk = (id) => {
      edges.filter((edge) => edge.source === id).forEach((edge) => {
        if (hidden.has(edge.target)) return;
        hidden.add(edge.target);
        walk(edge.target);
      });
    };
    Object.keys(collapsedIds).filter((id) => collapsedIds[id]).forEach(walk);
    return hidden;
  }, [edges, collapsedIds]);

  const canvasEdges = useMemo(() => {
    const activeOf = (node) => activeUnionByTreeId[node?.data?.treeId] || node?.data?.activeUnionId;
    const byPair = new Map();
    edges.forEach((edge) => {
      const parent = nodes.find((node) => node.id === edge.source);
      const active = activeOf(parent);
      const belongsToOpen = Boolean(active) && (edge.sourceHandle === `union:${active}:children` || edge.data?.unionId === active);
      const drawn = belongsToOpen
        ? { ...edge, sourceHandle: `union:${active}:children`, style: { stroke: '#6366f1', strokeWidth: 2 } }
        : { ...edge, sourceHandle: 'owner:unassigned', style: { stroke: '#f59e0b', strokeWidth: 2, strokeDasharray: '4 4' } };
      const key = `${edge.source}:${edge.target}`;
      if (!byPair.has(key) || belongsToOpen) byPair.set(key, drawn);
    });
    return [...byPair.values()];
  }, [edges, nodes, activeUnionByTreeId]);

  useEffect(() => {
    if (isGate2) return;
    remeasure();
  }, [edges, activeUnionByTreeId, isGate2]);

  // <2026-10-30T23:15:00+07:00> Vá Bug 19: Bổ sung hasChildren, collapsed, onToggleChildren vào profileDisplayNodes
  const profileDisplayNodes = useMemo(() => {
    if (!isGate2) return nodes;
    return projectProfiles(nodes, profileStaging).map((node) => ({
      ...node,
      draggable: false,
      data: {
        ...node.data,
        isReadOnly: node.type === 'emptyNode',
        activeUnionId: activeUnionByTreeId[node.data?.treeId] || node.data?.activeUnionId,
        onOpenActionForm: handleOpenActionForm,
        hasChildren: edges.some((edge) => edge.source === node.id),
        collapsed: Boolean(collapsedIds[node.id]),
        onToggleChildren: (nodeId) => setCollapsedIds((old) => ({ ...old, [nodeId]: !old[nodeId] })),
      },
    }));
  }, [isGate2, nodes, profileStaging, activeUnionByTreeId, handleOpenActionForm, edges, collapsedIds]);

  async function persistProfiles(items) {
    const incoming = Object.fromEntries(items.map((item) => [item.key, cleanProfile(profileStaging[item.key] || {}, item.kind)]));
    const response = await saveStaging(currentDraftTicketId, incoming);
    const stored = stagingDataOf(response);
    if (!stored || items.some((item) => stored[item.key]?.is_clan !== incoming[item.key].is_clan)) {
      throw { code: 'MFO_CLAN_UNCONFIRMED' };
    }
    setSavedProfileStaging((old) => ({ ...old, ...stored }));
    setProfileStaging((old) => ({ ...old, ...Object.fromEntries(items.map((item) => [item.key, stored[item.key]])) }));
  }

  async function handleSaveProfile() {
    if (!isGate2 || profileLocked || busy || !currentDraftTicketId) return;
    const items = selectedProfile ? [selectedProfile] : profileItems.filter((item) => JSON.stringify(cleanProfile(profileStaging[item.key], item.kind)) !== JSON.stringify(cleanProfile(savedProfileStaging[item.key], item.kind)));
    if (!items.length) return;
    const error = items.map((item) => profileError(profileStaging[item.key], item.kind)).find(Boolean);
    if (error) { setProfileAlarm(toMfoUserMessage({ code: error })); return; }
    try {
      setBusy(true);
      await persistProfiles(items);
      setProfileAlarm('Đã lưu tờ khai.');
    } catch (error) { setProfileAlarm(toMfoUserMessage(error)); }
    finally { setBusy(false); }
  }

  async function handleSubmitProfiles() {
    if (!isGate2 || profileLocked || busy || !currentDraftTicketId) return;
    const error = submissionError(profileItems, profileStaging, nodes);
    if (error) { setProfileAlarm(toMfoUserMessage({ code: error })); return; }
    try {
      setBusy(true);
      const changed = profileItems.filter((item) => JSON.stringify(cleanProfile(profileStaging[item.key], item.kind)) !== JSON.stringify(cleanProfile(savedProfileStaging[item.key], item.kind)));
      if (changed.length) await persistProfiles(changed);
      await submitResult(currentDraftTicketId, {});
      setProfileFlags((old) => ({ ...old, result_submitted: true }));
      setProposalStatus('UNDER_REVIEW');
      setSelectedProfile(null); setProfileChoices([]);
      setProfileAlarm('Đã trình tờ khai. Xin chờ quyết định.');
    } catch (error) { setProfileAlarm(toMfoUserMessage(error)); }
    finally { setBusy(false); }
  }

  function closeProfile() {
    if (selectedProfile) setProfileStaging((old) => ({ ...old, [selectedProfile.key]: savedProfileStaging[selectedProfile.key] || {} }));
    setSelectedProfile(null); setProfileChoices([]);
  }

  const profileHasChanges = profileItems.some((item) => JSON.stringify(cleanProfile(profileStaging[item.key], item.kind)) !== JSON.stringify(cleanProfile(savedProfileStaging[item.key], item.kind)));
  const profileLabel = profileFlags.result_ok ? 'Đã ghi sổ' : proposalStatus === 'REJECTED' ? 'Tờ khai không được duyệt' : proposalStatus === 'NEEDS_REVISION' ? 'Tờ khai cần sửa' : profileLocked ? 'Tờ khai chờ duyệt' : 'Tờ khai đang soạn';

  if (authLoading || loadingTree)
    return (
      <div className="mx-auto flex w-full items-center justify-center bg-slate-50 p-6 text-center">
        <p className="text-base font-bold text-slate-600">Đang tải sơ đồ nhánh phả hệ...</p>
      </div>
    );

  const getActionFormStyle = () => {
    if (!activeActionNode?.rect) return {};
    const { rect } = activeActionNode;
    const top = rect.bottom + 8;
    const left = rect.left + rect.width / 2;
    const windowHeight = window.innerHeight;
    const isNearBottom = top + 260 > windowHeight;

    const baseTop = isNearBottom ? Math.max(16, rect.top - 270) : top;
    const baseLeft = Math.max(160, Math.min(window.innerWidth - 160, left));

    return {
      position: 'fixed',
      top: baseTop,
      left: baseLeft,
      transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px) scale(${zoomScale})`,
      transformOrigin: 'top center',
    };
  };

  return (
    <div className="mx-auto flex w-full flex-col bg-slate-50">
      {!inOpShell && <TenantHeader tenant={tenant} subtitle={isGate2 ? profileLabel : "Tạo nhánh phả hệ"} />}
      {!isGate2 && !isReadOnly && ((grantInfo.canCreateUnanchored && Number(grantInfo.remainingQuota || 0) > 0) || lotMode !== 'ANCHORED' || isContextLockedSeed) ? (
        <section className="mx-3 mt-3 rounded-3xl border border-indigo-200 bg-white p-3.5 shadow-sm space-y-2.5">
          {isContextLockedSeed && (
            <div
              role="status"
              data-testid="mfo-rap-seed-banner"
              className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-bold text-emerald-950 leading-relaxed"
            >
              {activeSeedMode === 'UN_EP'
                ? 'Chế độ nhánh riêng chưa nối vào Sổ Họ: Đã điền sẵn Đời 0 từ hồ sơ đăng ký (bác ghi chép từ trên xuống Đời 1 đến Đời 4).'
                : activeSeedMode === 'EP_LOCKED'
                  ? 'Điểm khởi đầu nhánh (Đời 0) đã được khóa cố định vào hồ sơ của bác trên Sổ Họ. Bác chỉ cần bổ sung vợ/chồng và con cháu từ Đời 1 đến Đời 4.'
                  : activeSeedMode === 'CLAN_SETUP'
                    ? 'Chế độ lập gia phả dòng họ mới: Bác có thể ghi chép cả đời trên lẫn đời dưới trong phạm vi 5 đời liên tục.'
                    : 'Đã nạp thông tin khởi đầu từ hồ sơ đăng ký.'}
            </div>
          )}
          {!isContextLockedSeed && (
            <>
              <p className="text-sm font-black text-slate-900">Điểm khởi đầu nhánh 5 đời (Đời 0)</p>
              <div className="grid grid-cols-1 gap-2">
                <label className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-sm font-bold cursor-pointer ${lotMode === 'ANCHORED' ? 'border-indigo-500 bg-indigo-50 text-indigo-950' : 'border-slate-200 text-slate-700'}`}>
                  <input
                    type="radio"
                    name="mfo-lot-mode"
                    checked={lotMode === 'ANCHORED'}
                    onChange={() => switchLotMode('ANCHORED')}
                  />
                  <span>Chọn người gốc đã có trên Sổ Họ (Mặc định)</span>
                </label>
                {((grantInfo.canCreateUnanchored && Number(grantInfo.remainingQuota || 0) > 0) || lotMode === 'UNANCHORED') && (
                  <label className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-sm font-bold cursor-pointer ${lotMode === 'UNANCHORED' ? 'border-amber-500 bg-amber-50 text-amber-950' : 'border-slate-200 text-slate-700'}`}>
                    <input
                      type="radio"
                      name="mfo-lot-mode"
                      checked={lotMode === 'UNANCHORED'}
                      onChange={() => switchLotMode('UNANCHORED')}
                    />
                    <span>Cần xác định điểm nối (Nhánh riêng chưa nối vào Sổ Họ • Còn {grantInfo.remainingQuota} lượt)</span>
                  </label>
                )}
              </div>
            </>
          )}

          {(lotMode === 'UNANCHORED' || (lotMode === 'CLAN_SETUP' && !targetMemberId)) && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3 space-y-2.5 text-sm">
              <p className="font-semibold text-amber-950">
                Nhánh riêng này chưa nối vào người gốc trên Sổ Họ. Sau khi Ban Quản trị xác nhận và ghép nối, bác mới có thể lập nhánh mới tiếp theo.
              </p>
              <label className="block font-semibold text-slate-800">
                Tên gợi nhớ nhánh (Bắt buộc)
                <input
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  placeholder="VD: Nhánh Cụ Lê Văn X - Chi Ất"
                  value={lotTitle}
                  onChange={(e) => setLotTitle(e.target.value)}
                />
              </label>
              <label className="block font-semibold text-slate-800">
                Nguồn sử liệu / Căn cứ
                <input
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  placeholder="VD: Gia phả chép tay năm 1998"
                  value={sourceCitation}
                  onChange={(e) => setSourceCitation(e.target.value)}
                />
              </label>
              <label className="block font-semibold text-slate-800">
                Họ tên người đứng đầu nhánh — Đời 0 (Bắt buộc)
                <input
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  placeholder="Nhập họ tên người cao nhất trong nhánh này"
                  value={line0Draft.full_name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setLine0Draft((old) => ({ ...old, full_name: nextName }));
                    if (nextName.trim()) {
                      isUserMutatedRef.current = true;
                      setNodes((prev) => {
                        const hasLine0 = prev.some((n) => n.id === 'line-0');
                        const line0Node = {
                          id: 'line-0',
                          type: 'familyCouple',
                          position: { x: 40, y: 0 },
                          style: { width: 240 },
                          data: {
                            id: 'line-0',
                            treeId: 'line-0',
                            depth: 0,
                            clanName: `${nextName.trim()} (Gốc chưa neo)`,
                            partnerName: null,
                            unassignedCount: 0,
                            tabs: [],
                            isAnonymous: false,
                            originSource: 'from_unanchored_line0',
                            onOpenActionForm: handleOpenActionForm,
                          },
                        };
                        if (hasLine0) {
                          return prev.map((n) => (n.id === 'line-0' ? line0Node : n));
                        }
                        return [
                          line0Node,
                          ...prev.filter((n) => !(n.type === 'emptyNode' && Number(n.data?.depth) === 0)),
                        ];
                      });
                    }
                  }}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block font-semibold text-slate-800">
                  Giới tính
                  <select
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                    value={line0Draft.gender}
                    onChange={(e) => setLine0Draft((old) => ({ ...old, gender: e.target.value }))}
                  >
                    <option value="NAM">Nam</option>
                    <option value="NU">Nữ</option>
                  </select>
                </label>
                <label className="block font-semibold text-slate-800">
                  Năm sinh
                  <input
                    inputMode="numeric"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                    placeholder="VD: 1910"
                    value={line0Draft.birth_year}
                    onChange={(e) => setLine0Draft((old) => ({ ...old, birth_year: e.target.value }))}
                  />
                </label>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {lotMode === 'ANCHORED' && !targetMemberId ? (
        <p className="mx-3 mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          Bấm một ô trên cây, rồi chọn người từ sổ.
        </p>
      ) : null}

      {expiresAt && !isReadOnly && (
        <div className="mx-3 mt-3 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700">
          Hạn của cửa này: {new Date(expiresAt).toLocaleString('vi-VN')}
        </div>
      )}
      
      {!isGate2 && (<>
      {proposalStatus === 'REJECTED' ? (
        <div className="mx-3 mt-3 flex flex-col gap-1 rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-xs font-black text-rose-950 shadow-sm">
          <div className="flex items-center gap-2">
            <XOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="uppercase text-[11px] tracking-wider text-rose-900">Nhánh phả hệ không được duyệt</span>
          </div>
          <p className="font-semibold text-slate-700 mt-0.5">
            Lý do: <span className="text-rose-900 italic">"{adminNote || 'Hồ sơ không hợp lệ.'}"</span>
          </p>
        </div>
      ) : isReadOnly ? (
        <div className="mx-3 mt-3 flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-black text-amber-950 shadow-sm">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Nhánh phả hệ đang chờ phê duyệt - Giao diện chỉ xem.</span>
        </div>
      ) : proposalStatus === 'NEEDS_REVISION' && (
        <div className="mx-3 mt-3 flex flex-col gap-1.5 rounded-2xl border border-rose-300 bg-rose-50/90 p-3.5 text-xs shadow-sm">
          <div className="flex items-center gap-2 text-rose-900 font-black">
            <Save className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="uppercase text-[11px] tracking-wider">Bút phê của Ban Quản trị:</span>
          </div>
          <p className="rounded-xl border border-rose-200 bg-white/90 p-2.5 font-medium text-slate-800 italic">
            "{adminNote || 'Yêu cầu hiệu chỉnh lại nhánh phả hệ theo ý kiến của ban quản trị.'}"
          </p>
          <p className="text-[11px] font-semibold text-rose-800/80">
            Bác hãy sửa lại thông tin các ô trên sơ đồ theo bút phê rồi bấm Trình lại.
          </p>
        </div>
      )}
      </>)}

      {isGate2 && adminNote ? <p className="mx-3 mt-3 rounded-2xl border bg-white p-3 text-sm text-slate-700">{adminNote}</p> : null}
      <main className="flex flex-1 flex-col gap-3 px-3 py-3 pb-28">
        <section className="rounded-3xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <p className="text-sm font-medium text-slate-800">{MFO_VOICE_SELF.whyFive}</p>
          <div className="mt-2">
            <AudioHelpButton text={MFO_VOICE_SELF.whyFive} label="Nghe" />
          </div>
        </section>

        {err ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-3 text-sm text-rose-800">{err}</p> : null}

        <div className="mb-2 flex justify-center">
          <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white p-1 shadow-sm">
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-lg font-bold" onClick={() => flowRef.current?.zoomIn?.()}>+</button>
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-sm font-bold" onClick={() => flowRef.current?.fitView?.({ padding: 0.08 })}>[ ]</button>
            <button type="button" className="min-h-10 min-w-10 rounded-lg text-lg font-bold" onClick={() => flowRef.current?.zoomOut?.()}>−</button>
          </div>
        </div>
        <div className="relative h-[calc(100vh-210px)] min-h-[520px] max-h-[680px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-inner">
          <ReactFlow
            nodes={(isGate2 ? profileDisplayNodes : canvasNodes).filter((node) => !hiddenChildIds.has(node.id))}
            edges={(isGate2 ? edges : canvasEdges).filter((edge) => !hiddenChildIds.has(edge.source) && !hiddenChildIds.has(edge.target))}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={handleNodeDragStop}
            onInit={(instance) => {
              flowRef.current = instance;
              window.setTimeout(() => instance.fitView({ padding: 0.08, includeHiddenNodes: true, duration: 0 }), 180);
            }}
            fitView={false}
            fitViewOptions={{ padding: 0.08, includeHiddenNodes: true }}
            minZoom={0.1}
            maxZoom={2.5}
            nodesDraggable={!isGate2 && !isReadOnly}
            nodesConnectable={false}
            elementsSelectable={isGate2 || !isReadOnly}
            panOnDrag={!isGate2}
            noPanClassName="nopan"
            panOnScroll={true}
            zoomOnScroll={true}
            zoomOnDoubleClick={false}
            zoomOnPinch={true}
            preventScrolling={false}
          >
            <Background color="#cbd5e1" gap={20} size={1} />
          </ReactFlow>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            className="min-h-12 px-3 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700 active:bg-slate-100"
            onClick={() => { try { sessionStorage.removeItem('mfo.workingCanvasBackup'); } catch {} navigate('/op'); }}
          >
            Quay lại
          </button>
          
          <button
            type="button"
            disabled={busy || (isGate2 ? profileLocked || !profileHasChanges : isReadOnly || (lotMode === 'ANCHORED' && !hasCanvasChanges))}
            className="min-h-12 flex-1 flex items-center justify-center gap-1.5 rounded-2xl border border-indigo-200 bg-indigo-50 px-3 text-sm font-extrabold text-indigo-800 hover:bg-indigo-100 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            onClick={handleSaveDraft}
          >
            <Save className="h-4 w-4 text-indigo-600" />
            <span>{isGate2 ? 'Lưu tờ khai' : isReadOnly ? 'Đã đóng băng' : 'Lưu nhánh phả hệ'}</span>
          </button>

          <button
            type="button"
            disabled={busy || (isGate2 ? profileLocked : isReadOnly || (lotMode === 'ANCHORED' && !hasCanvasChanges))}
            className="min-h-12 flex-1 rounded-2xl bg-indigo-600 px-3 text-sm font-black text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
            onClick={handleSubmitPlan}
          >
            {busy ? 'Đang gửi...' : isGate2 ? 'Trình tờ khai' : isReadOnly ? 'Đã trình' : 'Trình duyệt'}
          </button>
        </div>
      </main>

      {showSpouseOrderModal &&
        createPortal(
          <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-[360px] rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl animate-in fade-in zoom-in duration-150">
              <div className="flex items-center gap-2 text-indigo-900 border-b border-slate-100 pb-2 mb-3">
                <Heart className="h-5 w-5 text-rose-500" />
                <h3 className="text-sm font-black uppercase tracking-wider">{relationMode === 'child' ? 'Thêm con' : 'Thêm vợ hoặc chồng'}</h3>
            </div>
            {relationMode === 'spouse' ? (
              <div className="space-y-3">
                {/* <2026-12-04T11:36:00+07:00> UAT-IMP2 Dòng 1: 2 cột Lần kết hôn thứ + Stepper +/-1 (min 1, maxLength=2) */}
                <div className="grid grid-cols-[1fr_144px] items-center gap-2">
                  <label htmlFor="mfo-spouse-order-input" className="text-sm font-bold text-slate-800">
                    Lần kết hôn thứ:
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border-2 border-indigo-200 bg-indigo-50">
                    <button
                      type="button"
                      aria-label="Giảm lần kết hôn"
                      disabled={Number(selectedSpouseOrder || 1) <= 1}
                      onClick={() => {
                        const cur = parseInt(String(selectedSpouseOrder || '1').replace(/\D/g, ''), 10) || 1;
                        setSelectedSpouseOrder(String(Math.max(1, cur - 1)));
                      }}
                      className="flex min-h-[44px] w-11 shrink-0 items-center justify-center bg-white text-lg font-black text-indigo-900 hover:bg-indigo-100 active:bg-indigo-200 disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      id="mfo-spouse-order-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="1"
                      className="min-h-[44px] w-full min-w-0 bg-transparent px-1 text-center text-base font-black text-indigo-950 outline-none"
                      value={selectedSpouseOrder}
                      onChange={(e) => setSelectedSpouseOrder(e.target.value.replace(/\D/g, '').slice(0, 2))}
                      onBlur={() => {
                        const cur = parseInt(String(selectedSpouseOrder || '').replace(/\D/g, ''), 10);
                        setSelectedSpouseOrder(String(Number.isInteger(cur) && cur >= 1 ? cur : 1));
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Tăng lần kết hôn"
                      disabled={Number(selectedSpouseOrder || 1) >= 99}
                      onClick={() => {
                        const cur = parseInt(String(selectedSpouseOrder || '1').replace(/\D/g, ''), 10) || 1;
                        setSelectedSpouseOrder(String(Math.min(99, cur + 1)));
                      }}
                      className="flex min-h-[44px] w-11 shrink-0 items-center justify-center bg-white text-lg font-black text-indigo-900 hover:bg-indigo-100 active:bg-indigo-200 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* <2026-12-04T11:36:00+07:00> UAT-IMP2 Dòng 2: 2 cột Sinh ra bao nhiêu con? + Stepper +/-1 (min 0, maxLength=2) */}
                <div className="grid grid-cols-[1fr_144px] items-center gap-2">
                  <label htmlFor="mfo-spouse-children-count" className="text-sm font-bold text-slate-800">
                    Sinh ra bao nhiêu con?
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border-2 border-indigo-200 bg-indigo-50">
                    <button
                      type="button"
                      aria-label="Giảm số con"
                      disabled={Number(relationNewCount || 0) <= 0}
                      onClick={() => {
                        const cur = parseInt(String(relationNewCount || '0').replace(/\D/g, ''), 10) || 0;
                        setRelationNewCount(String(Math.max(0, cur - 1)));
                      }}
                      className="flex min-h-[44px] w-11 shrink-0 items-center justify-center bg-white text-lg font-black text-indigo-900 hover:bg-indigo-100 active:bg-indigo-200 disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      id="mfo-spouse-children-count"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="0"
                      className="min-h-[44px] w-full min-w-0 bg-transparent px-1 text-center text-base font-black text-indigo-950 outline-none"
                      value={relationNewCount}
                      onChange={(e) => setRelationNewCount(e.target.value.replace(/\D/g, '').slice(0, 2))}
                      onBlur={() => {
                        const cur = parseInt(String(relationNewCount || '').replace(/\D/g, ''), 10);
                        setRelationNewCount(String(Number.isInteger(cur) && cur >= 0 ? cur : 0));
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Tăng số con"
                      disabled={Number(relationNewCount || 0) >= 99}
                      onClick={() => {
                        const cur = parseInt(String(relationNewCount || '0').replace(/\D/g, ''), 10) || 0;
                        setRelationNewCount(String(Math.min(99, cur + 1)));
                      }}
                      className="flex min-h-[44px] w-11 shrink-0 items-center justify-center bg-white text-lg font-black text-indigo-900 hover:bg-indigo-100 active:bg-indigo-200 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* <2026-12-04T11:30:00+07:00> UAT-IMP2 Dòng 3: Ghi chú vị trí thêm con */}
                <p className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-900">
                  Số con này được thêm vào Đời dưới!
                </p>

                {/* Giữ nguyên danh sách gán con đã có sẵn trên cây (nếu có) */}
                {[...new Set(edges.filter((e) => e.source === pendingSpouseNodeInfo?.nodeId).map((e) => e.target))].map((id) => nodes.find((n) => n.id === id)).filter(Boolean).length > 0 && (
                  <div className="border-t border-slate-100 pt-2">
                    <p className="mb-1 text-xs font-bold text-slate-700">Gắn con đã có trên cây:</p>
                    {[...new Set(edges.filter((e) => e.source === pendingSpouseNodeInfo?.nodeId).map((e) => e.target))].map((id) => nodes.find((n) => n.id === id)).filter(Boolean).map((child) => (
                      <label key={child.id} className="mb-1 flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={relationPicked.includes(child.id)}
                          onChange={(e) => setRelationPicked((old) => e.target.checked ? [...old, child.id] : old.filter((id) => id !== child.id))}
                        />
                        {child.data?.clanName || 'Con trên cây'}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <label className="mb-1 block text-xs font-black uppercase text-indigo-900">Con của cặp nào</label>
                <select className="mb-3 w-full rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-3 text-sm font-black text-indigo-950 outline-none" value={relationCouple} onChange={(e) => setRelationCouple(e.target.value)}>
                  <option value="unknown">Không xác định</option>
                  {(nodes.find((n) => n.id === pendingSpouseNodeInfo?.nodeId)?.data?.tabs || []).map((tab, index) => <option key={tab.unionId} value={tab.unionId}>Lần {tab.order || index + 1}: {tab.partnerName || 'Chưa rõ'}</option>)}
                </select>
                <label className="block text-xs font-bold text-slate-700">Thứ tự anh em<input type="number" min="1" className="mt-1 w-full rounded-xl border p-2" value={relationSibling} onChange={(e) => setRelationSibling(Number(e.target.value || 1))} /></label>
              </>
            )}
            <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className="flex-1 rounded-2xl border border-slate-300 py-3 text-xs font-bold text-slate-700 active:bg-slate-100"
                  onClick={() => setShowSpouseOrderModal(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="flex-1 rounded-2xl bg-indigo-600 py-3 text-xs font-black text-white shadow-sm active:scale-[0.98]"
                  onClick={relationMode === "child" ? executeAddChildWithRelation : executeAddSpouseWithOrder}
                >
                  Xác nhận
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {activeActionNode && !isGate2 && !isReadOnly && (() => {
        const live = nodes.find((n) => n.id === activeActionNode.nodeId);
        const catalogOpen = Boolean(targetMemberId) || ((lotMode === 'UNANCHORED' || lotMode === 'CLAN_SETUP') && Boolean(String(line0Draft.full_name || '').trim())) || String(proposalStatus).toUpperCase() === 'NEEDS_REVISION';
        const depth = Number(activeActionNode.depth);
        const isEmpty = activeActionNode.isEmptyNode || live?.type === 'emptyNode';
        const isDraftChild = String(activeActionNode.nodeId || '').startsWith('draft-child-');
        const tabs = Array.isArray(live?.data?.tabs) ? live.data.tabs : [];
        // <2026-12-04T14:40:00+07:00> UAT-Bug5: Khóa Đời 0 khi EP_LOCKED và chỉ bật Khai khuyết danh cho ô trống hoặc con nháp
        const isLine0Locked = depth === 0 && (isContextLockedSeed || seedContextInfo?.mode === 'EP_LOCKED');
        const canSelectMember = !isLine0Locked;
        const canAddChild = catalogOpen && !isEmpty && depth < 4;
        const canCancelChild = catalogOpen && isDraftChild;
        const canAddSpouse = catalogOpen && !isEmpty;
        const canCancelSpouse = catalogOpen && tabs.some((tab) => String(tab.unionId).startsWith('union-draft-'));
        const canMarkAnonymous =
          catalogOpen &&
          !isLine0Locked &&
          live?.data?.isAnonymous !== true &&
          ((depth === 0 && isEmpty) || isDraftChild);
        const canCancelAnonymous = catalogOpen && live?.data?.isAnonymous === true && (live?.data?.originSource === 'from_empty' || isDraftChild);
        return createPortal(
          <div
            className="fixed inset-0 z-[99998] touch-none select-none"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            <div
              className="absolute inset-0 bg-slate-900/15 cursor-default"
              onClick={() => setActiveActionNode(null)}
            />

            <div
              style={getActionFormStyle()}
              className="z-[99999] w-[280px] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl transition-transform duration-75 cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="mb-2.5 flex cursor-move items-center justify-between border-b border-slate-100 pb-1.5 px-0.5 active:cursor-grabbing"
                onPointerDown={handlePointerDown}
              >
                <div className="flex items-center gap-1.5 text-indigo-900">
                  <Move className="h-3.5 w-3.5 text-indigo-600" />
                  <span className="text-xs font-black uppercase tracking-wider">
                    Form Thao tác Node ({activeActionNode.clanName || `Đời ${activeActionNode.depth}`})
                  </span>
                </div>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    title="Thu nhỏ AF"
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                    onClick={() => setZoomScale((prev) => Math.max(0.8, Number((prev - 0.1).toFixed(2))))}
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Phóng to AF"
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                    onClick={() => setZoomScale((prev) => Math.min(1.3, Number((prev + 0.1).toFixed(2))))}
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Đóng AF"
                    className="ml-1 rounded-full p-1 text-slate-400 hover:bg-slate-100"
                    onClick={() => setActiveActionNode(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={!canSelectMember}
                  className="flex min-h-9 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 font-bold text-white shadow-sm hover:bg-indigo-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => handleNodeAction('SELECT_MEMBER', activeActionNode)}
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{isLine0Locked ? 'Đời 0 đã khóa cố định' : 'Chọn người từ sổ họ'}</span>
                </button>

                {catalogOpen && (
                  <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" disabled={!canAddChild} className="rounded-xl border border-emerald-300 bg-emerald-50 px-2 py-2 font-bold text-emerald-800 disabled:opacity-40" onClick={() => handleNodeAction('ADD_CHILD', activeActionNode)}>Thêm con</button>
                      <button type="button" disabled={!canCancelChild} className="rounded-xl border border-emerald-200 bg-white px-2 py-2 font-bold text-emerald-700 disabled:opacity-40" onClick={() => handleNodeAction('CANCEL_CHILD', activeActionNode)}>Huỷ thêm con</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" disabled={!canAddSpouse} className="rounded-xl border border-rose-300 bg-rose-50 px-2 py-2 font-bold text-rose-800 disabled:opacity-40" onClick={() => handleNodeAction('ADD_SPOUSE', activeActionNode)}>Thêm vợ/chồng</button>
                      <button type="button" disabled={!canCancelSpouse} className="rounded-xl border border-rose-200 bg-white px-2 py-2 font-bold text-rose-700 disabled:opacity-40" onClick={() => handleNodeAction('CANCEL_SPOUSE', activeActionNode)}>Huỷ thêm vợ/chồng</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" disabled={!canMarkAnonymous} className="rounded-xl border border-amber-300 bg-amber-50 px-2 py-2 font-bold text-amber-800 disabled:opacity-40" onClick={() => handleNodeAction('MARK_ANONYMOUS', activeActionNode)}>Khai khuyết danh</button>
                      <button type="button" disabled={!canCancelAnonymous} className="rounded-xl border border-amber-200 bg-white px-2 py-2 font-bold text-amber-700 disabled:opacity-40" onClick={() => handleNodeAction('CANCEL_ANONYMOUS', activeActionNode)}>Huỷ khai khuyết danh</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      <MfoPersonProfileSheet 
        item={isGate2 ? selectedProfile : null} 
        choices={isGate2 ? profileChoices : []}
        value={selectedProfile ? profileStaging[selectedProfile.key] || {} : {}} 
        busy={busy} 
        readOnly={profileLocked}
        siblingSeq={selectedProfile?.siblingSeq}
        dirty={selectedProfile ? JSON.stringify(cleanProfile(profileStaging[selectedProfile.key] || {}, selectedProfile.kind)) !== JSON.stringify(cleanProfile(savedProfileStaging[selectedProfile.key] || {}, selectedProfile.kind)) : false}
        onPick={(item) => { setSelectedProfile(item); setProfileChoices([]); }}
        onChange={(value) => setProfileStaging((old) => ({ ...old, [selectedProfile.key]: value }))}
        onSave={handleSaveProfile} 
        onClose={closeProfile} 
      />
      <MfoAlarmOverlay open={Boolean(profileAlarm)} message={profileAlarm} onClose={() => setProfileAlarm('')} />
      {!inOpShell && (

        <AppFooterNav {...footerNav} />

      )}
    
      <MfoSeedModeBanner />
      <ProvisionalClusterPanel isAdminView={false} />
    </div>
  );
}

export default OpMfoPlanPage;