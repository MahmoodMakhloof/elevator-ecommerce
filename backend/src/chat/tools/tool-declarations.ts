import { ChatToolsService } from './chat-tools.service';
import { COMPANY_INFO_TOPICS } from '../knowledge/company-facts';

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: { type: 'object'; properties: Record<string, any>; required?: string[] };
}

export const TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'search_parts',
    description:
      'ابحث عن قطع غيار المصاعد في الكتالوج بالعطل أو اسم القطعة. استخدمها لما العميل يوصف عطل أو يطلب قطعة. ترجّع حتى 5 قطع، بالسعر أو إنها بعرض سعر من التجار. للقطع بس: مش للكابينة ولا الفني ولا عقد الصيانة.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'وصف العطل أو اسم القطعة (عربي أو إنجليزي)' },
        category: { type: 'string', description: 'فئة اختيارية للحصر (مثلاً: أبواب أوتوماتيك، كونتاكتورات، كروت تحكم)' },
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
      'ضيف قطعة لسلة العميل بعد ما يوافق أو يطلب. القطعة اللي سعرها بعرض سعر من التجار بتدخل قايمة «اطلب عروض أسعار» في السلة، والعميل يبعتها للتجار من هناك. ماتستخدمهاش إلا لما العميل يطلب أو يوافق صراحة.',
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
  {
    name: 'get_company_info',
    description:
      'هات معلومات Montra الحية عن موضوع معيّن: الدفع، الشحن، الإرجاع والضمان، عروض أسعار التجار، الفنيين والشركات (تركيب وصيانة وسعر مصعد كامل)، بيع وشراء المستعمل، الانضمام كتاجر أو فني أو شركة، الكبائن، استوديو الكبائن، المشروعات، خريطة صفحات المنصة، التواصل. استخدمها لأي سؤال عن سياسة أو رسوم أو طريقة أو صفحة، واعرض الرابط اللي بيرجع. ماتخترعش أرقام.',
    parameters: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          enum: [...COMPANY_INFO_TOPICS],
          description: 'payment | shipping | returns_warranty | quotes (عروض التجار) | services (فني أو شركة، سعر مصعد) | used_market (المستعمل) | cabins | studio | projects | platform | join (الانضمام) | contact',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'get_part_knowledge',
    description:
      'هات شرح نوع قطعة من موسوعة القطع: بتعمل إيه، أهم المواصفات، الأسئلة اللي تسألها قبل الترشيح، الأعطال الشائعة، وأدلة الصيانة المرتبطة. ابعت الـ key من فهرس الموسوعة (أو اسم القطعة). اعرض أسئلة askBeforeRecommending زي ما هي بالنص. أمان: أي صورة أو قياس من جوّه لوحة التحكم أو غرفة الماكينة أو سقف الكابينة أو البيت (الحفرة) أو أبواب الأدوار لازم تيجي من فني الصيانة بتاع العمارة — ماتطلبش من العميل يفتح أو يدخل أي مكان من دول أبدًا.',
    parameters: {
      type: 'object',
      properties: { type: { type: 'string', description: 'key من فهرس الموسوعة، مثل: door-operator' } },
      required: ['type'],
    },
  },
  {
    name: 'find_fault_code',
    description:
      'معنى كود عطل ظاهر على كارت الكنترول أو الانفرتر، من مكتبة الأكواد المراجَعة. نادِها أول ما العميل يكتب كود أو يوصف الشكل المنوّر على الشاشة أو يبعت صورتها. قول المعنى زي ما رجع بالنص مع اسم الكارت ورابط page. لو codes فاضية قول إن الكود مش في المكتبة لسه واسأل عن اسم الكارت: ماتقولش معنى كود من عندك أبدًا، لأن نفس الرقم معناه يختلف من كارت لكارت.',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'الكود زي ما هو مكتوب، مثل: 16 أو E35' },
        segments: { type: 'string', description: 'لو الظاهر شكل مش رقم: حروف الشرط المنوّرة (A فوق، B يمين فوق، C يمين تحت، D تحت، E شمال تحت، F شمال فوق، G النص)، مثل: ABF' },
        board: { type: 'string', description: 'اسم الكارت أو الانفرتر زي ما العميل قاله' },
      },
    },
  },
  {
    name: 'estimate_lift_size',
    description:
      'لما العميل مش عارف المقاس (قدرة الماكينة بالحصان، الحمولة، السرعة): اسأله عدد الأدوار وعدد الركاب، وهي ترجّع تقدير تقريبي (حمولة، سرعة، قدرة بالحصان) تختار بيه من الكتالوج. التقدير يأكده الفني.',
    parameters: {
      type: 'object',
      properties: {
        floors: { type: 'number', description: 'عدد الأدوار' },
        passengers: { type: 'number', description: 'عدد الركاب (الأفراد)' },
        loadKg: { type: 'number', description: 'الحمولة بالكيلو لو العميل عارفها' },
        drive: { type: 'string', enum: ['geared', 'gearless'], description: 'نوع الماكينة لو معروف' },
      },
    },
  },
  {
    name: 'note_learning',
    description:
      'سجّل معلومة مفيدة اتعلمتها من المحادثة عشان فريق مونترا يراجعها (مثلاً: اسم شائع لقطعة، سؤال بيتكرر، قطعة العملاء بيطلبوها ومش عندنا). ماتسجلش بيانات شخصية ولا أسعار ولا وعود.',
    parameters: {
      type: 'object',
      properties: { fact: { type: 'string', description: 'المعلومة في جملة واحدة واضحة' } },
      required: ['fact'],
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
    case 'get_company_info':
      return tools.getCompanyInfo(args);
    case 'get_part_knowledge':
      return tools.getPartKnowledge(args);
    case 'find_fault_code':
      return tools.findFaultCode(args);
    case 'estimate_lift_size':
      return tools.estimateLiftSize(args);
    case 'note_learning':
      return tools.noteLearning(args);
    default:
      return { error: `unknown tool: ${name}` };
  }
}
