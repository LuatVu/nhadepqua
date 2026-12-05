import { Public } from '@nestjs/authentication';
import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({ summary: 'Kiểm tra API và kết nối CSDL (dùng cho healthcheck của Docker / giám sát)' })
  @ApiResponse({ status: 200, description: 'API và CSDL hoạt động' })
  @ApiResponse({ status: 503, description: 'DATABASE_UNAVAILABLE' })
  async check(): Promise<{ data: { status: 'ok'; database: 'ok' } }> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new AppException(
        'DATABASE_UNAVAILABLE',
        'Hệ thống đang bảo trì, vui lòng thử lại sau.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { data: { status: 'ok', database: 'ok' } };
  }
}
