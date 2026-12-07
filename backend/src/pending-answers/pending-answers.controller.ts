import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PendingAnswersService } from './pending-answers.service';

/** The customer's «بانتظار إجابتك» inbox (both apps, web account). Any signed-in account. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class PendingAnswersController {
  constructor(private readonly pending: PendingAnswersService) {}

  @Get('pending-answers')
  @ApiOperation({
    summary: 'Deal questions and ratings waiting for my answer: [{ type, id, title, link, dueAt, context? }] newest first, plus counts per type',
  })
  list(@CurrentUser('id') userId: string) {
    return this.pending.forUser(userId);
  }
}
