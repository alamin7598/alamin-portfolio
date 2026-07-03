const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

c = c.replace(
  "import { motion } from 'motion/react';",
  "import { motion, useScroll, useSpring } from 'motion/react';"
);

c = c.replace(
  "Github",
  "Github, Printer, Filter"
);

// Add scroll progress and project filter state
const statePattern = "const [showScroll, setShowScroll] = useState(false);";
const extraState = `
  const [projectFilter, setProjectFilter] = useState('All');
  const allTechs = ['All', ...Array.from(new Set(projects.flatMap(p => p.tech)))];
  const filteredProjects = projectFilter === 'All' ? projects : projects.filter(p => p.tech.includes(projectFilter));
  
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });
`;
c = c.replace(statePattern, statePattern + extraState);

// Add scroll progress bar
c = c.replace(
  "{/* Navigation */}",
  `<motion.div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-fuchsia-400 to-purple-600 z-[100] origin-left" style={{ scaleX }} />\n      {/* Navigation */}`
);

// Add pulsing badge
const alAminTitle = `<span className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white uppercase">Al Amin</span>`;
const newTitle = `<div className="flex items-center gap-2">
                <span className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white uppercase">Al Amin</span>
                <span className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-[9px] font-bold text-green-600 dark:text-green-400 uppercase tracking-widest">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                  </span>
                  Available
                </span>
              </div>`;
c = c.replace(alAminTitle, newTitle);

// Mobile overlay
const mobileMenu = `{mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}`;
const newMobileMenu = `{mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 top-[76px] bg-black/20 dark:bg-black/50 backdrop-blur-sm z-40 md:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}`;
c = c.replace(mobileMenu, newMobileMenu);
c = c.replace("shadow-xl z-50", "shadow-xl z-50 rounded-b-2xl");
c = c.replace("</motion.div>\n        )}", "</motion.div>\n          </>\n        )}");

// Print button
const downloadBtn = `Download CV
            </a>`;
const printBtn = `Download CV
            </a>
            <button 
              onClick={() => window.print()}
              className="group flex items-center gap-2 px-7 py-3 bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-200 dark:bg-[#130545] transition-colors tracking-widest uppercase"
            >
              <Printer size={16} className="group-hover:scale-110 transition-transform" />
              Print Portfolio
            </button>`;
c = c.replace(downloadBtn, printBtn);

// Project filter
const projectsGrid = `<div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project, i) => (`;
const projectsGridFiltered = `<div className="flex flex-wrap gap-2 mb-8">
            {allTechs.map((tech) => (
              <button
                key={tech}
                onClick={() => setProjectFilter(tech)}
                className={\`px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors border \${
                  projectFilter === tech 
                    ? 'bg-fuchsia-600 text-black border-fuchsia-600' 
                    : 'bg-white dark:bg-[#090226] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-fuchsia-500/50 hover:text-fuchsia-500'
                }\`}
              >
                {tech}
              </button>
            ))}
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project, i) => (`;
c = c.replace(projectsGrid, projectsGridFiltered);

fs.writeFileSync('src/App.tsx', c);
