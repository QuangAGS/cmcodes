/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/store/nopOnboardingStore.js
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Store tập trung quản lý toàn bộ trạng thái luồng NOP v3.1.0-FINAL-FROZEN
 *   cho cả 6 ngữ cảnh CTX-01..06:
 *   + Pre-NOP Triage (Câu 0 -> Câu n).
 *   + Target Member (CTX-02 SELF_CLAIM) & 3 câu hỏi xác minh gia mật.
 *   + Anchor Spec (ANC-0..4 / ANC-ROOT), Referrer (bắt buộc khi ANC-0),
 *     Proxy Relation (CTX-03), và Ancestral Hall / Founder Ancestor (CTX-05).
 *   + SPF 12 trường + 5 vai trò thân nhân trung tính (CHA, ME, ONG, BA, VO_CHONG).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopOnboardingStore.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:30:00+07:00: Bổ sung platform_terms_consented (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Mở rộng state đầy đủ cho CTX-01..06 (ANC-0..4, Referrer, Security Answers, Claimed Member, Proxy, Clan Setup) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { createContext, useContext, useReducer, useMemo } from 'react';
import { createEmptySamfMember } from '../../member/components/StandardMemberForm.jsx';
import {
  NEUTRAL_RELATIVE_ITEMS,
  resolveTriageContext,
} from '../constants/nopTerminology.js';

function createInitialRelativesMap() {
  const map = {};
  for (const item of NEUTRAL_RELATIVE_ITEMS) {
    map[item.role] = {
      role: item.role,
      is_unknown: false,
      member: createEmptySamfMember({
        gender: item.defaultGender,
      }),
    };
  }
  return map;
}

export function createInitialNopState(seed = {}) {
  return {
    stage: seed.stage || (seed.isRevision ? 'FTBD' : 'TRIAGE'),
    caseId: seed.caseId || null,
    draftToken: seed.draftToken || null,
    draftVersion: Number(seed.draftVersion || 1),
    isDirty: false,
    isAuthenticatedEeu: Boolean(seed.isAuthenticatedEeu),
    activeMemberLinksCount: Number(seed.activeMemberLinksCount || 0),
    identifier: seed.identifier || '',
    password: seed.password || '',
    isRevision: Boolean(seed.isRevision),
    reviewNote: seed.reviewNote || '',

    // Pre-NOP Triage (Câu 0 -> Câu n)
    triage: {
      channelSource: seed.triage?.channelSource || '',
      purpose: seed.triage?.purpose || '',
      clanRelation: seed.triage?.clanRelation || '',
      treePresence: seed.triage?.treePresence || '',
      platformTermsConsented: Boolean(seed.triage?.platformTermsConsented),
      platformTermsConsentedAt: seed.triage?.platformTermsConsentedAt || '',
      targetTenantId: seed.triage?.targetTenantId || '',
      targetTenantName: seed.triage?.targetTenantName || '',
      clanSetupInfo: {
        clanName: seed.triage?.clanSetupInfo?.clanName || '',
        ancestralHallPlace: seed.triage?.clanSetupInfo?.ancestralHallPlace || '',
        founderAncestorName: seed.triage?.clanSetupInfo?.founderAncestorName || '',
        description: seed.triage?.clanSetupInfo?.description || '',
      },
      rulesAgreement: {
        agreed: Boolean(seed.triage?.rulesAgreement?.agreed),
        agreed_rules: Boolean(seed.triage?.rulesAgreement?.agreed),
        agreed_rules_snapshot: seed.triage?.rulesAgreement?.agreed_rules_snapshot || '',
        agreed_tos_version: seed.triage?.rulesAgreement?.agreed_tos_version || '1.0',
        agreed_clan_rules_version: Number(
          seed.triage?.rulesAgreement?.agreed_clan_rules_version || 1
        ),
      },
    },

    // Dữ liệu CTX-02 SELF_CLAIM (hồ sơ có sẵn trên cây + 3 câu hỏi xác minh)
    claimTarget: {
      member: seed.claimTarget?.member || null,
      securityAnswers: {
        father_name_answer: seed.claimTarget?.securityAnswers?.father_name_answer || '',
        mother_name_answer: seed.claimTarget?.securityAnswers?.mother_name_answer || '',
        birth_or_branch_answer:
          seed.claimTarget?.securityAnswers?.birth_or_branch_answer || '',
      },
    },

    // Dữ liệu điểm neo (ANC-0..4) & Người giới thiệu / Khai hộ
    lineageAnchor: {
      anchorLevel: seed.lineageAnchor?.anchorLevel || 'ANC-3', // ANC-3 | ANC-2 | ANC-4 | ANC-0
      anchorNote: seed.lineageAnchor?.anchorNote || '',
      proxyRelationToApplicant: seed.lineageAnchor?.proxyRelationToApplicant || '',
      proxyConfirmed: Boolean(seed.lineageAnchor?.proxyConfirmed),
      referrerFullName: seed.lineageAnchor?.referrerFullName || '',
      referrerPhone: seed.lineageAnchor?.referrerPhone || '',
    },

    // Dữ liệu SPF lõi của bản thân / người được khai hộ (bọc qua SAMF)
    spfMember: createEmptySamfMember({
      phone: seed.phone || '',
      email: seed.email || '',
      ...(seed.spfMember || {}),
    }),

    // 5 vai trò thân nhân trung tính (Cha, Mẹ, Ông, Bà, Vợ / Chồng)
    relativesByRole: createInitialRelativesMap(),

    versionConflict: null,
  };
}

function nopReducer(state, action) {
  switch (action.type) {
    case 'SET_STAGE':
      return { ...state, stage: action.stage };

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
