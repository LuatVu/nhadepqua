import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Repository } from 'typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { HeroSlideListResponseDto } from './hero.dto.js';
import { HeroSlideEntity } from './hero-slide.entity.js';

@ApiTags('hero')
@Public()
@Controller('hero-slides')
export class HeroController {
  constructor(
    @InjectRepository(HeroSlideEntity) private readonly slides: Repository<HeroSlideEntity>,
    private readonly media: MediaUrlService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Ảnh nền đang bật của khối hero trang chủ, theo thứ tự (UC-ADMIN-09)' })
  async list(): Promise<HeroSlideListResponseDto> {
    const rows = await this.slides.find({
      where: { isActive: true },
      order: { sortOrder: 'ASC' },
      take: 10,
    });
    return {
      data: rows.map((s) => ({
        id: s.id,
        imageUrl: this.media.url(s.imageUrl) ?? '',
        alt: s.altText,
        caption: s.caption,
        credit: s.credit,
        linkUrl: s.linkUrl,
      })),
    };
  }
}
