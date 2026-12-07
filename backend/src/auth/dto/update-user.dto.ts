import { IsString, IsEmail, IsOptional, IsIn, ValidateIf } from 'class-validator';
import { DECLARED_ROLES, DeclaredRole } from '../declared-role';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({
    required: false,
    description: 'Required when `email` changes to a different address',
  })
  @IsOptional()
  @IsString()
  currentPassword?: string;

  @ApiProperty({
    required: false,
    nullable: true,
    enum: DECLARED_ROLES,
    description: 'What the user says they are (unverified): TECHNICIAN | COMPANY | OWNER; null clears it',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(DECLARED_ROLES as unknown as string[])
  declaredRole?: DeclaredRole | null;
}
