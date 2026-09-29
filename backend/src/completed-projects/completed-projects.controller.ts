import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CompletedProjectsService } from "./completed-projects.service";
import { CreateCompletedProjectDto, UpdateCompletedProjectDto } from "./dto/completed-project.dto";

@ApiTags("client/completed-projects")
@Controller("client/completed-projects")
export class CompletedProjectsPublicController {
  constructor(private readonly service: CompletedProjectsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "Published completed projects (public gallery)" })
  list() {
    return this.service.listPublished();
  }

  @Public()
  @Get(":id")
  @ApiOperation({ summary: "One published completed project" })
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.getPublished(id);
  }
}

@ApiTags("admin/completed-projects")
@Controller("admin/completed-projects")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class CompletedProjectsAdminController {
  constructor(private readonly service: CompletedProjectsService) {}

  @Get()
  @ApiOperation({ summary: "All completed projects, drafts included" })
  list() {
    return this.service.listAll();
  }

  @Post()
  create(@Body() dto: CreateCompletedProjectDto) {
    return this.service.create(dto);
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateCompletedProjectDto) {
    return this.service.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
