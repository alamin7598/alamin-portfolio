const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

if (!c.includes('import { Radar')) {
  c = c.replace(
    "import { motion, useScroll, useSpring } from 'motion/react';",
    "import { motion, useScroll, useSpring } from 'motion/react';\nimport { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';"
  );
}

const radarData = `
const radarData = [
  { subject: 'Quranic Studies', A: 95, fullMark: 100 },
  { subject: 'Full-stack Dev', A: 85, fullMark: 100 },
  { subject: 'IT Operations', A: 90, fullMark: 100 },
  { subject: 'Graphics Design', A: 80, fullMark: 100 },
  { subject: 'Teaching', A: 95, fullMark: 100 },
  { subject: 'Management', A: 85, fullMark: 100 },
];
`;
c = c.replace("// --- Typewriter Hook ---", radarData + "\n// --- Typewriter Hook ---");

// Add Radar Chart to Skills Matrix
const skillMatrixLeftEnd = `                </div>
              </div>`;
const radarChartComponent = `
              <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex-1 flex flex-col justify-center">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 text-center">Domain Expertise</h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                      <PolarGrid stroke="#a855f7" strokeOpacity={0.3} />
                      <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                      <Radar name="Al Amin" dataKey="A" stroke="#d946ef" fill="#d946ef" fillOpacity={0.4} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
`;
c = c.replace(`              <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Core Competencies</h3>`, radarChartComponent + `\n              <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Core Competencies</h3>`);

fs.writeFileSync('src/App.tsx', c);
