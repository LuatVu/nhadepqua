import { Injectable } from '@nestjs/common';
import { MediaUrlService } from '../../common/media-url.service.js';
import {
  DIRECTION_LABELS,
  FURNITURE_LABELS,
  LEGAL_STATUS_LABELS,
  TRANSACTION_TYPES,
  labelled,
} from '../catalog/catalog.labels.js';
import type { CatalogSnapshot } from '../catalog/catalog.service.js';
import type { PostDetailDto, PostOwnerPageDto, PostProjectRefDto, PostSummaryDto } from './dto/post.dto.js';
import { type PostEntity, type PostImageEntity, postPath } from './post.entities.js';

@Injectable()
export class PostsMapper {
  constructor(private readonly media: MediaUrlService) {}

  mediaUrl(key: string | null): string | null {
    return this.media.url(key);
  }

  summary(post: PostEntity, catalog: CatalogSnapshot): PostSummaryDto {
    const province = catalog.provinceByCode.get(post.provinceCode);
    const ward = catalog.wardByCode.get(post.wardCode);
    const type = catalog.propertyTypeByCode.get(post.propertyType);
    const vip = catalog.vipLevels.find((v) => v.code === post.vipLevel);
    return {
      id: post.id,
      publicId: post.publicId,
      path: postPath(post),
      title: post.title,
      transactionType: {
        code: post.transactionType,
        label: TRANSACTION_TYPES[post.transactionType].label,
      },
      propertyType: { code: post.propertyType, label: type?.label ?? post.propertyType },
      price: post.price,
      areaM2: post.areaM2,
      pricePerM2: post.pricePerM2,
      bedrooms: post.bedrooms,
      bathrooms: post.bathrooms,
      province: {
        code: post.provinceCode,
        name: province?.name ?? '',
        slug: province?.slug ?? '',
      },
      ward: { code: post.wardCode, name: ward?.fullName ?? '', slug: ward?.slug ?? '' },
      address: post.address,
      vipLevel: { code: post.vipLevel, label: vip?.label ?? post.vipLevel },
      coverImageUrl: this.media.url(post.coverImageKey),
      publishedAt: post.publishedAt?.toISOString() ?? null,
      bumpedAt: post.bumpedAt?.toISOString() ?? null,
    };
  }

  detail(
    post: PostEntity,
    images: PostImageEntity[],
    catalog: CatalogSnapshot,
    project: PostProjectRefDto | null,
    ownerPage: PostOwnerPageDto | null,
  ): PostDetailDto {
    const summary = this.summary(post, catalog);
    const altBase = `${summary.propertyType.label} ${summary.ward.name}, ${summary.province.name}`;
    return {
      // oxlint-disable-next-line no-misused-spread -- summary is a plain object literal
      ...summary,
      status: post.status,
      description: post.description,
      floors: post.floors,
      frontageM: post.frontageM,
      roadWidthM: post.roadWidthM,
      direction: labelled(DIRECTION_LABELS, post.direction),
      furniture: labelled(FURNITURE_LABELS, post.furniture),
      legalStatus: labelled(LEGAL_STATUS_LABELS, post.legalStatus),
      latitude: post.latitude,
      longitude: post.longitude,
      contactName: post.contactName,
      contactPhone: post.contactPhone,
      images: images.map((image, index) => ({
        url: this.media.url(image.storageKey) ?? '',
        width: image.width,
        height: image.height,
        alt: image.altText || `${altBase} - ảnh ${index + 1}`,
      })),
      project,
      ownerPage,
      expiresAt: post.expiresAt?.toISOString() ?? null,
      updatedAt: post.updatedAt.toISOString(),
    };
  }
}
