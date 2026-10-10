import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString, ValidateNested, ArrayMinSize, ArrayMaxSize, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

/** One text contract for every chat turn, JSON (/chat/message) or multipart (/chat/image). */
export const CHAT_TURN_MAX_CHARS = 2000;
export const CHAT_MAX_TURNS = 50;

export class ChatTurnDto {
  // 'user' is the technician; 'model' is a replayed assistant reply, sent back
  // by the client so the bot keeps full conversation memory across turns.
  @ApiProperty({ enum: ['user', 'model'], example: 'user' })
  @IsIn(['user', 'model'])
  role: 'user' | 'model';

  @ApiProperty({ example: 'المصعد بيعمل صوت عالي وقت الوقوف' })
  @IsString()
  @MaxLength(CHAT_TURN_MAX_CHARS)
  text: string;
}

export class RecentProductDto {
  @ApiProperty({ example: 'كالون باب' })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiProperty({ required: false, nullable: true, example: 'كالون-باب' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  slug?: string | null;
}

export class ChatMessageDto {
  @ApiProperty({ required: false, description: 'معرّف المحادثة لاستكمالها (اختياري)' })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiProperty({ type: [ChatTurnDto], description: 'تاريخ المحادثة بما فيه آخر رسالة من العميل' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CHAT_MAX_TURNS)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  messages: ChatTurnDto[];

  @ApiProperty({
    required: false,
    description: 'ملخص المحادثة السابقة كما رجع من السيرفر. بيتعامل كسياق غير موثوق من العميل.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;

  @ApiProperty({ required: false, type: [RecentProductDto], description: 'آخر منتجات اتكلم عنها البوت (حد أقصى 5)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RecentProductDto)
  recentProducts?: RecentProductDto[];
}
