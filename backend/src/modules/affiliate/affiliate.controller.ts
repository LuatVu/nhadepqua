import { Public } from '@nestjs/authentication';
import { Controller, Get, Headers, Ip, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import { AppThrottlerGuard } from '../../common/throttle.guard.js';
import { ClicksService } from './clicks.service.js';
import { GoTargetQuery, GoTargetResponseDto, ProductListResponseDto, ProductSearchQuery } from './dto/product.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('affiliate')
@Controller()
export class AffiliateController {
  constructor(
    private readonly clicks: ClicksService,
    private readonly products: ProductsService,
  ) {}

  @Public()
  @Get('affiliate/links/:id/target')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Đích của link mua nội thất (UC-AFF-04): ghi lượt bấm rồi trả URL sàn',
    description: 'Gọi từ trang /go/{id} của web, web chuyển hướng 302 tới url. 404 LINK_NOT_FOUND khi link hỏng hoặc sản phẩm ngừng bán.',
  })
  async target(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: GoTargetQuery,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<GoTargetResponseDto> {
    return { data: await this.clicks.target(id, query, { ip, userAgent }) };
  }

  @Get('furniture-products')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('DESIGNER', 'ADMIN', 'MODERATOR')
  @ApiOperation({ summary: 'Tìm sản phẩm nội thất đang bán để gắn điểm lên ảnh render (nhà thiết kế)' })
  search(@Query() query: ProductSearchQuery): Promise<ProductListResponseDto> {
    return this.products.search(query);
  }
}
