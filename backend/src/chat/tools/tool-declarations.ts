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
  {
    name: 'get_maintenance_guide',
    description:
      'هات خطوات تشخيص وإصلاح عطل في مكوّن مصعد معيّن (مثل الأوفرلود، الكونتاكتور). استخدمها لما الفني يسأل عن إصلاح عطل، عشان تجيب الأعراض والسبب وخطوات الإصلاح وتحذيرات الأمان. الـ slug بيكون اسم المكوّن بالعربي.',
    parameters: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'اسم المكوّن/العطل بالعربي، مثل: الأوفرلود' } },
      required: ['slug'],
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
    case 'get_maintenance_guide':
      return tools.getMaintenanceGuide(args);
    default:
      return { error: `unknown tool: ${name}` };
  }
}
