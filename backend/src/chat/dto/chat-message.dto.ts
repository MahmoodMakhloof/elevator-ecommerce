import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString, ValidateNested, ArrayMinSize, ArrayMaxSize, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ChatTurnDto {
  // 'user' is the technician; 'model' is a replayed assistant reply, sent back
  // by the client so the bot keeps full conversation memory across turns.
  @ApiProperty({ enum: ['user', 'model'], example: 'user' })
  @IsIn(['user', 'model'])
  role: 'user' | 'model';

  @ApiProperty({ example: 'المصعد بيعمل صوت عالي وقت الوقوف' })
  @IsString()
  @MaxLength(2000)
  text: string;
}

export class ChatMessageDto {
  @ApiProperty({ required: false, description: 'معرّف المحادثة لاستكمالها (اختياري)' })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiProperty({ type: [ChatTurnDto], description: 'تاريخ المحادثة بما فيه آخر رسالة من العميل' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  messages: ChatTurnDto[];
}
