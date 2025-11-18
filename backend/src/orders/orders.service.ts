import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderStatus } from '@prisma/client';

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateOrderDto) {
    // Get user's cart (favorites or implement cart separately)
    // For MVP, we'll assume items are passed or use a cart system
    // This is a simplified version - you'd typically get items from cart
    
    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // In a real implementation, you'd:
    // 1. Get cart items
    // 2. Calculate totals
    // 3. Create order with items
    // 4. Clear cart

    const order = await this.prisma.order.create({
      data: {
        orderNumber,
        userId,
        ...dto,
        status: 'PENDING',
        paymentStatus: 'PENDING',
        total: 0, // Calculate from items
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        orderItems: {
          include: {
            product: {
              include: {
                images: {
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    return order;
  }

  async findAll(userId: string, userRole: string) {
    const where: any = {};

    if (userRole === 'CUSTOMER') {
      where.userId = userId;
    } else if (userRole === 'TRADER') {
      // Get trader's orders through products
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        where.orderItems = {
          some: {
            product: {
              traderId: trader.id,
            },
          },
        };
      }
    }
    // ADMIN sees all

    return this.prisma.order.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        orderItems: {
          include: {
            product: {
              include: {
                trader: {
                  include: {
                    user: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, userId: string, userRole: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        orderItems: {
          include: {
            product: {
              include: {
                images: true,
                trader: {
                  include: {
                    user: {
                      select: {
                        name: true,
                        email: true,
                        phone: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // Check permissions
    if (userRole === 'CUSTOMER' && order.userId !== userId) {
      throw new NotFoundException('Order not found');
    }

    if (userRole === 'TRADER') {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        const hasProduct = order.orderItems.some(
          (item) => item.product.traderId === trader.id,
        );
        if (!hasProduct) {
          throw new NotFoundException('Order not found');
        }
      }
    }

    return order;
  }

  async updateStatus(id: string, status: OrderStatus, userId: string, userRole: string) {
    const order = await this.findOne(id, userId, userRole);

    await this.prisma.order.update({
      where: { id },
      data: { status },
    });

    return { message: 'Order status updated successfully' };
  }
}

