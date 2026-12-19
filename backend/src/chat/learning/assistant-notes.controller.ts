/** Admin review of what «مساعد مونترا» learns (learning/assistant-notes.service.ts). */
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AssistantNotesService } from './assistant-notes.service';

@ApiTags('Admin - Assistant notes')
@ApiBearerAuth()
@Controller('admin/assistant-notes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AssistantNotesController {
  constructor(private readonly notes: AssistantNotesService) {}

  @Get()
  list(@Query() q: { kind?: string; status?: string; page?: string; limit?: string }) {
    return this.notes.list({ kind: q.kind, status: q.status, page: Number(q.page), limit: Number(q.limit) });
  }

  @Post()
  create(@Body() body: { text?: string }) {
    return this.notes.createApproved(body?.text);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: { status?: string; text?: string }) {
    return this.notes.update(id, body ?? {});
  }
}
