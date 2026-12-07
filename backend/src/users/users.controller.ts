import { Controller, Get, Patch, Param, Body, UseGuards, Post, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SaveAddressDto } from './dto/save-address.dto';
import { UsersService } from './users.service';
import { UpdateUserAdminDto } from './dto/update-user-admin.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get user profile' })
  getProfile(@CurrentUser() user: any) {
    return this.usersService.getProfile(user.id);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get all users (Admin only)' })
  findAll() {
    return this.usersService.findAll();
  }

  @Get('addresses')
  getAddresses(@CurrentUser() user: any) {
    return this.usersService.getAddresses(user.id);
  }

  @Post('addresses')
  saveAddress(@CurrentUser() user: any, @Body() dto: SaveAddressDto) {
    return this.usersService.saveAddress(user.id, dto);
  }

  @Delete('addresses/:addressId')
  deleteAddress(@CurrentUser() user: any, @Param('addressId') addressId: string) {
    return this.usersService.deleteAddress(user.id, addressId);
  }

  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get user by ID (Admin only)' })
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update user (Admin only)' })
  update(
    @Param('id') id: string,
    @Body() data: UpdateUserAdminDto,
    @CurrentUser() user: any,
  ) {
    return this.usersService.update(id, data, user.id, { isSuperAdmin: !!user.isSuperAdmin });
  }

  @Patch(':id/unblock-ordering')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Reset failed-delivery counter and unblock ordering (Admin only)',
  })
  unblockOrdering(@Param('id') id: string) {
    return this.usersService.unblockOrdering(id);
  }
}

