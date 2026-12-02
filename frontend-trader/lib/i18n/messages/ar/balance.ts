/**
 * «الحساب مع المنصة» — for suppliers and cabin factories.
 * Never mention platform margin, commission rates or customer prices here
 * (GLOSSARY.md, owner decision 2026-09-16). «مستحقات المنصة» is the only
 * name for what the account owes the platform.
 */
export const balance = {
  title: "الحساب مع المنصة",
  description: "عليك كام للمنصة، وليك كام عندها، وكل حركة حصلت على حسابك.",
  loadError: "معرفناش نحمّل حسابك. حاول تاني.",

  // Hero — {amount} is replaced by the formatted amount
  positionLabel: "وضع حسابك دلوقتي",
  youOwe: "عليك للمنصة {amount}",
  platformOwes: "المنصة عليها لك {amount}",
  settled: "حسابك متسوّي",
  youOweHint: "المستحقات دي بتتجمّع في فاتورة من المنصة. سدّد الفاتورة قبل آخر ميعاد عشان الطلبات الجديدة تفضل توصلك.",
  platformOwesHint: "ده مبلغ المنصة ماسكاه لك. فريق المنصة هيحوّله لك، والتحويل هيظهر هنا.",
  platformOwesHintFactory: "ده من عرابين العملاء اللي المنصة ماسكاها لك بعد ما خصمت مستحقاتها. فريق المنصة هيحوّله لك، والتحويل هيظهر هنا.",
  settledHint: "مفيش مستحقات عليك ولا ليك دلوقتي.",
  /**
   * Netted-out account: the balance is zero because held money covers the
   * dues, not because there is nothing going on. Saying «متسوّي» on its own
   * next to «الفاتورة الجاية تقريبًا ٩٠٠» reads like a mistake.
   */
  settledNetted: "حسابك متسوّي دلوقتي",
  settledNettedHint:
    "عليك {dues} مستحقات للمنصة، والمنصة ماسكة لك {held} من فلوس العملاء. الاتنين بيقاصّوا بعض، فمش مطلوب منك تدفع حاجة دلوقتي.",
  nettedNote: "الصفر ده بعد مقاصّة مستحقات المنصة مع {held} المنصة ماسكاهم لك",
  /** Platform owes them, but dues are still open — they are netted, not forgiven. */
  platformOwesNettedHint:
    "ده اللي ليك عند المنصة بعد خصم {dues} مستحقات على طلبات اتسلّمت. المستحقات دي هتتقاصّ من المبلغ لما فريق المنصة يحوّله لك، فمش هتدفعها من جيبك.",
  creditBlockedHint: "استقبال الطلبات الجديدة واقف لحد ما تسدّد.",

  // Stat cards
  statYouOwe: "عليك للمنصة",
  statYouOweHint: "مستحقات المنصة على الطلبات اللي اتسلّمت",
  statOwedToYou: "ليك عند المنصة",
  statOwedToYouHint: "فلوس المنصة ماسكاها لك ولسه متحوّلتش",
  statLastPayment: "آخر دفعة",
  statLastPaymentHint: "اتسجّلت {date}",
  statNoPayment: "لسه مفيش",
  statNoPaymentHint: "أول ما تسدّد فاتورة هتظهر هنا",
  statNextInvoice: "الفاتورة الجاية تقريبًا",
  statNextInvoiceHint: "مستحقات على طلبات اتسلّمت ولسه مدخلتش في فاتورة",

  // Invoices
  invoicesTitle: "الفواتير",
  invoicesDescription: "فواتير مستحقات المنصة عليك. افتح أي فاتورة تشوف الطلبات اللي فيها.",
  invoicesUnpaid: "لسه متدفعتش",
  invoicesAll: "كل الفواتير",
  invoicesFilterLabel: "عرض الفواتير",
  invoicesEmpty: "مفيش فواتير مستحقة عليك",
  invoicesEmptyHint: "لما تطلع لك فاتورة جديدة هتلاقيها هنا.",
  invoicesAllEmpty: "لسه مفيش فواتير",
  invoicesLoadError: "معرفناش نحمّل الفواتير. حاول تاني.",
  invoiceNumber: "رقم الفاتورة",
  amount: "المبلغ",
  dueDate: "آخر ميعاد للسداد",
  overdue: "عدّى ميعادها",
  status: "الحالة",
  openInvoice: "افتح الفاتورة",
  downloadPdf: "نزّل PDF",
  downloading: "جاري التنزيل…",
  downloadFailed: "معرفناش ننزّل الفاتورة. حاول تاني.",
  invoiceLoadError: "معرفناش نحمّل الفاتورة. حاول تاني.",
  invoiceDialogTitle: "فاتورة {number}",
  invoiceDialogDescription: "مستحقات المنصة على الطلبات دي.",
  invoicePeriod: "الفترة",
  invoicePeriodRange: "{from} – {to}",
  invoiceIssuedAt: "تاريخ الإصدار",
  invoicePaidAt: "اتدفعت",
  invoiceTotal: "إجمالي المستحق",
  // «سدّد المستحقات» (docs/STORE.md "Trader dues")
  payTitle: "سدّد المستحقات",
  payAmount: "المبلغ المستحق: {amount}",
  payPending: "إيصالك قيد المراجعة لدى الإدارة المالية.",
  payRejected: "رُفض الإيصال السابق: {reason}. ارفع إيصالًا صحيحًا.",
  payFromHeld: "سدّد من المبالغ المحتجزة لك ({amount})",
  payFromHeldConfirm: "سيُخصم المبلغ من المبالغ التي تحتفظ بها المنصة لك وتُغلق الفاتورة. هل تريد المتابعة؟",
  payPaidFromHeld: "تم سداد الفاتورة من المبالغ المحتجزة.",
  payTransferHint: "حوّل المبلغ إلى حساب المنصة ثم أرفق صورة الإيصال.",
  payAttach: "أرفق إيصال التحويل",
  payReference: "رقم مرجع التحويل (اختياري)",
  paySend: "أرسل للمراجعة",
  paySent: "تم إرسال الإيصال للمراجعة.",
  payFailed: "تعذّر إتمام السداد.",
  payPendingConflict: "يوجد تحويل لهذه الفاتورة قيد المراجعة لدى المالية. انتظر نتيجة المراجعة قبل إرسال إيصال آخر.",
  payNotPayable: "لم تعد هذه الفاتورة مستحقة السداد (سُدّدت أو أُلغيت).",
  payUploading: "جارٍ رفع الإيصال…",
  invoiceLines: "الطلبات اللي في الفاتورة",
  lineOrder: "رقم الطلب",
  lineOwedToYou: "مستحقك عن الطلب",
  lineDues: "مستحقات المنصة",
  lineDeliveredAt: "اتسلّم",
  lineStatus: "حالة المستحقات",
  invoiceNoLines: "مفيش طلبات في الفاتورة دي",

  // How to pay
  howToPayTitle: "إزاي تسدّد؟",
  howToPayBody: "حوّل على حساب المنصة، وبعدها ابعت رقم الفاتورة وصورة أو رقم التحويل للدعم، وفريق المنصة هيأكد السداد ويظهر هنا.",
  /** Shown while no admin has filled the platform account in yet. */
  howToPayNoAccount: "كلّم فريق المنصة من الدعم وهيبعتلك بيانات التحويل. بعد ما تحوّل، ابعت رقم الفاتورة وصورة أو رقم التحويل، وفريق المنصة هيأكد السداد ويظهر هنا.",
  howToPayAction: "كلّم الدعم",
  accountBank: "البنك",
  accountName: "اسم الحساب",
  accountNumber: "رقم الحساب",
  accountIban: "الآيبان",
  accountInstapay: "إنستاباي",
  accountNotes: "ملاحظات التحويل",

  // Statement
  statementTitle: "حركة الحساب",
  statementDescription: "كل مبلغ اتضاف على حسابك أو اتشال منه، الأحدث الأول.",
  statementEmpty: "لسه مفيش حركات",
  statementEmptyHint: "أول ما طلب يتسلّم هتظهر حركته هنا.",
  statementLoadError: "معرفناش نحمّل حركة الحساب. حاول تاني.",
  colDate: "التاريخ",
  colMovement: "الحركة",
  colAmount: "المبلغ",
  colBalanceAfter: "حسابك بعدها",
  balanceYouOwe: "عليك {amount}",
  balanceOwedToYou: "ليك {amount}",
  balanceSettled: "متسوّي",
  pagination: "صفحات حركة الحساب",
  pageOf: "صفحة {page} من {total}",

  /** Short label per statement line type (backend neutral types). */
  entry: {
    DUES_ADDED: "مستحقات للمنصة",
    DUES_TAKEN_FROM_HELD: "مستحقات اتخصمت من اللي ليك",
    DUES_REVERSED: "مستحقات اتشالت",
    DUES_WAIVED: "إعفاء من مستحقات",
    INVOICE_PAID: "سداد للمنصة",
    HELD_MONEY_CREDITED: "فلوس اتحسبت لك",
    HELD_MONEY_REVERSED: "فلوس اترجعت للعميل",
    PAYOUT: "تحويل ليك",
    ADJUSTMENT: "تسوية",
  },
  /** Line detail when there is an order / invoice / return / transfer reference. */
  entryDetail: {
    DUES_ADDED: "مستحقات المنصة على طلب {ref}",
    DUES_TAKEN_FROM_HELD: "مستحقات المنصة على طلب {ref} اتخصمت من فلوس العميل اللي المنصة ماسكاها لك — مش مطلوب منك تدفع حاجة",
    DUES_REVERSED: "مستحقات المنصة اتشالت بسبب مرتجع {ref}",
    DUES_WAIVED: "المنصة أعفتك من مستحقات {ref}",
    INVOICE_PAID: "سدّدت مستحقات {ref}",
    HELD_MONEY_CREDITED: "مبلغ العميل اللي دفعه مقدم للمنصة اتحسب لك — طلب {ref}",
    HELD_MONEY_REVERSED: "المنصة ردّت للعميل فلوسه عن مرتجع {ref}، فالمبلغ ده اتشال من اللي ليك",
    PAYOUT: "المنصة حوّلت لك — مرجع {ref}",
    ADJUSTMENT: "تسوية على حسابك من فريق المنصة — {ref}",
  },
  /** Same lines for a cabin factory where the wording differs. */
  entryDetailFactory: {
    HELD_MONEY_CREDITED: "عربون العميل اللي المنصة ماسكاه اتحسب لك — طلب {ref}",
    DUES_TAKEN_FROM_HELD: "مستحقات المنصة على طلب {ref} اتخصمت من عربون العميل — مش مطلوب منك تدفع حاجة",
  },
  /** Plain explanation, used as a tooltip and when there is no reference. */
  entryHint: {
    DUES_ADDED: "طلب اتسلّم، فمستحقات المنصة عليه اتضافت على حسابك.",
    DUES_TAKEN_FROM_HELD: "المنصة هي اللي حصّلت فلوس الطلب، فخصمت مستحقاتها منها والباقي ليك.",
    DUES_REVERSED: "مرتجع اتقفل، فمستحقات المنصة على الحاجات المرتجعة اتشالت.",
    DUES_WAIVED: "فريق المنصة أعفاك من المستحقات دي.",
    INVOICE_PAID: "فريق المنصة أكد إنك سدّدت.",
    HELD_MONEY_CREDITED: "العميل دفع للمنصة مقدم، فالمبلغ ده اتحسب لك.",
    HELD_MONEY_REVERSED: "العميل رجّع حاجة والمنصة ردّت له فلوسه من المبلغ اللي كانت ماسكاه لك.",
    PAYOUT: "فريق المنصة حوّل لك فلوس من اللي ليك.",
    ADJUSTMENT: "تسوية سجّلها فريق المنصة على حسابك.",
  },
  entryHintFactory: {
    HELD_MONEY_CREDITED: "الكابينة اتسلّمت، فعربون العميل اللي المنصة ماسكاه اتحسب لك.",
    DUES_TAKEN_FROM_HELD: "المنصة ماسكة عربون العميل، فخصمت مستحقاتها منه والباقي ليك.",
  },

  // How it works
  howItWorksTitle: "إزاي الحساب بيتحسب؟",
  howItWorksSupplier: [
    "لما طلب يتسلّم، مستحقات المنصة على الطلب ده بتتضاف على حسابك.",
    "لو العميل دفع للمنصة مقدم (المبلغ كله أو عربون)، المبلغ ده بيتحسب لك وبيتخصم منه مستحقات المنصة على طول.",
    "لو المنصة عليها لك فلوس، فريق المنصة بيحوّلها لك وبتظهر هنا «تحويل ليك».",
    "لو عليك للمنصة، المستحقات بتتجمّع في فاتورة. بتسدّدها وفريق المنصة بيأكد السداد.",
    "لو فيه مرتجع والمنصة ردّت للعميل فلوسه، مستحقات المنصة على الحاجات المرتجعة بتتشال، واللي كان اتحسب لك من فلوس العميل عنها بيتشال كمان.",
    "الحركة اللي بعلامة + بتزوّد اللي عليك، واللي بعلامة − بتقلّله أو بتزوّد اللي ليك.",
    "لو اللي عليك وصل للحد المسموح، الطلبات الجديدة بتقف لحد ما تسدّد.",
  ],
  howItWorksFactory: [
    "العميل بيدفع عربون الكابينة للمنصة، والمنصة بتمسكه لحد التسليم.",
    "لما الكابينة تتسلّم، مستحقات المنصة على الطلب بتتضاف على حسابك، والعربون بيتحسب لك.",
    "الفرق بين العربون ومستحقات المنصة هو اللي ليك، وفريق المنصة بيحوّله لك ويظهر هنا «تحويل ليك».",
    "لو مفيش عربون أو المستحقات أكتر منه، اللي عليك بيتجمّع في فاتورة بتسدّدها.",
    "الحركة اللي بعلامة + بتزوّد اللي عليك، واللي بعلامة − بتقلّله أو بتزوّد اللي ليك.",
    "لو اللي عليك وصل للحد المسموح، الطلبات الجديدة بتقف لحد ما تسدّد.",
  ],
};
