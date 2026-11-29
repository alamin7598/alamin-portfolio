/** Arabic for the dashboard: strings added in the November 2026 audit (unsaved-work guards, navigation, accessibility). */
export const ar: Record<string, string> = {
  // Restore content
  'Replace the whole site content with this backup? Projects: {p} → {np}, reviews: {r} → {nr}. This cannot be undone (download a backup first if unsure).': 'استبدال محتوى الموقع بالكامل بهذه النسخة الاحتياطية؟ المشاريع: {p} ← {np}، التقييمات: {r} ← {nr}. لا يمكن التراجع عن ذلك (نزّل نسخة احتياطية أولًا إن لم تكن متأكدًا).',
  'Backup loaded. Saving…': 'تم تحميل النسخة الاحتياطية. جارٍ الحفظ…',
  // Billing errors
  'Add the exchange rate for {codes} (BDT per 1 unit).': 'أضف سعر الصرف لـ {codes} (كم تاكا لكل وحدة واحدة).',
  // Unsaved work
  'You have unsaved changes on this page. Leave without saving them?': 'لديك تغييرات غير محفوظة في هذه الصفحة. هل تريد المغادرة دون حفظها؟',
  // Pages
  'Changes here are saved automatically, like the other website pages.': 'تُحفظ التغييرات هنا تلقائيًا، مثل صفحات الموقع الأخرى.',
  'Disconnect Google? New bookings will use Jitsi links until you connect it again.': 'قطع الاتصال بـ Google؟ ستستخدم الحجوزات الجديدة روابط Jitsi حتى تعيد الربط.',
  'Use a password of at least 10 characters.': 'استخدم كلمة مرور من 10 أحرف على الأقل.',
  'Once your password is created, delete the ADMIN_SETUP_KEY environment variable on your host (Hostinger: Websites → Node.js app → Environment variables). Setup can never run twice, but removing the key is good hygiene.': 'بعد إنشاء كلمة المرور، احذف متغير البيئة ADMIN_SETUP_KEY من الاستضافة (Hostinger: Websites → Node.js app → Environment variables). لا يمكن تشغيل الإعداد مرتين، لكن إزالة المفتاح ممارسة آمنة.',
  'Not fully paid': 'غير مدفوعة بالكامل',
  // Navigation
  'Inbox': 'الوارد',
  'Sales': 'المبيعات',
  'Brand & SEO': 'الهوية وSEO',
  '{n} booking payment(s) to check': 'دفعات حجز تحتاج إلى تحقق: {n}',
  '{n} new review(s) to approve': 'تقييمات جديدة بانتظار الموافقة: {n}',
  // Storage not connected
  'The dashboard keeps its data in the storage chosen by DB_DRIVER: a folder on the server, MySQL, Postgres or Vercel Blob. Set it in the host’s environment variables, then restart the app.': 'تحفظ لوحة التحكم بياناتها في التخزين الذي يحدده DB_DRIVER: مجلد على الخادم، أو MySQL، أو Postgres، أو Vercel Blob. اضبطه في متغيرات البيئة لدى الاستضافة، ثم أعد تشغيل التطبيق.',
  'Hostinger: {path} → {vars}: DB_DRIVER = file (or mysql with DATABASE_URL)': 'Hostinger: {path} → {vars}: DB_DRIVER = file (أو mysql مع DATABASE_URL)',
  'Vercel: {path}: DB_DRIVER = postgres with DATABASE_URL': 'Vercel: {path}: DB_DRIVER = postgres مع DATABASE_URL',
  'Restart or redeploy, then open {path} again': 'أعد التشغيل أو أعد النشر، ثم افتح {path} مرة أخرى',
};
