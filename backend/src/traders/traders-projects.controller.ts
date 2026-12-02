import { All, Controller } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { managedAwardingGone } from '../projects/managed-awarding';

/**
 * Retired trader views of Montra-managed project awards (docs/ARCHIVE.md).
 * Old business-app / portal builds still call these: answer 410
 * PROJECT_AWARDING_RETIRED for one release, then delete this file.
 */
@ApiExcludeController()
@Controller()
export class TradersProjectsController {
  @All(['traders/projects/my-projects', 'traders/projects/my-projects/:id'])
  myProjects(): never {
    throw managedAwardingGone();
  }

  @All(['trader/project-orders/:id', 'trader/project-orders/:id/:action'])
  projectOrders(): never {
    throw managedAwardingGone();
  }
}
