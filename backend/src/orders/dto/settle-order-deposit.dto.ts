import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
export class SettleOrderDepositDto {
  @IsIn(['CONFIRM', 'WAIVE', 'REJECT'])
  action: 'CONFIRM' | 'WAIVE' | 'REJECT';
  @IsOptional() @IsString() @MaxLength(2000)
  reason?: string;
}
