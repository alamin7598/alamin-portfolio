const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const githubHeatmapCode = `
// --- GitHub Heatmap Component ---
const GithubHeatmap = () => {
  // Generate mock heatmap data for 52 weeks
  const weeks = Array.from({ length: 52 }, () => 
    Array.from({ length: 7 }, () => Math.floor(Math.random() * 5))
  );

  const getColor = (level: number) => {
    switch (level) {
      case 0: return 'bg-slate-200 dark:bg-slate-800/50';
      case 1: return 'bg-fuchsia-900/40';
      case 2: return 'bg-fuchsia-700/60';
      case 3: return 'bg-fuchsia-500/80';
      case 4: return 'bg-fuchsia-400';
      default: return 'bg-slate-200 dark:bg-slate-800/50';
    }
  };

  return (
    <section className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-4 mb-10">
          <div className="w-12 h-12 bg-fuchsia-900/20 flex items-center justify-center rounded-xl border border-fuchsia-200 dark:border-fuchsia-900/30">
            <Github size={24} className="text-fuchsia-500" />
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">GitHub Contribution Activity</h2>
            <p className="text-sm font-bold tracking-widest text-slate-500 uppercase mt-1">Ongoing Full-Stack Journey</p>
          </div>
        </div>
        
        <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl overflow-x-auto">
          <div className="min-w-[800px]">
            <div className="flex gap-1">
              {weeks.map((week, i) => (
                <div key={i} className="flex flex-col gap-1">
                  {week.map((day, j) => (
                    <div 
                      key={j} 
                      className={\`w-3 h-3 rounded-sm \${getColor(day)} hover:ring-1 hover:ring-fuchsia-300 transition-all cursor-pointer\`}
                      title={\`\${day * 3} contributions\`}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-end gap-2 text-xs font-bold text-slate-500">
              Less
              <div className="w-3 h-3 rounded-sm bg-slate-200 dark:bg-slate-800/50" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-900/40" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-700/60" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-500/80" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-400" />
              More
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
`;

c = c.replace("// --- Main App Component ---", githubHeatmapCode + "\n// --- Main App Component ---");

// Inject GithubHeatmap after projects section
c = c.replace(
  "      {/* Testimonials Section */}",
  `      <GithubHeatmap />\n\n      {/* Testimonials Section */}`
);

fs.writeFileSync('src/App.tsx', c);
