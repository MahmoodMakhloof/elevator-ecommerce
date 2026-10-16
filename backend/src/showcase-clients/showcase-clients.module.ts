import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { ShowcaseClientsService } from "./showcase-clients.service";
import { ShowcaseClientsAdminController, ShowcaseClientsPublicController } from "./showcase-clients.controller";

@Module({
  imports: [PrismaModule],
  controllers: [ShowcaseClientsPublicController, ShowcaseClientsAdminController],
  providers: [ShowcaseClientsService],
})
export class ShowcaseClientsModule {}
