/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/hooks/useNopDraft.js
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.3.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Đóng gói SPAF v2.0-NOP chuẩn NOP-DA-001 v3.1.0-FINAL-FROZEN cho đầy đủ
 *   6 ngữ cảnh CTX-01..06:
 *   + application_context (ctx_code, type, mode, tenant_id, target_member_id,
 *     triage_metadata).
 *   + applicant (12 trường SPF; đồng bộ từ claimTarget.member nếu CTX-02).
 *   + lineage_and_family (father, mother, grandfather, grandmother, spouses[],
 *     anchor_spec: ANC-0..4 / ANC-ROOT).
 *   + governance_and_proofs (referrer, security_answers, rules_consent).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-01 / G-01): declared_anchor_role theo Baseline Hybrid G-01: ANC-2 = SPOUSE_ANCHOR -> VO_CHONG; ANC-3 = PARENT_ANCHOR -> CHA/ME; ANC-4 -> ONG/BA (đồng bộ FtbdAccordionBoard) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T12:05:00+07:00: Khởi tạo useNopDraft.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:25:00+07:00: Xuất applicant & lineage_and_family chuẩn SPAF v2.0-NOP (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Đồng bộ dữ liệu CTX-02 (target_member_id, security_answers), CTX-01/03/04 (ANC-0..4, referrer) và CTX-05 (clanSetupInfo) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useState, useCallback } from 'react';
import { useNopOnboarding } from '../store/nopOnboardingStore.js';
import { saveNopDraftByToken } from '../api/nopApi.js';
import {
  NEUTRAL_RELATIVE_ITEMS,
  mapNopErrorToNaturalText,
} from '../constants/nopTerminology.js';

function mapSamfMemberToSpf12(m = {}, isUnknown = false) {
  return {
    person_ref_id: m.id || null,
    is_unknown: Boolean(isUnknown),
    full_name: String(m.full_name || '').trim(),
    alias_name: String(m.alias || m.alias_name || '').trim() || null,
    gender: m.gender || 'NAM',
    is_clan: m.is_clan !== undefined ? m.is_clan : null,
    child_type: m.child_type || null,
    is_alive: m.is_alive !== false,
    birth_date_info: {
      day: m.birth_day ? Number(m.birth_day) : null,
      month: m.birth_month ? Number(m.birth_month) : null,
      year: m.birth_year ? Number(m.birth_year) : null,
      is_lunar: Boolean(m.is_birth_lunar),
      lunar_year_text: m.birth_note || null,
    },
    death_date_info:
      m.is_alive === false
        ? {
            day: m.death_day ? Number(m.death_day) : null,
            month: m.death_month ? Number(m.death_month) : null,
            year: m.death_year ? Number(m.death_year) : null,
            is_lunar: m.is_death_lunar !== false,
            burial_place: m.death_note || null,
          }
        : null,
    hometown_address: m.origin_address_obj || m.birth_place_obj || null,
    current_residence: m.residence_address_obj || m.current_residence_obj || null,
    contact: {
      phone: String(m.phone || '').trim() || null,
      email: String(m.email || '').trim() || null,
    },
    occupation: m.occupation || null,
    biography: m.note || null,
  };
}

export function useNopDraft() {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const [isSaving, setIsSaving] = useState(false);

  const buildSpafDraftPayload = useCallback(() => {
    const isSelfClaim = derivedTriage.mode === 'SELF_CLAIM';
    const isClanSetup = derivedTriage.contextCode === 'CTX-05';

    const effectiveSelfMember = isSelfClaim
      ? {
          ...(state.claimTarget.member || {}),
          ...state.spfMember,
          full_name:
            String(state.spfMember?.full_name || '').trim() ||
            state.claimTarget.member?.full_name ||
            '',
        }
      : state.spfMember;

    const effectiveAnchorLevel = isClanSetup
      ? 'ANC-ROOT'
      : isSelfClaim
        ? 'ANC-1'
        : state.lineageAnchor.anchorLevel || 'ANC-0';

    const getRoleSpf = (roleKey) => {
      const entry = state.relativesByRole[roleKey];
      if (!entry) return null;
      return mapSamfMemberToSpf12(entry.member, entry.is_unknown);
    };

    // [G-01] ANC-2 = SPOUSE_ANCHOR (VO_CHONG); ANC-3 = PARENT_ANCHOR (CHA/ME); ANC-4 = ONG/BA.
    const currentDeclaredAnchorRole = state.lineageAnchor.declaredAnchorRole || '';
    const declaredAnchorRole = !['ANC-2', 'ANC-3', 'ANC-4'].includes(
      effectiveAnchorLevel
    )
      ? ''
      : effectiveAnchorLevel === 'ANC-2'
        ? 'VO_CHONG'
        : effectiveAnchorLevel === 'ANC-3'
          ? ['CHA', 'ME'].includes(currentDeclaredAnchorRole)
            ? currentDeclaredAnchorRole
            : ''
          : ['ONG', 'BA'].includes(currentDeclaredAnchorRole)
            ? currentDeclaredAnchorRole
            : '';

    const declaredAnchorSpf = declaredAnchorRole
      ? getRoleSpf(declaredAnchorRole)
      : null;

    const resolvedAnchorMemberId = isSelfClaim
      ? state.claimTarget.member?.id || null
      : null;

    const relatives = NEUTRAL_RELATIVE_ITEMS.map((item) => {
      const entry = state.relativesByRole[item.role];
      return {
        role: item.role,
        is_unknown: Boolean(entry?.is_unknown),
        ...(entry?.member || {}),
      };
    });

    const spouseEntry = getRoleSpf('VO_CHONG');
    const triageMetadata = {
      source_channel: state.triage.channelSource || 'd',
      clan_relation: state.triage.clanRelation || 'noi',
      platform_terms_consented: Boolean(state.triage.platformTermsConsented),
      platform_terms_consented_at:
        state.triage.platformTermsConsentedAt || new Date().toISOString(),
    };

    const hasReferrer = Boolean(
      String(state.lineageAnchor.referrerFullName || '').trim() ||
        String(state.lineageAnchor.referrerPhone || '').trim()
    );

    return {
      schema_version: '2.0-NOP',
      draft_version: state.draftVersion,
      context_code: derivedTriage.contextCode,
      anchor_type: effectiveAnchorLevel,
      target_tenant_id: state.triage.targetTenantId || null,
      target_branch_id: state.triage.targetBranchId || null,
      branch_name: state.triage.targetBranchName || state.spfMember?.branch_name || null,
      claimed_member_id: isSelfClaim
        ? state.claimTarget.member?.id || null
        : null,
      target_anchor_member_id: resolvedAnchorMemberId,
      clan_setup_info: isClanSetup ? state.triage.clanSetupInfo : null,
      application_context: {
        ctx_code: derivedTriage.contextCode,
        type: derivedTriage.caseType,
        mode: derivedTriage.mode,
        tenant_id: state.triage.targetTenantId || null,
        target_member_id: isSelfClaim
          ? state.claimTarget.member?.id || null
          : null,
        triage_metadata: triageMetadata,
      },
      applicant: mapSamfMemberToSpf12(effectiveSelfMember, false),
      lineage_and_family: {
        father: getRoleSpf('CHA'),
        mother: getRoleSpf('ME'),
        grandfather: getRoleSpf('ONG'),
        grandmother: getRoleSpf('BA'),
        spouses: spouseEntry ? [spouseEntry] : [],
        anchor_spec: {
          anchor_level: effectiveAnchorLevel,
          anchor_type: effectiveAnchorLevel,
          anchor_member_id: resolvedAnchorMemberId,
          declared_anchor_role: declaredAnchorRole || null,
          declared_anchor_member: declaredAnchorSpf,
          anchor_resolution_status: ['ANC-2', 'ANC-3', 'ANC-4'].includes(
            effectiveAnchorLevel
          )
            ? 'PENDING_ADMIN_VERIFY'
            : effectiveAnchorLevel === 'ANC-0'
              ? 'UNANCHORED_5L'
              : 'SELF_OR_ROOT',
        },
      },
      governance_and_proofs: {
        referrer: hasReferrer
          ? {
              full_name: String(state.lineageAnchor.referrerFullName || '').trim(),
              phone: String(state.lineageAnchor.referrerPhone || '').trim(),
            }
          : null,
        security_answers: isSelfClaim
          ? {
              father_name_answer: String(
                state.claimTarget.securityAnswers.father_name_answer || ''
              ).trim(),
              mother_name_answer: String(
                state.claimTarget.securityAnswers.mother_name_answer || ''
              ).trim(),
              birth_or_branch_answer: String(
                state.claimTarget.securityAnswers.birth_or_branch_answer || ''
              ).trim(),
            }
          : null,
        rules_consent: Boolean(
          state.triage.platformTermsConsented ||
            state.triage.rulesAgreement.agreed
        ),
      },
      triage_metadata: triageMetadata,
      triage_answers: {
        channelSource: state.triage.channelSource,
        purpose: state.triage.purpose,
        clanRelation: state.triage.clanRelation,
        treePresence: state.triage.treePresence,
        platformTermsConsented: state.triage.platformTermsConsented,
        platformTermsConsentedAt: state.triage.platformTermsConsentedAt,
      },
      ...effectiveSelfMember,
      relatives,
      agreed_rules: Boolean(
        state.triage.platformTermsConsented ||
          state.triage.rulesAgreement.agreed
      ),
      agreed_rules_snapshot: state.triage.rulesAgreement.agreed_rules_snapshot,
      agreed_tos_version: state.triage.rulesAgreement.agreed_tos_version,
      agreed_clan_rules_version:
        state.triage.rulesAgreement.agreed_clan_rules_version,
    };
  }, [state, derivedTriage]);

  const saveDraft = useCallback(
    async ({ forceOverwrite = false } = {}) => {
      const profileDraft = buildSpafDraftPayload();

      const canPersistToServer = Boolean(state.isAuthenticatedEeu || state.draftToken);
      if (!canPersistToServer) {
        return {
          ok: false,
          blockedUnverified: true,
          error: {
            title: 'Chưa mở khóa lưu bản nháp lên máy chủ',
            message:
              'Chức năng lưu bản nháp lên máy chủ sẽ mở sau khi Bác hoàn tất bước xác nhận bảo mật ở màn hình tiếp theo. Dữ liệu hiện tại đã được giữ tạm an toàn trên trình duyệt.',
          },
        };
      }

      if (!state.draftToken && state.isAuthenticatedEeu) {
        dispatch({
          type: 'DRAFT_SAVED',
          draftVersion: state.draftVersion + 1,
        });
        return { ok: true, localOnly: true, profileDraft };
      }

      setIsSaving(true);
      try {
        const res = await saveNopDraftByToken(state.draftToken, {
          tenantId: state.triage.targetTenantId || null,
          claimMode: derivedTriage.caseType,
          profileDraft,
          expectedDraftVersion: state.draftVersion,
          forceOverwrite,
        });

        dispatch({
          type: 'DRAFT_SAVED',
          caseId: res?.caseId || state.caseId,
          draftToken: res?.draftToken || state.draftToken,
          draftVersion: res?.draftVersion || state.draftVersion + 1,
        });

        return { ok: true, data: res, profileDraft };
      } catch (err) {
        const mapped = mapNopErrorToNaturalText(err);
        if (mapped.isVersionConflict) {
          dispatch({
            type: 'SET_VERSION_CONFLICT',
            conflict: {
              title: mapped.title,
              message: mapped.message,
            },
          });
        }
        return { ok: false, error: mapped };
      } finally {
        setIsSaving(false);
      }
    },
    [state, derivedTriage, buildSpafDraftPayload, dispatch]
  );

  return {
    isSaving,
    isDirty: state.isDirty,
    draftVersion: state.draftVersion,
    versionConflict: state.versionConflict,
    buildSpafDraftPayload,
    saveDraft,
    dismissVersionConflict: () =>
      dispatch({ type: 'SET_VERSION_CONFLICT', conflict: null }),
  };
}
