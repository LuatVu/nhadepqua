import { Module } from '@nestjs/common';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { DesignsModule } from '../designs/designs.module.js';
import { UsersModule } from '../users/users.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [DesignsModule, UsersModule, ProjectsModule],
  controllers: [ReportsController],
  providers: [ReportsService, AdminAuditService],
})
export class ReportsModule {}
