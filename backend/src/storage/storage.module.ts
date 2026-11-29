import { Global, Module } from "@nestjs/common";
import { StorageService } from "./storage.service";

/** File storage (local disk or S3/R2), shared by every module that stores uploads. */
@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
