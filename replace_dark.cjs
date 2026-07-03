const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const replacements = [
  { p: /bg-\[\#030014\]/g, r: "bg-slate-50 dark:bg-[#030014]" },
  { p: /bg-\[\#05011a\]/g, r: "bg-white dark:bg-[#05011a]" },
  { p: /bg-\[\#090226\]/g, r: "bg-white dark:bg-[#090226]" },
  { p: /bg-\[\#0d0436\]/g, r: "bg-slate-100 dark:bg-[#0d0436]" },
  { p: /bg-\[\#130545\]/g, r: "bg-slate-200 dark:bg-[#130545]" },
  
  { p: /text-white/g, r: "text-slate-900 dark:text-white" },
  { p: /text-slate-200/g, r: "text-slate-800 dark:text-slate-200" },
  { p: /text-slate-300/g, r: "text-slate-700 dark:text-slate-300" },
  { p: /text-slate-400/g, r: "text-slate-600 dark:text-slate-400" },
  
  { p: /border-slate-800\/50/g, r: "border-slate-200 dark:border-slate-800/50" },
  { p: /border-slate-800\/30/g, r: "border-slate-200 dark:border-slate-800/30" },
  { p: /border-slate-800/g, r: "border-slate-200 dark:border-slate-800" },
  { p: /border-fuchsia-900\/30/g, r: "border-fuchsia-200 dark:border-fuchsia-900/30" },
  { p: /border-fuchsia-900\/50/g, r: "border-fuchsia-300 dark:border-fuchsia-900/50" },
  { p: /border-fuchsia-500\/50/g, r: "border-fuchsia-300 dark:border-fuchsia-500/50" },
  
  { p: /bg-slate-900/g, r: "bg-slate-100 dark:bg-slate-900" },
  { p: /bg-slate-800/g, r: "bg-slate-200 dark:bg-slate-800" }
];

replacements.forEach(({p, r}) => {
  c = c.replace(p, r);
});

// Since the user wants intersection observer animations on section headers and skill bars
// I'll ensure SectionHeading has whileInView and viewport once
// Let's replace SectionHeading definition:
c = c.replace(
  /const SectionHeading = \(\{ title, subtitle \}: \{ title: string, subtitle: string \}\) => \([\s\S]*?<\/h3>\n  <\/div>\n\);/,
  `const SectionHeading = ({ title, subtitle }: { title: string, subtitle: string }) => (
  <motion.div 
    initial={{ opacity: 0, y: 30 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-50px" }}
    transition={{ duration: 0.6 }}
    className="mb-12"
  >
    <h2 className="text-fuchsia-500 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
      <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500"></span>
      {subtitle}
    </h2>
    <h3 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
  </motion.div>
);`
);

fs.writeFileSync('src/App.tsx', c);
