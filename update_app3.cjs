const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const timelineCode = `
          {/* Project Lifecycle Timeline */}
          <div className="mt-16 bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">Development Lifecycle</h3>
            <div className="relative border-l-2 border-fuchsia-200 dark:border-fuchsia-900/30 ml-4 md:ml-1/2 space-y-8 pb-4">
              
              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:pr-12 md:text-right relative">
                  <div className="absolute left-0 md:left-auto md:-right-2 w-4 h-4 rounded-full bg-fuchsia-500 border-4 border-white dark:border-[#090226] top-1"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Concept & Ideation</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Gathering requirements, researching architecture, and outlining database schema for optimal scale.</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:ml-auto md:pl-12 relative">
                  <div className="absolute left-0 md:-left-2 w-4 h-4 rounded-full bg-slate-400 dark:bg-slate-600 border-4 border-white dark:border-[#090226] top-1 hover:bg-fuchsia-500 transition-colors"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Prototyping & UI Design</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Designing clean, responsive user interfaces using Tailwind CSS and interactive wireframes.</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:pr-12 md:text-right relative">
                  <div className="absolute left-0 md:left-auto md:-right-2 w-4 h-4 rounded-full bg-slate-400 dark:bg-slate-600 border-4 border-white dark:border-[#090226] top-1 hover:bg-fuchsia-500 transition-colors"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Full-Stack Implementation</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Building API layers, implementing business logic in Node.js, and integrating frontend views with React.</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:ml-auto md:pl-12 relative">
                  <div className="absolute left-0 md:-left-2 w-4 h-4 rounded-full bg-fuchsia-500 border-4 border-white dark:border-[#090226] top-1"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">Deployment & Optimization</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Containerizing applications, setting up CI/CD pipelines, and ensuring zero-downtime deployment.</p>
                </div>
              </div>

            </div>
          </div>
`;

c = c.replace(
  "              </motion.div>\n            ))}\n          </div>\n        </div>\n      </section>",
  "              </motion.div>\n            ))}\n          </div>\n" + timelineCode + "\n        </div>\n      </section>"
);

fs.writeFileSync('src/App.tsx', c);
