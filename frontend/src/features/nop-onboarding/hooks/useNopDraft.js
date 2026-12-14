/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/hooks/useNopDraft.js
 * DATETIME   : 2026-12-14T12:05:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE3
 * DESCRIPTION:
 * - Hook quản lý lưu nháp SPAF v2.0-NOP kèm kiểm tra dirty-check và xử lý xung
 *   đột phiên bản (Optimistic Lock / force_overwrite: true).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo useNopDraft.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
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

export function useNopDraft() {
  const { state, dispatch, derivedTriage } = useNopOnboarding();
  const [isSaving, setIsSaving] = useState(false);

  const buildSpafDraftPayload = useCallback(() => {
    const relatives = NEUTRAL_RELATIVE_ITEMS.map((item) => {
      const entry = state.relativesByRole[item.role];
      return {
        role: item.role,
        is_unknown: Boolean(entry?.is_unknown),
        ...(entry?.member || {}),
      };
    });

    return {
      schema_version: '2.0-NOP',
      context_code: derivedTriage.contextCode,
      anchor_type: derivedTriage.anchorType,
      target_tenant_id: state.triage.targetTenantId || null,
      clan_setup_info:
        derivedTriage.contextCode === 'CTX-05'
          ? state.triage.clanSetupInfo
          : null,
      triage_answers: {
        channelSource: state.triage.channelSource,
        purpose: state.triage.purpose,
        clanRelation: state.triage.clanRelation,
        treePresence: state.triage.treePresence,
      },
      ...state.spfMember,
      relatives,
      agreed_rules: state.triage.rulesAgreement.agreed,
      agreed_rules_snapshot: state.triage.rulesAgreement.agreed_rules_snapshot,
      agreed_tos_version: state.triage.rulesAgreement.agreed_tos_version,
      agreed_clan_rules_version:
        state.triage.rulesAgreement.agreed_clan_rules_version,
    };
  }, [state, derivedTriage]);

  const saveDraft = useCallback(
    async ({ forceOverwrite = false } = {}) => {
      const profileDraft = buildSpafDraftPayload();

      if (!state.draftToken) {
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
