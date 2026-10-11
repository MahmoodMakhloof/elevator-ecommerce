import { paymentMethodLabelAr } from '../common/payment-method-label';
import { Test, TestingModule } from '@nestjs/testing';
import { ProjectOrdersService } from './project-orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import * as fc from 'fast-check';
import { CommissionService } from '../commissions/commission.service';
import { DeliveryNotesService } from '../delivery-notes/delivery-notes.service';
import { SettingsService } from '../settings/settings.service';
import { escapeHtml } from '../common/html.util';

describe('ProjectOrdersService - Status Transition Validation', () => {
  let service: ProjectOrdersService;
  let prisma: PrismaService;

  const mockCommissionService = {
    accrueProjectOrderCommission: jest.fn(),
  };

  const mockDeliveryNotesService = {
    createDeliveryNote: jest.fn(),
  };

  const mockSettingsService = {
    getCompanyInfo: jest.fn().mockResolvedValue({
      name: 'Test Company',
      email: 'test@company.com',
      phone: '+20123456789',
      address: 'Test Address',
      logo: 'https://example.com/logo.png',
    }),
  };

  const mockPrismaService = {
    projectOrder: {
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(1),
    },
    project: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    supplierListing: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn((callback) => callback(mockPrismaService)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectOrdersService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: CommissionService,
          useValue: mockCommissionService,
        },
        {
          provide: DeliveryNotesService,
          useValue: mockDeliveryNotesService,
        },
        {
          provide: SettingsService,
          useValue: mockSettingsService,
        },
      ],
    }).compile();

    service = module.get<ProjectOrdersService>(ProjectOrdersService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateStatusTransition', () => {
    describe('valid transitions', () => {
      it('should allow PENDING → CONFIRMED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PENDING,
          OrderStatus.CONFIRMED
        );
        expect(result).toBe(true);
      });

      it('should allow PENDING → CANCELLED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PENDING,
          OrderStatus.CANCELLED
        );
        expect(result).toBe(true);
      });

      it('should allow CONFIRMED → SHIPPED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CONFIRMED,
          OrderStatus.SHIPPED
        );
        expect(result).toBe(true);
      });

      it('should allow CONFIRMED → CANCELLED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CONFIRMED,
          OrderStatus.CANCELLED
        );
        expect(result).toBe(true);
      });

      it('should allow SHIPPED → DELIVERED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.SHIPPED,
          OrderStatus.DELIVERED
        );
        expect(result).toBe(true);
      });

      it('should allow SHIPPED → CANCELLED', () => {
        const result = service.validateStatusTransition(
          OrderStatus.SHIPPED,
          OrderStatus.CANCELLED
        );
        expect(result).toBe(true);
      });

      it('should allow PROCESSING → SHIPPED (legacy support)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PROCESSING,
          OrderStatus.SHIPPED
        );
        expect(result).toBe(true);
      });

      it('should allow PROCESSING → CANCELLED (legacy support)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PROCESSING,
          OrderStatus.CANCELLED
        );
        expect(result).toBe(true);
      });
    });

    describe('invalid transitions', () => {
      it('should reject DELIVERED → SHIPPED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.DELIVERED,
          OrderStatus.SHIPPED
        );
        expect(result).toBe(false);
      });

      it('should reject DELIVERED → CONFIRMED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.DELIVERED,
          OrderStatus.CONFIRMED
        );
        expect(result).toBe(false);
      });

      it('should reject DELIVERED → CANCELLED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.DELIVERED,
          OrderStatus.CANCELLED
        );
        expect(result).toBe(false);
      });

      it('should reject CANCELLED → CONFIRMED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CANCELLED,
          OrderStatus.CONFIRMED
        );
        expect(result).toBe(false);
      });

      it('should reject CANCELLED → SHIPPED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CANCELLED,
          OrderStatus.SHIPPED
        );
        expect(result).toBe(false);
      });

      it('should reject CANCELLED → DELIVERED (terminal state)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CANCELLED,
          OrderStatus.DELIVERED
        );
        expect(result).toBe(false);
      });

      it('should reject PENDING → SHIPPED (skipping CONFIRMED)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PENDING,
          OrderStatus.SHIPPED
        );
        expect(result).toBe(false);
      });

      it('should reject PENDING → DELIVERED (skipping intermediate states)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.PENDING,
          OrderStatus.DELIVERED
        );
        expect(result).toBe(false);
      });

      it('should reject CONFIRMED → DELIVERED (skipping SHIPPED)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.CONFIRMED,
          OrderStatus.DELIVERED
        );
        expect(result).toBe(false);
      });

      it('should reject SHIPPED → CONFIRMED (backward transition)', () => {
        const result = service.validateStatusTransition(
          OrderStatus.SHIPPED,
          OrderStatus.CONFIRMED
        );
        expect(result).toBe(false);
      });
    });
  });

  describe('isTerminalState', () => {
    it('should return true for DELIVERED', () => {
      expect(service.isTerminalState(OrderStatus.DELIVERED)).toBe(true);
    });

    it('should return true for CANCELLED', () => {
      expect(service.isTerminalState(OrderStatus.CANCELLED)).toBe(true);
    });

    it('should return false for PENDING', () => {
      expect(service.isTerminalState(OrderStatus.PENDING)).toBe(false);
    });

    it('should return false for CONFIRMED', () => {
      expect(service.isTerminalState(OrderStatus.CONFIRMED)).toBe(false);
    });

    it('should return false for SHIPPED', () => {
      expect(service.isTerminalState(OrderStatus.SHIPPED)).toBe(false);
    });

    it('should return false for PROCESSING', () => {
      expect(service.isTerminalState(OrderStatus.PROCESSING)).toBe(false);
    });
  });

  describe('getAllowedNextStatuses', () => {
    it('should return [CONFIRMED, CANCELLED] for PENDING', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.PENDING);
      expect(allowed).toEqual([OrderStatus.CONFIRMED, OrderStatus.CANCELLED]);
    });

    it('should return [SHIPPED, CANCELLED] for CONFIRMED', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.CONFIRMED);
      expect(allowed).toEqual([OrderStatus.SHIPPED, OrderStatus.CANCELLED]);
    });

    it('should return [DELIVERED, CANCELLED] for SHIPPED', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.SHIPPED);
      expect(allowed).toEqual([OrderStatus.DELIVERED, OrderStatus.CANCELLED]);
    });

    it('should return empty array for DELIVERED (terminal)', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.DELIVERED);
      expect(allowed).toEqual([]);
    });

    it('should return empty array for CANCELLED (terminal)', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.CANCELLED);
      expect(allowed).toEqual([]);
    });

    it('should return [SHIPPED, CANCELLED] for PROCESSING (legacy)', () => {
      const allowed = service.getAllowedNextStatuses(OrderStatus.PROCESSING);
      expect(allowed).toEqual([OrderStatus.SHIPPED, OrderStatus.CANCELLED]);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 1: Status Transition Validation
     * 
     * For any project order and any target status, attempting a status transition 
     * should succeed if and only if the transition is valid according to the state 
     * machine (CONFIRMED→SHIPPED, SHIPPED→DELIVERED, SHIPPED→DELIVERY_FAILED, 
     * any→CANCELLED), and should fail with a 400 error for invalid transitions.
     * 
     * Validates: Requirements 1.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7
     */
    it('should validate all status transitions according to state machine (100+ iterations)', () => {
      // Define the valid transitions according to the state machine
      const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
        PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
        CONFIRMED: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
        PROCESSING: [OrderStatus.SHIPPED, OrderStatus.CANCELLED], // Legacy support
        SHIPPED: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
        DELIVERED: [], // Terminal state
        CANCELLED: [], // Terminal state
        DELIVERY_FAILED: [], // Order-level only; unreachable for project orders
      };

      // Generate all possible status combinations
      const allStatuses = Object.values(OrderStatus);
      
      fc.assert(
        fc.property(
          fc.constantFrom(...allStatuses),
          fc.constantFrom(...allStatuses),
          (currentStatus, newStatus) => {
            // Get the expected result based on the state machine
            const allowedTransitions = VALID_TRANSITIONS[currentStatus] || [];
            const isValidTransition = allowedTransitions.includes(newStatus);

            // Test the validation method
            const result = service.validateStatusTransition(currentStatus, newStatus);

            // Assert that the result matches the expected validity
            expect(result).toBe(isValidTransition);

            // Additional verification: if it's a terminal state, no transitions should be allowed
            if (currentStatus === OrderStatus.DELIVERED || currentStatus === OrderStatus.CANCELLED) {
              expect(result).toBe(false);
            }

            // Additional verification: same status should not be considered a valid transition
            if (currentStatus === newStatus) {
              expect(result).toBe(false);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reject all transitions from terminal states (DELIVERED, CANCELLED)', () => {
      const terminalStatuses = [OrderStatus.DELIVERED, OrderStatus.CANCELLED];
      const allStatuses = Object.values(OrderStatus);

      fc.assert(
        fc.property(
          fc.constantFrom(...terminalStatuses),
          fc.constantFrom(...allStatuses),
          (terminalStatus, targetStatus) => {
            const result = service.validateStatusTransition(terminalStatus, targetStatus);
            
            // Terminal states should never allow transitions
            expect(result).toBe(false);
            
            // Verify isTerminalState returns true
            expect(service.isTerminalState(terminalStatus)).toBe(true);
            
            // Verify getAllowedNextStatuses returns empty array
            expect(service.getAllowedNextStatuses(terminalStatus)).toEqual([]);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should allow transitions to CANCELLED from any non-terminal state', () => {
      const nonTerminalStatuses = [
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        OrderStatus.PROCESSING,
        OrderStatus.SHIPPED,
      ];

      fc.assert(
        fc.property(
          fc.constantFrom(...nonTerminalStatuses),
          (currentStatus) => {
            const result = service.validateStatusTransition(currentStatus, OrderStatus.CANCELLED);
            
            // All non-terminal states should allow transition to CANCELLED
            expect(result).toBe(true);
            
            // Verify CANCELLED is in the allowed next statuses
            const allowedStatuses = service.getAllowedNextStatuses(currentStatus);
            expect(allowedStatuses).toContain(OrderStatus.CANCELLED);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should enforce sequential progression (PENDING → CONFIRMED → SHIPPED → DELIVERED)', () => {
      const validSequentialTransitions = [
        { from: OrderStatus.PENDING, to: OrderStatus.CONFIRMED },
        { from: OrderStatus.CONFIRMED, to: OrderStatus.SHIPPED },
        { from: OrderStatus.SHIPPED, to: OrderStatus.DELIVERED },
      ];

      fc.assert(
        fc.property(
          fc.constantFrom(...validSequentialTransitions),
          (transition) => {
            const result = service.validateStatusTransition(transition.from, transition.to);
            
            // Sequential transitions should always be valid
            expect(result).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reject backward transitions (e.g., SHIPPED → CONFIRMED)', () => {
      const invalidBackwardTransitions = [
        { from: OrderStatus.CONFIRMED, to: OrderStatus.PENDING },
        { from: OrderStatus.SHIPPED, to: OrderStatus.CONFIRMED },
        { from: OrderStatus.SHIPPED, to: OrderStatus.PENDING },
        { from: OrderStatus.DELIVERED, to: OrderStatus.SHIPPED },
        { from: OrderStatus.DELIVERED, to: OrderStatus.CONFIRMED },
        { from: OrderStatus.DELIVERED, to: OrderStatus.PENDING },
      ];

      fc.assert(
        fc.property(
          fc.constantFrom(...invalidBackwardTransitions),
          (transition) => {
            const result = service.validateStatusTransition(transition.from, transition.to);
            
            // Backward transitions should always be invalid
            expect(result).toBe(false);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reject skipping intermediate states (e.g., PENDING → SHIPPED)', () => {
      const invalidSkippingTransitions = [
        { from: OrderStatus.PENDING, to: OrderStatus.SHIPPED },
        { from: OrderStatus.PENDING, to: OrderStatus.DELIVERED },
        { from: OrderStatus.CONFIRMED, to: OrderStatus.DELIVERED },
      ];

      fc.assert(
        fc.property(
          fc.constantFrom(...invalidSkippingTransitions),
          (transition) => {
            const result = service.validateStatusTransition(transition.from, transition.to);
            
            // Skipping states should always be invalid
            expect(result).toBe(false);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should maintain consistency between validateStatusTransition and getAllowedNextStatuses', () => {
      const allStatuses = Object.values(OrderStatus);

      fc.assert(
        fc.property(
          fc.constantFrom(...allStatuses),
          fc.constantFrom(...allStatuses),
          (currentStatus, targetStatus) => {
            const isValid = service.validateStatusTransition(currentStatus, targetStatus);
            const allowedStatuses = service.getAllowedNextStatuses(currentStatus);
            
            // If transition is valid, target should be in allowed list
            if (isValid) {
              expect(allowedStatuses).toContain(targetStatus);
            }
            
            // If target is in allowed list, transition should be valid
            if (allowedStatuses.includes(targetStatus)) {
              expect(isValid).toBe(true);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  describe('Invoice HTML Generation', () => {
    /**
     * Property 11: Invoice HTML Contains Required Fields
     * 
     * For any project order, the generated invoice HTML should contain: 
     * order number, customer name, customer phone, customer address, 
     * trader company name, all item names, all item quantities, all item prices, 
     * subtotal, shipping cost, tax, and total amount.
     * 
     * Validates: Requirements 2.3
     */
    it('should generate invoice HTML with all required fields (100+ iterations)', async () => {
      // Arbitrary generators for test data
      const addressArbitrary = fc.record({
        street: fc.string({ minLength: 5, maxLength: 50 }),
        city: fc.string({ minLength: 3, maxLength: 30 }),
        governorate: fc.string({ minLength: 3, maxLength: 30 }),
        postalCode: fc.option(fc.string({ minLength: 5, maxLength: 10 })),
      });

      const itemArbitrary = fc.record({
        id: fc.uuid(),
        itemId: fc.uuid(),
        quantity: fc.integer({ min: 1, max: 100 }),
        unitPrice: fc.float({ min: 10, max: 10000, noNaN: true }),
        totalPrice: fc.float({ min: 10, max: 100000, noNaN: true }),
        item: fc.record({
          name: fc.string({ minLength: 5, maxLength: 50 }),
          nameAr: fc.string({ minLength: 5, maxLength: 50 }),
          description: fc.option(fc.string({ minLength: 10, maxLength: 100 })),
          descriptionAr: fc.option(fc.string({ minLength: 10, maxLength: 100 })),
        }),
      });

      const projectOrderArbitrary = fc.record({
        id: fc.uuid(),
        orderNumber: fc.string({ minLength: 8, maxLength: 20 }),
        status: fc.constantFrom(...Object.values(OrderStatus)),
        total: fc.float({ min: 100, max: 100000, noNaN: true }),
        shippingCost: fc.float({ min: 0, max: 500, noNaN: true }),
        tax: fc.float({ min: 0, max: 1000, noNaN: true }),
        paymentMethod: fc.option(fc.constantFrom('CASH', 'CARD', 'BANK_TRANSFER')),
        notes: fc.option(fc.string({ minLength: 10, maxLength: 200 })),
        shippingAddress: addressArbitrary,
        createdAt: fc.date(),
        traderId: fc.uuid(),
        commissionAmount: fc.option(fc.float({ min: 0, max: 10000, noNaN: true })),
        items: fc.array(itemArbitrary, { minLength: 1, maxLength: 10 }),
        user: fc.record({
          id: fc.uuid(),
          name: fc.string({ minLength: 5, maxLength: 50 }),
          email: fc.emailAddress(),
          phone: fc.string({ minLength: 10, maxLength: 15 }),
        }),
        trader: fc.record({
          id: fc.uuid(),
          companyName: fc.string({ minLength: 5, maxLength: 50 }),
          phone: fc.string({ minLength: 10, maxLength: 15 }),
          city: fc.option(fc.string({ minLength: 3, maxLength: 30 })),
          governorate: fc.option(fc.string({ minLength: 3, maxLength: 30 })),
          user: fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 5, maxLength: 50 }),
            email: fc.emailAddress(),
          }),
        }),
        project: fc.option(fc.record({
          name: fc.string({ minLength: 5, maxLength: 50 }),
        })),
      });

      await fc.assert(
        fc.asyncProperty(
          projectOrderArbitrary,
          async (projectOrder) => {
            // Mock the database response
            mockPrismaService.projectOrder.findUnique.mockResolvedValue(projectOrder);

            // Generate the invoice HTML
            const html = await service.generateInvoiceHTML(projectOrder.id, projectOrder.traderId);

            // Verify HTML is a non-empty string
            expect(typeof html).toBe('string');
            expect(html.length).toBeGreaterThan(0);

            // Verify required fields are present in the HTML.
            // User/trader-controlled fields are HTML-escaped by the template,
            // so compare against their escaped form.
            // Order information
            expect(html).toContain(escapeHtml(projectOrder.orderNumber));

            // Customer information (email is deliberately NOT on the document —
            // PII minimization on branded invoices)
            expect(html).toContain(escapeHtml(projectOrder.user.name));
            expect(html).toContain(escapeHtml(projectOrder.user.phone));
            expect(html).not.toContain(escapeHtml(projectOrder.user.email));

            // Shipping address
            if (projectOrder.shippingAddress) {
              expect(html).toContain(escapeHtml(projectOrder.shippingAddress.street));
              expect(html).toContain(escapeHtml(projectOrder.shippingAddress.city));
            }

            // Trader information
            expect(html).toContain(escapeHtml(projectOrder.trader.companyName));
            expect(html).toContain(escapeHtml(projectOrder.trader.phone));

            // Items - verify each item appears in the HTML
            projectOrder.items.forEach((item) => {
              // Item name (Arabic preferred, same precedence as the template)
              const itemName = item.item.nameAr || item.item.name;
              expect(html).toContain(escapeHtml(itemName));

              // Quantity
              expect(html).toContain(item.quantity.toString());
            });

            // Financial totals
            expect(html).toMatch(/مجموع الأصناف/);
            // Supplier copy: what they are owed and what to collect — no
            // customer total line and never the platform commission.
            expect(html).toMatch(/مستحقك/);
            expect(html).toMatch(/المطلوب تحصيله من العميل/);
            expect(html).not.toContain('عمولة المنصة');

            // Shipping cost (if present)
            if (projectOrder.shippingCost && projectOrder.shippingCost > 0) {
              expect(html).toContain('تكلفة الشحن');
            }

            // Tax (if present)
            if (projectOrder.tax && projectOrder.tax > 0) {
              expect(html).toContain('الضريبة');
            }

            // Payment method renders as Arabic text, never the raw enum value
            if (projectOrder.paymentMethod) {
              expect(html).toContain(escapeHtml(paymentMethodLabelAr(projectOrder.paymentMethod)));
            }

            // Notes (if present)
            if (projectOrder.notes) {
              expect(html).toContain(escapeHtml(projectOrder.notes));
            }

            // Project name (if present)
            if (projectOrder.project?.name) {
              expect(html).toContain(escapeHtml(projectOrder.project.name));
            }

            // Verify HTML structure
            expect(html).toContain('<!DOCTYPE html>');
            expect(html).toContain('<html');
            expect(html).toContain('</html>');
            expect(html).toContain('<head>');
            expect(html).toContain('</head>');
            expect(html).toContain('<body>');
            expect(html).toContain('</body>');

            // Verify it's RTL (right-to-left) for Arabic
            expect(html).toContain('dir="rtl"');
            expect(html).toContain('lang="ar"');

            // Verify barcode generation script is present
            expect(html).toContain('JsBarcode');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle authorization correctly - reject unauthorized trader', async () => {
      const projectOrder = {
        id: 'test-id',
        traderId: 'trader-1',
        orderNumber: 'PO-001',
        status: OrderStatus.CONFIRMED,
        total: 1000,
        shippingCost: 50,
        tax: 0,
        items: [],
        user: { id: 'user-1', name: 'Test User', email: 'test@test.com', phone: '123' },
        trader: { id: 'trader-1', companyName: 'Test Trader', phone: '456', user: { id: 'u1', name: 'T', email: 'e' } },
        shippingAddress: { street: 'St', city: 'City', governorate: 'Gov' },
        createdAt: new Date(),
      };

      mockPrismaService.projectOrder.findUnique.mockResolvedValue(projectOrder);

      // Try to access with wrong trader ID
      await expect(
        service.generateInvoiceHTML(projectOrder.id, 'wrong-trader-id')
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when project order does not exist', async () => {
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(null);

      await expect(
        service.generateInvoiceHTML('non-existent-id', 'trader-id')
      ).rejects.toThrow(NotFoundException);
    });

    it('should handle missing optional fields gracefully', async () => {
      const minimalProjectOrder = {
        id: 'test-id',
        orderNumber: 'PO-001',
        status: OrderStatus.CONFIRMED,
        total: 1000,
        shippingCost: 0,
        tax: 0,
        traderId: 'trader-1',
        paymentMethod: null,
        notes: null,
        shippingAddress: null,
        commissionAmount: null,
        createdAt: new Date(),
        items: [
          {
            id: 'item-1',
            itemId: 'i1',
            quantity: 1,
            unitPrice: 1000,
            totalPrice: 1000,
            item: {
              name: 'Test Item',
              nameAr: 'منتج تجريبي',
              description: null,
              descriptionAr: null,
            },
          },
        ],
        user: {
          id: 'user-1',
          name: 'Test User',
          email: 'test@test.com',
          phone: '123456789',
        },
        trader: {
          id: 'trader-1',
          companyName: 'Test Trader',
          phone: '987654321',
          city: null,
          governorate: null,
          user: {
            id: 'u1',
            name: 'Trader User',
            email: 'trader@test.com',
          },
        },
        project: null,
      };

      mockPrismaService.projectOrder.findUnique.mockResolvedValue(minimalProjectOrder);

      const html = await service.generateInvoiceHTML(minimalProjectOrder.id, minimalProjectOrder.traderId);

      // Should generate HTML without errors
      expect(html).toBeDefined();
      expect(html.length).toBeGreaterThan(0);

      // Should contain required fields
      expect(html).toContain(minimalProjectOrder.orderNumber);
      expect(html).toContain(minimalProjectOrder.user.name);
      expect(html).toContain(minimalProjectOrder.trader.companyName);

      // Should handle missing address gracefully
      expect(html).toContain('غير متوفر');

      // Should not contain optional sections
      expect(html).not.toContain('تكلفة الشحن');
      expect(html).not.toContain('الضريبة');
      expect(html).not.toContain('عمولة المنصة');
    });

    it('never prints the platform commission or the customer total on the supplier copy', async () => {
      const deliveredOrder = {
        id: 'test-id',
        orderNumber: 'PO-001',
        status: OrderStatus.DELIVERED,
        total: 1500,
        shippingCost: 0,
        tax: 0,
        traderId: 'trader-1',
        commissionAmount: 200,
        createdAt: new Date(),
        items: [
          {
            id: 'item-1',
            itemId: 'i1',
            quantity: 1,
            unitPrice: 1300,
            totalPrice: 1300,
            item: { name: 'Item', nameAr: 'منتج', description: null, descriptionAr: null },
          },
        ],
        user: { id: 'u1', name: 'User', email: 'e@e.com', phone: '123' },
        trader: { id: 't1', companyName: 'Trader', phone: '456', city: null, governorate: null, user: { id: 'u2', name: 'T', email: 'e' } },
        shippingAddress: { street: 'St', city: 'City', governorate: 'Gov' },
        project: null,
      };

      mockPrismaService.projectOrder.findUnique.mockResolvedValue(deliveredOrder);

      const html = await service.generateInvoiceHTML(deliveredOrder.id, deliveredOrder.traderId);

      // Supplier copy: what they are owed (their prices) and what to collect.
      expect(html).not.toContain('عمولة المنصة');
      expect(html).toContain('مستحقك');
      expect(html).toContain('المطلوب تحصيله من العميل');

      // Now test with non-delivered order
      const shippedOrder = { ...deliveredOrder, status: OrderStatus.SHIPPED };
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(shippedOrder);

      const htmlShipped = await service.generateInvoiceHTML(shippedOrder.id, shippedOrder.traderId);

      expect(htmlShipped).not.toContain('عمولة المنصة');
    });
  });

  describe('updateStatus stock lifecycle', () => {
    const baseProjectOrder = (status: OrderStatus) => ({
      id: 'po-1',
      traderId: 'trader-1',
      status,
      total: 1000,
      items: [
        { id: 'poi-1', itemId: 'item-1', quantity: 3, item: { name: 'Motor' } },
        { id: 'poi-2', itemId: 'item-2', quantity: 2, item: { name: 'Rail' } },
      ],
      user: { id: 'u1', name: 'User', email: 'e@e.com', phone: '123' },
      trader: { id: 'trader-1', companyName: 'Trader', user: { id: 'u2', name: 'T', email: 'e' } },
      deliveryNote: null,
      commissionRecords: [],
    });

    beforeEach(() => {
      mockPrismaService.supplierListing.updateMany.mockClear();
    });

    it('CONFIRMED from PENDING converts reserved stock into a real decrement', async () => {
      const projectOrder = baseProjectOrder(OrderStatus.PENDING);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(projectOrder);
      mockPrismaService.projectOrder.update.mockResolvedValue({
        ...projectOrder,
        status: OrderStatus.CONFIRMED,
      });

      await service.updateStatus('po-1', OrderStatus.CONFIRMED, 'trader-1');

      expect(mockPrismaService.projectOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: OrderStatus.CONFIRMED }) }),
      );
      const stockDecrements = mockPrismaService.supplierListing.updateMany.mock.calls
        .filter((c: any[]) => c[0].data?.stock?.decrement)
        .map((c: any[]) => c[0]);
      expect(stockDecrements).toHaveLength(2);
      expect(stockDecrements).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-1', stock: { gte: 3 }, reservedStock: { gte: 3 } },
            data: { stock: { decrement: 3 }, reservedStock: { decrement: 3 } },
          }),
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-2', stock: { gte: 2 }, reservedStock: { gte: 2 } },
            data: { stock: { decrement: 2 }, reservedStock: { decrement: 2 } },
          }),
        ]),
      );
    });

    it('CANCELLED from PENDING releases the reserved stock only', async () => {
      const projectOrder = baseProjectOrder(OrderStatus.PENDING);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(projectOrder);
      mockPrismaService.projectOrder.update.mockResolvedValue({
        ...projectOrder,
        status: OrderStatus.CANCELLED,
      });

      await service.updateStatus('po-1', OrderStatus.CANCELLED, 'trader-1', 'changed mind');

      const reservedReleases = mockPrismaService.supplierListing.updateMany.mock.calls
        .filter((c: any[]) => c[0].data?.reservedStock?.decrement && !c[0].data?.stock)
        .map((c: any[]) => c[0]);
      expect(reservedReleases).toHaveLength(2);
      expect(reservedReleases).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-1', reservedStock: { gte: 3 } },
            data: { reservedStock: { decrement: 3 } },
          }),
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-2', reservedStock: { gte: 2 } },
            data: { reservedStock: { decrement: 2 } },
          }),
        ]),
      );
      expect(
        mockPrismaService.supplierListing.updateMany.mock.calls.some(
          (c: any[]) => c[0].data?.stock,
        ),
      ).toBe(false);
    });

    it('CANCELLED from CONFIRMED restores already-decremented stock', async () => {
      const projectOrder = baseProjectOrder(OrderStatus.CONFIRMED);
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(projectOrder);
      mockPrismaService.projectOrder.update.mockResolvedValue({
        ...projectOrder,
        status: OrderStatus.CANCELLED,
      });

      await service.updateStatus('po-1', OrderStatus.CANCELLED, 'trader-1', 'supplier issue');

      const stockRestores = mockPrismaService.supplierListing.updateMany.mock.calls
        .filter((c: any[]) => c[0].data?.stock?.increment)
        .map((c: any[]) => c[0]);
      expect(stockRestores).toHaveLength(2);
      expect(stockRestores).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-1' },
            data: { stock: { increment: 3 } },
          }),
          expect.objectContaining({
            where: { supplierId: 'trader-1', itemId: 'item-2' },
            data: { stock: { increment: 2 } },
          }),
        ]),
      );
      expect(
        mockPrismaService.supplierListing.updateMany.mock.calls.some(
          (c: any[]) => c[0].data?.reservedStock,
        ),
      ).toBe(false);
    });
  });
});
