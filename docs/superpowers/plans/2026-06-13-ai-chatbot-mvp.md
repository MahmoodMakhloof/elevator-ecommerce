# AI Elevator-Parts Chatbot — MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a text chatbot in the Montra client that understands an elevator fault in Arabic, searches the existing catalog, recommends in-stock parts, and proposes adding them to the cart.

**Architecture:** A NestJS `chat` module exposes `POST /chat/message`. `ChatService` runs a provider-agnostic function-calling loop against an injectable `LlmService` (implemented by `GeminiService` over `@google/genai`). The loop dispatches tool calls to `ChatToolsService`, which queries Prisma + the existing `PricingEngineService`. The bot only recommends parts returned by its tools. The cart is client-side (Zustand), so `add_to_cart` returns a structured action the `ChatWidget` applies after the user confirms.

**Tech Stack:** NestJS, Prisma (MySQL), `@google/genai` (Gemini 2.5 Flash), Next.js + Zustand (frontend-client), Jest.

**Scope:** MVP only — text chat (no image, no DB persistence; both are later phases in the spec). Conversation history is stateless: the client sends prior turns with each request.

**Spec:** `docs/superpowers/specs/2026-06-13-ai-chatbot-parts-recommendation-design.md`

---

## File Structure

```
backend/src/chat/
  chat.module.ts                       # module wiring
  chat.controller.ts                   # POST /chat/message (CUSTOMER-guarded)
  chat.service.ts                      # function-calling orchestration loop
  llm/llm.service.ts                   # LlmService abstract + shared types
  llm/gemini.service.ts                # GeminiService implements LlmService
  tools/chat-tools.service.ts          # search_parts / get_part_details / list_categories / add_to_cart
  tools/tool-declarations.ts           # Gemini function declarations + executeTool dispatcher
  knowledge/elevator-faults-kb.ts      # Arabic faults → category knowledge base
  dto/chat-message.dto.ts              # request DTO
backend/src/app.module.ts              # register ChatModule (modify)
backend/.env.example                   # add GEMINI_API_KEY (modify)

frontend-client/lib/api/client.ts      # add sendChatMessage() (modify)
frontend-client/lib/chat/types.ts      # ChatMessage / ChatPart / ChatAction types
frontend-client/components/chat/PartCard.tsx
frontend-client/components/chat/ChatWidget.tsx
```

**Responsibilities (one job each):**
- `ChatToolsService` — pure data access; no LLM knowledge. Fully unit-testable with mocked Prisma + PricingEngine.
- `LlmService` (abstract) — the seam. `generate()` returns either text or tool calls in a provider-neutral shape.
- `GeminiService` — translates to/from `@google/genai`. The only file that imports the SDK.
- `ChatService` — the loop. Provider-neutral; testable with a fake `LlmService`.
- `ChatWidget` — UI + applies confirmed actions to the cart store.

---

## Task 1: Install Gemini SDK and add env var

**Files:**
- Modify: `backend/package.json` (via npm)
- Modify: `backend/.env.example`

- [ ] **Step 1: Install the SDK**

Run (from `backend/`):
```bash
cd backend && npm install @google/genai
```
Expected: `@google/genai` added to `dependencies` in `backend/package.json`.

- [ ] **Step 2: Add the API key to `.env.example`**

Append to `backend/.env.example`:
```
# Gemini (AI chatbot)
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=gemini-2.5-flash
```

- [ ] **Step 3: Commit**

```bash
git add backend/package.json backend/package-lock.json backend/.env.example
git commit -m "chore(chat): add @google/genai dependency and GEMINI env vars"
```

---

## Task 2: Elevator faults knowledge base

**Files:**
- Create: `backend/src/chat/knowledge/elevator-faults-kb.ts`
- Test: `backend/src/chat/knowledge/elevator-faults-kb.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/chat/knowledge/elevator-faults-kb.spec.ts
import { ELEVATOR_FAULTS_KB, CATALOG_CATEGORIES } from './elevator-faults-kb';

describe('elevator faults KB', () => {
  it('includes the real catalog categories', () => {
    expect(CATALOG_CATEGORIES).toEqual(
      expect.arrayContaining(['محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات']),
    );
  });

  it('maps fault phrasings to categories as a non-empty Arabic string', () => {
    expect(typeof ELEVATOR_FAULTS_KB).toBe('string');
    expect(ELEVATOR_FAULTS_KB).toContain('صوت عالي');
    expect(ELEVATOR_FAULTS_KB).toContain('الباب');
    expect(ELEVATOR_FAULTS_KB.length).toBeGreaterThan(200);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/chat/knowledge/elevator-faults-kb.spec.ts`
Expected: FAIL — cannot find module `./elevator-faults-kb`.

- [ ] **Step 3: Implement the KB**

```typescript
// backend/src/chat/knowledge/elevator-faults-kb.ts

/** Real catalog category names (Arabic) the bot may search within. */
export const CATALOG_CATEGORIES = [
  'محركات',
  'أبواب',
  'لوحات تحكم',
  'كابلات',
  'قضبان',
  'معدات سلامة',
  'إكسسوارات',
] as const;

/**
 * Fault → likely category knowledge, injected into the system prompt.
 * Phrased the way an ordinary customer would describe the problem.
 * Source: docs/superpowers/specs/2026-06-13-ai-chatbot-parts-recommendation-design.md §8
 */
export const ELEVATOR_FAULTS_KB = `جدول الأعطال الشائعة وربطها بفئات قطع الغيار:

- "المصعد واقف مابيتحركش لما أضغط دور" → السبب: لوحة تحكم، كونتاكتور/ريلاي، أو قفل باب أمان. الفئات: لوحات تحكم، معدات سلامة.
- "صوت عالي أو صرير أو طقطقة وقت الحركة" → السبب: محامل أو عجلات توجيه تالفة، أو تروس المحرك. الفئات: محركات، قضبان، إكسسوارات.
- "المصعد بيقف فوق أو تحت مستوى الدور" → السبب: إنكودر/حساس موضع، أو VFD باللوحة. الفئات: لوحات تحكم، معدات سلامة.
- "الباب مابيقفلش أو بيتأخر" → السبب: حساس باب، موتور باب، أو قفل/لوحة الباب. الفئات: أبواب، لوحات تحكم.
- "اهتزاز وعدم استقرار وقت الصعود أو الهبوط" → السبب: كابلات غير متوازنة، عجلات/محامل، أو نظام التوجيه. الفئات: كابلات، قضبان، إكسسوارات.
- "السرعة متقطعة أو المصعد بيقف فجأة في النص" → السبب: VFD/لوحة، ملفات المحرك، أو التروس. الفئات: محركات، لوحات تحكم.
- "مابيستجبش للأزرار أو بيروح دور غلط" → السبب: لوحة تحكم، حساسات الطوابق، أو التوصيلات. الفئات: لوحات تحكم، معدات سلامة.
- "الإضاءة بتطفي والمصعد بيفصل" → السبب: نظام UPS أو بطاريات الطوارئ. الفئات: إكسسوارات، معدات سلامة.`;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/chat/knowledge/elevator-faults-kb.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/knowledge/
git commit -m "feat(chat): add elevator faults knowledge base"
```

---

## Task 3: ChatToolsService — searchParts

**Files:**
- Create: `backend/src/chat/tools/chat-tools.service.ts`
- Test: `backend/src/chat/tools/chat-tools.service.spec.ts`

`searchParts` mirrors the existing catalog search (`client-items.service.ts`: `OR` on `name`/`nameAr`/`description`, no `mode: 'insensitive'` on MySQL) and uses `PricingEngineService.getItemPrice(itemId)` for price/stock/winning supplier. Returns up to 5 results.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/chat/tools/chat-tools.service.spec.ts
import { ChatToolsService } from './chat-tools.service';
import { createMockPrisma } from '../../../test/helpers/prisma.mock';

describe('ChatToolsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let pricing: { getItemPrice: jest.Mock };
  let service: ChatToolsService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category']);
    pricing = { getItemPrice: jest.fn() };
    service = new ChatToolsService(prisma as any, pricing as any);
  });

  describe('searchParts', () => {
    it('searches name/nameAr/description and returns priced, in-stock-aware parts', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب', images: ['/img/a.png'], category: { nameAr: 'أبواب' } },
      ]);
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200,
        selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      const result = await service.searchParts({ query: 'حساس باب' });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { name: { contains: 'حساس باب' } },
              { nameAr: { contains: 'حساس باب' } },
              { description: { contains: 'حساس باب' } },
              { descriptionAr: { contains: 'حساس باب' } },
            ],
          }),
          take: 5,
        }),
      );
      expect(result).toEqual([
        {
          itemId: 'i1',
          name: 'Door Sensor',
          nameAr: 'حساس باب',
          price: 1200,
          inStock: true,
          supplierId: 'tp1',
          image: '/img/a.png',
          category: 'أبواب',
        },
      ]);
    });

    it('filters by category name when provided', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      await service.searchParts({ query: 'موتور', category: 'محركات' });
      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ category: { nameAr: { contains: 'محركات' } } }),
        }),
      );
    });

    it('marks parts with zero stock as out of stock', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i2', name: 'X', nameAr: 'إكس', images: [], category: { nameAr: 'كابلات' } },
      ]);
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 0,
        selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });
      const [part] = await service.searchParts({ query: 'X' });
      expect(part.inStock).toBe(false);
      expect(part.image).toBeNull();
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: FAIL — cannot find module `./chat-tools.service`.

- [ ] **Step 3: Implement searchParts**

```typescript
// backend/src/chat/tools/chat-tools.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingEngineService } from '../../pricing-engine/pricing-engine.service';

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  price: number;
  inStock: boolean;
  supplierId: string | null;
  image: string | null;
  category: string | null;
}

export interface SearchPartsArgs {
  query: string;
  category?: string;
  brand?: string;
}

@Injectable()
export class ChatToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
  ) {}

  async searchParts(args: SearchPartsArgs): Promise<ChatPart[]> {
    // NOTE: no `mode: 'insensitive'` — Prisma rejects it on MySQL; the
    // default utf8mb4 collation is already case-insensitive.
    const where: any = {
      OR: [
        { name: { contains: args.query } },
        { nameAr: { contains: args.query } },
        { description: { contains: args.query } },
        { descriptionAr: { contains: args.query } },
      ],
    };
    if (args.category) {
      where.category = { nameAr: { contains: args.category } };
    }
    if (args.brand) {
      where.brand = { contains: args.brand };
    }

    const items = await this.prisma.item.findMany({
      where,
      include: { category: true },
      take: 5,
    });

    return Promise.all(
      items.map(async (item: any) => {
        const pricing = await this.pricing
          .getItemPrice(item.id)
          .catch(() => ({
            finalPrice: 0,
            selectedSupplierId: undefined,
            stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
          }));
        const images = Array.isArray(item.images) ? item.images : [];
        return {
          itemId: item.id,
          name: item.name,
          nameAr: item.nameAr ?? null,
          price: pricing.finalPrice,
          inStock: (pricing.stockAvailability?.totalStock ?? 0) > 0,
          supplierId: pricing.selectedSupplierId ?? null,
          image: images.length > 0 ? images[0] : null,
          category: item.category?.nameAr ?? null,
        };
      }),
    );
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/tools/chat-tools.service.ts backend/src/chat/tools/chat-tools.service.spec.ts
git commit -m "feat(chat): add searchParts tool"
```

---

## Task 4: ChatToolsService — getPartDetails and listCategories

**Files:**
- Modify: `backend/src/chat/tools/chat-tools.service.ts`
- Modify: `backend/src/chat/tools/chat-tools.service.spec.ts`

- [ ] **Step 1: Write the failing tests (append to the existing describe block)**

```typescript
  describe('getPartDetails', () => {
    it('returns the part with priced suppliers, or null when missing', async () => {
      prisma.item.findUnique.mockResolvedValue({
        id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب', description: 'IR sensor',
        descriptionAr: 'حساس أشعة', brand: 'Selcom', images: ['/img/a.png'],
        category: { nameAr: 'أبواب' },
      });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      const details = await service.getPartDetails({ itemId: 'i1' });
      expect(details).toMatchObject({
        itemId: 'i1', name: 'Door Sensor', nameAr: 'حساس باب',
        brand: 'Selcom', price: 1200, inStock: true, leadTimeDays: 3, category: 'أبواب',
      });

      prisma.item.findUnique.mockResolvedValue(null);
      expect(await service.getPartDetails({ itemId: 'missing' })).toBeNull();
    });
  });

  describe('listCategories', () => {
    it('returns category Arabic names', async () => {
      prisma.category.findMany.mockResolvedValue([{ nameAr: 'محركات' }, { nameAr: 'أبواب' }]);
      expect(await service.listCategories()).toEqual(['محركات', 'أبواب']);
    });
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: FAIL — `service.getPartDetails is not a function`.

- [ ] **Step 3: Implement both methods (append to ChatToolsService)**

```typescript
  async getPartDetails(args: { itemId: string }): Promise<
    (ChatPart & { description: string | null; descriptionAr: string | null; brand: string | null; leadTimeDays: number }) | null
  > {
    const item: any = await this.prisma.item.findUnique({
      where: { id: args.itemId },
      include: { category: true },
    });
    if (!item) return null;

    const pricing = await this.pricing
      .getItemPrice(item.id)
      .catch(() => ({
        finalPrice: 0,
        selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      }));
    const images = Array.isArray(item.images) ? item.images : [];
    return {
      itemId: item.id,
      name: item.name,
      nameAr: item.nameAr ?? null,
      description: item.description ?? null,
      descriptionAr: item.descriptionAr ?? null,
      brand: item.brand ?? null,
      price: pricing.finalPrice,
      inStock: (pricing.stockAvailability?.totalStock ?? 0) > 0,
      leadTimeDays: pricing.stockAvailability?.lowestLeadTime ?? 999,
      supplierId: pricing.selectedSupplierId ?? null,
      image: images.length > 0 ? images[0] : null,
      category: item.category?.nameAr ?? null,
    };
  }

  async listCategories(): Promise<string[]> {
    const categories = await this.prisma.category.findMany({ select: { nameAr: true } });
    return categories.map((c: any) => c.nameAr).filter(Boolean);
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/tools/chat-tools.service.ts backend/src/chat/tools/chat-tools.service.spec.ts
git commit -m "feat(chat): add getPartDetails and listCategories tools"
```

---

## Task 5: ChatToolsService — addToCart (validate + return action)

**Files:**
- Modify: `backend/src/chat/tools/chat-tools.service.ts`
- Modify: `backend/src/chat/tools/chat-tools.service.spec.ts`

The cart is client-side, so this only validates and returns an action payload the frontend will apply.

- [ ] **Step 1: Write the failing tests (append)**

```typescript
  describe('addToCart', () => {
    it('returns an add_to_cart action for an in-stock item', async () => {
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      expect(await service.addToCart({ itemId: 'i1', quantity: 2 })).toEqual({
        ok: true,
        action: { type: 'add_to_cart', itemId: 'i1', supplierId: 'tp1', price: 1200, quantity: 2 },
        message: 'حساس باب متوفر — جاهز للإضافة للسلة.',
      });
    });

    it('refuses when the item is missing', async () => {
      prisma.item.findUnique.mockResolvedValue(null);
      const res = await service.addToCart({ itemId: 'missing', quantity: 1 });
      expect(res.ok).toBe(false);
      expect(res.action).toBeUndefined();
    });

    it('refuses when out of stock', async () => {
      prisma.item.findUnique.mockResolvedValue({ id: 'i2', name: 'X', nameAr: 'إكس' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 0, selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });
      const res = await service.addToCart({ itemId: 'i2', quantity: 1 });
      expect(res.ok).toBe(false);
    });

    it('defaults quantity to 1 when not provided', async () => {
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'D', nameAr: 'د' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 500, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 1, lowestLeadTime: 2 },
      });
      const res = await service.addToCart({ itemId: 'i1' });
      expect(res.action?.quantity).toBe(1);
    });
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: FAIL — `service.addToCart is not a function`.

- [ ] **Step 3: Implement addToCart (append to ChatToolsService; add the interface near ChatPart)**

```typescript
export interface AddToCartResult {
  ok: boolean;
  message: string;
  action?: { type: 'add_to_cart'; itemId: string; supplierId: string | null; price: number; quantity: number };
}
```

```typescript
  async addToCart(args: { itemId: string; quantity?: number }): Promise<AddToCartResult> {
    const quantity = args.quantity && args.quantity > 0 ? args.quantity : 1;
    const item: any = await this.prisma.item.findUnique({ where: { id: args.itemId } });
    if (!item) {
      return { ok: false, message: 'القطعة دي مش موجودة في الكتالوج.' };
    }
    const pricing = await this.pricing
      .getItemPrice(item.id)
      .catch(() => ({ finalPrice: 0, selectedSupplierId: undefined, stockAvailability: { totalStock: 0, lowestLeadTime: 999 } }));
    if ((pricing.stockAvailability?.totalStock ?? 0) <= 0) {
      return { ok: false, message: `${item.nameAr ?? item.name} مش متوفر في المخزون حالياً.` };
    }
    return {
      ok: true,
      message: `${item.nameAr ?? item.name} متوفر — جاهز للإضافة للسلة.`,
      action: {
        type: 'add_to_cart',
        itemId: item.id,
        supplierId: pricing.selectedSupplierId ?? null,
        price: pricing.finalPrice,
        quantity,
      },
    };
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx jest src/chat/tools/chat-tools.service.spec.ts`
Expected: PASS (9 tests total in the file).

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/tools/chat-tools.service.ts backend/src/chat/tools/chat-tools.service.spec.ts
git commit -m "feat(chat): add addToCart validation tool"
```

---

## Task 6: Tool declarations + executeTool dispatcher

**Files:**
- Create: `backend/src/chat/tools/tool-declarations.ts`
- Test: `backend/src/chat/tools/tool-declarations.spec.ts`

`TOOL_DECLARATIONS` is the provider-neutral function schema (Gemini-compatible JSON). `executeTool` routes a `{ name, args }` call to `ChatToolsService` and returns a plain object the loop will hand back to the model.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/chat/tools/tool-declarations.spec.ts
import { TOOL_DECLARATIONS, executeTool } from './tool-declarations';

describe('tool declarations', () => {
  it('declares the four MVP tools', () => {
    expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(
      ['add_to_cart', 'get_part_details', 'list_categories', 'search_parts'],
    );
    for (const decl of TOOL_DECLARATIONS) {
      expect(typeof decl.description).toBe('string');
      expect(decl.parameters.type).toBe('object');
    }
  });

  describe('executeTool', () => {
    const tools = {
      searchParts: jest.fn().mockResolvedValue([{ itemId: 'i1' }]),
      getPartDetails: jest.fn().mockResolvedValue({ itemId: 'i1' }),
      listCategories: jest.fn().mockResolvedValue(['محركات']),
      addToCart: jest.fn().mockResolvedValue({ ok: true }),
    } as any;

    it('routes each tool name to the matching service method', async () => {
      await executeTool(tools, 'search_parts', { query: 'موتور' });
      expect(tools.searchParts).toHaveBeenCalledWith({ query: 'موتور' });

      await executeTool(tools, 'add_to_cart', { itemId: 'i1', quantity: 2 });
      expect(tools.addToCart).toHaveBeenCalledWith({ itemId: 'i1', quantity: 2 });
    });

    it('returns an error object for an unknown tool', async () => {
      const res = await executeTool(tools, 'nope', {});
      expect(res).toEqual({ error: 'unknown tool: nope' });
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/chat/tools/tool-declarations.spec.ts`
Expected: FAIL — cannot find module `./tool-declarations`.

- [ ] **Step 3: Implement declarations + dispatcher**

```typescript
// backend/src/chat/tools/tool-declarations.ts
import { ChatToolsService } from './chat-tools.service';

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: { type: 'object'; properties: Record<string, any>; required?: string[] };
}

export const TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'search_parts',
    description:
      'ابحث عن قطع غيار المصاعد في الكتالوج بالعطل أو اسم القطعة. استخدمها لما العميل يوصف عطل أو يطلب قطعة. ترجّع حتى 5 قطع بالسعر والتوفّر.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'وصف العطل أو اسم القطعة (عربي أو إنجليزي)' },
        category: { type: 'string', description: 'فئة اختيارية للحصر (مثلاً: محركات، أبواب، لوحات تحكم)' },
        brand: { type: 'string', description: 'ماركة اختيارية (مثلاً: Kone، Otis)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_part_details',
    description: 'هات تفاصيل قطعة محددة بالـ itemId (الوصف، الماركة، السعر، التوفّر، مدة التوريد).',
    parameters: {
      type: 'object',
      properties: { itemId: { type: 'string', description: 'معرّف القطعة' } },
      required: ['itemId'],
    },
  },
  {
    name: 'list_categories',
    description: 'هات قائمة فئات قطع الغيار المتاحة في الكتالوج. استخدمها لو مش متأكد من الفئة الصح قبل البحث.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'add_to_cart',
    description:
      'جهّز إضافة قطعة للسلة بعد ما العميل يوافق. بتتحقق من التوفّر وترجّع إجراء للواجهة. ماتستخدمهاش إلا لما العميل يطلب الإضافة صراحة.',
    parameters: {
      type: 'object',
      properties: {
        itemId: { type: 'string', description: 'معرّف القطعة' },
        quantity: { type: 'number', description: 'الكمية (افتراضي 1)' },
      },
      required: ['itemId'],
    },
  },
];

export async function executeTool(
  tools: ChatToolsService,
  name: string,
  args: any,
): Promise<unknown> {
  switch (name) {
    case 'search_parts':
      return tools.searchParts(args);
    case 'get_part_details':
      return tools.getPartDetails(args);
    case 'list_categories':
      return tools.listCategories();
    case 'add_to_cart':
      return tools.addToCart(args);
    default:
      return { error: `unknown tool: ${name}` };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/chat/tools/tool-declarations.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/tools/tool-declarations.ts backend/src/chat/tools/tool-declarations.spec.ts
git commit -m "feat(chat): add tool declarations and executeTool dispatcher"
```

---

## Task 7: LlmService abstraction + GeminiService

**Files:**
- Create: `backend/src/chat/llm/llm.service.ts`
- Create: `backend/src/chat/llm/gemini.service.ts`
- Test: `backend/src/chat/llm/gemini.service.spec.ts`

`LlmService` is the provider-neutral seam. `LlmTurn` is one model step: either a final `text` or a list of `toolCalls`. `GeminiService` is the only file importing `@google/genai`.

- [ ] **Step 1: Create the abstraction (no test — pure types/abstract)**

```typescript
// backend/src/chat/llm/llm.service.ts
export interface LlmMessage {
  role: 'user' | 'model';
  text?: string;
  /** tool results to feed back: name + JSON-serializable response */
  toolResults?: { name: string; response: unknown }[];
}

export interface LlmToolCall {
  name: string;
  args: Record<string, any>;
}

/** One model turn: either it produced text, or it requested tool calls. */
export interface LlmTurn {
  text?: string;
  toolCalls?: LlmToolCall[];
}

export interface LlmGenerateParams {
  system: string;
  history: LlmMessage[];
  tools: { name: string; description: string; parameters: any }[];
}

export abstract class LlmService {
  abstract generate(params: LlmGenerateParams): Promise<LlmTurn>;
}
```

- [ ] **Step 2: Write the failing test for GeminiService mapping**

```typescript
// backend/src/chat/llm/gemini.service.spec.ts
import { GeminiService } from './gemini.service';

// Mock the SDK: GeminiService must call models.generateContent and read the result.
const generateContent = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({ models: { generateContent } })),
}));

describe('GeminiService', () => {
  const config = { get: jest.fn((k: string) => (k === 'GEMINI_API_KEY' ? 'test-key' : 'gemini-2.5-flash')) };
  let service: GeminiService;

  beforeEach(() => {
    generateContent.mockReset();
    service = new GeminiService(config as any);
  });

  it('returns text when the model produces text', async () => {
    generateContent.mockResolvedValue({ text: 'أهلاً', functionCalls: undefined });
    const turn = await service.generate({ system: 's', history: [{ role: 'user', text: 'هاي' }], tools: [] });
    expect(turn).toEqual({ text: 'أهلاً' });
  });

  it('returns toolCalls when the model requests a function', async () => {
    generateContent.mockResolvedValue({
      text: undefined,
      functionCalls: [{ name: 'search_parts', args: { query: 'موتور' } }],
    });
    const turn = await service.generate({ system: 's', history: [{ role: 'user', text: 'عايز موتور' }], tools: [] });
    expect(turn.toolCalls).toEqual([{ name: 'search_parts', args: { query: 'موتور' } }]);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && npx jest src/chat/llm/gemini.service.spec.ts`
Expected: FAIL — cannot find module `./gemini.service`.

- [ ] **Step 4: Implement GeminiService**

> Verify the exact `@google/genai` call shape with Context7 (`/googleapis/js-genai`) or the SDK README before finalizing — field names (`functionCalls`, `config.tools`, `functionDeclarations`) are from the current SDK but confirm against the installed version. The test mock above pins the contract this code must satisfy.

```typescript
// backend/src/chat/llm/gemini.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { LlmService, LlmGenerateParams, LlmTurn, LlmMessage } from './llm.service';

@Injectable()
export class GeminiService extends LlmService {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(private readonly config: ConfigService) {
    super();
    this.ai = new GoogleGenAI({ apiKey: this.config.get<string>('GEMINI_API_KEY') });
    this.model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
  }

  async generate(params: LlmGenerateParams): Promise<LlmTurn> {
    const contents = params.history.map((m) => this.toContent(m));
    const result: any = await this.ai.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: params.system,
        tools: params.tools.length
          ? [{ functionDeclarations: params.tools }]
          : undefined,
      },
    });

    const functionCalls = result.functionCalls;
    if (Array.isArray(functionCalls) && functionCalls.length > 0) {
      return {
        toolCalls: functionCalls.map((c: any) => ({ name: c.name, args: c.args ?? {} })),
      };
    }
    return { text: result.text ?? '' };
  }

  private toContent(m: LlmMessage): any {
    if (m.toolResults?.length) {
      return {
        role: 'user',
        parts: m.toolResults.map((r) => ({
          functionResponse: { name: r.name, response: { result: r.response } },
        })),
      };
    }
    return { role: m.role, parts: [{ text: m.text ?? '' }] };
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx jest src/chat/llm/gemini.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add backend/src/chat/llm/
git commit -m "feat(chat): add LlmService abstraction and Gemini implementation"
```

---

## Task 8: ChatService orchestration loop

**Files:**
- Create: `backend/src/chat/chat.service.ts`
- Test: `backend/src/chat/chat.service.spec.ts`

The loop: build system prompt (persona + KB), call `llm.generate`, and while the turn has `toolCalls`, execute them, append results, and re-generate — until text or a max-iteration cap. Collected parts (from `search_parts`) and actions (from `add_to_cart`) are returned alongside the final text.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/chat/chat.service.spec.ts
import { ChatService } from './chat.service';

describe('ChatService', () => {
  const tools = {
    searchParts: jest.fn(),
    getPartDetails: jest.fn(),
    listCategories: jest.fn(),
    addToCart: jest.fn(),
  } as any;
  const llm = { generate: jest.fn() } as any;
  let service: ChatService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ChatService(llm, tools);
  });

  it('returns the final text directly when no tools are called', async () => {
    llm.generate.mockResolvedValue({ text: 'أهلاً بيك' });
    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'سلام' }] });
    expect(res.reply).toBe('أهلاً بيك');
    expect(res.parts).toEqual([]);
    expect(res.actions).toEqual([]);
  });

  it('executes a search_parts tool call, collects parts, then returns text', async () => {
    const foundParts = [{ itemId: 'i1', name: 'Motor', nameAr: 'موتور', price: 9000, inStock: true, supplierId: 'tp1', image: null, category: 'محركات' }];
    tools.searchParts.mockResolvedValue(foundParts);
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'search_parts', args: { query: 'موتور' } }] })
      .mockResolvedValueOnce({ text: 'لقيتلك موتور مناسب.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'عايز موتور' }] });

    expect(tools.searchParts).toHaveBeenCalledWith({ query: 'موتور' });
    expect(res.reply).toBe('لقيتلك موتور مناسب.');
    expect(res.parts).toEqual(foundParts);
  });

  it('collects an add_to_cart action when the tool returns one', async () => {
    tools.addToCart.mockResolvedValue({
      ok: true, message: 'تمام',
      action: { type: 'add_to_cart', itemId: 'i1', supplierId: 'tp1', price: 9000, quantity: 1 },
    });
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'add_to_cart', args: { itemId: 'i1' } }] })
      .mockResolvedValueOnce({ text: 'ضفتها للسلة.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'ضيفها' }] });
    expect(res.actions).toEqual([{ type: 'add_to_cart', itemId: 'i1', supplierId: 'tp1', price: 9000, quantity: 1 }]);
  });

  it('stops after the max tool-iteration cap to avoid infinite loops', async () => {
    tools.searchParts.mockResolvedValue([]);
    llm.generate.mockResolvedValue({ toolCalls: [{ name: 'search_parts', args: { query: 'x' } }] }); // never returns text
    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'x' }] });
    expect(llm.generate.mock.calls.length).toBeLessThanOrEqual(6); // 1 + MAX_ITERATIONS(5)
    expect(typeof res.reply).toBe('string');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/chat/chat.service.spec.ts`
Expected: FAIL — cannot find module `./chat.service`.

- [ ] **Step 3: Implement ChatService**

```typescript
// backend/src/chat/chat.service.ts
import { Injectable } from '@nestjs/common';
import { LlmService, LlmMessage } from './llm/llm.service';
import { ChatToolsService, ChatPart } from './tools/chat-tools.service';
import { TOOL_DECLARATIONS, executeTool } from './tools/tool-declarations';
import { ELEVATOR_FAULTS_KB } from './knowledge/elevator-faults-kb';

const MAX_ITERATIONS = 5;

const SYSTEM_PROMPT = `أنت مساعد ذكي لمتجر قطع غيار مصاعد (Montra). مهمتك:
- تفهم العطل اللي العميل بيوصفه وترشّح قطع غيار مناسبة من الكتالوج بتاعنا.
- ترد بالعربي المصري بشكل ودود ومختصر.
- ماترشّحش أي قطعة إلا اللي ترجع فعلاً من أداة search_parts أو get_part_details. ممنوع تخترع قطع أو أسعار.
- لما العميل يطلب يضيف قطعة للسلة، استخدم أداة add_to_cart.
- لو مش لاقي قطعة مناسبة، قول كده بوضوح واقترح إنه يكلّم الدعم.
- خليك في مجال قطع غيار المصاعد فقط.

${ELEVATOR_FAULTS_KB}`;

export interface ChatRequestMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ChatResult {
  reply: string;
  parts: ChatPart[];
  actions: { type: 'add_to_cart'; itemId: string; supplierId: string | null; price: number; quantity: number }[];
}

@Injectable()
export class ChatService {
  constructor(
    private readonly llm: LlmService,
    private readonly tools: ChatToolsService,
  ) {}

  async sendMessage(params: { userId: string; messages: ChatRequestMessage[] }): Promise<ChatResult> {
    const history: LlmMessage[] = params.messages.map((m) => ({ role: m.role, text: m.text }));
    const parts: ChatPart[] = [];
    const actions: ChatResult['actions'] = [];

    let turn = await this.llm.generate({ system: SYSTEM_PROMPT, history, tools: TOOL_DECLARATIONS });

    for (let i = 0; i < MAX_ITERATIONS && turn.toolCalls?.length; i++) {
      const toolResults: { name: string; response: unknown }[] = [];
      for (const call of turn.toolCalls) {
        const response = await executeTool(this.tools, call.name, call.args);
        toolResults.push({ name: call.name, response });

        if (call.name === 'search_parts' && Array.isArray(response)) {
          parts.push(...(response as ChatPart[]));
        }
        if (call.name === 'add_to_cart') {
          const r = response as { ok: boolean; action?: ChatResult['actions'][number] };
          if (r.ok && r.action) actions.push(r.action);
        }
      }
      history.push({ role: 'user', toolResults });
      turn = await this.llm.generate({ system: SYSTEM_PROMPT, history, tools: TOOL_DECLARATIONS });
    }

    return {
      reply: turn.text && turn.text.length > 0 ? turn.text : 'معلش، مقدرتش أكمّل دلوقتي. ممكن تجرب تاني أو تكلّم الدعم؟',
      parts: dedupeParts(parts),
      actions,
    };
  }
}

function dedupeParts(parts: ChatPart[]): ChatPart[] {
  const seen = new Set<string>();
  return parts.filter((p) => (seen.has(p.itemId) ? false : (seen.add(p.itemId), true)));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/chat/chat.service.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/chat/chat.service.ts backend/src/chat/chat.service.spec.ts
git commit -m "feat(chat): add chat orchestration loop with tool dispatch"
```

---

## Task 9: DTO + ChatController

**Files:**
- Create: `backend/src/chat/dto/chat-message.dto.ts`
- Create: `backend/src/chat/chat.controller.ts`

- [ ] **Step 1: Create the request DTO**

```typescript
// backend/src/chat/dto/chat-message.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsIn, IsString, ValidateNested, ArrayMinSize, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ChatTurnDto {
  @ApiProperty({ enum: ['user', 'model'], example: 'user' })
  @IsIn(['user', 'model'])
  role: 'user' | 'model';

  @ApiProperty({ example: 'المصعد بيعمل صوت عالي وقت الوقوف' })
  @IsString()
  @MaxLength(2000)
  text: string;
}

export class ChatMessageDto {
  @ApiProperty({ type: [ChatTurnDto], description: 'تاريخ المحادثة بما فيه آخر رسالة من العميل' })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  messages: ChatTurnDto[];
}
```

- [ ] **Step 2: Create the controller**

```typescript
// backend/src/chat/chat.controller.ts
import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatMessageDto } from './dto/chat-message.dto';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('message')
  @Roles('CUSTOMER')
  @ApiOperation({ summary: 'Send a chat message; get a reply with recommended parts and proposed actions' })
  sendMessage(@CurrentUser('id') userId: string, @Body() dto: ChatMessageDto) {
    return this.chatService.sendMessage({ userId, messages: dto.messages });
  }
}
```

- [ ] **Step 3: Type-check**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `src/chat/`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/chat/dto/ backend/src/chat/chat.controller.ts
git commit -m "feat(chat): add chat controller and request DTO"
```

---

## Task 10: ChatModule + register in app

**Files:**
- Create: `backend/src/chat/chat.module.ts`
- Modify: `backend/src/app.module.ts`

- [ ] **Step 1: Create the module**

`LlmService` is provided by `GeminiService` via a class provider so `ChatService` depends on the abstraction.

```typescript
// backend/src/chat/chat.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatToolsService } from './tools/chat-tools.service';
import { LlmService } from './llm/llm.service';
import { GeminiService } from './llm/gemini.service';

@Module({
  imports: [ConfigModule, PrismaModule, PricingEngineModule],
  controllers: [ChatController],
  providers: [ChatService, ChatToolsService, { provide: LlmService, useClass: GeminiService }],
})
export class ChatModule {}
```

- [ ] **Step 2: Register in app.module.ts**

Add the import near the other module imports (after line 40, `CabinModule`):
```typescript
import { ChatModule } from "./chat/chat.module";
```
Add `ChatModule` to the `imports` array of the `@Module({...})` decorator (alongside the other feature modules).

- [ ] **Step 3: Verify the app boots and the chat suite passes**

Run: `cd backend && npx jest src/chat && npx tsc --noEmit`
Expected: all chat specs PASS; no type errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/chat/chat.module.ts backend/src/app.module.ts
git commit -m "feat(chat): wire ChatModule into the app"
```

---

## Task 11: Frontend — chat types + API client method

**Files:**
- Create: `frontend-client/lib/chat/types.ts`
- Modify: `frontend-client/lib/api/client.ts`

- [ ] **Step 1: Create shared chat types**

```typescript
// frontend-client/lib/chat/types.ts
export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  price: number;
  inStock: boolean;
  supplierId: string | null;
  image: string | null;
  category: string | null;
}

export interface ChatAction {
  type: 'add_to_cart';
  itemId: string;
  supplierId: string | null;
  price: number;
  quantity: number;
}

export interface ChatResponse {
  reply: string;
  parts: ChatPart[];
  actions: ChatAction[];
}
```

- [ ] **Step 2: Add the API method (inside the `ApiClient` class in client.ts)**

Add the import at the top of `client.ts`:
```typescript
import type { ChatTurn, ChatResponse } from "@/lib/chat/types";
```
Add this method alongside the other methods (e.g. after `getItem`):
```typescript
  async sendChatMessage(messages: ChatTurn[]): Promise<ChatResponse> {
    const res = await this.client.post("/chat/message", { messages });
    return res.data;
  }
```

- [ ] **Step 3: Type-check**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 4: Commit**

```bash
git add frontend-client/lib/chat/types.ts frontend-client/lib/api/client.ts
git commit -m "feat(chat): add client chat types and API method"
```

---

## Task 12: Frontend — PartCard component

**Files:**
- Create: `frontend-client/components/chat/PartCard.tsx`

Renders a recommended part with an "أضف للسلة" button. On click, it resolves the full `Item` via `apiClient.getItem` and applies the cart store's `addItem(item, qty, supplierId, price)` — explicit user confirmation, no auto-add.

- [ ] **Step 1: Create the component**

```tsx
// frontend-client/components/chat/PartCard.tsx
"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import type { ChatPart } from "@/lib/chat/types";
import type { Item } from "@/lib/types";

export function PartCard({ part }: { part: ChatPart }) {
  const addItem = useCartStore((s) => s.addItem);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const handleAdd = async () => {
    setAdding(true);
    try {
      const item = (await apiClient.getItem(part.itemId)) as Item;
      addItem(item, 1, part.supplierId ?? undefined, part.price);
      setAdded(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3" dir="rtl">
      {part.image ? (
        <img src={part.image} alt={part.nameAr ?? part.name} className="h-14 w-14 rounded object-cover" />
      ) : (
        <div className="h-14 w-14 rounded bg-muted" />
      )}
      <div className="flex-1">
        <p className="text-sm font-medium">{part.nameAr ?? part.name}</p>
        <p className="text-xs text-muted-foreground">{part.category}</p>
        <p className="text-sm font-semibold">{part.price.toLocaleString("ar-EG")} ج.م</p>
      </div>
      <button
        type="button"
        disabled={!part.inStock || adding || added}
        onClick={handleAdd}
        className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
      >
        {!part.inStock ? "غير متوفر" : added ? "تمت الإضافة ✓" : adding ? "..." : "أضف للسلة"}
      </button>
    </div>
  );
}
```

> If the cart store's `addItem` signature differs from `(item, quantity, supplierId, price)`, match the actual signature in `frontend-client/lib/store/cart.store.ts`. The class/utility names for styling (`bg-card`, `text-muted-foreground`, etc.) follow the Montra design tokens — confirm the exact token classes used elsewhere in `frontend-client/components`.

- [ ] **Step 2: Type-check**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend-client/components/chat/PartCard.tsx
git commit -m "feat(chat): add PartCard component"
```

---

## Task 13: Frontend — ChatWidget

**Files:**
- Create: `frontend-client/components/chat/ChatWidget.tsx`
- Modify: the client app layout to mount the widget (e.g. `frontend-client/app/layout.tsx` — confirm the actual root client layout)

Floating chat bubble. Holds conversation state locally, sends the full history to `apiClient.sendChatMessage`, renders replies and `PartCard`s. RTL.

- [ ] **Step 1: Create the widget**

```tsx
// frontend-client/components/chat/ChatWidget.tsx
"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { PartCard } from "./PartCard";
import type { ChatTurn, ChatPart } from "@/lib/chat/types";

interface DisplayMessage extends ChatTurn {
  parts?: ChatPart[];
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const history: ChatTurn[] = [...messages.map((m) => ({ role: m.role, text: m.text })), { role: "user", text }];
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await apiClient.sendChatMessage(history);
      setMessages((prev) => [...prev, { role: "model", text: res.reply, parts: res.parts }]);
    } catch {
      setMessages((prev) => [...prev, { role: "model", text: "حصل خطأ، حاول تاني." }]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 left-6 z-50 rounded-full bg-primary p-4 text-primary-foreground shadow-lg"
        aria-label="افتح المساعد"
      >
        💬
      </button>
    );
  }

  return (
    <div dir="rtl" className="fixed bottom-6 left-6 z-50 flex h-[32rem] w-80 flex-col rounded-xl border border-border bg-background shadow-2xl">
      <div className="flex items-center justify-between border-b border-border p-3">
        <span className="font-semibold">مساعد قطع الغيار</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق">✕</button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground">اوصف العطل أو القطعة اللي محتاجها وأنا هساعدك.</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-left" : "text-right"}>
            <div className={`inline-block max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.text}
            </div>
            {m.parts && m.parts.length > 0 && (
              <div className="mt-2 space-y-2">
                {m.parts.map((p) => <PartCard key={p.itemId} part={p} />)}
              </div>
            )}
          </div>
        ))}
        {loading && <p className="text-xs text-muted-foreground">بيكتب...</p>}
      </div>

      <div className="flex gap-2 border-t border-border p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="اكتب رسالتك..."
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="button" onClick={send} disabled={loading} className="rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50">
          إرسال
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Mount the widget in the client layout**

Find the root client layout (`frontend-client/app/layout.tsx` or the marketplace layout) and render `<ChatWidget />` once, near the end of the body. Import:
```tsx
import { ChatWidget } from "@/components/chat/ChatWidget";
```
Confirm the correct layout file (the one wrapping authenticated marketplace pages) before editing.

- [ ] **Step 3: Type-check and build**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 4: Manual smoke test**

With `GEMINI_API_KEY` set in `backend/.env`, run backend + frontend-client, log in as a customer, open the bubble, send "المصعد بيعمل صوت عالي وقت الوقوف", and confirm: a reply appears, part cards render, "أضف للسلة" adds to the cart.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/components/chat/ChatWidget.tsx frontend-client/app/layout.tsx
git commit -m "feat(chat): add floating ChatWidget and mount it in the client app"
```

---

## Final verification

- [ ] **Backend:** `cd backend && npx jest src/chat` → all chat specs pass.
- [ ] **Backend types:** `cd backend && npx tsc --noEmit` → clean.
- [ ] **Frontend types:** `cd frontend-client && npx tsc --noEmit` → clean.
- [ ] **End-to-end (manual):** fault description → recommendation → add-to-cart works in the running app.

## Spec coverage check

- Fault → part recommendation (§1.1): Tasks 2, 3, 6, 8. ✓
- In-chat add-to-cart action, client-side cart (§1, §6): Tasks 5, 12, 13. ✓
- Gemini 2.5 Flash behind an `LlmService` seam (§1, §4): Task 7. ✓
- Tools search_parts / get_part_details / list_categories / add_to_cart (§5): Tasks 3–6. ✓
- No-hallucination constraint (§3): system prompt (Task 8) + tools-only recommendation (Task 8 loop). ✓
- Faults KB (§8): Task 2. ✓
- Confirm-before-action (§11): Task 12 (explicit button). ✓
- Montra client widget (§10): Tasks 12–13. ✓
- **Deferred (not in MVP, per spec phases):** image matching (§7, Phase 2), conversation persistence (§9, Phase 3), WhatsApp (Phase 4), embeddings (Phase 5).
