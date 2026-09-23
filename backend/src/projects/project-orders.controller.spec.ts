import { Test, TestingModule } from '@nestjs/testing';
import { ProjectOrdersController } from './project-orders.controller';
import { ProjectOrdersService } from './project-orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryNotesService } from '../delivery-notes/delivery-notes.service';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';

describe('ProjectOrdersController', () => {
  let controller: ProjectOrdersController;
  let projectOrdersService: ProjectOrdersService;
  let prismaService: PrismaService;
  let deliveryNotesService: DeliveryNotesService;

  const mockProjectOrdersService = {
    getProjectOrderDetails: jest.fn(),
    updateStatus: jest.fn(),
    reportDeliveryFailure: jest.fn(),
    generateInvoiceHTML: jest.fn(),
  };

  const mockPrismaService = {
    traderProfile: {
      findUnique: jest.fn(),
    },
    projectOrder: {
      findUnique: jest.fn(),
    },
  };

  const mockDeliveryNotesService = {
    getDeliveryNoteByProjectOrder: jest.fn(),
    createDeliveryNote: jest.fn(),
    generateDeliveryNoteHTML: jest.fn(),
    toTraderDeliveryNoteView: jest.fn((note) => note),
  };

  const mockUser = {
    id: 'user-123',
    role: 'TRADER',
  };

  const mockTrader = {
    id: 'trader-123',
    userId: 'user-123',
    companyName: 'Test Trader',
  };

  const mockProjectOrder = {
    id: 'project-order-123',
    orderNumber: 'PO-2025-000001',
    traderId: 'trader-123',
    userId: 'customer-123',
    status: OrderStatus.CONFIRMED,
    total: 10000,
    items: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProjectOrdersController],
      providers: [
        {
          provide: ProjectOrdersService,
          useValue: mockProjectOrdersService,
        },
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: DeliveryNotesService,
          useValue: mockDeliveryNotesService,
        },
      ],
    }).compile();

    controller = module.get<ProjectOrdersController>(ProjectOrdersController);
    projectOrdersService = module.get<ProjectOrdersService>(ProjectOrdersService);
    prismaService = module.get<PrismaService>(PrismaService);
    deliveryNotesService = module.get<DeliveryNotesService>(DeliveryNotesService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getProjectOrder', () => {
    it('should successfully get project order details', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.getProjectOrderDetails.mockResolvedValue(mockProjectOrder);

      const result = await controller.getProjectOrder(mockProjectOrder.id, mockUser);

      expect(mockPrismaService.traderProfile.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
      expect(mockProjectOrdersService.getProjectOrderDetails).toHaveBeenCalledWith(
        mockProjectOrder.id,
        mockTrader.id
      );
      expect(result).toEqual(mockProjectOrder);
    });

    it('should throw NotFoundException when trader profile not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(null);

      await expect(
        controller.getProjectOrder(mockProjectOrder.id, mockUser)
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when trader is not authorized', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.getProjectOrderDetails.mockRejectedValue(
        new ForbiddenException('You are not authorized to access this project order')
      );

      await expect(
        controller.getProjectOrder(mockProjectOrder.id, mockUser)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when project order not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.getProjectOrderDetails.mockRejectedValue(
        new NotFoundException('Project order not found')
      );

      await expect(
        controller.getProjectOrder('non-existent-id', mockUser)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('should successfully update project order status', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.updateStatus.mockResolvedValue({
        ...mockProjectOrder,
        status: OrderStatus.SHIPPED,
      });

      const dto = { status: OrderStatus.SHIPPED };
      const result = await controller.updateStatus(mockProjectOrder.id, dto, mockUser);

      expect(mockPrismaService.traderProfile.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
      expect(mockProjectOrdersService.updateStatus).toHaveBeenCalledWith(
        mockProjectOrder.id,
        OrderStatus.SHIPPED,
        mockTrader.id,
        undefined
      );
      expect(result).toEqual({ message: 'Project order status updated successfully' });
    });

    it('should throw NotFoundException when trader profile not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(null);

      const dto = { status: OrderStatus.SHIPPED };
      await expect(
        controller.updateStatus(mockProjectOrder.id, dto, mockUser)
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException for invalid status transition', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.updateStatus.mockRejectedValue(
        new BadRequestException('Invalid status transition from DELIVERED to SHIPPED')
      );

      const dto = { status: OrderStatus.SHIPPED };
      await expect(
        controller.updateStatus(mockProjectOrder.id, dto, mockUser)
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ForbiddenException when trader is not authorized', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockProjectOrdersService.updateStatus.mockRejectedValue(
        new ForbiddenException('You are not authorized to access this project order')
      );

      const dto = { status: OrderStatus.SHIPPED };
      await expect(
        controller.updateStatus(mockProjectOrder.id, dto, mockUser)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('reportDeliveryFailure', () => {
    it('should successfully report delivery failure', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      const updatedOrder = {
        ...mockProjectOrder,
        status: 'DELIVERY_FAILED' as OrderStatus,
        deliveryFailedAt: new Date(),
        deliveryFailureReason: { reason: 'CUSTOMER_UNREACHABLE', notes: 'Phone off' },
      };
      mockProjectOrdersService.reportDeliveryFailure.mockResolvedValue(updatedOrder);

      const dto = { reason: 'CUSTOMER_UNREACHABLE', notes: 'Phone off' };
      const result = await controller.reportDeliveryFailure(mockProjectOrder.id, dto, mockUser);

      expect(mockPrismaService.traderProfile.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
      expect(mockProjectOrdersService.reportDeliveryFailure).toHaveBeenCalledWith(
        mockProjectOrder.id,
        'CUSTOMER_UNREACHABLE',
        'Phone off',
        mockTrader.id
      );
      expect(result).toEqual(updatedOrder);
    });

    it('should throw BadRequestException when reason is OTHER without notes', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);

      const dto = { reason: 'OTHER', notes: '' };
      await expect(
        controller.reportDeliveryFailure(mockProjectOrder.id, dto, mockUser)
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when trader profile not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(null);

      const dto = { reason: 'CUSTOMER_UNREACHABLE', notes: 'Phone off' };
      await expect(
        controller.reportDeliveryFailure(mockProjectOrder.id, dto, mockUser)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getInvoiceHTML', () => {
    it('should successfully generate invoice HTML', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      const mockHTML = '<html><body>Invoice</body></html>';
      mockProjectOrdersService.generateInvoiceHTML.mockResolvedValue(mockHTML);

      const result = await controller.getInvoiceHTML(mockProjectOrder.id, mockUser);

      expect(mockPrismaService.traderProfile.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
      expect(mockProjectOrdersService.generateInvoiceHTML).toHaveBeenCalledWith(
        mockProjectOrder.id,
        mockTrader.id
      );
      expect(result).toEqual({ html: mockHTML });
    });

    it('should throw NotFoundException when trader profile not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(null);

      await expect(
        controller.getInvoiceHTML(mockProjectOrder.id, mockUser)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getDeliveryNoteHTML', () => {
    it('should successfully get existing delivery note HTML', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(mockProjectOrder);
      const mockDeliveryNote = { id: 'dn-123', deliveryNoteNumber: 'DN-2025-000001' };
      const mockHTML = '<html><body>Delivery Note</body></html>';
      mockDeliveryNotesService.getDeliveryNoteByProjectOrder.mockResolvedValue(mockDeliveryNote);
      mockDeliveryNotesService.generateDeliveryNoteHTML.mockResolvedValue(mockHTML);

      const result = await controller.getDeliveryNoteHTML(mockProjectOrder.id, mockUser);

      expect(mockDeliveryNotesService.getDeliveryNoteByProjectOrder).toHaveBeenCalledWith(
        mockProjectOrder.id
      );
      expect(mockDeliveryNotesService.generateDeliveryNoteHTML).toHaveBeenCalledWith('dn-123', 'INTERNAL');
      expect(result).toEqual({ html: mockHTML });
    });

    it('should create delivery note if it does not exist', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(mockProjectOrder);
      const mockDeliveryNote = { id: 'dn-123', deliveryNoteNumber: 'DN-2025-000001' };
      const mockHTML = '<html><body>Delivery Note</body></html>';
      mockDeliveryNotesService.getDeliveryNoteByProjectOrder.mockRejectedValue(
        new NotFoundException('Delivery note not found')
      );
      mockDeliveryNotesService.createDeliveryNote.mockResolvedValue(mockDeliveryNote);
      mockDeliveryNotesService.generateDeliveryNoteHTML.mockResolvedValue(mockHTML);

      const result = await controller.getDeliveryNoteHTML(mockProjectOrder.id, mockUser);

      expect(mockDeliveryNotesService.createDeliveryNote).toHaveBeenCalledWith({
        projectOrderId: mockProjectOrder.id,
        traderId: mockTrader.id,
      });
      expect(mockDeliveryNotesService.generateDeliveryNoteHTML).toHaveBeenCalledWith('dn-123', 'INTERNAL');
      expect(result).toEqual({ html: mockHTML });
    });
  });

  describe('createDeliveryNote', () => {
    it('should successfully create delivery note', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(mockProjectOrder);
      const mockDeliveryNote = { id: 'dn-123', deliveryNoteNumber: 'DN-2025-000001' };
      const mockHTML = '<html><body>Delivery Note</body></html>';
      mockDeliveryNotesService.createDeliveryNote.mockResolvedValue(mockDeliveryNote);
      mockDeliveryNotesService.generateDeliveryNoteHTML.mockResolvedValue(mockHTML);

      const result = await controller.createDeliveryNote(mockProjectOrder.id, mockUser);

      expect(mockPrismaService.projectOrder.findUnique).toHaveBeenCalledWith({
        where: { id: mockProjectOrder.id },
      });
      expect(mockDeliveryNotesService.createDeliveryNote).toHaveBeenCalledWith({
        projectOrderId: mockProjectOrder.id,
        traderId: mockTrader.id,
      });
      expect(result).toEqual({
        deliveryNote: mockDeliveryNote,
        html: mockHTML,
      });
    });

    it('should throw NotFoundException when project order not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(null);

      await expect(
        controller.createDeliveryNote('non-existent-id', mockUser)
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when trader is not authorized', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(mockTrader);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue({
        ...mockProjectOrder,
        traderId: 'different-trader-id',
      });

      await expect(
        controller.createDeliveryNote(mockProjectOrder.id, mockUser)
      ).rejects.toThrow(NotFoundException);
    });
  });
});
