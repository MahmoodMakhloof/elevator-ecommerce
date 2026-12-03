import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class InviteMemberDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone!: string;

  @IsIn(['SALES', 'ACCOUNTS'])
  role!: 'SALES' | 'ACCOUNTS';
}

export class ChangeMemberRoleDto {
  @IsIn(['SALES', 'ACCOUNTS'])
  role!: 'SALES' | 'ACCOUNTS';
}
