/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/store/nopOnboardingStore.js
 * DATETIME   : 2026-12-14T22:15:00+07:00
 * VERSION    : 1.3.0-NOP-V3.1.3-AMEND001
 * DESCRIPTION:
 * - Store tập trung quản lý toàn bộ trạng thái luồng NOP v3.1.3 (NOP-AMEND-001)
 *   cho cả 6 ngữ cảnh CTX-01..06 & 3 nhánh đầu vào (a) EEU Login,
 *   (b) Nhận diện EEU dùng chung tài khoản quay về Login, (c) Tài khoản mới
 *   xác thực sau tại PR3-Gate.
 * - Tự động lưu tạm vào sessionStorage cho phiên chưa xác thực để chống mất
 *   dữ liệu khi tải lại trang mà không ghi rác vào DB onboarding_cases.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopOnboardingStore.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:30:00+07:00: Bổ sung platform_terms_consented (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Mở rộng state đầy đủ cho CTX-01..06 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T22:15:00+07:00: Triển khai NOP-AMEND-001 v3.1.3 (3 nhánh đầu vào a/b/c, khóa ghi DB trước xác thực & đồng bộ sessionStorage) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { createContext, useContext, useReducer, useMemo, useEffect } from 'react';
import { createEmptySamfMember } from '../../member/components/StandardMemberForm.jsx';
import {
  NEUTRAL_RELATIVE_ITEMS,
  resolveTriageContext,
} from '../constants/nopTerminology.js';

export const NOP_LOCAL_SESSION_KEY = 'nop_local_draft_v314';
const NOP_LOCAL_TTL_MS = 72 * 60 * 60 * 1000; // 72 giờ

function readLocalSessionSeed() {
  try {
    const raw = window.localStorage.getItem(NOP_LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed._savedAt && Date.now() - Number(parsed._savedAt) > NOP_LOCAL_TTL_MS) {
      window.localStorage.removeItem(NOP_LOCAL_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalSessionDraft() {
  try {
    window.localStorage.removeItem(NOP_LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

function createInitialRelativesMap(savedRelatives = null) {
  const map = {};
  for (const item of NEUTRAL_RELATIVE_ITEMS) {
    const existing = savedRelatives?.[item.role];
    map[item.role] = {
      role: item.role,
      is_unknown: Boolean(existing?.is_unknown),
      member: createEmptySamfMember({
        gender: item.defaultGender,
        ...(existing?.member || {}),
      }),
    };
  }
  return map;
}

export function createInitialNopState(seed = {}) {
  const isEeu = Boolean(seed.isAuthenticatedEeu);
  const localCache = !isEeu && !seed.draftToken ? readLocalSessionSeed() : null;
  const merged = localCache ? { ...localCache, ...seed } : seed;

  return {
    stage: merged.stage || (merged.isRevision ? 'FTBD' : 'TRIAGE'),
    caseId: merged.caseId || null,
    draftToken: merged.draftToken || null,
    draftVersion: Number(merged.draftVersion || 1),
    isDirty: Boolean(merged.isDirty),
    isAuthenticatedEeu: isEeu,
    activeMemberLinksCount: Number(merged.activeMemberLinksCount || 0),
    identifier: merged.identifier || '',
    password: merged.password || '',
    isRevision: Boolean(merged.isRevision),
    reviewNote: merged.reviewNote || '',
    revisionSectionNotes:
      merged.revisionSectionNotes && typeof merged.revisionSectionNotes === 'object'
        ? merged.revisionSectionNotes
        : {},
    guestSectionReplies:
      merged.guestSectionReplies && typeof merged.guestSectionReplies === 'object'
        ? merged.guestSectionReplies
        : {},

    // Pre-NOP Triage (Nhận diện Nhánh a/b/c + Câu 0 -> Câu n)
    triage: {
      accountChoice: isEeu
        ? 'EEU_AUTH'
        : merged.triage?.accountChoice || (merged.isRevision ? 'NEW' : ''), // 'NEW' | 'REUSE_EEU' | 'EEU_AUTH'
      channelSource: merged.triage?.channelSource || '',
      purpose: merged.triage?.purpose || '',
      clanRelation: merged.triage?.clanRelation || '',
      treePresence: merged.triage?.treePresence || '',
      platformTermsConsented: Boolean(merged.triage?.platformTermsConsented),
      platformTermsConsentedAt: merged.triage?.platformTermsConsentedAt || '',
      targetTenantId: merged.triage?.targetTenantId || '',
      targetTenantName: merged.triage?.targetTenantName || '',
      targetTenantMeta: merged.triage?.targetTenantMeta || null,
      targetBranchId: merged.triage?.targetBranchId || '',
      targetBranchName: merged.triage?.targetBranchName || '',
      clanSetupInfo: {
        clanName: merged.triage?.clanSetupInfo?.clanName || '',
        ancestralHallPlace: merged.triage?.clanSetupInfo?.ancestralHallPlace || '',
        founderAncestorName: merged.triage?.clanSetupInfo?.founderAncestorName || '',
        description: merged.triage?.clanSetupInfo?.description || '',
      },
      rulesAgreement: {
        agreed: Boolean(merged.triage?.rulesAgreement?.agreed),
        agreed_rules: Boolean(merged.triage?.rulesAgreement?.agreed),
        agreed_rules_snapshot: merged.triage?.rulesAgreement?.agreed_rules_snapshot || '',
        agreed_tos_version: merged.triage?.rulesAgreement?.agreed_tos_version || '1.0',
        agreed_clan_rules_version: Number(
          merged.triage?.rulesAgreement?.agreed_clan_rules_version || 1
        ),
      },
    },

    // Dữ liệu CTX-02 SELF_CLAIM
    claimTarget: {
      member: merged.claimTarget?.member || null,
      securityAnswers: {
        father_name_answer: merged.claimTarget?.securityAnswers?.father_name_answer || '',
        mother_name_answer: merged.claimTarget?.securityAnswers?.mother_name_answer || '',
        birth_or_branch_answer:
          merged.claimTarget?.securityAnswers?.birth_or_branch_answer || '',
      },
    },

    // Dữ liệu điểm neo (ANC-0..4) & Người giới thiệu / Khai hộ (INV-NOP-07: Zero Guest DB Search)
    lineageAnchor: {
      anchorLevel: merged.lineageAnchor?.anchorLevel || 'ANC-2',
      declaredAnchorRole:
        merged.lineageAnchor?.declaredAnchorRole ||
        merged.lineageAnchor?.anchorTargetRole ||
        '',
      anchorNote: merged.lineageAnchor?.anchorNote || '',
      proxyRelationToApplicant: merged.lineageAnchor?.proxyRelationToApplicant || '',
      proxyConfirmed: Boolean(merged.lineageAnchor?.proxyConfirmed),
      referrerFullName: merged.lineageAnchor?.referrerFullName || '',
      referrerPhone: merged.lineageAnchor?.referrerPhone || '',
      referrerPhoneCountry: merged.lineageAnchor?.referrerPhoneCountry || 'VN',
    },

    // Dữ liệu SPF lõi của bản thân / người được khai hộ
    spfMember: createEmptySamfMember({
      phone: merged.phone || '',
      email: merged.email || '',
      ...(merged.spfMember || {}),
    }),

    // 5 vai trò thân nhân trung tính
    relativesByRole: createInitialRelativesMap(merged.relativesByRole),

    versionConflict: null,
  };
}

function nopReducer(state, action) {
  switch (action.type) {
    case 'SET_STAGE':
      return { ...state, stage: action.stage };

    case 'SET_CREDENTIALS':
      return {
        ...state,
        identifier: action.identifier !== undefined ? action.identifier : state.identifier,
        password: action.password !== undefined ? action.password : state.password,
      };

    case 'UPDATE_TRIAGE':
      return {
        ...state,
        triage: {
          ...state.triage,
          ...action.patch,
        },
        isDirty: true,
      };

    case 'UPDATE_CLAN_SETUP_INFO':
      return {
        ...state,
        triage: {
          ...state.triage,
          clanSetupInfo: {
            ...state.triage.clanSetupInfo,
            ...action.patch,
          },
        },
        isDirty: true,
      };

    case 'UPDATE_CLAIM_TARGET':
      return {
        ...state,
        claimTarget: {
          ...state.claimTarget,
          ...action.patch,
          securityAnswers: {
            ...state.claimTarget.securityAnswers,
            ...(action.patch?.securityAnswers || {}),
          },
        },
        isDirty: true,
      };

    case 'UPDATE_LINEAGE_ANCHOR':
      return {
        ...state,
        lineageAnchor: {
          ...state.lineageAnchor,
          ...action.patch,
        },
        isDirty: true,
      };

    case 'SET_RULES_AGREEMENT':
      return {
        ...state,
        triage: {
          ...state.triage,
          rulesAgreement: {
            ...state.triage.rulesAgreement,
            ...action.payload,
          },
        },
        isDirty: true,
      };

    case 'UPDATE_SPF_MEMBER':
      return {
        ...state,
        spfMember: {
          ...state.spfMember,
          ...action.patch,
        },
        isDirty: true,
      };

    case 'UPDATE_RELATIVE': {
      const { role, memberPatch, isUnknown } = action;
      const current = state.relativesByRole[role] || {
        role,
        is_unknown: false,
        member: createEmptySamfMember(),
      };
      return {
        ...state,
        relativesByRole: {
          ...state.relativesByRole,
          [role]: {
            ...current,
            ...(isUnknown !== undefined ? { is_unknown: Boolean(isUnknown) } : {}),
            ...(memberPatch
              ? { member: { ...current.member, ...memberPatch } }
              : {}),
          },
        },
        isDirty: true,
      };
    }

    case 'DRAFT_SAVED':
      return {
        ...state,
        caseId: action.caseId || state.caseId,
        draftToken: action.draftToken || state.draftToken,
        draftVersion: Number(action.draftVersion || state.draftVersion + 1),
        isDirty: false,
        versionConflict: null,
      };

    case 'UPDATE_GUEST_SECTION_REPLY':
      return {
        ...state,
        guestSectionReplies: {
          ...(state.guestSectionReplies || {}),
          [action.sectionKey]: action.value,
        },
        isDirty: true,
      };

    case 'SET_VERSION_CONFLICT':
      return {
        ...state,
        versionConflict: action.conflict || null,
      };

    case 'HYDRATE_ALL':
      return createInitialNopState(action.seed);

    default:
      return state;
  }
}

const NopOnboardingContext = createContext(null);

export function NopOnboardingProvider({ initialSeed, children }) {
  const [state, dispatch] = useReducer(
    nopReducer,
    initialSeed,
    createInitialNopState
  );

  // Tự động đồng bộ phiên cục bộ vào sessionStorage (không lưu password)
  useEffect(() => {
    if (state.stage === 'SUBMITTED') {
      clearLocalSessionDraft();
      return;
    }
    try {
      const snapshot = {
        _savedAt: Date.now(),
        stage: state.stage,
        triage: state.triage,
        claimTarget: state.claimTarget,
        lineageAnchor: state.lineageAnchor,
        spfMember: state.spfMember,
        relativesByRole: state.relativesByRole,
        guestSectionReplies: state.guestSectionReplies,
      };
      window.localStorage.setItem(NOP_LOCAL_SESSION_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const derivedTriage = useMemo(
    () =>
      resolveTriageContext(state.triage, {
        isAuthenticatedEeu: state.isAuthenticatedEeu,
        isRevision: state.isRevision,
      }),
    [state.triage, state.isAuthenticatedEeu, state.isRevision]
  );

  const value = useMemo(
    () => ({
      state,
      dispatch,
      derivedTriage,
    }),
    [state, derivedTriage]
  );

  return React.createElement(
    NopOnboardingContext.Provider,
    { value },
    children
  );
}

export function useNopOnboarding() {
  const ctx = useContext(NopOnboardingContext);
  if (!ctx) {
    throw new Error('useNopOnboarding phải được dùng bên trong NopOnboardingProvider.');
  }
  return ctx;
}
