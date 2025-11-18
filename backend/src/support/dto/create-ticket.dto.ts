import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CreateTicketDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  attachments?: string; // JSON string of URLs
}
