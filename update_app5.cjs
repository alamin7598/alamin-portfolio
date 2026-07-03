const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const statsCode = `
          {/* Project Stats Widget */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6"
            >
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <FolderGit2 size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={42} />+
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">Total Repositories</div>
              </div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ delay: 0.1 }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6"
            >
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <Star size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={128} />
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">Total Stars</div>
              </div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ delay: 0.2 }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6"
            >
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <Clock size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={1500} />+
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">Hours Coding</div>
              </div>
            </motion.div>
          </div>
`;

c = c.replace(
  `<SectionHeading subtitle="Portfolio" title="Featured Projects" />\n          <div className="flex flex-wrap gap-2 mb-8">`,
  `<SectionHeading subtitle="Portfolio" title="Featured Projects" />\n${statsCode}\n          <div className="flex flex-wrap gap-2 mb-8">`
);

fs.writeFileSync('src/App.tsx', c);
