import { Controller, Post, Body, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatMessageDto } from './dto/chat-message.dto';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('message')
  @Roles('CUSTOMER')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Send a chat message; get a reply with recommended parts and proposed actions' })
  sendMessage(@CurrentUser('id') userId: string, @Body() dto: ChatMessageDto) {
    return this.chatService.sendMessage({ userId, messages: dto.messages });
  }

  @Post('image')
  @Roles('CUSTOMER')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 6 * 1024 * 1024 }, // 6MB cap
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Send an image of a part; get a reply with matching parts' })
  async sendImage(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('text') text?: string,
    @Body('history') history?: string,
  ) {
    if (!file) {
      throw new BadRequestException('image file is required');
    }
    if (!file.mimetype?.startsWith('image/')) {
      throw new BadRequestException('uploaded file must be an image');
    }

    let priorTurns: { role: 'user' | 'model'; text: string }[] = [];
    if (history) {
      try {
        const parsed = JSON.parse(history);
        if (Array.isArray(parsed)) priorTurns = parsed;
      } catch {
        throw new BadRequestException('history must be valid JSON');
      }
    }

    const messages = [
      ...priorTurns,
      {
        role: 'user' as const,
        text: text ?? '',
        image: { mimeType: file.mimetype, data: file.buffer.toString('base64') },
      },
    ];

    return this.chatService.sendMessage({ userId, messages });
  }
}
