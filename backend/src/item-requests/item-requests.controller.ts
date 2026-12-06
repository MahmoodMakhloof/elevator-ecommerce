import { MemberAccess } from '../business/member-access';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ItemRequestsService } from "./item-requests.service";
import { CreateItemRequestDto } from "./dto/create-item-request.dto";
import { ApproveItemRequestDto } from "./dto/approve-item-request.dto";
import { MergeItemRequestDto } from "./dto/merge-item-request.dto";
import { RejectItemRequestDto } from "./dto/reject-item-request.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@ApiTags("Item Requests")
@Controller("item-requests")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ItemRequestsController {
  constructor(private readonly itemRequestsService: ItemRequestsService) {}

  // ---- Trader endpoints ----

  @MemberAccess('catalog.write')
  @Post()
  @Roles("TRADER")
  @ApiOperation({ summary: "Request a new catalog item" })
  create(@CurrentUser("id") userId: string, @Body() dto: CreateItemRequestDto) {
    return this.itemRequestsService.create(userId, dto);
  }

  @MemberAccess('catalog.write')
  @Get("mine")
  @Roles("TRADER")
  @ApiOperation({ summary: "List my item requests" })
  findMine(@CurrentUser("id") userId: string) {
    return this.itemRequestsService.findMine(userId);
  }

  @MemberAccess('catalog.write')
  @Get("similar")
  @Roles("TRADER")
  @ApiOperation({
    summary: "Find existing items similar to a query (duplicate detection)",
  })
  findSimilar(@CurrentUser("id") userId: string, @Query("q") q: string) {
    return this.itemRequestsService.findSimilarItems(userId, q);
  }

  @MemberAccess('catalog.write')
  @Patch(":id/cancel")
  @Roles("TRADER")
  @ApiOperation({ summary: "Cancel my pending item request" })
  cancel(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.itemRequestsService.cancel(userId, id);
  }

  // ---- Admin endpoints ----

  @Get()
  @Roles("ADMIN")
  @ApiOperation({ summary: "List item requests (optionally filtered by status)" })
  findAll(@Query("status") status?: string) {
    return this.itemRequestsService.findAllForAdmin(status);
  }

  @Patch(":id/approve")
  @Roles("ADMIN")
  @ApiOperation({
    summary: "Approve: create the catalog item (with optional field overrides)",
  })
  approve(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: ApproveItemRequestDto
  ) {
    return this.itemRequestsService.approve(adminUserId, id, dto);
  }

  @Patch(":id/merge")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Merge: link the request to an existing catalog item" })
  merge(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: MergeItemRequestDto
  ) {
    return this.itemRequestsService.merge(adminUserId, id, dto);
  }

  @Patch(":id/reject")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Reject the request with a reason" })
  reject(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: RejectItemRequestDto
  ) {
    return this.itemRequestsService.reject(adminUserId, id, dto);
  }
}
