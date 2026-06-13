import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Res,
  UseInterceptors,
  UploadedFile,
  Query,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
} from "@nestjs/swagger";
import { Response } from "express";
import { SupplierListingsService } from "./supplier-listings.service";
import { CreateSupplierListingDto } from "./dto/create-supplier-listing.dto";
import { UpdateSupplierListingDto } from "./dto/update-supplier-listing.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@ApiTags("Supplier Listings")
@Controller("supplier/listings")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SupplierListingsController {
  constructor(private readonly listingsService: SupplierListingsService) {}

  @Post()
  @Roles("TRADER")
  @ApiOperation({ summary: "Create a new listing" })
  create(
    @CurrentUser("id") userId: string,
    @Body() createDto: CreateSupplierListingDto
  ) {
    return this.listingsService.create(userId, createDto);
  }

  @Get()
  @Roles("TRADER")
  @ApiOperation({ summary: "Get all listings for current supplier" })
  findAll(@CurrentUser("id") userId: string) {
    return this.listingsService.findAll(userId);
  }

  @Get("available-items")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get items not yet listed by current supplier" })
  findAvailable(@CurrentUser("id") userId: string) {
    return this.listingsService.findAvailableItems(userId);
  }

  @Get(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get listing by ID" })
  findOne(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.findOne(userId, id);
  }

  @Get(":id/price-history")
  @Roles("TRADER")
  @ApiOperation({ summary: "Price audit trail for own listing" })
  priceHistory(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.getPriceHistory(userId, id);
  }

  @Patch(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Update listing" })
  update(
    @CurrentUser("id") userId: string,
    @Param("id") id: string,
    @Body() updateDto: UpdateSupplierListingDto
  ) {
    return this.listingsService.update(userId, id, updateDto);
  }

  @Delete(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Delete listing" })
  remove(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.remove(userId, id);
  }

  @Get("export/excel")
  @Roles("TRADER")
  @ApiOperation({ summary: "Export all listings to Excel" })
  async exportExcel(@CurrentUser("id") userId: string, @Res() res: Response) {
    const buffer = await this.listingsService.exportToExcel(userId);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=listings.xlsx");
    res.send(buffer);
  }

  @Post("upload/excel")
  @Roles("TRADER")
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiOperation({
    summary:
      "Upload Excel file to bulk update listings (dryRun=true returns a preview without writing)",
  })
  async uploadExcel(
    @CurrentUser("id") userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query("dryRun") dryRun?: string
  ) {
    if (!file) {
      throw new Error("No file uploaded");
    }

    if (dryRun === "true") {
      return this.listingsService.importFromExcel(userId, file.buffer, true);
    }
    return this.listingsService.importFromExcel(userId, file.buffer);
  }
}
