import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Param,
  Patch,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { SupportService } from "./support.service";
import { CreateTicketDto } from "./dto/create-ticket.dto";
import { CreateTicketMessageDto } from "./dto/create-ticket-message.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";

@ApiTags("support")
@Controller("support")
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post("tickets")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create a support ticket" })
  createTicket(@CurrentUser() user: any, @Body() dto: CreateTicketDto) {
    return this.supportService.createTicket(user.id, dto);
  }

  @Get("tickets")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get tickets (admins see all)" })
  findAll(@CurrentUser() user: any) {
    return this.supportService.findAll(user.id, user.role);
  }

  @Get("tickets/:id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get ticket by id" })
  getTicket(@Param("id") id: string, @CurrentUser() user: any) {
    return this.supportService.getTicket(id, user.id, user.role);
  }

  @Get("tickets/:id/messages")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Ticket conversation, oldest first (owner or admin)" })
  getMessages(@Param("id") id: string, @CurrentUser() user: any) {
    return this.supportService.getMessages(id, user.id, user.role);
  }

  @Post("tickets/:id/messages")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Reply on a ticket (owner or admin) with text and/or up to 4 uploaded photos; notifies the other side" })
  addMessage(
    @Param("id") id: string,
    @CurrentUser() user: any,
    @Body() dto: CreateTicketMessageDto,
  ) {
    return this.supportService.addMessage(id, user.id, user.role, dto.body, dto.attachments);
  }

  @Patch("tickets/:id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update ticket status (admin only)" })
  updateStatus(@Param("id") id: string, @Body("status") status: string) {
    return this.supportService.updateStatus(id, status);
  }
}
