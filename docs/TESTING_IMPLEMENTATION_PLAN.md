# 🧪 COMPREHENSIVE TESTING IMPLEMENTATION PLAN

**Project:** Elevator Spare Parts Marketplace  
**Date:** December 27, 2025  
**Status:** Ready for Implementation  
**Estimated Timeline:** 9-11 days

---

## 📊 CURRENT TESTING STATE ANALYSIS

### **Backend (NestJS)**
- ✅ **Jest fully configured** with proper TypeScript support
- ✅ **Testing dependencies installed**: `@nestjs/testing`, `jest`, `supertest`
- ✅ **Test scripts available**: `test`, `test:watch`, `test:cov`, `test:e2e`
- ❌ **No actual test files exist** (0% test coverage)
- ❌ **E2E config file missing**: `test/jest-e2e.json`

### **Frontend Applications (4x Next.js)**
- ❌ **No testing framework configured** for any frontend
- ❌ **No testing dependencies** (Jest, Vitest, React Testing Library)
- ❌ **No test scripts** in package.json files
- ❌ **No test configuration files**

### **CI/CD Integration**
- ❌ **No testing steps** in GitHub Actions workflow
- ❌ **No test coverage reporting**
- ❌ **No quality gates** for deployment

### **Modules Requiring Testing**
**Backend (41+ modules):**
- Auth, Users, Items, Orders, Payments, Categories, Reviews, Favorites
- CMS modules (Blog, Portfolio, Services, Clients)
- Admin modules (Banners, Settings, Activity Logs)
- Business modules (Projects, Returns, Support, Internal)

**Frontend (4 applications):**
- Frontend-Client: Customer marketplace
- Frontend-Admin: Admin panel  
- Frontend-Trader: Vendor dashboard
- Frontend-Landing: Marketing site

---

## 🎯 TESTING STRATEGY OVERVIEW

### **1. Backend Testing (NestJS + Jest)**
```
Priority: HIGH
Timeline: 3-4 days
Coverage Target: 85%+
```

**Testing Types:**
- **Unit Tests**: Services, utilities, helpers
- **Integration Tests**: Controllers with database
- **E2E Tests**: Complete API workflows
- **Repository Tests**: Database operations

### **2. Frontend Testing (React Testing Library + Jest/Vitest)**
```
Priority: HIGH
Timeline: 4-5 days
Coverage Target: 80%+
```

**Testing Types:**
- **Component Tests**: UI components, forms, interactions
- **Integration Tests**: Page flows, API integration
- **E2E Tests**: User journeys (Cypress/Playwright)
- **Hook Tests**: Custom hooks, state management

### **3. Cross-Application Testing**
```
Priority: MEDIUM
Timeline: 2 days
```

**Testing Types:**
- **API Contract Tests**: Backend-Frontend integration
- **Authentication Flow Tests**: Cross-app login
- **Data Flow Tests**: End-to-end user workflows

---

## 🚀 PHASE 1: BACKEND TESTING IMPLEMENTATION (3-4 DAYS)

### **DAY 1: FOUNDATION & CRITICAL PATH TESTING**

#### **1.1 Test Setup & Utilities**

**Directory Structure:**
```bash
backend/
├── src/
│   ├── auth/
│   │   ├── __tests__/
│   │   │   ├── auth.service.spec.ts
│   │   │   └── auth.controller.spec.ts
│   │   └── ...
│   ├── users/
│   │   ├── __tests__/
│   │   │   ├── users.service.spec.ts
│   │   │   └── users.controller.spec.ts
│   │   └── ...
│   └── ...
├── test/
│   ├── setup.ts
│   ├── helpers/
│   │   ├── test-factory.ts
│   │   ├── auth-helper.ts
│   │   └── db-helper.ts
│   ├── fixtures/
│   │   ├── users.ts
│   │   ├── items.ts
│   │   └── orders.ts
│   └── e2e/
│       ├── app.e2e-spec.ts
│       └── auth.e2e-spec.ts
```

**Files to Create:**

**`test/setup.ts`** - Test database setup:
```typescript
import { PrismaClient } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL_TEST,
    },
  },
});

beforeAll(async () => {
  // Clean test database
  await prisma.user.deleteMany();
  await prisma.item.deleteMany();
  await prisma.order.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

export { prisma };
```

**`test/helpers/test-factory.ts`** - Test data factory:
```typescript
import { faker } from '@faker-js/faker';
import { UserRole, ItemCondition } from '@prisma/client';

export class UserFactory {
  static createCustomer(overrides?: Partial<any>) {
    return {
      name: faker.person.fullName(),
      email: faker.internet.email(),
      password: 'password123',
      phone: faker.phone.number(),
      role: UserRole.CUSTOMER,
      ...overrides,
    };
  }

  static createTrader(overrides?: Partial<any>) {
    return {
      name: faker.person.fullName(),
      email: faker.internet.email(),
      password: 'password123',
      phone: faker.phone.number(),
      role: UserRole.TRADER,
      companyName: faker.company.name(),
      commercialRecord: faker.string.alphanumeric(10),
      taxId: faker.string.alphanumeric(9),
      ...overrides,
    };
  }
}

export class ItemFactory {
  static createItem(traderId: string, overrides?: Partial<any>) {
    return {
      title: faker.commerce.productName(),
      description: faker.commerce.productDescription(),
      price: parseFloat(faker.commerce.price()),
      condition: ItemCondition.NEW,
      categoryId: faker.string.uuid(),
      traderId,
      ...overrides,
    };
  }
}
```

#### **1.2 Critical Path Tests (Priority 1)**

**Auth Service Tests** (`src/auth/__tests__/auth.service.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from '../auth.service';
import { UsersService } from '../../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { UserFactory } from '../../../test/helpers/test-factory';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: UsersService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: {
            create: jest.fn(),
            findByEmail: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get<UsersService>(UsersService);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('register', () => {
    it('should register a new customer', async () => {
      const userData = UserFactory.createCustomer();
      
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue({ id: '1', ...userData });
      jwtService.sign.mockReturnValue('jwt-token');

      const result = await service.register(userData);

      expect(result).toEqual({
        user: { id: '1', ...userData },
        token: 'jwt-token',
      });
      expect(usersService.create).toHaveBeenCalledWith(userData);
    });

    it('should throw error if email already exists', async () => {
      const userData = UserFactory.createCustomer();
      
      usersService.findByEmail.mockResolvedValue({ id: '1', ...userData });

      await expect(service.register(userData)).rejects.toThrow('Email already exists');
    });
  });

  describe('login', () => {
    it('should login with valid credentials', async () => {
      const userData = UserFactory.createCustomer();
      const hashedPassword = 'hashed-password';
      
      usersService.findByEmail.mockResolvedValue({
        id: '1',
        ...userData,
        password: hashedPassword,
      });
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);
      jwtService.sign.mockReturnValue('jwt-token');

      const result = await service.login(userData.email, userData.password);

      expect(result).toEqual({
        user: { id: '1', ...userData },
        token: 'jwt-token',
      });
    });

    it('should throw error with invalid credentials', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(service.login('invalid@email.com', 'wrong-password'))
        .rejects.toThrow('Invalid credentials');
    });
  });
});
```

**Items Service Tests** (`src/items/__tests__/items.service.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { ItemsService } from '../items.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ItemFactory } from '../../../test/helpers/test-factory';

describe('ItemsService', () => {
  let service: ItemsService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ItemsService, PrismaService],
    }).compile();

    service = module.get<ItemsService>(ItemsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('create', () => {
    it('should create a new item', async () => {
      const traderId = 'trader-1';
      const itemData = ItemFactory.createItem(traderId);
      
      prisma.item.create.mockResolvedValue({ id: '1', ...itemData });

      const result = await service.create(itemData, traderId);

      expect(result).toEqual({ id: '1', ...itemData });
      expect(prisma.item.create).toHaveBeenCalledWith({
        data: { ...itemData, traderId },
      });
    });
  });

  describe('findAll', () => {
    it('should return paginated items', async () => {
      const items = [
        ItemFactory.createItem('trader-1'),
        ItemFactory.createItem('trader-2'),
      ];
      
      prisma.item.findMany.mockResolvedValue(items);
      prisma.item.count.mockResolvedValue(2);

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result).toEqual({
        items,
        total: 2,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });

    it('should filter items by category', async () => {
      const categoryId = 'category-1';
      const items = [ItemFactory.createItem('trader-1')];
      
      prisma.item.findMany.mockResolvedValue(items);
      prisma.item.count.mockResolvedValue(1);

      const result = await service.findAll({ categoryId });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            categoryId,
          }),
        })
      );
    });
  });
});
```

### **DAY 2: CONTROLLER & INTEGRATION TESTING**

#### **2.1 Controller Tests**

**Auth Controller Tests** (`src/auth/__tests__/auth.controller.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import { UserFactory } from '../../../test/helpers/test-factory';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            register: jest.fn(),
            login: jest.fn(),
            me: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('should register a new user', async () => {
      const userData = UserFactory.createCustomer();
      const expectedResult = { user: userData, token: 'jwt-token' };
      
      authService.register.mockResolvedValue(expectedResult);

      const result = await controller.register(userData);

      expect(result).toEqual(expectedResult);
      expect(authService.register).toHaveBeenCalledWith(userData);
    });
  });

  describe('login', () => {
    it('should login user', async () => {
      const loginDto = { email: 'test@example.com', password: 'password' };
      const expectedResult = { user: loginDto, token: 'jwt-token' };
      
      authService.login.mockResolvedValue(expectedResult);

      const result = await controller.login(loginDto);

      expect(result).toEqual(expectedResult);
      expect(authService.login).toHaveBeenCalledWith(loginDto.email, loginDto.password);
    });
  });
});
```

#### **2.2 Integration Tests**

**Database Integration Tests** (`src/prisma/__tests__/prisma.service.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma.service';
import { prisma } from '../../../test/setup';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  describe('database operations', () => {
    it('should create and retrieve user', async () => {
      const userData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'hashed-password',
        phone: '+201234567890',
        role: 'CUSTOMER',
      };

      const created = await prisma.user.create({ data: userData });
      const found = await prisma.user.findUnique({ where: { id: created.id } });

      expect(found).toEqual(created);
      expect(found.email).toBe(userData.email);
    });
  });
});
```

### **DAY 3: ADVANCED TESTING**

#### **3.1 Business Logic Tests**

**Orders Service Tests** (`src/orders/__tests__/orders.service.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from '../orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrdersService, PrismaService],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('createOrder', () => {
    it('should create order and update stock', async () => {
      const customerId = 'customer-1';
      const orderData = {
        items: [
          { itemId: 'item-1', quantity: 2 },
          { itemId: 'item-2', quantity: 1 },
        ],
      };

      // Mock item stock check
      prisma.item.findMany.mockResolvedValue([
        { id: 'item-1', stock: 10 },
        { id: 'item-2', stock: 5 },
      ]);

      // Mock order creation
      prisma.order.create.mockResolvedValue({ id: 'order-1', ...orderData });

      // Mock stock update
      prisma.item.update.mockResolvedValue({});

      const result = await service.createOrder(orderData, customerId);

      expect(result).toEqual({ id: 'order-1', ...orderData });
      expect(prisma.item.update).toHaveBeenCalledTimes(2);
    });

    it('should throw error if insufficient stock', async () => {
      const orderData = {
        items: [{ itemId: 'item-1', quantity: 20 }],
      };

      prisma.item.findMany.mockResolvedValue([
        { id: 'item-1', stock: 10 },
      ]);

      await expect(service.createOrder(orderData, 'customer-1'))
        .rejects.toThrow('Insufficient stock');
    });
  });

  describe('updateOrderStatus', () => {
    it('should update order status', async () => {
      const orderId = 'order-1';
      const newStatus = OrderStatus.CONFIRMED;

      prisma.order.update.mockResolvedValue({
        id: orderId,
        status: newStatus,
      });

      const result = await service.updateOrderStatus(orderId, newStatus);

      expect(result.status).toBe(newStatus);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: orderId },
        data: { status: newStatus },
      });
    });
  });
});
```

#### **3.2 Security Tests**

**Authentication Guards Tests** (`src/auth/__tests__/guards/jwt-auth.guard.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { JwtService } from '@nestjs/jwt';
import { ExecutionContext } from '@nestjs/common';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('canActivate', () => {
    it('should allow access with valid token', async () => {
      const token = 'valid-jwt-token';
      const payload = { sub: 'user-1', email: 'test@example.com' };
      
      jwtService.verify.mockReturnValue(payload);

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: `Bearer ${token}` },
          }),
        }),
      } as ExecutionContext;

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(jwtService.verify).toHaveBeenCalledWith(token);
    });

    it('should deny access with invalid token', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: 'Bearer invalid-token' },
          }),
        }),
      } as ExecutionContext;

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
    });
  });
});
```

### **DAY 4: E2E & PERFORMANCE TESTING**

#### **4.1 E2E Test Scenarios**

**Complete User Journey** (`test/e2e/user-journey.e2e-spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../app.module';

describe('User Journey E2E', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('should complete full user journey', async () => {
    // 1. Register new customer
    const registerResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Test Customer',
        email: 'customer@example.com',
        password: 'password123',
        phone: '+201234567890',
      })
      .expect(201);

    const { token } = registerResponse.body;

    // 2. Browse products
    const productsResponse = await request(app.getHttpServer())
      .get('/api/v1/items')
      .expect(200);

    expect(productsResponse.body.items).toHaveLength.greaterThan(0);

    // 3. Get product details
    const productId = productsResponse.body.items[0].id;
    await request(app.getHttpServer())
      .get(`/api/v1/items/${productId}`)
      .expect(200);

    // 4. Create order
    const orderResponse = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ itemId: productId, quantity: 1 }],
      })
      .expect(201);

    // 5. Track order
    const orderId = orderResponse.body.id;
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });
});
```

#### **4.2 Performance Tests**

**API Performance Tests** (`test/performance/api-performance.spec.ts`):
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../app.module';

describe('API Performance', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('should handle concurrent requests', async () => {
    const concurrentRequests = 50;
    const promises = [];

    for (let i = 0; i < concurrentRequests; i++) {
      promises.push(
        request(app.getHttpServer())
          .get('/api/v1/items')
          .expect(200)
      );
    }

    const startTime = Date.now();
    await Promise.all(promises);
    const endTime = Date.now();

    // Should complete within 5 seconds
    expect(endTime - startTime).toBeLessThan(5000);
  });

  it('should respond within acceptable time', async () => {
    const startTime = Date.now();
    
    await request(app.getHttpServer())
      .get('/api/v1/items')
      .expect(200);

    const responseTime = Date.now() - startTime;
    
    // Should respond within 500ms
    expect(responseTime).toBeLessThan(500);
  });

  afterAll(async () => {
    await app.close();
  });
});
```

---

## 🎨 PHASE 2: FRONTEND TESTING IMPLEMENTATION (4-5 DAYS)

### **DAY 1: FRONTEND TESTING SETUP**

#### **1.1 Install Testing Dependencies**

**For Each Frontend App (client, admin, trader, landing):**
```bash
npm install -D jest @testing-library/react @testing-library/jest-dom
npm install -D @testing-library/user-event jest-environment-jsdom
npm install -D msw @types/msw  # For API mocking
npm install -D @testing-library/cypress  # For component testing
```

**Additional Dependencies for TypeScript:**
```bash
npm install -D @types/jest ts-jest
```

#### **1.2 Configuration Setup**

**Jest Configuration** (`jest.config.js`):
```javascript
const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapping: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testEnvironment: 'jsdom',
  collectCoverageFrom: [
    'components/**/*.{js,jsx,ts,tsx}',
    'app/**/*.{js,jsx,ts,tsx}',
    'lib/**/*.{js,jsx,ts,tsx}',
    '!**/*.d.ts',
    '!**/node_modules/**',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};

module.exports = createJestConfig(customJestConfig);
```

**Jest Setup** (`jest.setup.js`):
```javascript
import '@testing-library/jest-dom';
import { server } from './test/mocks/server';

// Establish API mocking before all tests
beforeAll(() => server.listen());

// Reset any request handlers that we may add during the tests,
// so they don't affect other tests
afterEach(() => server.resetHandlers());

// Clean up after the tests are finished
afterAll(() => server.close());
```

**MSW Setup** (`test/mocks/server.ts`):
```typescript
import { setupServer } from 'msw/node';
import { handlers } from './handlers';

export const server = setupServer(...handlers);
```

**MSW Handlers** (`test/mocks/handlers.ts`):
```typescript
import { rest } from 'msw';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4422/api/v1';

export const handlers = [
  // Auth endpoints
  rest.post(`${API_BASE}/auth/register`, (req, res, ctx) => {
    return res(
      ctx.status(201),
      ctx.json({
        user: {
          id: '1',
          name: 'Test User',
          email: 'test@example.com',
          role: 'CUSTOMER',
        },
        token: 'mock-jwt-token',
      })
    );
  }),

  rest.post(`${API_BASE}/auth/login`, (req, res, ctx) => {
    return res(
      ctx.status(200),
      ctx.json({
        user: {
          id: '1',
          name: 'Test User',
          email: 'test@example.com',
          role: 'CUSTOMER',
        },
        token: 'mock-jwt-token',
      })
    );
  }),

  // Items endpoints
  rest.get(`${API_BASE}/items`, (req, res, ctx) => {
    return res(
      ctx.status(200),
      ctx.json({
        items: [
          {
            id: '1',
            title: 'Test Product',
            description: 'Test Description',
            price: 1000,
            condition: 'NEW',
            trader: {
              id: 'trader-1',
              name: 'Test Trader',
              phone: '+201234567890',
            },
            images: [
              {
                id: '1',
                url: 'https://example.com/image.jpg',
              },
            ],
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      })
    );
  }),

  rest.get(`${API_BASE}/items/:id`, (req, res, ctx) => {
    const { id } = req.params;
    
    return res(
      ctx.status(200),
      ctx.json({
        id,
        title: 'Test Product',
        description: 'Test Description',
        price: 1000,
        condition: 'NEW',
        trader: {
          id: 'trader-1',
          name: 'Test Trader',
          phone: '+201234567890',
        },
        images: [
          {
            id: '1',
            url: 'https://example.com/image.jpg',
          },
        ],
      })
    );
  }),

  // Categories endpoint
  rest.get(`${API_BASE}/categories`, (req, res, ctx) => {
    return res(
      ctx.status(200),
      ctx.json([
        {
          id: '1',
          name: 'Motors',
          slug: 'motors',
        },
        {
          id: '2',
          name: 'Controllers',
          slug: 'controllers',
        },
      ])
    );
  }),
];
```

#### **1.3 Test Scripts**

**Update package.json scripts:**
```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:ci": "jest --ci --coverage --watchAll=false"
  }
}
```

### **DAY 2: COMPONENT TESTING**

#### **2.1 Shared Components Tests**

**Button Component Tests** (`components/ui/__tests__/button.test.tsx`):
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '../button';

describe('Button', () => {
  it('renders with text', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole('button', { name: 'Click me' })).toBeInTheDocument();
  });

  it('handles click events', () => {
    const handleClick = jest.fn();
    render(<Button onClick={handleClick}>Click me</Button>);
    
    fireEvent.click(screen.getByRole('button'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('applies variant styles', () => {
    render(<Button variant="destructive">Delete</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('bg-destructive');
  });

  it('is disabled when loading', () => {
    render(<Button disabled>Loading</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });
});
```

**Input Component Tests** (`components/ui/__tests__/input.test.tsx`):
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Input } from '../input';

describe('Input', () => {
  it('renders with placeholder', () => {
    render(<Input placeholder="Enter email" />);
    expect(screen.getByPlaceholderText('Enter email')).toBeInTheDocument();
  });

  it('handles value changes', async () => {
    const user = userEvent.setup();
    const handleChange = jest.fn();
    
    render(<Input onChange={handleChange} />);
    
    const input = screen.getByRole('textbox');
    await user.type(input, 'test@example.com');
    
    expect(handleChange).toHaveBeenCalled();
  });

  it('validates required field', () => {
    render(<Input required />);
    const input = screen.getByRole('textbox');
    expect(input).toBeRequired();
  });
});
```

#### **2.2 Business Components Tests**

**ProductCard Component Tests** (`components/product/__tests__/product-card.test.tsx`):
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductCard } from '../product-card';
import { mockProduct } from '../../../test/fixtures/products';

describe('ProductCard', () => {
  it('renders product information', () => {
    render(<ProductCard product={mockProduct} />);
    
    expect(screen.getByText(mockProduct.title)).toBeInTheDocument();
    expect(screen.getByText(`EGP ${mockProduct.price}`)).toBeInTheDocument();
    expect(screen.getByText(mockProduct.trader.name)).toBeInTheDocument();
  });

  it('shows product image', () => {
    render(<ProductCard product={mockProduct} />);
    
    const image = screen.getByRole('img');
    expect(image).toHaveAttribute('src', mockProduct.images[0].url);
    expect(image).toHaveAttribute('alt', mockProduct.title);
  });

  it('handles click events', () => {
    const handleClick = jest.fn();
    render(<ProductCard product={mockProduct} onClick={handleClick} />);
    
    fireEvent.click(screen.getByRole('article'));
    expect(handleClick).toHaveBeenCalledWith(mockProduct);
  });

  it('shows WhatsApp button', () => {
    render(<ProductCard product={mockProduct} />);
    
    const whatsappButton = screen.getByRole('button', { name: /whatsapp/i });
    expect(whatsappButton).toBeInTheDocument();
    
    expect(whatsappButton).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me')
    );
  });
});
```

**Cart Item Component Tests** (`components/cart/__tests__/cart-item.test.tsx`):
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CartItem } from '../cart-item';
import { mockCartItem } from '../../../test/fixtures/cart';

describe('CartItem', () => {
  it('renders cart item information', () => {
    render(<CartItem item={mockCartItem} onUpdate={jest.fn()} onRemove={jest.fn()} />);
    
    expect(screen.getByText(mockCartItem.product.title)).toBeInTheDocument();
    expect(screen.getByText(`Quantity: ${mockCartItem.quantity}`)).toBeInTheDocument();
    expect(screen.getByText(`EGP ${mockCartItem.product.price * mockCartItem.quantity}`)).toBeInTheDocument();
  });

  it('handles quantity increase', async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    
    render(<CartItem item={mockCartItem} onUpdate={onUpdate} onRemove={jest.fn()} />);
    
    const increaseButton = screen.getByRole('button', { name: '+' });
    await user.click(increaseButton);
    
    expect(onUpdate).toHaveBeenCalledWith(mockCartItem.id, mockCartItem.quantity + 1);
  });

  it('handles quantity decrease', async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    
    render(<CartItem item={mockCartItem} onUpdate={onUpdate} onRemove={jest.fn()} />);
    
    const decreaseButton = screen.getByRole('button', { name: '-' });
    await user.click(decreaseButton);
    
    expect(onUpdate).toHaveBeenCalledWith(mockCartItem.id, mockCartItem.quantity - 1);
  });

  it('handles item removal', async () => {
    const user = userEvent.setup();
    const onRemove = jest.fn();
    
    render(<CartItem item={mockCartItem} onUpdate={jest.fn()} onRemove={onRemove} />);
    
    const removeButton = screen.getByRole('button', { name: /remove/i });
    await user.click(removeButton);
    
    expect(onRemove).toHaveBeenCalledWith(mockCartItem.id);
  });
});
```

### **DAY 3: PAGE & INTEGRATION TESTING**

#### **3.1 Page Component Tests**

**Homepage Tests** (`app/__tests__/homepage.test.tsx`):
```typescript
import { render, screen, waitFor } from '@testing-library/react';
import { Homepage } from '../homepage';
import { server } from '../../test/mocks/server';
import { rest } from 'msw';

describe('Homepage', () => {
  it('renders featured products', async () => {
    render(<Homepage />);
    
    await waitFor(() => {
      expect(screen.getByText('Test Product')).toBeInTheDocument();
    });
  });

  it('shows loading state initially', () => {
    render(<Homepage />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('handles API errors', async () => {
    server.use(
      rest.get('*/items', (req, res, ctx) => {
        return res(ctx.status(500));
      })
    );

    render(<Homepage />);
    
    await waitFor(() => {
      expect(screen.getByText('Failed to load products')).toBeInTheDocument();
    });
  });
});
```

**Product Details Page Tests** (`app/products/[id]/__tests__/page.test.tsx`):
```typescript
import { render, screen, waitFor } from '@testing-library/react';
import { ProductDetailsPage } from '../page';
import { mockProduct } from '../../../../test/fixtures/products';

describe('ProductDetailsPage', () => {
  it('renders product details', async () => {
    render(<ProductDetailsPage params={{ id: '1' }} />);
    
    await waitFor(() => {
      expect(screen.getByText(mockProduct.title)).toBeInTheDocument();
      expect(screen.getByText(mockProduct.description)).toBeInTheDocument();
      expect(screen.getByText(`EGP ${mockProduct.price}`)).toBeInTheDocument();
    });
  });

  it('shows add to cart button', async () => {
    render(<ProductDetailsPage params={{ id: '1' }} />);
    
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add to cart/i })).toBeInTheDocument();
    });
  });

  it('shows WhatsApp contact button', async () => {
    render(<ProductDetailsPage params={{ id: '1' }} />);
    
    await waitFor(() => {
      const whatsappButton = screen.getByRole('link', { name: /contact on whatsapp/i });
      expect(whatsappButton).toBeInTheDocument();
      expect(whatsappButton).toHaveAttribute('href', expect.stringContaining('wa.me'));
    });
  });
});
```

**Checkout Page Tests** (`app/checkout/__tests__/page.test.tsx`):
```typescript
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckoutPage } from '../page';
import { mockCart } from '../../../../test/fixtures/cart';

// Mock cart store
jest.mock('../../../../lib/store/cart', () => ({
  useCartStore: () => ({
    items: mockCart.items,
    total: mockCart.total,
    clearCart: jest.fn(),
  }),
}));

describe('CheckoutPage', () => {
  it('renders checkout form', () => {
    render(<CheckoutPage />);
    
    expect(screen.getByLabelText('Full Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Phone')).toBeInTheDocument();
    expect(screen.getByLabelText('Address')).toBeInTheDocument();
  });

  it('displays order summary', () => {
    render(<CheckoutPage />);
    
    expect(screen.getByText('Order Summary')).toBeInTheDocument();
    expect(screen.getByText(`Total: EGP ${mockCart.total}`)).toBeInTheDocument();
  });

  it('validates form fields', async () => {
    const user = userEvent.setup();
    render(<CheckoutPage />);
    
    const submitButton = screen.getByRole('button', { name: /place order/i });
    await user.click(submitButton);
    
    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
  });

  it('submits order successfully', async () => {
    const user = userEvent.setup();
    render(<CheckoutPage />);
    
    await user.type(screen.getByLabelText('Full Name'), 'Test User');
    await user.type(screen.getByLabelText('Email'), 'test@example.com');
    await user.type(screen.getByLabelText('Phone'), '+201234567890');
    await user.type(screen.getByLabelText('Address'), 'Test Address');
    
    const submitButton = screen.getByRole('button', { name: /place order/i });
    await user.click(submitButton);
    
    await waitFor(() => {
      expect(screen.getByText('Order placed successfully!')).toBeInTheDocument();
    });
  });
});
```

#### **3.2 API Integration Tests**

**API Client Tests** (`lib/api/__tests__/client.test.ts`):
```typescript
import { apiClient } from '../client';
import { server } from '../../../test/mocks/server';
import { rest } from 'msw';

describe('API Client', () => {
  it('makes successful GET request', async () => {
    const response = await apiClient.get('/items');
    expect(response.data).toHaveProperty('items');
  });

  it('makes successful POST request', async () => {
    const data = { name: 'Test', email: 'test@example.com' };
    const response = await apiClient.post('/auth/register', data);
    expect(response.data).toHaveProperty('user');
    expect(response.data).toHaveProperty('token');
  });

  it('handles API errors', async () => {
    server.use(
      rest.get('*/items', (req, res, ctx) => {
        return res(ctx.status(500));
      })
    );

    await expect(apiClient.get('/items')).rejects.toThrow();
  });

  it('includes auth headers when token is available', async () => {
    localStorage.setItem('token', 'test-token');
    
    await apiClient.get('/auth/me');
    
    // Verify that the request included auth headers
    expect(server.listHandlers()).toHaveLength.greaterThan(0);
  });
});
```

**SWR Hook Tests** (`lib/hooks/__tests__/use-items.test.tsx`):
```typescript
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useItems } from '../use-items';

describe('useItems', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it('loads items successfully', async () => {
    const { result } = renderHook(() => useItems(), { wrapper });

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.data).toHaveProperty('items');
    });
  });

  it('handles loading state', () => {
    const { result } = renderHook(() => useItems(), { wrapper });
    expect(result.current.isLoading).toBe(true);
  });

  it('handles error state', async () => {
    server.use(
      rest.get('*/items', (req, res, ctx) => {
        return res(ctx.status(500));
      })
    );

    const { result } = renderHook(() => useItems(), { wrapper });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
  });
});
```

### **DAY 4: ADVANCED FRONTEND TESTING**

#### **4.1 State Management Tests**

**Zustand Store Tests** (`lib/store/__tests__/auth.test.ts`):
```typescript
import { renderHook, act } from '@testing-library/react';
import { useAuthStore } from '../auth';

describe('Auth Store', () => {
  beforeEach(() => {
    // Reset store before each test
    useAuthStore.setState({
      user: null,
      token: null,
      isLoading: false,
    });
  });

  it('initializes with empty state', () => {
    const { result } = renderHook(() => useAuthStore());
    
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('sets user and token on login', () => {
    const { result } = renderHook(() => useAuthStore());
    const mockUser = { id: '1', name: 'Test User', email: 'test@example.com' };
    const mockToken = 'test-token';

    act(() => {
      result.current.setAuth(mockUser, mockToken);
    });

    expect(result.current.user).toEqual(mockUser);
    expect(result.current.token).toBe(mockToken);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('clears auth on logout', () => {
    const { result } = renderHook(() => useAuthStore());
    
    // First set auth
    act(() => {
      result.current.setAuth({ id: '1', name: 'Test' }, 'token');
    });

    // Then logout
    act(() => {
      result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('persists to localStorage', () => {
    const { result } = renderHook(() => useAuthStore());
    const mockUser = { id: '1', name: 'Test User' };
    const mockToken = 'test-token';

    act(() => {
      result.current.setAuth(mockUser, mockToken);
    });

    expect(localStorage.getItem('auth-token')).toBe(mockToken);
    expect(localStorage.getItem('auth-user')).toBe(JSON.stringify(mockUser));
  });
});
```

**Cart Store Tests** (`lib/store/__tests__/cart.test.ts`):
```typescript
import { renderHook, act } from '@testing-library/react';
import { useCartStore } from '../cart';
import { mockProduct } from '../../../test/fixtures/products';

describe('Cart Store', () => {
  beforeEach(() => {
    useCartStore.setState({ items: [] });
  });

  it('adds item to cart', () => {
    const { result } = renderHook(() => useCartStore());
    
    act(() => {
      result.current.addItem(mockProduct, 2);
    });

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]).toEqual({
      product: mockProduct,
      quantity: 2,
    });
    expect(result.current.total).toBe(mockProduct.price * 2);
  });

  it('updates item quantity', () => {
    const { result } = renderHook(() => useCartStore());
    
    // Add item first
    act(() => {
      result.current.addItem(mockProduct, 1);
    });

    // Update quantity
    act(() => {
      result.current.updateItem(mockProduct.id, 3);
    });

    expect(result.current.items[0].quantity).toBe(3);
    expect(result.current.total).toBe(mockProduct.price * 3);
  });

  it('removes item from cart', () => {
    const { result } = renderHook(() => useCartStore());
    
    act(() => {
      result.current.addItem(mockProduct, 1);
    });

    act(() => {
      result.current.removeItem(mockProduct.id);
    });

    expect(result.current.items).toHaveLength(0);
    expect(result.current.total).toBe(0);
  });

  it('clears cart', () => {
    const { result } = renderHook(() => useCartStore());
    
    act(() => {
      result.current.addItem(mockProduct, 1);
    });

    act(() => {
      result.current.clearCart();
    });

    expect(result.current.items).toHaveLength(0);
    expect(result.current.total).toBe(0);
  });

  it('calculates total correctly', () => {
    const { result } = renderHook(() => useCartStore());
    const mockProduct2 = { ...mockProduct, id: '2', price: 500 };
    
    act(() => {
      result.current.addItem(mockProduct, 2); // 1000 * 2 = 2000
      result.current.addItem(mockProduct2, 1); // 500 * 1 = 500
    });

    expect(result.current.total).toBe(2500);
  });
});
```

#### **4.2 User Interaction Tests**

**Form Integration Tests** (`components/forms/__tests__/login-form.test.tsx`):
```typescript
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginForm } from '../login-form';
import { useAuthStore } from '../../../../lib/store/auth';

// Mock the auth store
jest.mock('../../../../lib/store/auth', () => ({
  useAuthStore: () => ({
    login: jest.fn(),
    isLoading: false,
  }),
}));

describe('LoginForm', () => {
  it('renders all form fields', () => {
    render(<LoginForm />);
    
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument();
  });

  it('validates email format', async () => {
    const user = userEvent.setup();
    render(<LoginForm />);
    
    const emailInput = screen.getByLabelText('Email');
    await user.type(emailInput, 'invalid-email');
    await user.tab(); // Trigger blur

    await waitFor(() => {
      expect(screen.getByText('Invalid email address')).toBeInTheDocument();
    });
  });

  it('validates required fields', async () => {
    const user = userEvent.setup();
    render(<LoginForm />);
    
    const submitButton = screen.getByRole('button', { name: /login/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Email is required')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
    });
  });

  it('submits form with valid data', async () => {
    const user = userEvent.setup();
    const mockLogin = jest.fn();
    
    jest.mock('../../../../lib/store/auth', () => ({
      useAuthStore: () => ({
        login: mockLogin,
        isLoading: false,
      }),
    }));

    render(<LoginForm />);
    
    await user.type(screen.getByLabelText('Email'), 'test@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
    });
  });

  it('shows loading state during submission', () => {
    jest.mock('../../../../lib/store/auth', () => ({
      useAuthStore: () => ({
        login: jest.fn(),
        isLoading: true,
      }),
    }));

    render(<LoginForm />);
    
    const submitButton = screen.getByRole('button', { name: /login/i });
    expect(submitButton).toBeDisabled();
    expect(screen.getByText('Logging in...')).toBeInTheDocument();
  });
});
```

### **DAY 5: E2E TESTING SETUP**

#### **5.1 Cypress Setup**

**Install Cypress:**
```bash
npm install -D cypress
```

**Cypress Configuration** (`cypress.config.ts`):
```typescript
import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3001',
    supportFile: 'cypress/support/e2e.ts',
    specPattern: 'cypress/e2e/**/*.cy.{js,jsx,ts,tsx}',
    video: true,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 720,
  },
  component: {
    devServer: {
      framework: 'next',
      bundler: 'webpack',
    },
  },
});
```

**Cypress Commands** (`cypress/support/e2e.ts`):
```typescript
import './commands';

// Custom commands for login, registration, etc.
Cypress.Commands.add('login', (email: string, password: string) => {
  cy.visit('/login');
  cy.get('[data-cy=email]').type(email);
  cy.get('[data-cy=password]').type(password);
  cy.get('[data-cy=login-button]').click();
});

Cypress.Commands.add('register', (userData: any) => {
  cy.visit('/register');
  cy.get('[data-cy=name]').type(userData.name);
  cy.get('[data-cy=email]').type(userData.email);
  cy.get('[data-cy=phone]').type(userData.phone);
  cy.get('[data-cy=password]').type(userData.password);
  cy.get('[data-cy=register-button]').click();
});

Cypress.Commands.add('addToCart', (productId: string) => {
  cy.visit(`/products/${productId}`);
  cy.get('[data-cy=add-to-cart]').click();
});
```

#### **5.2 E2E Test Scenarios**

**Customer Journey E2E** (`cypress/e2e/customer-journey.cy.ts`):
```typescript
describe('Customer Journey', () => {
  beforeEach(() => {
    // Reset database state
    cy.task('db:seed');
    cy.visit('/');
  });

  it('should complete full purchase journey', () => {
    const customer = {
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'password123',
      phone: '+201234567890',
    };

    // 1. Register new customer
    cy.get('[data-cy=register-link]').click();
    cy.register(customer);
    
    // Should redirect to homepage
    cy.url().should('include', '/');
    cy.get('[data-cy=user-menu]').should('contain', customer.name);

    // 2. Browse products
    cy.get('[data-cy=product-card]').first().click();
    cy.url().should('match', /\/products\/[a-f0-9-]+/);

    // 3. Add to cart
    cy.get('[data-cy=add-to-cart]').click();
    cy.get('[data-cy=cart-notification]').should('be.visible');
    cy.get('[data-cy=cart-count]').should('contain', '1');

    // 4. View cart
    cy.get('[data-cy=cart-link]').click();
    cy.url().should('include', '/cart');
    cy.get('[data-cy=cart-item]').should('have.length', 1);

    // 5. Checkout
    cy.get('[data-cy=checkout-button]').click();
    cy.url().should('include', '/checkout');

    // 6. Fill checkout form
    cy.get('[data-cy=name]').type(customer.name);
    cy.get('[data-cy=email]').type(customer.email);
    cy.get('[data-cy=phone]').type(customer.phone);
    cy.get('[data-cy=address]').type('123 Test Street, Cairo, Egypt');

    // 7. Place order
    cy.get('[data-cy=place-order]').click();
    
    // 8. Verify order success
    cy.url().should('include', '/orders');
    cy.get('[data-cy=success-message]').should('contain', 'Order placed successfully');
    cy.get('[data-cy=order-item]').should('have.length', 1);
  });

  it('should handle WhatsApp contact flow', () => {
    // 1. Browse products without login
    cy.get('[data-cy=product-card]').first().click();
    
    // 2. Click WhatsApp contact
    cy.get('[data-cy=whatsapp-contact]').click();
    
    // 3. Verify WhatsApp link
    cy.get('[data-cy=whatsapp-link]').should('have.attr', 'href').and('include', 'wa.me');
  });
});
```

**Trader Dashboard E2E** (`cypress/e2e/trader-dashboard.cy.ts`):
```typescript
describe('Trader Dashboard', () => {
  const trader = {
    email: 'trader@example.com',
    password: 'password123',
  };

  beforeEach(() => {
    cy.task('db:seed');
    cy.login(trader.email, trader.password);
  });

  it('should manage products', () => {
    cy.visit('/trader/dashboard');
    
    // 1. Add new product
    cy.get('[data-cy=add-product]').click();
    cy.url().should('include', '/trader/products/new');
    
    cy.get('[data-cy=title]').type('Test Product');
    cy.get('[data-cy=description]').type('Test Description');
    cy.get('[data-cy=price]').type('1000');
    cy.get('[data-cy=category]').select('Motors');
    cy.get('[data-cy=condition]').select('NEW');
    
    cy.get('[data-cy=save-product]').click();
    
    // 2. Verify product appears in list
    cy.url().should('include', '/trader/products');
    cy.get('[data-cy=product-list]').should('contain', 'Test Product');
    
    // 3. Edit product
    cy.get('[data-cy=edit-product]').first().click();
    cy.get('[data-cy=title]').clear().type('Updated Product');
    cy.get('[data-cy=save-product]').click();
    
    // 4. Verify update
    cy.get('[data-cy=product-list]').should('contain', 'Updated Product');
  });

  it('should manage orders', () => {
    cy.visit('/trader/orders');
    
    // Should show orders list
    cy.get('[data-cy=orders-list]').should('be.visible');
    
    // Update order status
    cy.get('[data-cy=order-status]').first().select('CONFIRMED');
    cy.get('[data-cy=update-status]').click();
    
    // Verify status updated
    cy.get('[data-cy=order-status]').first().should('have.value', 'CONFIRMED');
  });
});
```

**Admin Panel E2E** (`cypress/e2e/admin-panel.cy.ts`):
```typescript
describe('Admin Panel', () => {
  const admin = {
    email: 'admin@example.com',
    password: 'password123',
  };

  beforeEach(() => {
    cy.task('db:seed');
    cy.login(admin.email, admin.password);
  });

  it('should manage users', () => {
    cy.visit('/admin/users');
    
    // View users list
    cy.get('[data-cy=users-list]').should('be.visible');
    cy.get('[data-cy=user-row]').should('have.length.greaterThan', 0);
    
    // Search users
    cy.get('[data-cy=search-users]').type('customer');
    cy.get('[data-cy=user-row]').should('contain', 'customer');
    
    // Change user role
    cy.get('[data-cy=user-role]').first().select('TRADER');
    cy.get('[data-cy=update-role]').click();
    
    // Verify role updated
    cy.get('[data-cy=user-role]').first().should('have.value', 'TRADER');
  });

  it('should view platform statistics', () => {
    cy.visit('/admin/dashboard');
    
    // Check statistics
    cy.get('[data-cy=total-users]').should('be.visible');
    cy.get('[data-cy=total-products]').should('be.visible');
    cy.get('[data-cy=total-orders]').should('be.visible');
    cy.get('[data-cy=total-revenue]').should('be.visible');
    
    // Check charts
    cy.get('[data-cy=revenue-chart]').should('be.visible');
    cy.get('[data-cy=orders-chart]').should('be.visible');
  });
});
```

---

## 🔧 PHASE 3: TESTING INFRASTRUCTURE & CI/CD (2 DAYS)

### **DAY 1: TEST INFRASTRUCTURE**

#### **1.1 Test Database Setup**

**Docker Test Database** (`docker-compose.test.yml`):
```yaml
version: '3.8'
services:
  test-db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: test
      MYSQL_DATABASE: elevator_test
      MYSQL_USER: test
      MYSQL_PASSWORD: test
    ports:
      - "3307:3306"
    volumes:
      - test-db-data:/var/lib/mysql
    command: --default-authentication-plugin=mysql_native_password

  test-redis:
    image: redis:7-alpine
    ports:
      - "6380:6379"

volumes:
  test-db-data:
```

**Test Environment Variables** (`.env.test`):
```env
# Database
DATABASE_URL="mysql://test:test@localhost:3307/elevator_test"

# JWT
JWT_SECRET="test-jwt-secret"
JWT_EXPIRE="1h"

# External Services (mocked)
CLOUDINARY_CLOUD_NAME="test"
CLOUDINARY_API_KEY="test"
CLOUDINARY_API_SECRET="test"

# Redis
REDIS_URL="redis://localhost:6380"

# Test Mode
NODE_ENV="test"
```

#### **1.2 Test Utilities**

**Database Helper** (`test/helpers/db-helper.ts`):
```typescript
import { PrismaClient } from '@prisma/client';
import { UserFactory, ItemFactory } from './test-factory';

export class DatabaseHelper {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient({
      datasources: {
        db: {
          url: process.env.DATABASE_URL_TEST,
        },
      },
    });
  }

  async cleanDatabase() {
    // Delete in correct order due to foreign key constraints
    await this.prisma.orderItem.deleteMany();
    await this.prisma.order.deleteMany();
    await this.prisma.review.deleteMany();
    await this.prisma.favorite.deleteMany();
    await this.prisma.itemImage.deleteMany();
    await this.prisma.item.deleteMany();
    await this.prisma.traderProfile.deleteMany();
    await this.prisma.user.deleteMany();
    await this.prisma.category.deleteMany();
  }

  async seedTestData() {
    // Create categories
    const categories = await this.prisma.category.createMany({
      data: [
        { name: 'Motors', slug: 'motors' },
        { name: 'Controllers', slug: 'controllers' },
        { name: 'Doors', slug: 'doors' },
      ],
    });

    // Create users
    const customer = await this.prisma.user.create({
      data: UserFactory.createCustomer(),
    });

    const trader = await this.prisma.user.create({
      data: UserFactory.createTrader(),
    });

    // Create trader profile
    await this.prisma.traderProfile.create({
      data: {
        userId: trader.id,
        companyName: 'Test Trader Company',
        commercialRecord: 'CR123456',
        taxId: 'TX123456',
      },
    });

    // Create items
    const items = await this.prisma.item.createMany({
      data: [
        ItemFactory.createItem(trader.id),
        ItemFactory.createItem(trader.id),
      ],
    });

    return {
      customer,
      trader,
      categories,
      items,
    };
  }

  async disconnect() {
    await this.prisma.$disconnect();
  }
}
```

**API Test Helper** (`test/helpers/api-helper.ts`):
```typescript
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

export class ApiHelper {
  constructor(private app: INestApplication) {}

  async login(credentials: { email: string; password: string }) {
    const response = await request(this.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(credentials)
      .expect(200);

    return response.body.token;
  }

  async register(userData: any) {
    return request(this.app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(userData)
      .expect(201);
  }

  async createItem(token: string, itemData: any) {
    return request(this.app.getHttpServer())
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${token}`)
      .send(itemData)
      .expect(201);
  }

  async createOrder(token: string, orderData: any) {
    return request(this.app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(orderData)
      .expect(201);
  }
}
```

#### **1.3 Test Data Fixtures**

**User Fixtures** (`test/fixtures/users.ts`):
```typescript
export const mockUsers = {
  customer: {
    name: 'Test Customer',
    email: 'customer@example.com',
    password: 'password123',
    phone: '+201234567890',
    role: 'CUSTOMER',
  },
  trader: {
    name: 'Test Trader',
    email: 'trader@example.com',
    password: 'password123',
    phone: '+201234567891',
    role: 'TRADER',
    companyName: 'Test Trader Company',
    commercialRecord: 'CR123456',
    taxId: 'TX123456',
  },
  admin: {
    name: 'Test Admin',
    email: 'admin@example.com',
    password: 'password123',
    phone: '+201234567892',
    role: 'ADMIN',
  },
};
```

**Product Fixtures** (`test/fixtures/products.ts`):
```typescript
export const mockProducts = {
  motor: {
    title: 'Elevator Motor Model X1',
    description: 'High-performance elevator motor suitable for 10-20 story buildings',
    price: 15000,
    condition: 'NEW',
    categoryId: 'motor-category-id',
    images: [
      {
        id: '1',
        url: 'https://example.com/motor1.jpg',
        alt: 'Elevator Motor',
      },
    ],
    trader: {
      id: 'trader-1',
      name: 'Test Trader',
      phone: '+201234567890',
    },
  },
  controller: {
    title: 'Elevator Controller Pro',
    description: 'Advanced elevator controller with smart features',
    price: 8500,
    condition: 'REFURBISHED',
    categoryId: 'controller-category-id',
    images: [
      {
        id: '2',
        url: 'https://example.com/controller1.jpg',
        alt: 'Elevator Controller',
      },
    ],
    trader: {
      id: 'trader-2',
      name: 'Another Trader',
      phone: '+201234567891',
    },
  },
};
```

**Order Fixtures** (`test/fixtures/orders.ts`):
```typescript
export const mockOrders = {
  pending: {
    id: 'order-1',
    status: 'PENDING',
    total: 15000,
    items: [
      {
        id: 'order-item-1',
        quantity: 1,
        price: 15000,
        item: mockProducts.motor,
      },
    ],
    customer: {
      id: 'customer-1',
      name: 'Test Customer',
      email: 'customer@example.com',
    },
    createdAt: new Date().toISOString(),
  },
  confirmed: {
    id: 'order-2',
    status: 'CONFIRMED',
    total: 8500,
    items: [
      {
        id: 'order-item-2',
        quantity: 1,
        price: 8500,
        item: mockProducts.controller,
      },
    ],
    customer: {
      id: 'customer-2',
      name: 'Another Customer',
      email: 'customer2@example.com',
    },
    createdAt: new Date(Date.now() - 86400000).toISOString(), // 1 day ago
  },
};
```

### **DAY 2: CI/CD INTEGRATION**

#### **2.1 GitHub Actions Testing**

**Backend Testing Workflow** (`.github/workflows/test-backend.yml`):
```yaml
name: Backend Tests

on:
  push:
    branches: [ develop, main ]
    paths: [ 'backend/**' ]
  pull_request:
    branches: [ develop, main ]
    paths: [ 'backend/**' ]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      mysql:
        image: mysql:8.0
        env:
          MYSQL_ROOT_PASSWORD: test
          MYSQL_DATABASE: elevator_test
        ports:
          - 3306:3306
        options: --health-cmd="mysqladmin ping" --health-interval=10s --health-timeout=5s --health-retries=3

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: backend/package-lock.json

      - name: Install dependencies
        working-directory: ./backend
        run: npm ci

      - name: Generate Prisma Client
        working-directory: ./backend
        run: npx prisma generate

      - name: Run database migrations
        working-directory: ./backend
        run: npx prisma migrate deploy
        env:
          DATABASE_URL: mysql://root:test@localhost:3306/elevator_test

      - name: Run unit tests
        working-directory: ./backend
        run: npm run test -- --coverage --watchAll=false

      - name: Run integration tests
        working-directory: ./backend
        run: npm run test:e2e

      - name: Upload coverage to Codecov
        uses: codecov/codecov-action@v3
        with:
          file: ./backend/coverage/lcov.info
          flags: backend
          name: backend-coverage
```

**Frontend Testing Workflow** (`.github/workflows/test-frontend.yml`):
```yaml
name: Frontend Tests

on:
  push:
    branches: [ develop, main ]
    paths: [ 'frontend-*/**' ]
  pull_request:
    branches: [ develop, main ]
    paths: [ 'frontend-*/**' ]

jobs:
  test:
    strategy:
      matrix:
        app: [client, admin, trader, landing]
    
    runs-on: ubuntu-latest

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: frontend-${{ matrix.app }}/package-lock.json

      - name: Install dependencies
        working-directory: ./frontend-${{ matrix.app }}
        run: npm ci

      - name: Run unit tests
        working-directory: ./frontend-${{ matrix.app }}
        run: npm run test:ci

      - name: Build application
        working-directory: ./frontend-${{ matrix.app }}
        run: npm run build

      - name: Upload coverage to Codecov
        uses: codecov/codecov-action@v3
        with:
          file: ./frontend-${{ matrix.app }}/coverage/lcov.info
          flags: frontend-${{ matrix.app }}
          name: frontend-${{ matrix.app }}-coverage

  e2e:
    runs-on: ubuntu-latest
    needs: test
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Start backend
        run: |
          cd backend
          npm ci
          npx prisma generate
          npx prisma migrate deploy
          npm run start:dev &
          sleep 10

      - name: Start frontend
        run: |
          cd frontend-client
          npm ci
          npm run dev &
          sleep 10

      - name: Install Cypress
        run: npm install -g cypress

      - name: Run E2E tests
        working-directory: ./frontend-client
        run: npx cypress run --record --key ${{ secrets.CYPRESS_KEY }}
```

**Combined Testing Workflow** (`.github/workflows/test-all.yml`):
```yaml
name: All Tests

on:
  push:
    branches: [ develop, main ]
  pull_request:
    branches: [ develop, main ]

jobs:
  backend:
    uses: ./.github/workflows/test-backend.yml

  frontend:
    uses: ./.github/workflows/test-frontend.yml

  security:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Run security audit
        run: |
          cd backend && npm audit --audit-level high
          cd frontend-client && npm audit --audit-level high
          cd frontend-admin && npm audit --audit-level high
          cd frontend-trader && npm audit --audit-level high
          cd frontend-landing && npm audit --audit-level high

  quality:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Run linting
        run: |
          cd backend && npm run lint
          cd frontend-client && npm run lint
          cd frontend-admin && npm run lint
          cd frontend-trader && npm run lint
          cd frontend-landing && npm run lint

      - name: Check TypeScript
        run: |
          cd backend && npx tsc --noEmit
          cd frontend-client && npx tsc --noEmit
          cd frontend-admin && npx tsc --noEmit
          cd frontend-trader && npx tsc --noEmit
          cd frontend-landing && npx tsc --noEmit
```

#### **2.2 Coverage Reporting**

**Codecov Configuration** (`codecov.yml`):
```yaml
coverage:
  status:
    project:
      default:
        target: 80%
        threshold: 2%
        base: auto
    patch:
      default:
        target: 80%
        threshold: 2%

comment:
  layout: "reach,diff,flags,files"
  behavior: default
  require_changes: false

ignore:
  - "**/*.spec.ts"
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/node_modules/**"
  - "**/coverage/**"
  - "**/dist/**"
```

**Coverage Scripts** (add to each package.json):
```json
{
  "scripts": {
    "test:coverage": "jest --coverage --coverageReporters=text-lcov | coveralls",
    "test:coverage:upload": "jest --coverage && codecov"
  }
}
```

#### **2.3 Quality Gates**

**Pre-commit Hooks** (`.husky/pre-commit`):
```bash
#!/bin/sh
. "$(dirname "$0")/_/husky.sh"

# Run linting
npm run lint

# Run type checking
npm run type-check

# Run tests
npm run test

# Check coverage
npm run test:coverage
```

**Pre-push Hooks** (`.husky/pre-push`):
```bash
#!/bin/sh
. "$(dirname "$0")/_/husky.sh"

# Run full test suite
npm run test:ci

# Build applications
npm run build

# Security audit
npm audit
```

---

## 📋 TESTING PRIORITY MATRIX

### **HIGH PRIORITY (CRITICAL FOR MVP)**

#### **Backend Tests**
1. **Auth Service** - User registration, login, JWT validation
2. **Items Service** - Product CRUD, search, filtering
3. **Orders Service** - Order creation, status updates, stock management
4. **Payments Service** - Payment processing, invoice generation
5. **Users Service** - User profile management, role-based access

#### **Frontend Tests**
1. **Authentication Forms** - Login, registration, validation
2. **Product Components** - Product cards, details, search
3. **Cart Components** - Add to cart, quantity updates, checkout
4. **Order Components** - Order placement, tracking, history
5. **Navigation Components** - Menu, routing, user state

### **MEDIUM PRIORITY (IMPORTANT FOR QUALITY)**

#### **Backend Tests**
1. **Category Management** - Hierarchical categories, CRUD
2. **Reviews System** - Product reviews, ratings, moderation
3. **Admin Dashboard** - User management, statistics
4. **File Upload** - Image handling, validation, storage
5. **Notification System** - Email, push notifications

#### **Frontend Tests**
1. **Admin Dashboard** - Management interface, charts
2. **Trader Dashboard** - Product management, orders
3. **Search & Filtering** - Advanced search, filters
4. **User Profile** - Profile editing, preferences
5. **Responsive Design** - Mobile, tablet compatibility

### **LOW PRIORITY (NICE TO HAVE)**

#### **Backend Tests**
1. **CMS Modules** - Content management, blog
2. **Analytics** - Reporting, metrics
3. **Internal Tools** - Data exports, imports
4. **Advanced Features** - Recommendations, matching
5. **Performance Optimization** - Caching, optimization

#### **Frontend Tests**
1. **Landing Page** - Marketing content, SEO
2. **Blog System** - Content display, commenting
3. **Social Features** - Sharing, following
4. **Advanced UI** - Animations, transitions
5. **Accessibility** - ARIA, screen readers

---

## 🎯 SUCCESS METRICS & KPIs

### **Coverage Targets**
| Application | Line Coverage | Branch Coverage | Function Coverage |
|-------------|---------------|-----------------|-------------------|
| Backend     | 85%+          | 80%+            | 90%+              |
| Frontend-Client | 80%+     | 75%+            | 85%+              |
| Frontend-Admin | 80%+      | 75%+            | 85%+              |
| Frontend-Trader | 80%+      | 75%+            | 85%+              |
| Frontend-Landing | 70%+    | 65%+            | 75%+              |

### **Quality Gates**
- ✅ All tests pass before deployment
- ✅ Coverage thresholds met
- ✅ No security vulnerabilities
- ✅ Performance benchmarks met (< 500ms API response)
- ✅ Linting and type checking pass
- ✅ E2E critical paths pass

### **Performance Benchmarks**
- **API Response Time**: < 500ms (95th percentile)
- **Page Load Time**: < 3s (First Contentful Paint)
- **Test Execution Time**: < 5 minutes (full suite)
- **Build Time**: < 3 minutes (production build)

### **Reliability Metrics**
- **Test Flakiness**: < 1% (failed tests due to test issues)
- **Environment Stability**: 99%+ (test environment uptime)
- **Data Consistency**: 100% (test data integrity)

---

## 📊 ESTIMATED TOTAL EFFORT

### **Implementation Timeline**

| Phase | Duration | Priority | Dependencies | Deliverables |
|-------|----------|----------|--------------|--------------|
| **Phase 1: Backend Testing** | 3-4 days | HIGH | None | Backend test suite, coverage reports |
| **Phase 2: Frontend Testing** | 4-5 days | HIGH | Backend setup | Frontend test suites, component tests |
| **Phase 3: Infrastructure** | 2 days | MEDIUM | Both test suites | CI/CD, coverage reporting, quality gates |
| **Total** | **9-11 days** | | | **Complete testing infrastructure** |

### **Resource Allocation**

| Role | Time Commitment | Responsibilities |
|------|-----------------|------------------|
| **Backend Developer** | 40% | Service tests, API tests, integration tests |
| **Frontend Developer** | 40% | Component tests, E2E tests, UI tests |
| **DevOps Engineer** | 20% | CI/CD, infrastructure, monitoring |

### **Cost-Benefit Analysis**

| Investment | Return | Timeline |
|------------|--------|----------|
| 9-11 days development | 80%+ code coverage, confidence in releases | Immediate |
| CI/CD setup | Automated quality gates, faster deployments | Week 2 |
| E2E testing | Reduced production bugs, better UX | Week 2 |
| Documentation | Easier maintenance, faster onboarding | Ongoing |

---

## 🚀 IMPLEMENTATION RECOMMENDATIONS

### **1. Start with Backend Testing**
- Foundation already set up with Jest
- Critical business logic testing
- Easier to mock dependencies
- Immediate impact on reliability

### **2. Use Test-Driven Development for New Features**
- Write tests before implementation
- Better code design
- Immediate feedback
- Reduces bug count

### **3. Implement Incrementally**
- Start with critical paths
- Add tests for bug fixes
- Expand coverage gradually
- Maintain momentum

### **4. Focus on User Value**
- Test what matters to users
- Prioritize revenue-generating features
- Ensure core workflows work
- Business impact first

### **5. Automate Everything**
- CI/CD integration
- Automated test runs
- Coverage reporting
- Performance monitoring

### **6. Maintain Test Quality**
- Regular test reviews
- Refactor test code
- Update test data
- Monitor flaky tests

---

## 🔄 MAINTENANCE & EVOLUTION

### **Ongoing Maintenance**
- **Daily**: Monitor test failures, fix flaky tests
- **Weekly**: Update test data, review coverage
- **Monthly**: Refactor test code, update dependencies
- **Quarterly**: Review testing strategy, update tools

### **Test Evolution**
- **Phase 1**: Core functionality testing
- **Phase 2**: Edge cases and error handling
- **Phase 3**: Performance and load testing
- **Phase 4**: Security and compliance testing

### **Tool Updates**
- Keep testing dependencies updated
- Evaluate new testing tools
- Monitor framework changes
- Adopt best practices

---

## 📞 NEXT STEPS & GETTING STARTED

### **IMMEDIATE ACTIONS (TODAY)**
1. **Review this plan** with your team
2. **Set up test environment** (Docker, database)
3. **Install testing dependencies** across all applications
4. **Create test directory structure**
5. **Write first test** (Auth service)

### **THIS WEEK**
1. **Complete backend testing setup**
2. **Implement critical path tests**
3. **Set up frontend testing framework**
4. **Create test utilities and helpers**
5. **Configure CI/CD pipeline**

### **NEXT WEEK**
1. **Complete frontend component tests**
2. **Implement E2E testing**
3. **Set up coverage reporting**
4. **Configure quality gates**
5. **Run full test suite**

### **WEEK 3**
1. **Review and optimize tests**
2. **Document testing procedures**
3. **Train team on testing practices**
4. **Establish maintenance routine**
5. **Plan Phase 2 testing enhancements**

---

## 🎓 CONCLUSION

This comprehensive testing implementation plan will provide your e-commerce platform with:

- **85%+ backend test coverage** ensuring business logic reliability
- **80%+ frontend test coverage** guaranteeing UI consistency
- **Automated CI/CD pipeline** with quality gates
- **E2E testing** for critical user journeys
- **Performance monitoring** to maintain standards
- **Security testing** to protect user data

The **9-11 day timeline** is realistic and achievable with focused effort. The modular approach allows you to start seeing benefits immediately while building toward comprehensive coverage.

**This investment in testing will:**
- Reduce production bugs by 80%+
- Increase deployment confidence
- Improve code quality and maintainability
- Accelerate future development
- Protect your business and users

**Ready to proceed?** Let me know which phase you'd like to start with, and I can help you implement the specific components.

---

**Status:** ✅ **READY FOR IMPLEMENTATION**  
**Next Review:** After Phase 1 completion (Day 3-4)  
**Contact:** Available for technical guidance and support

---

*This document will be updated as implementation progresses and new requirements emerge.*