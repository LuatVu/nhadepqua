import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../../common/roles.guard.js';
import type { UserEntity } from '../users/user.entities.js';
import { DesignersService } from './designers.service.js';
import {
  AddMediaBody,
  DesignBody,
  HotspotsBody,
  MediaOrderBody,
  MyDesignListResponseDto,
  MyDesignResponseDto,
  MyDesignsQuery,
  UpdateMediaBody,
} from './dto/design.dto.js';
import {
  AddProfilePhotoBody,
  DesignerProfileResponseDto,
  ProfilePhotoResponseDto,
  UpdateDesignerProfileBody,
} from './dto/designer.dto.js';
import { MyDesignsService } from './my-designs.service.js';

const uuid = new ParseUUIDPipe();

/** Designer's own designs and profile. Content changes send a design back to draft (Q23). */
@ApiTags('designer')
@ApiBearerAuth()
@Controller('me')
@UseGuards(RolesGuard)
@Roles('DESIGNER')
export class MyDesignsController {
  constructor(
    private readonly designs: MyDesignsService,
    private readonly profiles: DesignersService,
  ) {}

  @Get('designs')
  @ApiOperation({ summary: 'Mẫu nhà của tôi, mới sửa trước' })
  list(@CurrentUser() user: UserEntity, @Query() query: MyDesignsQuery): Promise<MyDesignListResponseDto> {
    return this.designs.list(user.id, query);
  }

  @Post('designs')
  @ApiOperation({ summary: 'Tạo mẫu nhà nháp (UC-DESIGN-05)' })
  async create(@CurrentUser() user: UserEntity, @Body() body: DesignBody): Promise<MyDesignResponseDto> {
    return { data: await this.designs.create(user.id, body) };
  }

  @Get('designs/:id')
  @ApiOperation({ summary: 'Một mẫu của tôi để sửa: mọi ảnh, bản vẽ, điểm nội thất, lý do chưa gửi duyệt được' })
  async get(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.designs.get(user.id, id) };
  }

  @Put('designs/:id')
  @ApiOperation({ summary: 'Sửa thông tin mẫu (thay toàn bộ trường). Mẫu đang chờ duyệt hoặc đã duyệt quay về nháp' })
  async update(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string, @Body() body: DesignBody): Promise<MyDesignResponseDto> {
    return { data: await this.designs.update(user.id, id, body) };
  }

  @Delete('designs/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá mẫu (xoá mềm)' })
  async remove(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<void> {
    await this.designs.remove(user.id, id);
  }

  @Post('designs/:id/media')
  @ApiOperation({ summary: 'Gắn ảnh render (DESIGN_RENDER) hoặc bản vẽ PDF/ảnh (DESIGN_DRAWING) đã tải lên; worker tạo bản xem trước' })
  async addMedia(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string, @Body() body: AddMediaBody): Promise<MyDesignResponseDto> {
    return { data: await this.designs.addMedia(user.id, id, body) };
  }

  @Patch('designs/:id/media/:mediaId')
  @ApiOperation({ summary: 'Đổi tên ảnh hoặc bản vẽ' })
  async updateMedia(
    @CurrentUser() user: UserEntity,
    @Param('id', uuid) id: string,
    @Param('mediaId', uuid) mediaId: string,
    @Body() body: UpdateMediaBody,
  ): Promise<MyDesignResponseDto> {
    return { data: await this.designs.updateMedia(user.id, id, mediaId, body) };
  }

  @Delete('designs/:id/media/:mediaId')
  @ApiOperation({ summary: 'Bỏ một ảnh hoặc bản vẽ (kèm điểm nội thất trên ảnh đó)' })
  async removeMedia(
    @CurrentUser() user: UserEntity,
    @Param('id', uuid) id: string,
    @Param('mediaId', uuid) mediaId: string,
  ): Promise<MyDesignResponseDto> {
    return { data: await this.designs.removeMedia(user.id, id, mediaId) };
  }

  @Post('designs/:id/media/order')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sắp xếp lại ảnh render (hoặc bản vẽ)' })
  async reorder(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string, @Body() body: MediaOrderBody): Promise<MyDesignResponseDto> {
    return { data: await this.designs.reorderMedia(user.id, id, body) };
  }

  @Put('designs/:id/media/:mediaId/hotspots')
  @ApiOperation({ summary: 'Thay toàn bộ điểm nội thất trên một ảnh render (UC-AFF-02)' })
  async hotspots(
    @CurrentUser() user: UserEntity,
    @Param('id', uuid) id: string,
    @Param('mediaId', uuid) mediaId: string,
    @Body() body: HotspotsBody,
  ): Promise<MyDesignResponseDto> {
    return { data: await this.designs.replaceHotspots(user.id, id, mediaId, body) };
  }

  @Post('designs/:id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gửi duyệt (UC-DESIGN-06). 422 DESIGN_INCOMPLETE kèm details.problems khi còn thiếu' })
  async submit(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.designs.submit(user.id, id) };
  }

  @Post('designs/:id/hide')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ẩn mẫu đang hiển thị' })
  async hide(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.designs.hide(user.id, id) };
  }

  @Post('designs/:id/show')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hiện lại mẫu đã ẩn (không cần duyệt lại vì nội dung không đổi)' })
  async show(@CurrentUser() user: UserEntity, @Param('id', uuid) id: string): Promise<MyDesignResponseDto> {
    return { data: await this.designs.show(user.id, id) };
  }

  @Get('designer-profile')
  @ApiOperation({ summary: 'Hồ sơ nhà thiết kế của tôi' })
  async profile(@CurrentUser() user: UserEntity): Promise<DesignerProfileResponseDto> {
    return { data: await this.profiles.myProfile(user.id) };
  }

  @Patch('designer-profile')
  @ApiOperation({ summary: 'Sửa giới thiệu, liên hệ, văn phòng, ảnh bìa (UC-DESIGN-07)' })
  async updateProfile(@CurrentUser() user: UserEntity, @Body() body: UpdateDesignerProfileBody): Promise<DesignerProfileResponseDto> {
    return { data: await this.profiles.update(user.id, body) };
  }

  @Post('designer-profile/photos')
  @ApiOperation({ summary: 'Thêm ảnh đội ngũ / văn phòng (PROFILE_GALLERY), tối đa 20' })
  async addPhoto(@CurrentUser() user: UserEntity, @Body() body: AddProfilePhotoBody): Promise<ProfilePhotoResponseDto> {
    return { data: await this.profiles.addPhoto(user.id, body) };
  }

  @Delete('designer-profile/photos/:photoId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Bỏ một ảnh đội ngũ / văn phòng' })
  async removePhoto(@CurrentUser() user: UserEntity, @Param('photoId', uuid) photoId: string): Promise<void> {
    await this.profiles.removePhoto(user.id, photoId);
  }
}
