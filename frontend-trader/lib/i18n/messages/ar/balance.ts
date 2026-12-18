/**
 * «الحساب مع المنصة» — for suppliers and cabin factories.
 * Never mention platform margin, commission rates or customer prices here
 * (GLOSSARY.md, owner decision 2026-09-16). «مستحقات المنصة» is the only
 * name for what the account owes the platform.
 */
export const balance = {
  payDues: "ادفع المستحقات",
  payOwnerOnly: "دفع المستحقات يقوم به مالك الحساب. يمكنك متابعة الفاتورة وحالتها من هنا.",
  title: "الحساب مع المنصة",
  description: "كم عليك للمنصة، وكم لك عندها، وكل حركة جرت على حسابك.",
  loadError: "تعذّر تحميل حسابك. حاول مجددًا.",

  // One money entry point shared with «فواتير مونترا»
  moneyNavLabel: "فلوسي مع مونترا",
  moneyNavBalance: "الرصيد والمستحقات",
  moneyNavCharges: "فواتير الخدمات",
  moneyNavHint:
    "الرصيد والمستحقات: ما لك عند المنصة وما عليك من الطلبات. فواتير الخدمات: الإعلانات والصيانة. المحفظة تُستخدم لسداد فواتير الخدمات فقط، وهي منفصلة عن رصيدك.",

  // Hero — {amount} is replaced by the formatted amount
  positionLabel: "وضع حسابك الآن",
  youOwe: "عليك للمنصة {amount}",
  platformOwes: "المنصة عليها لك {amount}",
  settled: "حسابك متسوّي",
  youOweHint: "تُجمَع هذه المستحقات في فاتورة من المنصة. سدّد الفاتورة قبل آخر موعد حتى تستمر الطلبات الجديدة بالوصول إليك.",
  platformOwesHint: "هذا مبلغ تحتفظ به المنصة لك. سيحوّله فريق المنصة إليك، وسيظهر التحويل هنا.",
  platformOwesHintFactory: "هذا من عرابين العملاء التي تحتفظ بها المنصة لك بعد خصم مستحقاتها. سيحوّله فريق المنصة إليك، وسيظهر التحويل هنا.",
  settledHint: "لا توجد مستحقات عليك ولا لك الآن.",
  /**
   * Netted-out account: the balance is zero because held money covers the
   * dues, not because there is nothing going on. Saying «متسوّي» on its own
   * next to «الفاتورة القادمة تقريبًا ٩٠٠» reads like a mistake.
   */
  settledNetted: "حسابك مُسوّى الآن",
  settledNettedHint:
    "عليك {dues} مستحقات للمنصة، وتحتفظ المنصة لك بـ {held} من أموال العملاء. يُقاصّ أحدهما الآخر، فلا يلزمك دفع شيء الآن.",
  nettedNote: "هذا الصفر بعد مقاصّة مستحقات المنصة مع {held} تحتفظ بها المنصة لك",
  /** Platform owes them, but dues are still open — they are netted, not forgiven. */
  platformOwesNettedHint:
    "هذا ما لك عند المنصة بعد خصم {dues} مستحقات على طلبات تم تسليمها. ستُقاصّ هذه المستحقات من المبلغ عندما يحوّله فريق المنصة إليك، فلن تدفعها من مالك.",
  creditBlockedHint: "استقبال الطلبات الجديدة متوقف حتى تسدّد.",

  // Stat cards
  statYouOwe: "عليك للمنصة",
  statYouOweHint: "مستحقات المنصة على الطلبات التي تم تسليمها",
  statOwedToYou: "لك عند المنصة",
  statOwedToYouHint: "أموال تحتفظ بها المنصة لك ولم تُحوَّل بعد",
  statLastPayment: "آخر دفعة",
  statLastPaymentHint: "سُجّلت {date}",
  statNoPayment: "لا يوجد بعد",
  statNoPaymentHint: "ستظهر هنا عند سداد أول فاتورة",
  statNextInvoice: "الفاتورة القادمة تقريبًا",
  statNextInvoiceHint: "مستحقات على طلبات تم تسليمها ولم تدخل في فاتورة بعد",

  // Invoices
  invoicesTitle: "الفواتير",
  invoicesDescription: "فواتير مستحقات المنصة عليك. افتح أي فاتورة لترى الطلبات التي فيها.",
  invoicesUnpaid: "غير مدفوعة بعد",
  invoicesAll: "كل الفواتير",
  invoicesFilterLabel: "عرض الفواتير",
  invoicesEmpty: "لا توجد فواتير مستحقة عليك",
  invoicesEmptyHint: "عند صدور فاتورة جديدة لك ستجدها هنا.",
  invoicesAllEmpty: "لا توجد فواتير بعد",
  invoicesLoadError: "تعذّر تحميل الفواتير. حاول مجددًا.",
  invoiceNumber: "رقم الفاتورة",
  amount: "المبلغ",
  dueDate: "آخر موعد للسداد",
  overdue: "تجاوزت موعدها",
  status: "الحالة",
  openInvoice: "افتح الفاتورة",
  downloadPdf: "تنزيل PDF",
  downloading: "جاري التنزيل…",
  downloadFailed: "تعذّر تنزيل الفاتورة. حاول مجددًا.",
  invoiceLoadError: "تعذّر تحميل الفاتورة. حاول مجددًا.",
  invoiceDialogTitle: "فاتورة {number}",
  invoiceDialogDescription: "مستحقات المنصة على هذه الطلبات.",
  invoicePeriod: "الفترة",
  invoicePeriodRange: "{from} – {to}",
  invoiceIssuedAt: "تاريخ الإصدار",
  invoicePaidAt: "تاريخ السداد",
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
  invoiceLines: "الطلبات في الفاتورة",
  lineOrder: "رقم الطلب",
  lineOwedToYou: "مستحقك عن الطلب",
  lineDues: "مستحقات المنصة",
  lineDeliveredAt: "تاريخ التسليم",
  lineStatus: "حالة المستحقات",
  invoiceNoLines: "لا توجد طلبات في هذه الفاتورة",

  // How to pay
  howToPayTitle: "كيف تسدّد؟",
  howToPayBody: "حوّل المبلغ إلى الحساب التالي، ثم افتح الفاتورة وارفع صورة إيصال التحويل. يؤكد فريق المنصة السداد ويظهر هنا.",
  /** Shown while no admin has filled the platform account in yet. */
  howToPayNoAccount: "بيانات حساب المنصة لم تُضف هنا بعد. تواصل مع الدعم لتحصل عليها، وبعد التحويل افتح الفاتورة وارفع صورة الإيصال.",
  howToPayAction: "افتح الفاتورة وارفع الإيصال",
  howToPaySupport: "تحتاج مساعدة؟ تواصل مع الدعم",
  accountBank: "البنك",
  accountName: "اسم الحساب",
  accountNumber: "رقم الحساب",
  accountIban: "الآيبان",
  accountInstapay: "إنستاباي",
  accountNotes: "ملاحظات التحويل",

  // Statement
  statementTitle: "حركة الحساب",
  statementDescription: "كل حركة على حسابك، الأحدث أولًا. «+» (أخضر) مبلغ أُضيف لك، و«−» (أصفر) مبلغ عليك.",
  statementEmpty: "لا توجد حركات بعد",
  statementEmptyHint: "ستظهر حركة كل طلب هنا بمجرد تسليمه.",
  statementLoadError: "تعذّر تحميل حركة الحساب. حاول مجددًا.",
  colDate: "التاريخ",
  colMovement: "الحركة",
  colAmount: "المبلغ",
  colBalanceAfter: "رصيدك بعدها",
  balanceYouOwe: "عليك {amount}",
  balanceOwedToYou: "لك {amount}",
  balanceSettled: "مُسوّى",
  pagination: "صفحات حركة الحساب",
  pageOf: "صفحة {page} من {total}",

  /** Short label per statement line type (backend neutral types). */
  entry: {
    DUES_ADDED: "مستحقات للمنصة",
    DUES_TAKEN_FROM_HELD: "مستحقات خُصمت مما لك",
    DUES_REVERSED: "مستحقات أُلغيت",
    DUES_WAIVED: "إعفاء من مستحقات",
    INVOICE_PAID: "سداد للمنصة",
    HELD_MONEY_CREDITED: "أموال احتُسبت لك",
    HELD_MONEY_REVERSED: "أموال أُعيدت للعميل",
    PAYOUT: "تحويل لك",
    ADJUSTMENT: "تسوية",
  },
  /** Line detail when there is an order / invoice / return / transfer reference. */
  entryDetail: {
    DUES_ADDED: "مستحقات المنصة على طلب {ref}",
    DUES_TAKEN_FROM_HELD: "مستحقات المنصة على طلب {ref} خُصمت من أموال العميل التي تحتفظ بها المنصة لك — لا يلزمك دفع شيء",
    DUES_REVERSED: "أُلغيت مستحقات المنصة بسبب مرتجع {ref}",
    DUES_WAIVED: "المنصة أعفتك من مستحقات {ref}",
    INVOICE_PAID: "سدّدت مستحقات {ref}",
    HELD_MONEY_CREDITED: "احتُسب لك المبلغ الذي دفعه العميل مقدمًا للمنصة — طلب {ref}",
    HELD_MONEY_REVERSED: "ردّت المنصة للعميل أمواله عن مرتجع {ref}، فخُصم هذا المبلغ مما لك",
    PAYOUT: "حوّلت المنصة لك مبلغًا — مرجع {ref}",
    ADJUSTMENT: "تسوية على حسابك من فريق المنصة — {ref}",
  },
  /** Same lines for a cabin factory where the wording differs. */
  entryDetailFactory: {
    HELD_MONEY_CREDITED: "احتُسب لك عربون العميل الذي تحتفظ به المنصة — طلب {ref}",
    DUES_TAKEN_FROM_HELD: "مستحقات المنصة على طلب {ref} خُصمت من عربون العميل — لا يلزمك دفع شيء",
  },
  /** Plain explanation, used as a tooltip and when there is no reference. */
  entryHint: {
    DUES_ADDED: "تم تسليم طلب، فأُضيفت مستحقات المنصة عليه إلى حسابك.",
    DUES_TAKEN_FROM_HELD: "حصّلت المنصة مبلغ الطلب، فخصمت مستحقاتها منه والباقي لك.",
    DUES_REVERSED: "أُغلق مرتجع، فأُلغيت مستحقات المنصة على الأصناف المرتجعة.",
    DUES_WAIVED: "أعفاك فريق المنصة من هذه المستحقات.",
    INVOICE_PAID: "أكّد فريق المنصة أنك سدّدت.",
    HELD_MONEY_CREDITED: "دفع العميل للمنصة مقدمًا، فاحتُسب هذا المبلغ لك.",
    HELD_MONEY_REVERSED: "أرجع العميل صنفًا وردّت له المنصة أمواله من المبلغ الذي كانت تحتفظ به لك.",
    PAYOUT: "حوّل لك فريق المنصة أموالًا مما لك.",
    ADJUSTMENT: "تسوية سجّلها فريق المنصة على حسابك.",
  },
  entryHintFactory: {
    HELD_MONEY_CREDITED: "تم تسليم الكابينة، فاحتُسب لك عربون العميل الذي تحتفظ به المنصة.",
    DUES_TAKEN_FROM_HELD: "تحتفظ المنصة بعربون العميل، فخصمت مستحقاتها منه والباقي لك.",
  },

  // How it works
  howItWorksTitle: "كيف يُحتسب الحساب؟",
  howItWorksSupplier: [
    "عند تسليم طلب، تُضاف مستحقات المنصة على هذا الطلب إلى حسابك.",
    "إذا دفع العميل للمنصة مقدمًا (المبلغ كله أو عربون)، يُحتسب هذا المبلغ لك وتُخصم منه مستحقات المنصة مباشرة.",
    "إذا كان لك مبلغ عند المنصة، يحوّله فريق المنصة إليك ويظهر هنا «تحويل لك».",
    "إذا كان عليك للمنصة، تُجمَع المستحقات في فاتورة. تسدّدها ويؤكد فريق المنصة السداد.",
    "إذا وُجد مرتجع وردّت المنصة للعميل أمواله، تُلغى مستحقات المنصة على الأصناف المرتجعة، ويُخصم أيضًا ما احتُسب لك من أموال العميل عنها.",
    "الحركة بعلامة + تزيد ما عليك، والحركة بعلامة − تقلّله أو تزيد ما لك.",
    "إذا وصل ما عليك إلى الحد المسموح، تتوقف الطلبات الجديدة حتى تسدّد.",
  ],
  howItWorksFactory: [
    "يدفع العميل عربون الكابينة للمنصة، وتحتفظ به المنصة حتى التسليم.",
    "عند تسليم الكابينة، تُضاف مستحقات المنصة على الطلب إلى حسابك، ويُحتسب العربون لك.",
    "الفرق بين العربون ومستحقات المنصة هو ما لك، ويحوّله فريق المنصة إليك ويظهر هنا «تحويل لك».",
    "إذا لم يوجد عربون أو كانت المستحقات أكبر منه، يُجمَع ما عليك في فاتورة تسدّدها.",
    "الحركة بعلامة + تزيد ما عليك، والحركة بعلامة − تقلّله أو تزيد ما لك.",
    "إذا وصل ما عليك إلى الحد المسموح، تتوقف الطلبات الجديدة حتى تسدّد.",
  ],
};
