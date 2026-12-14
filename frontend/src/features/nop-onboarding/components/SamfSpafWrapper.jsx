/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/components/SamfSpafWrapper.jsx
 * DATETIME   : 2026-12-14T12:05:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE3
 * DESCRIPTION:
 * - Adapter bọc trực tiếp StandardMemberForm & MemberSamfSummaryBox (SAMF) hiện
 *   có trong src/features/member/components/StandardMemberForm.jsx.
 * - Hỗ trợ 3 chế độ hiển thị: mode = 'edit' | 'review' | 'locked'.
 * - Hỗ trợ cả khối thông tin chính của người khai báo (12 trường SPF) lẫn 5 vai
 *   trò thân nhân trung tính (Cha, Mẹ, Ông, Bà, Vợ / Chồng + nút Không biết).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo SamfSpafWrapper.jsx tái sử dụng StandardMemberForm (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState } from 'react';
import StandardMemberForm, {
  MemberSamfSummaryBox,
  buildSamfSummaryRows,
} from '../../member/components/StandardMemberForm.jsx';

export default function SamfSpafWrapper({
  title = 'Thông tin cá nhân',
  subtitle = 'Chạm để mở biểu mẫu khai báo chi tiết',
  fieldKey = 'spf_self',
  mode = 'edit', // 'edit' | 'review' | 'locked'
  required = true,
  requiredFields = ['full_name'],
  lockedFields = {},
  hiddenFields = [],
  showExtendedSection = true,
  allowUnknown = false,
  isUnknown = false,
  onToggleUnknown,
  value,
  onChange,
  errorText = '',
}) {
  const [modalOpen, setModalOpen] = useState(false);

  const isReadOnly = mode === 'review' || mode === 'locked';
  const summaryRows = buildSamfSummaryRows(value, {
    includeExtended: showExtendedSection,
  });

  const actionLabel =
    mode === 'locked'
      ? 'Đã khóa chỉnh sửa'
      : mode === 'review'
        ? 'Xem chi tiết'
        : 'Nhập / Sửa thông tin';

  return (
    <div className="space-y-3">
      <MemberSamfSummaryBox
        title={title}
        required={required}
        actionLabel={actionLabel}
        rows={summaryRows}
        onOpen={() => setModalOpen(true)}
        disabled={mode === 'locked'}
        errorText={errorText}
        fieldKey={fieldKey}
        allowUnknown={allowUnknown}
        isUnknown={isUnknown}
        onToggleUnknown={onToggleUnknown}
      />

      {modalOpen && (
        <StandardMemberForm
          isOpen={modalOpen}
          asModal={true}
          title={title}
          subtitle={subtitle}
          value={value}
          requiredFields={requiredFields}
          lockedFields={lockedFields}
          hiddenFields={hiddenFields}
          showExtendedSection={showExtendedSection}
          disabled={isReadOnly}
          onClose={() => setModalOpen(false)}
          onConfirm={(updatedMember) => {
            if (!isReadOnly && typeof onChange === 'function') {
              onChange(updatedMember);
            }
            setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
