import { Injectable } from '@nestjs/common';
import { MediaUrlService } from '../../common/media-url.service.js';
import type { CatalogSnapshot } from '../catalog/catalog.service.js';
import type { LandingCardDto, LandingSectionDto, MapPointDto, ProjectFactsDto, SectionImageDto } from './dto/landing.dto.js';
import type { LandingPageEntity, LandingStatus } from './landing.entities.js';
import { KIND_LABELS, PROJECT_STATUS_LABELS, type StoredImage, type StoredSection, landingPath } from './landing-rules.js';

export const LANDING_STATUS_LABELS: Record<LandingStatus, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đang hiển thị',
  EXPIRED: 'Đã hết hạn',
  REMOVED: 'Đã bị gỡ',
};

/** A published page whose time ran out counts as EXPIRED (no job needed, like posts). */
export function effectiveLandingStatus(page: Pick<LandingPageEntity, 'status' | 'expiresAt'>, now = new Date()): LandingStatus {
  if (page.status === 'PUBLISHED' && page.expiresAt && page.expiresAt <= now) return 'EXPIRED';
  return page.status;
}

/** Turns stored landing pages into the shapes the web shows. */
@Injectable()
export class LandingMapper {
  constructor(private readonly media: MediaUrlService) {}

  card(page: LandingPageEntity, catalog: CatalogSnapshot): LandingCardDto {
    const province = page.provinceCode ? catalog.provinceByCode.get(page.provinceCode) : undefined;
    const ward = page.wardCode ? catalog.wardByCode.get(page.wardCode) : undefined;
    return {
      publicId: page.publicId,
      kind: { code: page.kind, label: KIND_LABELS[page.kind] },
      path: landingPath(page),
      title: page.title,
      summary: page.summary,
      coverUrl: this.media.url(page.coverImageKey),
      avatarUrl: this.media.url(page.avatarKey),
      province: province ? { code: province.code, name: province.name, slug: province.slug } : null,
      ward: ward ? { code: ward.code, name: ward.fullName, slug: ward.slug } : null,
      project: page.kind === 'PROJECT' ? this.facts(page, catalog) : null,
      publishedAt: page.publishedAt?.toISOString() ?? null,
    };
  }

  facts(page: LandingPageEntity, catalog: CatalogSnapshot): ProjectFactsDto {
    return {
      investor: page.investor,
      propertyTypes: page.propertyTypes.map((code) => ({ code, label: catalog.propertyTypeByCode.get(code)?.label ?? code })),
      scale: page.scale,
      priceFrom: page.priceFrom,
      status: page.projectStatus ? { code: page.projectStatus, label: PROJECT_STATUS_LABELS[page.projectStatus] } : null,
    };
  }

  point(page: Pick<LandingPageEntity, 'latitude' | 'longitude'>): MapPointDto | null {
    return page.latitude !== null && page.longitude !== null ? { latitude: page.latitude, longitude: page.longitude } : null;
  }

  /** `uploadIds` (owner views) maps storage keys back to the uploads the editor sends. */
  sections(sections: StoredSection[], uploadIds?: Map<string, string>): LandingSectionDto[] {
    const image = (stored: StoredImage): SectionImageDto => ({
      url: this.media.url(stored.key) ?? '',
      width: stored.width,
      height: stored.height,
      caption: stored.caption ?? null,
      uploadId: uploadIds?.get(stored.key) ?? null,
    });
    return sections.map((s) => ({
      type: s.type,
      background: s.background,
      title: s.title,
      body: s.body ?? null,
      image: s.image ? image(s.image) : null,
      imageRight: s.imageRight ?? true,
      images: (s.images ?? []).map(image),
      items: s.items ?? [],
      columns: s.columns ?? [],
      rows: s.rows ?? [],
      videoId: s.videoId ?? null,
    }));
  }
}
