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
 * - 2026-12-14T12:20:00+07:00: Khởi tạo NopOnboardingPage.jsx cho NOP v3.1.0 Slice 4 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T14:25:00+07:00: Loại bỏ lời gọi sai /public/tenants (404), chuyển quyền tìm kiếm dòng họ trực tiếp cho NopClanSearchPicker (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import MfoAlarmOverlay from '../../mfo/components/MfoAlarmOverlay.jsx';
import {
  NopOnboardingProvider,
  useNopOnboarding,
} from '../store/nopOnboardingStore.js';
import { loadNopDraftByToken } from '../api/nopApi.js';
import PreNopTriageWizard from '../components/PreNopTriageWizard.jsx';
import FtbdAccordionBoard from '../components/FtbdAccordionBoard.jsx';
import NopReviewSubmitStep from '../components/NopReviewSubmitStep.jsx';

function NopOnboardingFlowInner() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state, dispatch } = useNopOnboarding();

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

      {state.stage === 'FTBD' && (
        <FtbdAccordionBoard
          onBackToTriage={() =>
            dispatch({ type: 'SET_STAGE', stage: 'TRIAGE' })
          }
          onExit={handleExitToAuth}
        />
      )}

      {(state.stage === 'REVIEW' || state.stage === 'SUBMITTED') && (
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

export default function NopOnboardingPage() {
  const location = useLocation();
  const { user } = useAuth() || {};
  const navSeed = location.state?.nopSeed || {};

  const approvedLinks = Array.isArray(user?.availableClans)
    ? user.availableClans.filter((c) => c.status === 'DA_DUYET')
    : [];

  const initialSeed = {
    stage: navSeed.isRevision ? "FTBD" : "TRIAGE",
    isAuthenticatedEeu: Boolean(user && user.status === 'DA_DUYET'),
    activeMemberLinksCount: approvedLinks.length,
    identifier: navSeed.identifier || user?.phone || user?.email || '',
    password: navSeed.password || '',
    phone: navSeed.phone || user?.phone || '',
    email: navSeed.email || user?.email || '',
    draftToken: navSeed.draftToken || null,
    caseId: navSeed.caseId || null,
    isRevision: Boolean(navSeed.isRevision),
    reviewNote: navSeed.reviewNote || '',
    spfMember: navSeed.spfMember || {},
  };

  return (
    <NopOnboardingProvider initialSeed={initialSeed}>
      <NopOnboardingFlowInner />
    </NopOnboardingProvider>
  );
}
