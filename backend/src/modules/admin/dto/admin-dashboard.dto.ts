import { IsDateString } from 'class-validator';
import { CodeLabelDto } from '../../posts/dto/post.dto.js';

export class DashboardQuery {
  /** First day, YYYY-MM-DD (Vietnam time) */
  @IsDateString() from: string;
  /** Last day included, YYYY-MM-DD */
  @IsDateString() to: string;
}

/** A count or VND amount for the range, and for the same-length range just before it. */
export class MetricDto {
  value: number;
  /** null for snapshots that have no history (e.g. posts showing now) */
  previous: number | null;
}

export class CodeAmountDto extends CodeLabelDto {
  value: number;
}

export class DashboardUsersDto {
  newUsers: MetricDto;
  /** Signed in during the range (last sign-in only, so an approximation) */
  activeUsers: MetricDto;
  totalUsers: MetricDto;
}

export class DashboardPostsDto {
  /** First published in the range */
  newPosts: MetricDto;
  /** Showing now */
  visiblePosts: MetricDto;
  /** Expiry date fell in the range */
  expiredPosts: MetricDto;
  newPostsByVip: CodeAmountDto[];
}

export class DashboardMoneyDto {
  /** Money paid in (PayOS; later App Store / Google Play), VND */
  topups: MetricDto;
  topupsByChannel: CodeAmountDto[];
  /** Spent from the main balance on services (A8; promotional money excluded), VND */
  usage: MetricDto;
  usageByReason: CodeAmountDto[];
}

export class DashboardDesignsDto {
  /** Waiting for review now */
  pendingReview: number;
  openReports: number;
  downloads: MetricDto;
  furnitureClicks: MetricDto;
}

export class FailedJobDto {
  jobName: string;
  finishedAt: string | null;
  error: string | null;
}

export class DashboardAttentionDto {
  pendingDesigns: number;
  openReports: number;
  frozenWallets: number;
  /** Failed job runs in the last 24 hours */
  failedJobs: FailedJobDto[];
}

export class DashboardDayDto {
  /** YYYY-MM-DD */
  date: string;
  newUsers: number;
  newPosts: number;
  /** null when the viewer may not see money (moderators) */
  topups: number | null;
}

export class DashboardDto {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  users: DashboardUsersDto;
  posts: DashboardPostsDto;
  /** Administrators only (A7) */
  money: DashboardMoneyDto | null;
  designs: DashboardDesignsDto;
  attention: DashboardAttentionDto;
  days: DashboardDayDto[];
}

export class DashboardResponseDto {
  data: DashboardDto;
}
