export class CodeLabelDto {
  code: string;
  label: string;
}

export class PlaceRefDto {
  code: string;
  name: string;
  slug: string;
}

export class PostSummaryDto {
  id: string;
  publicId: number;
  /** Web path of the detail page, e.g. /ban-can-ho-2pn-pr10234 */
  path: string;
  title: string;
  transactionType: CodeLabelDto;
  propertyType: CodeLabelDto;
  /** VND; per month when RENT; null = negotiable */
  price: number | null;
  areaM2: number;
  pricePerM2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  province: PlaceRefDto;
  ward: PlaceRefDto;
  address: string | null;
  vipLevel: CodeLabelDto;
  coverImageUrl: string | null;
  publishedAt: string | null;
  bumpedAt: string | null;
}

export class PostImageDto {
  url: string;
  width: number | null;
  height: number | null;
  alt: string;
}

export class PostProjectRefDto {
  title: string;
  /** Project page, e.g. /song-hong-garden-da45 */
  path: string;
}

export class PostOwnerPageDto {
  /** AGENT_PAGE or BUSINESS_PAGE */
  kind: string;
  /** Môi giới / Doanh nghiệp */
  kindLabel: string;
  title: string;
  summary: string | null;
  avatarUrl: string | null;
  /** Agent or business page, e.g. /nguyen-van-an-mg38 */
  path: string;
}

export class PostDetailDto extends PostSummaryDto {
  /** PUBLISHED or EXPIRED (expired posts stay visible, noindex) */
  status: string;
  description: string;
  floors: number | null;
  frontageM: number | null;
  roadWidthM: number | null;
  direction: CodeLabelDto | null;
  furniture: CodeLabelDto | null;
  legalStatus: CodeLabelDto | null;
  latitude: number | null;
  longitude: number | null;
  contactName: string;
  contactPhone: string;
  images: PostImageDto[];
  /** The project the post belongs to, while that project page is live (UC-POST-10) */
  project: PostProjectRefDto | null;
  /** The poster's live agent page, else their live business page */
  ownerPage: PostOwnerPageDto | null;
  expiresAt: string | null;
  updatedAt: string;
}

export class PageMetaDto {
  page: number;
  pageSize: number;
  total: number;
}

export class PostListResponseDto {
  data: PostSummaryDto[];
  meta: PageMetaDto;
}

export class PostFeaturedResponseDto {
  data: PostSummaryDto[];
}

export class PostDetailResponseDto {
  data: PostDetailDto;
}

export class WardCountDto {
  wardCode: string;
  total: number;
}

export class WardCountListResponseDto {
  /** Wards with at least one visible post, most posts first */
  data: WardCountDto[];
}
