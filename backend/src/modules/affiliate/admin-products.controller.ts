import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import {
  AdminProductListResponseDto,
  AdminProductQuery,
  AdminProductResponseDto,
  ProductBody,
} from './dto/product.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/furniture-products')
@UseGuards(RolesGuard)
@Roles('ADMIN', 'MODERATOR')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Danh mục sản phẩm nội thất (UC-AFF-01), mới sửa trước' })
  list(@Query() query: AdminProductQuery): Promise<AdminProductListResponseDto> {
    return this.products.adminList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Một sản phẩm nội thất, kèm mọi link' })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminProductResponseDto> {
    return { data: await this.products.adminGet(id) };
  }

  @Post()
  @ApiOperation({ summary: 'Thêm sản phẩm nội thất và link mua theo sàn' })
  async create(@CurrentUser() user: UserEntity, @Body() body: ProductBody): Promise<AdminProductResponseDto> {
    return { data: await this.products.create(user.id, body) };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Sửa sản phẩm và thay toàn bộ link (link giữ ID khi URL không đổi). Đổi giá thì cập nhật ngày kiểm tra giá',
  })
  async update(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ProductBody,
  ): Promise<AdminProductResponseDto> {
    return { data: await this.products.update(user.id, id, body) };
  }
}
