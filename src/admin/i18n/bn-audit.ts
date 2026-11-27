/** Bangla for the dashboard: strings added in the November 2026 audit (unsaved-work guards, navigation, accessibility). */
export const bn: Record<string, string> = {
  // Restore content
  'Replace the whole site content with this backup? Projects: {p} → {np}, reviews: {r} → {nr}. This cannot be undone (download a backup first if unsure).': 'পুরো সাইটের কনটেন্ট এই ব্যাকআপ দিয়ে বদলে দেবেন? প্রজেক্ট: {p} → {np}, রিভিউ: {r} → {nr}। এটা ফেরানো যাবে না (নিশ্চিত না হলে আগে একটি ব্যাকআপ ডাউনলোড করুন)।',
  'Backup loaded. Saving…': 'ব্যাকআপ লোড হয়েছে। সংরক্ষণ হচ্ছে…',
  // Billing errors
  'Add the exchange rate for {codes} (BDT per 1 unit).': '{codes}-এর বিনিময় হার দিন (1 ইউনিট = কত টাকা)।',
  // Unsaved work
  'You have unsaved changes on this page. Leave without saving them?': 'এই পেজে সংরক্ষণ না করা পরিবর্তন আছে। সংরক্ষণ না করেই চলে যাবেন?',
  // Pages
  'Changes here are saved automatically, like the other website pages.': 'এখানের পরিবর্তন ওয়েবসাইটের অন্য পেজগুলোর মতোই নিজে থেকে সংরক্ষিত হয়।',
  'Disconnect Google? New bookings will use Jitsi links until you connect it again.': 'Google সংযোগ বিচ্ছিন্ন করবেন? আবার সংযুক্ত না করা পর্যন্ত নতুন বুকিংয়ে Jitsi লিংক ব্যবহার হবে।',
  'Use a password of at least 10 characters.': 'কমপক্ষে 10 অক্ষরের পাসওয়ার্ড দিন।',
  'Once your password is created, delete the ADMIN_SETUP_KEY environment variable on your host (Hostinger: Websites → Node.js app → Environment variables). Setup can never run twice, but removing the key is good hygiene.': 'পাসওয়ার্ড তৈরি হয়ে গেলে হোস্ট থেকে ADMIN_SETUP_KEY এনভায়রনমেন্ট ভেরিয়েবলটি মুছে দিন (Hostinger: Websites → Node.js app → Environment variables)। সেটআপ দুবার চলতে পারে না, তবু কী-টি সরিয়ে রাখা নিরাপদ।',
  'Not fully paid': 'পুরো পরিশোধ হয়নি',
  // Navigation
  'Inbox': 'ইনবক্স',
  'Sales': 'বিক্রি',
  'Brand & SEO': 'ব্র্যান্ড ও SEO',
  '{n} booking payment(s) to check': '{n}টি বুকিংয়ের পেমেন্ট যাচাই করতে হবে',
  '{n} new review(s) to approve': '{n}টি নতুন রিভিউ অনুমোদনের অপেক্ষায়',
  // Storage not connected
  'The dashboard keeps its data in the storage chosen by DB_DRIVER: a folder on the server, MySQL, Postgres or Vercel Blob. Set it in the host’s environment variables, then restart the app.': 'ড্যাশবোর্ড তার তথ্য রাখে DB_DRIVER দিয়ে বেছে নেওয়া স্টোরেজে: সার্ভারের একটি ফোল্ডার, MySQL, Postgres বা Vercel Blob। হোস্টের এনভায়রনমেন্ট ভেরিয়েবলে এটি সেট করে অ্যাপটি রিস্টার্ট করুন।',
  'Hostinger: {path} → {vars}: DB_DRIVER = file (or mysql with DATABASE_URL)': 'Hostinger: {path} → {vars}: DB_DRIVER = file (অথবা DATABASE_URL সহ mysql)',
  'Vercel: {path}: DB_DRIVER = postgres with DATABASE_URL': 'Vercel: {path}: DATABASE_URL সহ DB_DRIVER = postgres',
  'Restart or redeploy, then open {path} again': 'রিস্টার্ট বা আবার ডিপ্লয় করুন, তারপর আবার {path} খুলুন',
};
