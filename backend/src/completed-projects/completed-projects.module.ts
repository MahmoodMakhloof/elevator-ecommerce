import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { CompletedProjectsService } from "./completed-projects.service";
import {
  CompletedProjectsAdminController,
  CompletedProjectsPublicController,
} from "./completed-projects.controller";

@Module({
  imports: [PrismaModule],
  controllers: [CompletedProjectsPublicController, CompletedProjectsAdminController],
  providers: [CompletedProjectsService],
})
export class CompletedProjectsModule {}
