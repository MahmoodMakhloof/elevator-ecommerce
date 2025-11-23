import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { FilterProductDto } from './dto/filter-product.dto';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';

@Injectable()
export class ProductsService {
  constructor(
    private prisma: PrismaService,
    private activityLogsService: ActivityLogsService,
  ) {}

  async create(userId: string, dto: CreateProductDto) {
    // Get user's trader profile
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== 'TRADER' || !user.traderProfile) {
      throw new ForbiddenException('Only traders can create products');
    }

    // Check if SKU already exists
    const existingSku = await this.prisma.product.findUnique({
      where: { sku: dto.sku },
    });

    if (existingSku) {
      throw new ForbiddenException('Product with this SKU already exists');
    }

    const product = await this.prisma.product.create({
      data: {
        ...dto,
        traderId: user.traderProfile.id,
        images: {
          create: dto.images?.map((url, index) => ({
            url,
            order: index,
            isPrimary: index === 0,
          })) || [],
        },
      },
      include: {
        category: true,
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        images: {
          orderBy: { order: 'asc' },
        },
      },
    });

    // Log activity
    try {
      await this.activityLogsService.logProductCreated(
        product.id,
        userId,
        product.name,
        user.traderProfile.id,
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    return product;
  }

  async findAll(filters: FilterProductDto) {
    const {
      page = 1,
      limit = 20,
      search,
      categoryId,
      traderId,
      minPrice,
      maxPrice,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      isFeatured,
      isActive = true,
    } = filters;

    const skip = (page - 1) * limit;

    const where: any = {
      isActive,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { nameAr: { contains: search, mode: 'insensitive' } },
        { descriptionAr: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (traderId) {
      where.traderId = traderId;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    if (isFeatured !== undefined) {
      where.isFeatured = isFeatured;
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          category: true,
          trader: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          images: {
            orderBy: { order: 'asc' },
            take: 1,
          },
          _count: {
            select: {
              reviews: true,
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: products,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        images: {
          orderBy: { order: 'asc' },
        },
        reviews: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            reviews: true,
            favorites: true,
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Increment view count
    await this.prisma.product.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    });

    return product;
  }

  async update(userId: string, id: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        trader: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if user owns this product or is admin
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (
      user.role !== 'ADMIN' &&
      product.trader.user.id !== userId
    ) {
      throw new ForbiddenException('You can only update your own products');
    }

    // Destructure to exclude images (handled separately if needed)
    const { images, ...updateData } = dto;

    const updated = await this.prisma.product.update({
      where: { id },
      data: updateData as any, // Type assertion to handle Prisma's complex union types
      include: {
        category: true,
        trader: true,
        images: {
          orderBy: { order: 'asc' },
        },
      },
    });

    // Handle image updates if provided
    if (images && images.length > 0) {
      // Delete existing images
      await this.prisma.productImage.deleteMany({
        where: { productId: id },
      });

      // Create new images
      await this.prisma.productImage.createMany({
        data: images.map((url, index) => ({
          url,
          order: index,
          isPrimary: index === 0,
          productId: id,
        })),
      });

      // Fetch updated product with new images
      return this.prisma.product.findUnique({
        where: { id },
        include: {
          category: true,
          trader: true,
          images: {
            orderBy: { order: 'asc' },
          },
        },
      });
    }

    return updated;
  }

  async remove(userId: string, id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        trader: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (
      user.role !== 'ADMIN' &&
      product.trader.user.id !== userId
    ) {
      throw new ForbiddenException('You can only delete your own products');
    }

    const productName = product.name;
    const traderId = product.trader.id;

    await this.prisma.product.delete({
      where: { id },
    });

    // Log activity
    try {
      await this.activityLogsService.logProductDeleted(
        id,
        userId,
        productName,
        traderId,
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    return { message: 'Product deleted successfully' };
  }
}

