/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/pages/NopOnboardingPage.jsx
 * DATETIME   : 2026-12-14T14:25:00+07:00
 * VERSION    : 1.1.0-NOP-V3.1-SLICE4-HOTFIX1
 * DESCRIPTION:
 * - Trang điều phối hợp nhất của luồng NOP v3.1.0-FINAL-FROZEN (/onboarding/nop).
 * - Nhận ngữ cảnh chuyển tiếp từ LP (/auth) qua location.state hoặc khôi phục
 *   qua ?draftToken=... trên URL.
 * - Điều phối liền mạch 3 màn hình: PreNopTriageWizard -> FtbdAccordionBoard
 *   -> NopReviewSubmitStep, tích hợp MfoAlarmOverlay (host={true}).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 2 patch, CODE-GAP-14): Gắn NopRevisionHistoryPanel hiển thị đầy đủ revisionHistory[] cho EU trên trang bổ sung hồ sơ (Tuân thủ QX Q1-Q4).
 * - 2026-12-14T12:20:00+07:00: Khởi tạo NopOnboardingPage.jsx cho NOP v3.1.0 Slice 4 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T14:25:00+07:00: Loại bỏ lời gọi sai /public/tenants (404), chuyển quyền tìm kiếm dòng họ trực tiếp cho NopClanSearchPicker (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import MfoAlarmOverlay from '../../mfo/components/MfoAlarmOverlay.jsx';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import {
  NopOnboardingProvider,
  useNopOnboarding,
} from '../store/nopOnboardingStore.js';
import { loadNopDraftByToken } from '../api/nopApi.js';
import apiClient from '../../../lib/apiClient.js';
import PreNopTriageWizard from '../components/PreNopTriageWizard.jsx';
import FtbdAccordionBoard from '../components/FtbdAccordionBoard.jsx';
import NopReviewSubmitStep from '../components/NopReviewSubmitStep.jsx';
import NopRevisionHistoryPanel from '../components/NopRevisionHistoryPanel.jsx';

function NopOnboardingFlowInner() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state, dispatch } = useNopOnboarding();

  useEffect(() => {
    const returnStage = location.state?.returnToStage;
    const picked = location.state?.selectedTenantFromSearch;

    if (returnStage === 'FTBD' && state.stage !== 'FTBD') {
      dispatch({ type: 'SET_STAGE', stage: 'FTBD' });
    }

    if (!picked || !picked.id) return;
    if (String(state.triage?.targetTenantId || '') === String(picked.id)) return;

    dispatch({
      type: 'UPDATE_TRIAGE',
      patch: {
        targetTenantId: String(picked.id),
        targetTenantName: picked.name || '',
        targetTenantMeta: picked,
        targetBranchId: '',
        targetBranchName: '',
      },
    });
    dispatch({
      type: 'UPDATE_CLAIM_TARGET',
      patch: { member: null },
    });
    dispatch({ type: 'SET_STAGE', stage: 'FTBD' });
  }, [location.state, state.stage, state.triage?.targetTenantId, dispatch]);

  useEffect(() => {
    const tokenFromUrl = searchParams.get('draftToken');
    if (!tokenFromUrl || state.draftToken === tokenFromUrl) return;

    loadNopDraftByToken(tokenFromUrl)
      .then((draftData) => {
        const prof = draftData?.profileDraft || {};
        dispatch({
          type: 'HYDRATE_ALL',
          seed: {
            stage: 'FTBD',
            caseId: draftData?.caseId || null,
            draftToken: tokenFromUrl,
            identifier: draftData?.identifier || '',
            phone: draftData?.phone || '',
            email: draftData?.email || '',
            triage: {
              ...(prof.triage_answers || {}),
              targetTenantId: draftData?.tenantId || '',
              targetTenantName: draftData?.tenant?.name || '',
              clanSetupInfo: prof.clan_setup_info || {
                clanName: '',
                description: '',
              },
              rulesAgreement: {
                agreed: Boolean(prof.agreed_rules),
                agreed_rules: Boolean(prof.agreed_rules),
                agreed_rules_snapshot: prof.agreed_rules_snapshot || '',
              },
            },
            spfMember: prof,
          },
        });
      })
      .catch(() => {});
  }, [searchParams, state.draftToken, dispatch]);

  const handleExitToAuth = () => {
    navigate('/auth');
  };

  const handleGoHome = () => {
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <MfoAlarmOverlay host={true} />

      {state.stage === 'TRIAGE' && (
        <PreNopTriageWizard
          onBack={handleExitToAuth}
          onExit={handleExitToAuth}
        />
      )}

      {(state.stage === 'FTBD' || state.stage === 'SUBMITTED') &&
        state.isRevision &&
        Array.isArray(state.revisionHistory) &&
        state.revisionHistory.length > 0 && (
          <NopRevisionHistoryPanel revisionHistory={state.revisionHistory} />
        )}

      {(state.stage === 'FTBD' || state.stage === 'SUBMITTED') && (
        <FtbdAccordionBoard
          onBackToTriage={() =>
            dispatch({ type: 'SET_STAGE', stage: 'TRIAGE' })
          }
          onExit={handleExitToAuth}
        />
      )}

      {state.stage === 'REVIEW' && (
        <NopReviewSubmitStep
          onBackToFtbd={() =>
            dispatch({ type: 'SET_STAGE', stage: 'FTBD' })
          }
          onExit={handleExitToAuth}
          onGoHome={handleGoHome}
        />
      )}
    </div>
  );
}

function buildHydratedRevisionSeed(navSeed = {}, user = null) {
  const snap =
    navSeed.tempSnapshot && typeof navSeed.tempSnapshot === 'object'
      ? navSeed.tempSnapshot
      : {};
  const meta =
    navSeed.caseMetadata && typeof navSeed.caseMetadata === 'object'
      ? navSeed.caseMetadata
      : {};
  const prof =
    meta.registration_profile && typeof meta.registration_profile === 'object'
      ? meta.registration_profile
      : {};

  const appCtx =
    prof.application_context && typeof prof.application_context === 'object'
      ? prof.application_context
      : {};
  const triageAns =
    prof.triage_answers && typeof prof.triage_answers === 'object'
      ? prof.triage_answers
      : {};
  const lin =
    prof.lineage_and_family && typeof prof.lineage_and_family === 'object'
      ? prof.lineage_and_family
      : {};
  const gov =
    prof.governance_and_proofs && typeof prof.governance_and_proofs === 'object'
      ? prof.governance_and_proofs
      : {};
  const applicantObj =
    prof.applicant && typeof prof.applicant === 'object' ? prof.applicant : {};
  const setupInfo =
    prof.clan_setup_info && typeof prof.clan_setup_info === 'object'
      ? prof.clan_setup_info
      : {};

  const isClanSetup =
    snap.isNewClan === true ||
    prof.context_code === 'CTX-05' ||
    appCtx.ctx_code === 'CTX-05' ||
    meta.case_type === 'CLAN_SETUP';
  const isSelfClaim =
    prof.context_code === 'CTX-02' ||
    appCtx.ctx_code === 'CTX-02' ||
    appCtx.mode === 'SELF_CLAIM' ||
    Boolean(prof.claimed_member_id || appCtx.target_member_id);

  const resolvedTenantId = String(
    prof.target_tenant_id ||
      appCtx.tenant_id ||
      snap.tenantId ||
      snap.tenant_id ||
      user?.tenant_id ||
      ''
  ).trim();
  const resolvedTenantName = String(
    snap.clanName || setupInfo.clanName || ''
  ).trim();

  const resolvedPhone = String(
    navSeed.phone ||
      snap.phone ||
      prof.phone ||
      applicantObj.contact?.phone ||
      user?.phone ||
      ''
  ).trim();
  const resolvedEmail = String(
    navSeed.email ||
      snap.email ||
      prof.email ||
      applicantObj.contact?.email ||
      user?.email ||
      ''
  ).trim();

  const hydratedSpfMember = {
    ...snap,
    ...prof,
    ...(applicantObj.full_name ? { full_name: applicantObj.full_name } : {}),
    ...(applicantObj.alias_name ? { alias: applicantObj.alias_name, alias_name: applicantObj.alias_name } : {}),
    ...(applicantObj.gender ? { gender: applicantObj.gender } : {}),
    ...(applicantObj.is_alive !== undefined ? { is_alive: applicantObj.is_alive } : {}),
    ...(applicantObj.birth_date_info
      ? {
          birth_day: applicantObj.birth_date_info.day ?? prof.birth_day ?? '',
          birth_month: applicantObj.birth_date_info.month ?? prof.birth_month ?? '',
          birth_year: applicantObj.birth_date_info.year ?? prof.birth_year ?? '',
          is_birth_lunar: Boolean(applicantObj.birth_date_info.is_lunar),
          birth_note: applicantObj.birth_date_info.lunar_year_text ?? prof.birth_note ?? '',
        }
      : {}),
    ...(applicantObj.death_date_info
      ? {
          death_day: applicantObj.death_date_info.day ?? prof.death_day ?? '',
          death_month: applicantObj.death_date_info.month ?? prof.death_month ?? '',
          death_year: applicantObj.death_date_info.year ?? prof.death_year ?? '',
          is_death_lunar: applicantObj.death_date_info.is_lunar !== false,
          death_note: applicantObj.death_date_info.burial_place ?? prof.death_note ?? '',
        }
      : {}),
    ...(applicantObj.hometown_address
      ? {
          origin_address_obj: applicantObj.hometown_address,
          birth_place_obj: applicantObj.hometown_address,
        }
      : {}),
    ...(applicantObj.current_residence
      ? {
          residence_address_obj: applicantObj.current_residence,
          current_residence_obj: applicantObj.current_residence,
        }
      : {}),
    ...(applicantObj.biography ? { note: applicantObj.biography } : {}),
    phone: resolvedPhone,
    email: resolvedEmail,
  };

  // Khôi phục 5 vai trò thân nhân (Mục III.1 -> Mục III.5), hợp nhất cả lineage_and_family & relatives[]
  const spfToSamfRel = (spfObj, arrMember = {}, fallbackName = '') => {
    const baseArr =
      arrMember && typeof arrMember === 'object' ? { ...arrMember } : {};
    delete baseArr.role;
    delete baseArr.is_unknown;

    if (!spfObj || typeof spfObj !== 'object') {
      if (Object.keys(baseArr).length > 0) {
        return { is_unknown: false, member: baseArr };
      }
      return fallbackName
        ? { is_unknown: false, member: { full_name: fallbackName } }
        : { is_unknown: false, member: {} };
    }
    if (spfObj.is_unknown) {
      return { is_unknown: true, member: baseArr };
    }
    const resolvedIsClan =
      spfObj.is_clan !== undefined && spfObj.is_clan !== null
        ? spfObj.is_clan
        : baseArr.is_clan !== undefined
          ? baseArr.is_clan
          : null;
    const resolvedChildType =
      spfObj.child_type || baseArr.child_type || undefined;

    return {
      is_unknown: false,
      member: {
        ...baseArr,
        id: spfObj.person_ref_id || baseArr.id || undefined,
        full_name: spfObj.full_name || baseArr.full_name || fallbackName || '',
        alias: spfObj.alias_name || baseArr.alias || '',
        alias_name: spfObj.alias_name || baseArr.alias_name || '',
        gender: spfObj.gender || baseArr.gender || undefined,
        is_clan: resolvedIsClan,
        ...(resolvedChildType ? { child_type: resolvedChildType } : {}),
        is_alive: spfObj.is_alive !== false,
        birth_day: spfObj.birth_date_info?.day ?? baseArr.birth_day ?? '',
        birth_month: spfObj.birth_date_info?.month ?? baseArr.birth_month ?? '',
        birth_year: spfObj.birth_date_info?.year ?? baseArr.birth_year ?? '',
        is_birth_lunar: Boolean(spfObj.birth_date_info?.is_lunar ?? baseArr.is_birth_lunar),
        birth_note: spfObj.birth_date_info?.lunar_year_text ?? baseArr.birth_note ?? '',
        death_day: spfObj.death_date_info?.day ?? baseArr.death_day ?? '',
        death_month: spfObj.death_date_info?.month ?? baseArr.death_month ?? '',
        death_year: spfObj.death_date_info?.year ?? baseArr.death_year ?? '',
        is_death_lunar: (spfObj.death_date_info?.is_lunar ?? baseArr.is_death_lunar) !== false,
        death_note: spfObj.death_date_info?.burial_place ?? baseArr.death_note ?? '',
        origin_address_obj: spfObj.hometown_address || baseArr.origin_address_obj || undefined,
        birth_place_obj: spfObj.hometown_address || baseArr.birth_place_obj || undefined,
        residence_address_obj: spfObj.current_residence || baseArr.residence_address_obj || undefined,
        current_residence_obj: spfObj.current_residence || baseArr.current_residence_obj || undefined,
        note: spfObj.biography || baseArr.note || '',
      },
    };
  };

  const rawSpouse =
    Array.isArray(lin.spouses) && lin.spouses.length > 0 ? lin.spouses[0] : null;
  const relativesArray = Array.isArray(prof.relatives) ? prof.relatives : [];
  const findRelInArray = (role) =>
    relativesArray.find((r) => String(r?.role || '').toUpperCase() === role);

  const buildRoleEntry = (role, linObj, fallbackName) => {
    const arrItem = findRelInArray(role);
    if (arrItem?.is_unknown) {
      return { is_unknown: true, member: arrItem };
    }
    if (linObj || arrItem) {
      return spfToSamfRel(linObj, arrItem || {}, fallbackName);
    }
    return fallbackName
      ? { is_unknown: false, member: { full_name: fallbackName } }
      : { is_unknown: false, member: {} };
  };

  const relativesByRole = {
    CHA: buildRoleEntry('CHA', lin.father, prof.father_name || snap.father_name),
    ME: buildRoleEntry('ME', lin.mother, prof.mother_name || snap.mother_name),
    ONG: buildRoleEntry('ONG', lin.grandfather, prof.grandfather_name || snap.grandfather_name),
    BA: buildRoleEntry('BA', lin.grandmother, prof.grandmother_name || snap.grandmother_name),
    VO_CHONG: buildRoleEntry('VO_CHONG', rawSpouse, prof.spouse_name || snap.spouse_name),
  };

  const claimedMemberId =
    prof.claimed_member_id || appCtx.target_member_id || snap.claimed_member_id || null;

  return {
    stage: 'FTBD',
    isAuthenticatedEeu: Boolean(user && user.status === 'DA_DUYET'),
    activeMemberLinksCount: 0,
    identifier: navSeed.identifier || resolvedPhone || resolvedEmail,
    password: navSeed.password || '',
    phone: resolvedPhone,
    email: resolvedEmail,
    draftToken: navSeed.draftToken || null,
    caseId: navSeed.caseId || null,
    isRevision: true,
    reviewNote: navSeed.reviewNote || '',
    revisionSectionNotes:
      meta.revision_section_notes && typeof meta.revision_section_notes === 'object'
        ? meta.revision_section_notes
        : {},
    // [PHASE-2 W2.1 / CODE-GAP-14] Nạp đầy đủ lịch sử các vòng trước cho EU
    revisionHistory: Array.isArray(meta.revision_history) ? meta.revision_history : [],
    triage: {
      accountChoice: 'NEW',
      channelSource: triageAns.channelSource || 'd',
      purpose:
        triageAns.purpose ||
        (isClanSetup ? 'create_clan' : isSelfClaim ? 'claim_self' : 'join_clan'),
      clanRelation:
        triageAns.clanRelation ||
        (prof.is_clan === false
          ? prof.child_type === 'DAU_RE'
            ? 'dau_re'
            : 'ngoai'
          : 'noi'),
      treePresence:
        triageAns.treePresence || (isSelfClaim ? 'on_tree' : 'not_on_tree'),
      platformTermsConsented: true,
      platformTermsConsentedAt:
        triageAns.platformTermsConsentedAt || new Date().toISOString(),
      targetTenantId: resolvedTenantId,
      targetTenantName: resolvedTenantName || (resolvedTenantId ? 'Dòng họ đã đăng ký' : ''),
      clanSetupInfo: {
        clanName: setupInfo.clanName || snap.clanName || '',
        ancestralHallPlace:
          setupInfo.ancestralHallPlace || prof.clan_origin_place || '',
        founderAncestorName:
          setupInfo.founderAncestorName || prof.earliest_ancestor_name || '',
        description: setupInfo.description || snap.description || '',
      },
      rulesAgreement: {
        agreed: true,
        agreed_rules: true,
        agreed_rules_snapshot: prof.agreed_rules_snapshot || '',
        agreed_tos_version: prof.agreed_tos_version || '1.0',
        agreed_clan_rules_version: Number(prof.agreed_clan_rules_version || 1),
      },
    },
    claimTarget: {
      member: claimedMemberId
        ? {
            id: claimedMemberId,
            full_name: hydratedSpfMember.full_name || 'Hồ sơ trên cây',
          }
        : null,
      securityAnswers: {
        father_name_answer: gov.security_answers?.father_name_answer || '',
        mother_name_answer: gov.security_answers?.mother_name_answer || '',
        birth_or_branch_answer: gov.security_answers?.birth_or_branch_answer || '',
      },
    },
    lineageAnchor: {
      anchorLevel:
        prof.anchor_type ||
        lin.anchor_spec?.anchor_level ||
        (isClanSetup ? 'ANC-ROOT' : isSelfClaim ? 'ANC-1' : 'ANC-0'),
      anchorNote: lin.anchor_spec?.anchor_note || '',
      proxyRelationToApplicant: '',
      proxyConfirmed: false,
      referrerFullName:
        gov.referrer?.full_name || prof.referrer_name || snap.referrer_name || '',
      referrerPhone:
        gov.referrer?.phone || prof.referrer_phone || snap.referrer_phone || '',
    },
    spfMember: hydratedSpfMember,
    relativesByRole,
  };
}

export default function NopOnboardingPage() {
  const location = useLocation();
  const { user, logout } = useAuth() || {};
  const [keepCurrentSession, setKeepCurrentSession] = useState(false);
  const [resolvedMemberName, setResolvedMemberName] = useState('');

  useEffect(() => {
    if (!user || keepCurrentSession) return undefined;
    let active = true;
    apiClient
      .get('/me/profile')
      .then((res) => {
        if (!active) return;
        const d = res?.data?.data || res?.data || {};
        const fullName =
          d.member?.full_name ||
          d.full_name ||
          d.profile?.full_name ||
          '';
        if (fullName) setResolvedMemberName(String(fullName).trim());
      })
      .catch(() => {
        // Bỏ qua lỗi im lặng, dùng fallback an toàn bên dưới
      });
    return () => {
      active = false;
    };
  }, [user, keepCurrentSession]);

  const handleLogoutForNewGuest = async () => {
    try {
      if (typeof logout === 'function') {
        await logout();
      }
    } catch {
      // Fallback xóa storage an toàn nếu logout API lỗi
    }
    try {
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('accessToken');
      window.localStorage.removeItem('refreshToken');
      window.localStorage.removeItem('user');
    } catch {
      // Bỏ qua nếu storage bị chặn
    }
    window.location.href = '/onboarding/nop';
  };
  const navSeed = location.state?.nopSeed || {};

  const approvedLinks = Array.isArray(user?.availableClans)
    ? user.availableClans.filter((c) => c.status === 'DA_DUYET')
    : [];

  const initialSeed = navSeed.isRevision
    ? buildHydratedRevisionSeed(navSeed, user)
    : {
        stage: 'TRIAGE',
        isAuthenticatedEeu: Boolean(user && user.status === 'DA_DUYET'),
        activeMemberLinksCount: approvedLinks.length,
        identifier: navSeed.identifier || user?.phone || user?.email || '',
        password: navSeed.password || '',
        phone: navSeed.phone || user?.phone || '',
        email: navSeed.email || user?.email || '',
        draftToken: navSeed.draftToken || null,
        caseId: navSeed.caseId || null,
        isRevision: false,
        reviewNote: navSeed.reviewNote || '',
        spfMember: navSeed.spfMember || {},
      };

  if (user && !keepCurrentSession) {
    const isCodeLike = (val) => /^[0-9]{6,}_[a-z0-9]+$/i.test(String(val || '').trim());
    const rawCandidate =
      resolvedMemberName ||
      user.fullName ||
      user.full_name ||
      user.memberFullName ||
      (!isCodeLike(user.name) ? user.name : '') ||
      user.email ||
      user.phone ||
      'Thành viên hiện tại';
    const displayName = String(rawCandidate).trim();
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 flex items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl border-2 border-blue-200 bg-white p-6 sm:p-8 shadow-md space-y-5">
          <div className="space-y-2 text-center">
            <p className="text-[16px] font-bold text-[#1E3A8A]">
              Trên máy này đang mở sẵn tài khoản
            </p>
            <h1 className="text-[24px] font-black text-slate-900 break-words">
              {displayName}
            </h1>
            <p className="text-[17px] leading-relaxed text-slate-700">
              Bác muốn làm gì tiếp theo ạ?
            </p>
            <div className="pt-1 flex justify-center">
              <AudioHelpButton
                text={`Trên máy này đang mở sẵn tài khoản ${displayName}. Bác muốn làm gì tiếp theo ạ? Chọn Tiếp tục bằng tài khoản này nếu bác muốn tham gia thêm, hoặc tạo dòng họ mới, hoặc khai hộ người thân. Chọn Không dùng tài khoản này nếu bác muốn tạo mới một tài khoản để tham gia thêm, hoặc tạo dòng họ mới.`}
                label="Nghe hướng dẫn"
                variant="soft"
              />
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => setKeepCurrentSession(true)}
              className="w-full rounded-2xl bg-[#1D4ED8] hover:bg-[#1E3A8A] px-5 py-4 text-left text-white shadow-sm transition cursor-pointer"
            >
              <div className="text-[18px] font-extrabold">
                Tiếp tục bằng tài khoản này
              </div>
              <div className="text-[14px] text-blue-100 mt-0.5">
                Dùng khi bác muốn tham gia thêm, hoặc tạo dòng họ mới, hoặc khai hộ người thân.
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogoutForNewGuest}
              className="w-full rounded-2xl border-2 border-slate-300 bg-white hover:bg-slate-50 px-5 py-4 text-left text-slate-900 transition cursor-pointer"
            >
              <div className="text-[18px] font-extrabold">
                Không dùng tài khoản này
              </div>
              <div className="text-[14px] text-slate-600 mt-0.5">
                Dùng khi bác muốn tạo mới một tài khoản để tham gia thêm, hoặc tạo dòng họ mới.
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <NopOnboardingProvider initialSeed={initialSeed}>
      <NopOnboardingFlowInner />
    </NopOnboardingProvider>
  );
}
