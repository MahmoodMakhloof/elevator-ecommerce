import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { ShowcaseClientsService } from "./showcase-clients.service";
import { CreateShowcaseClientDto, UpdateShowcaseClientDto } from "./dto/showcase-client.dto";

@ApiTags("client/showcase-clients")
@Controller("client/showcase-clients")
export class ShowcaseClientsPublicController {
  constructor(private readonly service: ShowcaseClientsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "Published client logos (home page strip)" })
  list() {
    return this.service.listPublished();
  }
}

@ApiTags("admin/showcase-clients")
@Controller("admin/showcase-clients")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class ShowcaseClientsAdminController {
  constructor(private readonly service: ShowcaseClientsService) {}

  @Get()
  @ApiOperation({ summary: "All client logos, hidden ones included" })
  list() {
    return this.service.listAll();
  }

  @Post()
  create(@Body() dto: CreateShowcaseClientDto) {
    return this.service.create(dto);
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateShowcaseClientDto) {
    return this.service.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
