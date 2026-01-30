// Translation dictionaries for Arabic and English
export type Locale = 'ar' | 'en';

export const translations = {
  ar: {
    // Common
    common: {
      loading: 'جاري التحميل...',
      error: 'حدث خطأ',
      learnMore: 'اعرف المزيد',
      contactUs: 'اتصل بنا',
      getStarted: 'ابدأ الآن',
      viewAll: 'عرض الكل',
    },

    // Navigation
    nav: {
      home: 'الرئيسية',
      services: 'الخدمات',
      items: 'قطع الغيار',
      portfolio: 'المشاريع',
      blog: 'المدونة',
      contact: 'تواصل معنا',
      marketplace: 'السوق',
    },

    // Hero Section
    hero: {
      badge: 'أعلى معايير الأمان الإيطالية',
      title: 'الريادة في حلول المصاعد الذكية',
      description: 'شركة مونترا للمصاعد: خبرة هندسية في توريد وتركيب وصيانة المصاعد الإيطالية بأعلى معايير الأمان العالمية في مصر.',
      ctaMain: 'ابدأ مشروعك معنا',
      ctaSecondary: 'خدمات الصيانة',
      stats: {
        projects: 'مصعد تم تركيبه',
        engineering: 'مشروع هندسي',
        clients: 'عميل نعتز بهم',
        support: 'دعم فني وطوارئ',
      },
    },

    // Services Section
    services: {
      badge: 'خدماتنا',
      title: 'حلول مصاعد',
      titleHighlight: 'احترافية',
      description: 'باقة متكاملة من الخدمات لضمان عمل مصاعدكم بكفاءة وأمان تام.',
      discoverMore: 'اكتشف المزيد',
      viewAllServices: 'تصفح حلولنا الكاملة',
      noServices: 'لا تتوفر خدمات حاليًا',
    },

    // Why Montra Section
    whyUs: {
      badge: 'لماذا مونترا',
      title: 'ما الذي',
      titleHighlight: 'يميزنا',
      description: 'نحن لا نقدم خدمات فحسب، بل نبني شراكات طويلة الأمد قائمة على الثقة والجودة.',
      experience: {
        title: 'خبرة معترف بها',
        description: 'سنوات من العمل المباشر وسمعة قوية في السوق لضمان أعلى مستويات الجودة.',
      },
      speed: {
        title: 'سرعة التسليم',
        description: 'نضمن توفير قطع الغيار والمصاعد بأسرع وقت ممكن لتجنب أي توقف لعملك.',
      },
      support: {
        title: 'دعم 24/7',
        description: 'فريق متخصص جاهز لمساعدتك في أي وقت، لحل المشاكل التقنية وتوفير الاستشارة.',
      },
      quality: {
        title: 'ضمان الجودة',
        description: 'كل منتج يمر بفحوصات صارمة ويحمل شهادات الجودة الدولية قبل شحنه.',
      },
    },

    // Items Section
    items: {
      badge: 'منتجات مميزة',
      title: 'أشهر',
      titleHighlight: 'قطع الغيار',
      titleSuffix: 'المتاحة',
      viewMarketplace: 'عرض السوق كاملاً',
      noItems: 'لا تتوفر منتجات حاليًا.',
      browseMarketplace: 'تصفح السوق',
      buyNow: 'اشترِ الآن',
      productCode: 'كود المنتج',
      noImage: 'لا توجد صورة',
    },

    // CTA Section
    cta: {
      featured: {
        badge: 'تحديث وتطوير',
        title: 'هل تبحث عن أفضل قطع غيار المصاعد الإيطالية؟',
        description: 'تصفح متجرنا الآن واحصل على تشكيلة واسعة من المواتير، الكنترولات، وأبواب المصاعد بأسعار تنافسية وضمان حقيقي.',
        primaryBtn: 'تصفح متجر قطع الغيار',
        secondaryBtn: 'خدماتنا الهندسية',
      },
      final: {
        badge: 'اتصل الآن',
        title: 'مونترا للمصاعد.. شريكك الموثوق في شيراتون وكافة أنحاء مصر',
        description: 'نحن هنا لضمان أمانك. تواصل معنا للحصول على استشارة فنية مجانية أو لطلب فريق الصيانة الطارئة فوراً.',
        primaryBtn: 'اطلب صيانة فورية',
        secondaryBtn: 'راسلنا على واتساب',
      },
      contact: {
        email: 'راسلنا عبر البريد',
        phone: 'اتصال مباشر',
        whatsapp: 'تحدث معنا',
      },
    },

    // Portfolio Section
    portfolio: {
      badge: 'أعمالنا',
      title: 'مشاريع',
      titleHighlight: 'ناجحة',
      description: 'نفخر بإنجازاتنا في تركيب وصيانة المصاعد في مختلف المشاريع',
      viewProject: 'عرض المشروع',
      noProjects: 'لا توجد مشاريع متاحة حاليًا',
    },

    // Testimonials Section
    testimonials: {
      badge: 'آراء العملاء',
      title: 'ماذا يقول',
      titleHighlight: 'عملاؤنا',
      description: 'نفخر بثقة عملائنا وتقييماتهم الإيجابية',
      noTestimonials: 'لا توجد تقييمات متاحة حاليًا',
    },

    // Blog Section
    blog: {
      badge: 'المدونة',
      title: 'آخر',
      titleHighlight: 'الأخبار',
      titleSuffix: 'والمقالات',
      description: 'تابع آخر الأخبار والنصائح في عالم المصاعد',
      readMore: 'اقرأ المزيد',
      viewAllPosts: 'عرض جميع المقالات',
      noPosts: 'لا توجد مقالات متاحة حاليًا',
      publishedOn: 'نُشر في',
    },

    // Lift Types Section
    liftTypes: {
      badge: 'أنواع المصاعد',
      title: 'حلول متنوعة',
      titleHighlight: 'لكل احتياج',
      description: 'نوفر جميع أنواع المصاعد لتناسب مختلف المباني والاستخدامات',
      viewDetails: 'عرض التفاصيل',
      noTypes: 'لا توجد أنواع متاحة حاليًا',
    },

    // Footer
    footer: {
      description: 'حلول مصاعد احترافية للمباني الحديثة. قطع غيار متميزة، صيانة خبراء، وشراكات موثوقة في السوق المصري.',
      quickLinks: 'روابط سريعة',
      contact: 'تواصل معنا',
      followUs: 'تابعنا',
      about: 'عن الشركة',
      services: 'الخدمات',
      parts: 'قطع الغيار',
      projects: 'الأعمال',
      contactUs: 'تواصل معنا',
      exploreServices: 'استكشف خدماتنا',
      allRightsReserved: 'جميع الحقوق محفوظة',
    },

    // Header
    header: {
      phone: 'اتصل بنا',
    },
  },

  en: {
    // Common
    common: {
      loading: 'Loading...',
      error: 'An error occurred',
      learnMore: 'Learn more',
      contactUs: 'Contact us',
      getStarted: 'Get started',
      viewAll: 'View all',
    },

    // Navigation
    nav: {
      home: 'Home',
      services: 'Services',
      items: 'Parts',
      portfolio: 'Projects',
      blog: 'Blog',
      contact: 'Contact',
      marketplace: 'Marketplace',
    },

    // Hero Section
    hero: {
      badge: 'Italian Safety Standards',
      title: 'Leading Smart Elevator Solutions',
      description: 'Montra Lifts: Engineering expertise in supplying, installing, and maintaining Italian elevators with the highest global safety standards in Egypt.',
      ctaMain: 'Start Your Project',
      ctaSecondary: 'Maintenance Services',
      stats: {
        projects: 'Elevators Installed',
        engineering: 'Engineering Projects',
        clients: 'Valued Clients',
        support: 'Technical Support & Emergency',
      },
    },

    // Services Section
    services: {
      badge: 'Our Services',
      title: 'Professional',
      titleHighlight: 'Elevator Solutions',
      description: 'A comprehensive package of services to ensure your elevators operate efficiently and safely.',
      discoverMore: 'Discover more',
      viewAllServices: 'Explore Our Complete Solutions',
      noServices: 'No services available at the moment',
    },

    // Why Montra Section
    whyUs: {
      badge: 'Why Montra',
      title: 'What Makes Us',
      titleHighlight: 'Different',
      description: 'We don\'t just provide services, we build long-term partnerships based on trust and quality.',
      experience: {
        title: 'Recognized Experience',
        description: 'Years of direct work and a strong reputation in the market to ensure the highest quality standards.',
      },
      speed: {
        title: 'Fast Delivery',
        description: 'We guarantee the provision of spare parts and elevators as quickly as possible to avoid any downtime.',
      },
      support: {
        title: '24/7 Support',
        description: 'A specialized team ready to help you anytime, to solve technical problems and provide consultation.',
      },
      quality: {
        title: 'Quality Assurance',
        description: 'Every product undergoes strict inspections and carries international quality certificates before shipping.',
      },
    },

    // Items Section
    items: {
      badge: 'Featured Products',
      title: 'Most Popular',
      titleHighlight: 'Spare Parts',
      titleSuffix: 'Available',
      viewMarketplace: 'View Full Marketplace',
      noItems: 'No products available at the moment.',
      browseMarketplace: 'Browse Marketplace',
      buyNow: 'Buy Now',
      productCode: 'Product Code',
      noImage: 'No image',
    },

    // CTA Section
    cta: {
      featured: {
        badge: 'Upgrade & Development',
        title: 'Looking for the Best Italian Elevator Spare Parts?',
        description: 'Browse our store now and get a wide range of motors, controls, and elevator doors at competitive prices with real warranty.',
        primaryBtn: 'Browse Spare Parts Store',
        secondaryBtn: 'Our Engineering Services',
      },
      final: {
        badge: 'Call Now',
        title: 'Montra Lifts.. Your Trusted Partner in Sheraton and All Over Egypt',
        description: 'We are here to ensure your safety. Contact us for a free technical consultation or to request an emergency maintenance team immediately.',
        primaryBtn: 'Request Immediate Maintenance',
        secondaryBtn: 'Message us on WhatsApp',
      },
      contact: {
        email: 'Email us',
        phone: 'Direct call',
        whatsapp: 'Chat with us',
      },
    },

    // Portfolio Section
    portfolio: {
      badge: 'Our Work',
      title: 'Successful',
      titleHighlight: 'Projects',
      description: 'We are proud of our achievements in installing and maintaining elevators in various projects',
      viewProject: 'View Project',
      noProjects: 'No projects available at the moment',
    },

    // Testimonials Section
    testimonials: {
      badge: 'Client Reviews',
      title: 'What Our',
      titleHighlight: 'Clients Say',
      description: 'We are proud of our clients\' trust and positive reviews',
      noTestimonials: 'No testimonials available at the moment',
    },

    // Blog Section
    blog: {
      badge: 'Blog',
      title: 'Latest',
      titleHighlight: 'News',
      titleSuffix: 'and Articles',
      description: 'Follow the latest news and tips in the world of elevators',
      readMore: 'Read more',
      viewAllPosts: 'View all posts',
      noPosts: 'No posts available at the moment',
      publishedOn: 'Published on',
    },

    // Lift Types Section
    liftTypes: {
      badge: 'Elevator Types',
      title: 'Diverse Solutions',
      titleHighlight: 'For Every Need',
      description: 'We provide all types of elevators to suit different buildings and uses',
      viewDetails: 'View details',
      noTypes: 'No types available at the moment',
    },

    // Footer
    footer: {
      description: 'Professional elevator solutions for modern buildings. Premium spare parts, expert maintenance, and trusted partnerships in the Egyptian market.',
      quickLinks: 'Quick Links',
      contact: 'Contact',
      followUs: 'Follow Us',
      about: 'About',
      services: 'Services',
      parts: 'Parts',
      projects: 'Projects',
      contactUs: 'Contact Us',
      exploreServices: 'Explore our services',
      allRightsReserved: 'All rights reserved',
    },

    // Header
    header: {
      phone: 'Call us',
    },
  },
} as const;

export type TranslationKeys = typeof translations.ar;
