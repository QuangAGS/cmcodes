/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/store/nopOnboardingStore.js
 * DATETIME   : 2026-12-14T12:05:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE3
 * DESCRIPTION:
 * - Store tập trung (React Context + useReducer) quản lý toàn bộ trạng thái
 *   luồng NOP v3.1.0-FINAL-FROZEN từ LP (/auth) -> Pre-NOP Triage -> FTBD.
 * - Tránh prop drilling và đồng bộ nhất quán dữ liệu SPAF + 5 vai trò thân nhân
 *   trung tính (CHA, ME, ONG, BA, VO_CHONG).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopOnboardingStore.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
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
    stage: seed.stage || 'TRIAGE', // 'TRIAGE' | 'FTBD' | 'REVIEW' | 'SUBMITTED'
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
      channelSource: seed.triage?.channelSource || '', // Câu 0: a | b | c | d
      purpose: seed.triage?.purpose || '', // Câu 1: join | setup | proxy
      clanRelation: seed.triage?.clanRelation || '', // Câu 2: noi | ngoai | vo_chong | dau_re
      treePresence: seed.triage?.treePresence || '', // Câu 3: on_tree | not_on_tree
      targetTenantId: seed.triage?.targetTenantId || '',
      targetTenantName: seed.triage?.targetTenantName || '',
      clanSetupInfo: {
        clanName: seed.triage?.clanSetupInfo?.clanName || '',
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

    // Dữ liệu SPF lõi của bản thân / người được khai hộ (bọc qua SAMF)
    spfMember: createEmptySamfMember({
      phone: seed.phone || '',
      email: seed.email || '',
      ...(seed.spfMember || {}),
    }),

    // 5 vai trò thân nhân trung tính (Cha, Mẹ, Ông, Bà, Vợ / Chồng)
    relativesByRole: createInitialRelativesMap(),

    // Trạng thái xung đột phiên bản nháp (HTTP 409)
    versionConflict: null,
  };
}

function nopReducer(state, action) {
  switch (action.type) {
    case 'SET_STAGE':
      return { ...state, stage: action.stage };

    case 'UPDATE_TRIAGE': {
      const nextTriage = {
        ...state.triage,
        ...action.patch,
      };
      return {
        ...state,
        triage: nextTriage,
        isDirty: true,
      };
    }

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
    () => resolveTriageContext(state.triage),
    [state.triage]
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
