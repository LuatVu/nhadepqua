import type { DesignEntity, DesignMediaEntity, DesignStatus } from './design.entities.js';

/** Most renders and drawings one design may have. */
export const MAX_RENDERS = 30;
export const MAX_DRAWINGS = 20;
export const MAX_HOTSPOTS_PER_RENDER = 30;
/** Watermarked preview pages made per drawing (the rest is only in the download). */
export const MAX_PREVIEW_PAGES = 6;
/** Lifetime of a drawing download link (UC-DESIGN-11). */
export const DOWNLOAD_LINK_TTL_SECONDS = 15 * 60;

/**
 * Any content change by the designer (fields, media, furniture points) puts the design
 * back to draft, so nothing reaches the public without a new review (Q23).
 */
export const STATUS_AFTER_EDIT: DesignStatus = 'DRAFT';

/** Whether an edit takes the design off the public site. */
export function editUnpublishes(status: DesignStatus): boolean {
  return status === 'APPROVED' || status === 'HIDDEN';
}

export const DESIGNER_ACTIONS = ['SUBMIT', 'HIDE', 'SHOW', 'DELETE'] as const;
export type DesignerAction = (typeof DESIGNER_ACTIONS)[number];

/** Statuses each designer action starts from; the service refuses any other (409). */
export const ACTION_FROM: Record<DesignerAction, readonly DesignStatus[]> = {
  SUBMIT: ['DRAFT', 'REJECTED'],
  HIDE: ['APPROVED'],
  SHOW: ['HIDDEN'],
  DELETE: ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'HIDDEN'],
};

/** What the designer may do now, so clients show only those buttons. */
export function designerActions(status: DesignStatus): DesignerAction[] {
  return DESIGNER_ACTIONS.filter((action) => ACTION_FROM[action].includes(status));
}

export interface SubmitProblem {
  field: string;
  message: string;
}

/** Why the design cannot be sent for review yet (empty when it can). */
export function submitProblems(
  design: Pick<DesignEntity, 'status' | 'description' | 'lotWidthM' | 'lotLengthM'>,
  media: Pick<DesignMediaEntity, 'kind' | 'processingStatus'>[],
): SubmitProblem[] {
  const problems: SubmitProblem[] = [];
  if (design.status !== 'DRAFT' && design.status !== 'REJECTED') {
    problems.push({ field: 'status', message: 'Chỉ gửi duyệt được mẫu đang nháp hoặc bị từ chối.' });
  }
  if (design.description.trim().length < 50) {
    problems.push({ field: 'description', message: 'Mô tả cần ít nhất 50 ký tự.' });
  }
  if (design.lotWidthM === null || design.lotLengthM === null) {
    problems.push({ field: 'lot', message: 'Nhập kích thước đất (rộng × dài).' });
  }
  const renders = media.filter((m) => m.kind === 'RENDER');
  const drawings = media.filter((m) => m.kind === 'DRAWING');
  if (renders.length === 0) problems.push({ field: 'renders', message: 'Cần ít nhất một ảnh render.' });
  if (drawings.length === 0) problems.push({ field: 'drawings', message: 'Cần ít nhất một bản vẽ.' });
  if (media.some((m) => m.processingStatus === 'PENDING')) {
    problems.push({ field: 'media', message: 'Hệ thống đang xử lý ảnh hoặc bản vẽ, vui lòng chờ một chút.' });
  }
  if (media.some((m) => m.processingStatus === 'FAILED')) {
    problems.push({ field: 'media', message: 'Có tệp không xử lý được, hãy xoá và tải lại.' });
  }
  return problems;
}

/** "5x20", "5 x 20", "4,5x16" -> { width, length } in metres. */
export function parseLot(value: string): { width: number; length: number } | null {
  const match = /^\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*$/i.exec(value);
  if (!match) return null;
  const width = Number(match[1].replace(',', '.'));
  const length = Number(match[2].replace(',', '.'));
  return width > 0 && length > 0 ? { width, length } : null;
}

/** Lots this close count as the same size when filtering ("5x20" also finds 5.2 × 19). */
export const LOT_WIDTH_TOLERANCE_M = 0.5;
export const LOT_LENGTH_TOLERANCE_M = 2;
