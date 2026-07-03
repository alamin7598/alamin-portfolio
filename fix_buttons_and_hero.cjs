const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

// Nav Button
c = c.replace(
  `<a \n              href="#contact" \n              className="ml-2 px-5 py-2 bg-fuchsia-600 text-black text-[11px] font-bold rounded hover:bg-fuchsia-500 transition-colors tracking-wider"\n            >\n              {currentLangData.nav.letsTalk}\n            </a>`,
  `<a \n              href="#contact" \n              className="ml-2 p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded group transition-all"\n            >\n              <div className="px-5 py-2 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white rounded text-[11px] font-bold tracking-wider transition-all">\n                {currentLangData.nav.letsTalk}\n              </div>\n            </a>`
);

// Hero Button
c = c.replace(
  `<a \n              href="#" \n              className="group flex items-center gap-2 px-7 py-3 bg-fuchsia-600 text-black text-xs font-bold rounded-lg hover:bg-fuchsia-500 transition-colors shadow-lg shadow-fuchsia-900/20 tracking-widest uppercase"\n            >\n              <Download size={16} className="group-hover:-translate-y-0.5 transition-transform" />\n              Download CV\n            </a>`,
  `<a \n              href="#" \n              className="group p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg shadow-lg shadow-fuchsia-900/20 tracking-widest uppercase transition-all"\n            >\n              <div className="flex items-center gap-2 px-7 py-3 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white text-xs font-bold rounded-lg transition-all">\n                <Download size={16} className="group-hover:-translate-y-0.5 transition-transform" />\n                {currentLangData.hero.downloadCV}\n              </div>\n            </a>`
);

// Contact Button
c = c.replace(
  `<button type="submit" className="w-full bg-fuchsia-600 hover:bg-fuchsia-500 text-black font-bold py-3.5 text-xs rounded-lg transition-colors mt-2 uppercase tracking-widest">\n                  {language === 'en' ? '{currentLangData.contact.processSend}' : 'প্রেরণ করুন'}\n                </button>`,
  `<button type="submit" className="w-full p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg group transition-all mt-2">\n                  <div className="w-full bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white font-bold py-3.5 text-xs rounded-lg transition-all uppercase tracking-widest text-center">\n                    {currentLangData.contact.processSend}\n                  </div>\n                </button>`
);

// Hero Floating Image & Glassmorphism
c = c.replace(
  `<div className="max-w-4xl mx-auto text-center z-10 flex flex-col items-center">`,
  `<div className="max-w-4xl mx-auto text-center z-10 flex flex-col items-center bg-white/40 dark:bg-[#090226]/40 backdrop-blur-xl border border-white/20 dark:border-white/10 p-10 md:p-16 rounded-[3rem] shadow-2xl">`
);

// We need to find the hero image motion.div and add the floating animation.
// It has: animate={{ opacity: 1, scale: 1 }}
c = c.replace(
  `animate={{ opacity: 1, scale: 1 }}\n            transition={{ duration: 0.5 }}`,
  `animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}\n            transition={{ opacity: { duration: 0.5 }, scale: { duration: 0.5 }, y: { repeat: Infinity, duration: 4, ease: "easeInOut" } }}`
);

fs.writeFileSync('src/App.tsx', c);
