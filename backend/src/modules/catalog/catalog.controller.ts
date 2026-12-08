import { Public } from '@nestjs/authentication';
import { Controller, Get, HttpStatus, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/exceptions/app.exception.js';
import { MERCHANTS, MERCHANT_LABELS } from '../affiliate/affiliate.labels.js';
import { MediaUrlService } from '../../common/media-url.service.js';
import {
  DesignOptionsResponseDto,
  PostOptionsResponseDto,
  PropertyTypeListResponseDto,
  ProvinceListResponseDto,
  WardListResponseDto,
} from './catalog.dto.js';
import {
  DIRECTION_LABELS,
  FURNITURE_LABELS,
  LEGAL_STATUS_LABELS,
} from './catalog.labels.js';
import { CatalogService } from './catalog.service.js';

@ApiTags('catalog')
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly media: MediaUrlService,
  ) {}

  /** Provinces in display order. */
  @Get('provinces')
  async provinces(): Promise<ProvinceListResponseDto> {
    const { provinces } = await this.catalog.get();
    return {
      data: provinces.map((p) => ({
        code: p.code,
        name: p.name,
        fullName: p.fullName,
        slug: p.slug,
        imageUrl: p.imageKey ? this.media.legacyUrl(p.imageKey) : null,
      })),
    };
  }

  /** Wards / communes / special zones of a province, sorted by name. */
  @Get('provinces/:code/wards')
  async wards(@Param('code') code: string): Promise<WardListResponseDto> {
    const snapshot = await this.catalog.get();
    if (!snapshot.provinceByCode.has(code)) {
      throw new AppException('PROVINCE_NOT_FOUND', 'Không tìm thấy tỉnh/thành.', HttpStatus.NOT_FOUND);
    }
    return {
      data: (snapshot.wardsByProvince.get(code) ?? []).map((w) => ({
        code: w.code,
        provinceCode: w.provinceCode,
        name: w.name,
        fullName: w.fullName,
        slug: w.slug,
      })),
    };
  }

  /** Active property types in display order. */
  @Get('property-types')
  async propertyTypes(): Promise<PropertyTypeListResponseDto> {
    const { propertyTypes } = await this.catalog.get();
    return { data: propertyTypes.map(({ code, slug, label }) => ({ code, slug, label })) };
  }

  /** Fixed choices of the post form (direction, furniture, legal papers). */
  @Get('post-options')
  postOptions(): PostOptionsResponseDto {
    const list = (labels: Record<string, string>) =>
      Object.entries(labels).map(([code, label]) => ({ code, label }));
    return {
      data: {
        directions: list(DIRECTION_LABELS),
        furnitures: list(FURNITURE_LABELS),
        legalStatuses: list(LEGAL_STATUS_LABELS),
      },
    };
  }

  /** Choices of the design filters and the design form. */
  @Get('design-options')
  async designOptions(): Promise<DesignOptionsResponseDto> {
    const snapshot = await this.catalog.get();
    const slugOption = ({ code, label, slug }: { code: string; label: string; slug: string }) => ({ code, label, slug });
    return {
      data: {
        houseTypes: snapshot.designHouseTypes.map(slugOption),
        styles: snapshot.designStyles.map(slugOption),
        furnitureCategories: snapshot.furnitureCategories.map(({ code, label }) => ({ code, label })),
        floors: [1, 2, 3, 4, 5],
        bedrooms: [1, 2, 3, 4, 5],
        costs: [
          { max: 1_000_000_000, label: 'Dưới 1 tỷ' },
          { max: 1_500_000_000, label: 'Dưới 1,5 tỷ' },
          { max: 2_000_000_000, label: 'Dưới 2 tỷ' },
          { max: 3_000_000_000, label: 'Dưới 3 tỷ' },
          { max: 5_000_000_000, label: 'Dưới 5 tỷ' },
        ],
        lots: ['4x15', '5x20', '6x20', '7x20', '8x20', '10x20'],
        merchants: MERCHANTS.map((code) => ({ code, label: MERCHANT_LABELS[code] })),
      },
    };
  }
}
