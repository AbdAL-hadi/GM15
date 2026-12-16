export const sections = [
  { key: 'overview', path: '', ar: 'نظرة عامة', en: 'Overview', descriptionAr: 'إدارة ذاتية، من مكان واحد', descriptionEn: 'Manage THETIA in one place' },
  { key: 'products', path: 'products', ar: 'المنتجات', en: 'Products', descriptionAr: 'إدارة بيانات المنتجات وخياراتها ومحتواها.', descriptionEn: 'Manage product details, options, and content.' },
  { key: 'inventory', path: 'inventory', ar: 'المخزون', en: 'Inventory', descriptionAr: 'أرصدة خيارات الشراء وسجل حركاتها محليًا.', descriptionEn: 'Local option balances and movement log.' },
  { key: 'orders', path: 'orders', ar: 'الطلبات', en: 'Orders', descriptionAr: 'طلبات تجريبية محلية وحالاتها.', descriptionEn: 'Local demo orders and statuses.' },
  { key: 'reports', path: 'reports', ar: 'التقارير', en: 'Reports', descriptionAr: 'التقارير التشغيلية ستُضاف بعد ربط البيانات.', descriptionEn: 'Operational reports will be added after data integration.' },
  { key: 'experience', path: 'experience', ar: 'تجربة الروائح', en: 'Scent experience', descriptionAr: 'إدارة أسئلة اختبار الذوق وخياراته وقواعد الترشيح.', descriptionEn: 'Manage quiz questions, options and recommendation rules.' },
  { key: 'content', path: 'content', ar: 'محتوى الموقع', en: 'Site content', descriptionAr: 'تعديل محتوى المتجر ومعاينته محليًا.', descriptionEn: 'Edit and preview storefront content locally.' },
  { key: 'team', path: 'team', ar: 'الفريق والصلاحيات', en: 'Team and permissions', descriptionAr: 'تجربة أدوار الفريق وصلاحيات الأقسام محليًا.', descriptionEn: 'Simulate team roles and section access locally.' },
] as const

export type Section = (typeof sections)[number]['key'] | 'missing'
