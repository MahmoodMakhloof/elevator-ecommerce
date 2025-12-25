# نظام الأقساط - Installment System Design

## 📋 نظرة عامة

هذا تصميم مقترح لإضافة نظام أقساط (Installments) للنظام الحالي. البنية الموجودة **تدعم بالفعل** الأقساط لأنها تسمح بـ multiple payments per order.

---

## 🏗️ البنية الحالية (تدعم الأقساط)

### المزايا الموجودة بالفعل:
- ✅ Multiple Payments per Order
- ✅ Payment Types (FULL, DEPOSIT, REMAINING)
- ✅ Payment Status Tracking
- ✅ Invoice System (Single Invoice per Order)
- ✅ Ledger System (Audit Trail)

---

## 🎯 التصميم المقترح

### 1. Database Schema Changes

#### أ. تحديث Payment Model

```prisma
// في schema.prisma
model Payment {
  // ... existing fields
  paymentType  String  @default("FULL") // FULL, DEPOSIT, REMAINING, INSTALLMENT
  installmentId String? @unique // Link to Installment record
  installment   Installment? @relation(fields: [installmentId], references: [id])
}
```

#### ب. إضافة InstallmentPlan Model

```prisma
model InstallmentPlan {
  id                    String         @id @default(uuid())
  orderId               String         @unique
  userId                String
  totalAmount           Float
  numberOfInstallments  Int            // 3, 6, 12
  installmentAmount     Float
  downPayment           Float?         // Initial payment
  downPaymentPaid       Boolean        @default(false)
  startDate             DateTime
  frequency             String         @default("MONTHLY") // MONTHLY, WEEKLY
  status                String         @default("ACTIVE") // ACTIVE, COMPLETED, DEFAULTED
  paidInstallments      Int            @default(0)
  remainingInstallments Int
  
  order         Order         @relation(fields: [orderId], references: [id])
  user          User          @relation(fields: [userId], references: [id])
  installments  Installment[]
  
  @@index([userId, status])
}
```

#### ج. إضافة Installment Model

```prisma
model Installment {
  id                String         @id @default(uuid())
  installmentPlanId String
  orderId           String
  userId            String
  paymentId         String?        @unique
  
  installmentNumber Int            // 1, 2, 3, ...
  amount            Float
  dueDate           DateTime
  paidAt            DateTime?
  
  status            String         @default("PENDING") // PENDING, PAID, OVERDUE, FAILED
  isOverdue         Boolean        @default(false)
  lateFee           Float          @default(0)
  
  installmentPlan   InstallmentPlan @relation(fields: [installmentPlanId], references: [id])
  order             Order           @relation(fields: [orderId], references: [id])
  user              User            @relation(fields: [userId], references: [id])
  payment           Payment?        @relation(fields: [paymentId], references: [id])
  
  @@index([dueDate, status])
  @@index([installmentPlanId])
}
```

---

## 🔄 Flow الأقساط

### Scenario 1: Order مع أقساط (3 أقساط)

```
1. Order Created (Total: 150,000 EGP)
   ↓
2. InstallmentPlan Created:
   - Number of Installments: 3
   - Installment Amount: 50,000 EGP each
   - Start Date: Today
   - Frequency: MONTHLY
   ↓
3. Installments Created (3 records):
   - Installment 1: 50,000 EGP, Due: Month 1
   - Installment 2: 50,000 EGP, Due: Month 2
   - Installment 3: 50,000 EGP, Due: Month 3
   ↓
4. Payment 1 Created (INSTALLMENT type):
   - Amount: 50,000 EGP
   - Links to Installment 1
   - Status: PENDING
   ↓
5. Customer Pays Installment 1 → Payment 1 COMPLETED
   - Installment 1 status → PAID
   - InstallmentPlan.paidInstallments = 1
   ↓
6. Next Month → Payment 2 Created automatically
   - Links to Installment 2
   ↓
7. Continue until all installments paid
   - When last installment paid → InstallmentPlan.status = COMPLETED
   - Order.paymentStatus = PAID
```

---

## 💻 Implementation Steps

### Step 1: Create InstallmentService

```typescript
// backend/src/payments/installment.service.ts

@Injectable()
export class InstallmentService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create installment plan for order
   */
  async createInstallmentPlan(params: {
    orderId: string;
    userId: string;
    totalAmount: number;
    numberOfInstallments: number;
    downPayment?: number;
    startDate?: Date;
    frequency?: "MONTHLY" | "WEEKLY" | "BIWEEKLY";
  }) {
    // Calculate installment amount
    const installmentAmount = 
      (params.totalAmount - (params.downPayment || 0)) / params.numberOfInstallments;

    // Create plan
    const plan = await this.prisma.installmentPlan.create({
      data: {
        orderId: params.orderId,
        userId: params.userId,
        totalAmount: params.totalAmount,
        numberOfInstallments: params.numberOfInstallments,
        installmentAmount,
        downPayment: params.downPayment,
        startDate: params.startDate || new Date(),
        frequency: params.frequency || "MONTHLY",
        remainingInstallments: params.numberOfInstallments,
      },
    });

    // Create individual installments
    const installments = [];
    for (let i = 0; i < params.numberOfInstallments; i++) {
      const dueDate = this.calculateDueDate(
        plan.startDate,
        i,
        plan.frequency
      );

      const installment = await this.prisma.installment.create({
        data: {
          installmentPlanId: plan.id,
          orderId: params.orderId,
          userId: params.userId,
          installmentNumber: i + 1,
          amount: installmentAmount,
          dueDate,
          status: "PENDING",
        },
      });

      installments.push(installment);
    }

    return { plan, installments };
  }

  /**
   * Calculate due date for installment
   */
  private calculateDueDate(
    startDate: Date,
    installmentNumber: number,
    frequency: string
  ): Date {
    const date = new Date(startDate);
    
    switch (frequency) {
      case "MONTHLY":
        date.setMonth(date.getMonth() + installmentNumber);
        break;
      case "WEEKLY":
        date.setDate(date.getDate() + installmentNumber * 7);
        break;
      case "BIWEEKLY":
        date.setDate(date.getDate() + installmentNumber * 14);
        break;
    }
    
    return date;
  }

  /**
   * Mark installment as paid
   */
  async markInstallmentPaid(
    installmentId: string,
    paymentId: string
  ) {
    const installment = await this.prisma.installment.update({
      where: { id: installmentId },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentId,
      },
      include: { installmentPlan: true },
    });

    // Update plan progress
    await this.prisma.installmentPlan.update({
      where: { id: installment.installmentPlanId },
      data: {
        paidInstallments: { increment: 1 },
        remainingInstallments: { decrement: 1 },
        status: installment.installmentPlan.remainingInstallments === 1
          ? "COMPLETED"
          : "ACTIVE",
      },
    });

    return installment;
  }

  /**
   * Get next due installment for order
   */
  async getNextDueInstallment(orderId: string) {
    return this.prisma.installment.findFirst({
      where: {
        orderId,
        status: "PENDING",
        dueDate: { lte: new Date() },
      },
      orderBy: { dueDate: "asc" },
      include: { installmentPlan: true },
    });
  }

  /**
   * Check for overdue installments
   */
  async checkOverdueInstallments() {
    const overdue = await this.prisma.installment.findMany({
      where: {
        status: "PENDING",
        dueDate: { lt: new Date() },
        isOverdue: false,
      },
    });

    // Mark as overdue
    for (const installment of overdue) {
      await this.prisma.installment.update({
        where: { id: installment.id },
        data: { isOverdue: true },
      });
    }

    return overdue;
  }
}
```

### Step 2: Update PaymentsService

```typescript
// في payments.service.ts

async createPayment(params: {
  orderId: string;
  userId: string;
  amount: number;
  paymentType?: "FULL" | "DEPOSIT" | "REMAINING" | "INSTALLMENT";
  installmentId?: string; // NEW: Link to installment
  // ... other fields
}) {
  // ... existing logic
  
  // If INSTALLMENT type, link to installment
  if (params.paymentType === "INSTALLMENT" && params.installmentId) {
    paymentData.installmentId = params.installmentId;
  }
  
  // ... rest of logic
}

async handlePaymentSuccess(params: {
  paymentId: string;
  paymobTransactionId: string;
  paymobOrderId: string;
}) {
  // ... existing logic
  
  // If INSTALLMENT payment, mark installment as paid
  if (payment.paymentType === "INSTALLMENT" && payment.installmentId) {
    await this.installmentService.markInstallmentPaid(
      payment.installmentId,
      paymentId
    );
  }
  
  // ... rest of logic
}
```

### Step 3: Create Installment Controller

```typescript
// backend/src/payments/installments.controller.ts

@Controller("installments")
export class InstallmentsController {
  constructor(
    private installmentService: InstallmentService,
    private paymentsService: PaymentsService
  ) {}

  @Post("create-plan")
  @UseGuards(JwtAuthGuard)
  async createPlan(@Req() req: any, @Body() dto: CreateInstallmentPlanDto) {
    const userId = req.user.id;
    
    return this.installmentService.createInstallmentPlan({
      ...dto,
      userId,
    });
  }

  @Post(":installmentId/pay")
  @UseGuards(JwtAuthGuard)
  async payInstallment(
    @Req() req: any,
    @Param("installmentId") installmentId: string,
    @Body() billingData: any
  ) {
    const userId = req.user.id;
    const installment = await this.installmentService.getInstallment(installmentId);
    
    // Create payment for this installment
    return this.paymentsService.createPayment({
      orderId: installment.orderId,
      userId,
      amount: installment.amount,
      paymentType: "INSTALLMENT",
      installmentId,
      billingData,
    });
  }

  @Get("order/:orderId")
  @UseGuards(JwtAuthGuard)
  async getOrderInstallments(@Param("orderId") orderId: string) {
    return this.installmentService.getOrderInstallments(orderId);
  }
}
```

---

## 📊 Benefits of Current Architecture

### ✅ جاهز للأقساط:
1. **Multiple Payments**: النظام يدعم بالفعل multiple payments per order
2. **Payment Types**: يمكن إضافة `INSTALLMENT` type بسهولة
3. **Invoice System**: Invoice واحد لكل order (يعمل مع الأقساط)
4. **Ledger System**: Audit trail لكل دفعة

### ✅ Advantages:
- **Flexibility**: يمكن دمج الأقساط مع Deposit system
- **Scalability**: يمكن إضافة أنواع دفع أخرى مستقبلاً
- **Consistency**: نفس البنية للـ payments (FULL, DEPOSIT, REMAINING, INSTALLMENT)

---

## 🎯 Example: Order with Deposit + Installments

```
Order Total: 200,000 EGP
- Deposit: 50,000 EGP (25%) → Paymob
- Remaining: 150,000 EGP → 3 Installments × 50,000 EGP

Payments:
1. Payment 1: DEPOSIT (50,000) → COMPLETED
2. Payment 2: INSTALLMENT (50,000) → PENDING (Month 1)
3. Payment 3: INSTALLMENT (50,000) → PENDING (Month 2)
4. Payment 4: INSTALLMENT (50,000) → PENDING (Month 3)

Invoice: Single invoice for 200,000 EGP
- Status: ISSUED (partially paid)
- Shows: Paid: 50,000, Remaining: 150,000
```

---

## 📝 Next Steps

1. **Review Schema**: Review `schema_installments_example.prisma`
2. **Add to Main Schema**: Copy models to `schema.prisma`
3. **Create Migration**: `npx prisma migrate dev --name add_installments`
4. **Implement Service**: Create `installment.service.ts`
5. **Update Payments**: Add INSTALLMENT support to `payments.service.ts`
6. **Add Controller**: Create `installments.controller.ts`
7. **Frontend**: Add installment selection in checkout
8. **Notifications**: Add reminders for due installments

---

## 🔔 Additional Features (Optional)

### Late Fee Calculation:
```typescript
async calculateLateFee(installmentId: string): Promise<number> {
  const installment = await this.getInstallment(installmentId);
  const daysOverdue = Math.floor(
    (new Date().getTime() - installment.dueDate.getTime()) / (1000 * 60 * 60 * 24)
  );
  
  // Example: 2% per month
  const monthlyFee = installment.amount * 0.02;
  const fee = (monthlyFee / 30) * daysOverdue;
  
  return Math.min(fee, installment.amount * 0.1); // Cap at 10%
}
```

### Auto-Payment Reminders:
```typescript
async sendPaymentReminders() {
  const upcoming = await this.prisma.installment.findMany({
    where: {
      status: "PENDING",
      dueDate: { 
        gte: new Date(),
        lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      },
      reminderSent: false,
    },
  });

  for (const installment of upcoming) {
    // Send email/SMS reminder
    await this.notificationService.sendReminder(installment);
    await this.prisma.installment.update({
      where: { id: installment.id },
      data: { reminderSent: true, reminderSentAt: new Date() },
    });
  }
}
```

---

## ✅ Conclusion

البنية الحالية **جاهزة تماماً** لإضافة نظام الأقساط! فقط تحتاج:
- إضافة models جديدة (InstallmentPlan, Installment)
- توسيع paymentType enum
- إضافة InstallmentService
- ربط الأقساط بالـ payments الموجودة

**No major refactoring needed!** 🎉

