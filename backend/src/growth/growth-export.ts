import * as XLSX from 'xlsx';
import { sheetCell } from '../common/export/spreadsheet-safe';
import type { GrowthReport } from './growth-kpis.service';

type Row = Array<string | number | null>;

function sheet(rows: Row[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows.map((r) => r.map((c) => (c === null ? '' : sheetCell(c)))));
  ws['!cols'] = [{ wch: 34 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  return ws;
}

/** The dashboard as an .xlsx (right-to-left Arabic sheets); every text cell goes through the formula guard. */
export function buildGrowthWorkbook(r: GrowthReport): Buffer {
  const wb = XLSX.utils.book_new();
  const q = r.requests;
  const summary: Row[] = [
    ['المؤشر', 'القيمة'],
    ['الفترة من', r.window.from],
    ['الفترة إلى', r.window.to],
    ['الدولة', r.filters.countryCode ?? 'الكل'],
    [`طلبات وصلها ${q.target.offers} عروض خلال ${q.target.minutes} دقيقة (٪)`, q.reachedTargetPct],
    ['عدد الطلبات', q.total],
    ['طلبات محسومة', q.settled],
    ['طلبات لسه في المهلة', q.pending],
    ['وسيط زمن أول عرض (دقيقة)', q.firstOfferMinutes.median],
    ['P90 زمن أول عرض (دقيقة)', q.firstOfferMinutes.p90],
    ['طلبات بلا أي عرض', q.noOffer],
    ['طلبات بلا عرض (٪)', q.noOfferPct],
    ['تجار نشطون (ردّوا)', r.traders.active],
    ['نسبة الرد على المرسَل للتجار (٪)', r.traders.responseRatePct],
  ];
  if (r.truncated) summary.push(['تنبيه', `الأرقام مبنية على أول ${r.rowCap} طلب فقط`]);
  XLSX.utils.book_append_sheet(wb, sheet(summary), 'الملخص');

  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['بداية الأسبوع (اثنين UTC)', 'الطلبات', 'محسومة', `وصلها الهدف`, 'نسبة الهدف (٪)'],
      ...q.weekly.map((w): Row => [w.week, w.requests, w.settled, w.reachedTarget, w.reachedTargetPct]),
    ]),
    'أسبوعي',
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['المصدر', 'طلبات', 'تسجيلات جديدة'],
      ...r.sources.totals.map((s): Row => [s.channel, s.requests, s.signups]),
    ]),
    'المصادر',
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['الدولة', 'المصدر', 'الحملة', 'العملة', 'الإنفاق', 'الطلبات', 'تكلفة الطلب'],
      ...r.sources.cost.map((c): Row => [c.countryCode, c.channel, c.campaign ?? '', c.currency, Math.round(c.spend * 100) / 100, c.requests, c.costPerRequest === null ? null : Math.round(c.costPerRequest * 100) / 100]),
    ]),
    'التكلفة',
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['أبطأ التجار ردًا', 'الدولة', 'وصله', 'ردّ', 'نسبة الرد (٪)', 'متوسط الرد (دقيقة)'],
      ...r.traders.slowest.map((t): Row => [(t.trader as any).companyName ?? (t.trader as any).id, (t.trader as any).countryCode ?? '', t.received, t.answered, t.responseRatePct, t.avgReplyMinutes]),
    ]),
    'التجار',
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['العودة خلال (يوم)', 'مؤهّلون', 'رجعوا', 'نسبة العودة (٪)'],
      ...r.returning.windows.map((w): Row => [w.days, w.eligible, w.returned, w.returnedPct]),
    ]),
    'العائدون',
  );

  const c = r.concierge;
  const money = (m: Array<{ currency: string; amount: number }>) => (m.length ? m.map((x) => `${x.amount} ${x.currency}`).join(' + ') : '');
  const fr = (label: string, f: (typeof c.funnel.byChannel)[number]): Row => [label, f.contacts, f.requests, f.withOffer, f.withOfferPct, f.fastFirst, f.fastFirstPct, f.bought, f.boughtPct];
  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['المصدر / المحافظة', 'تواصل (واتساب)', 'طلبات', 'جاله عرض', 'جاله عرض (٪)', `أول عرض خلال ${c.funnel.firstOfferMinutes} د`, 'أول عرض سريع (٪)', 'صفقات مؤكدة', 'صفقات (٪)'],
      fr('الإجمالي', c.funnel.total),
      ...c.funnel.byChannel.map((x) => fr(`مصدر: ${x.key}`, x)),
      ...c.funnel.byRegion.map((x) => fr(`محافظة: ${x.nameAr ?? (x.key || 'غير محددة')}`, x)),
    ]),
    'القمع',
  );
  XLSX.utils.book_append_sheet(
    wb,
    sheet([
      ['المؤشر', 'القيمة'],
      ['صفقات مؤكدة', c.funnel.deals.count],
      ['قيمة الصفقات', money(c.funnel.deals.value)],
      ['متوسط الصفقة', money(c.funnel.deals.average)],
      ['صفقات مونترا (وسيط)', c.funnel.deals.conciergeCount],
      ['قيمة صفقات مونترا', money(c.funnel.deals.conciergeValue)],
      ['هامش مونترا', money(c.funnel.deals.margin)],
      ['ردود التجار بالرابط', c.replies.link.replies],
      ['ردود التجار من التطبيق', c.replies.app.replies],
      ['نسبة الرد بالرابط (٪)', c.replies.linkSharePct],
      ['متوسط زمن الرد بالرابط (دقيقة)', c.replies.link.avgReplyMinutes],
      ['متوسط زمن الرد من التطبيق (دقيقة)', c.replies.app.avgReplyMinutes],
    ]),
    'الصفقات والردود',
  );

  wb.Workbook = { Views: [{ RTL: true }] } as any;
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
