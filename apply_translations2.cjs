const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

c = c.replace(/Personal Info/g, "{currentLangData.profile.personalInfo}");
c = c.replace(/<p className="text-\[10px\] text-slate-500 uppercase tracking-widest font-bold mb-1">Email<\/p>/g, '<p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.email}</p>');
c = c.replace(/<p className="text-\[10px\] text-slate-500 uppercase tracking-widest font-bold mb-1">Phone \/ WhatsApp<\/p>/g, '<p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.phone}</p>');
c = c.replace(/<p className="text-\[10px\] text-slate-500 uppercase tracking-widest font-bold mb-1">Location<\/p>/g, '<p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.location}</p>');
c = c.replace(/Dhaka, Bangladesh/g, "{currentLangData.profile.locValue}");
c = c.replace(/<h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-6">About Me<\/h3>/g, '<h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-6">{currentLangData.profile.aboutMe}</h3>');

// Replace the 4 paragraphs in About Me
c = c.replace(
  /<span>I am Al Amin, a Native Bengali speaker and a <strong>Hafez of the Holy Quran<\/strong> with a strong academic background in Al-Quran & Islamic Studies from Islamic Arabic University, Dhaka, Bangladesh.<\/span>/g,
  '<span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[0] }}></span>'
);
c = c.replace(
  /<span>I have over <strong>6 years of professional experience<\/strong> as Admin, Head Teacher, and Accountant in various Islamic educational institutions in Dhaka, alongside teaching Quran and Islamic basic knowledge as a dedicated instructor.<\/span>/g,
  '<span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[1] }}></span>'
);
c = c.replace(
  /<span>Currently serving as a <strong>Manager – Admin & IT Operations<\/strong>, I specialize in IT infrastructure, system administration, organizational operations, and security management, combined with strong expertise in digital tools, LMS platforms, and office automation systems.<\/span>/g,
  '<span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[2] }}></span>'
);
c = c.replace(
  /<span>I also possess practical skills in Quran recitation, Tajweed, teaching, graphics design, website development, networking, and <strong>AI-powered productivity tools<\/strong>.<\/span>/g,
  '<span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[3] }}></span>'
);

// Replace Resume section
c = c.replace(/<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 flex items-center gap-3">\s*<Briefcase className="text-fuchsia-500" \/>\s*Professional Experience\s*<\/h3>/g, 
  '<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 flex items-center gap-3"><Briefcase className="text-fuchsia-500" />{currentLangData.resume.experience}</h3>');

c = c.replace(/<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 flex items-center gap-3">\s*<GraduationCap className="text-fuchsia-500" \/>\s*Education Background\s*<\/h3>/g, 
  '<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 flex items-center gap-3"><GraduationCap className="text-fuchsia-500" />{currentLangData.resume.education}</h3>');

c = c.replace(/<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Core Competencies<\/h3>/g, '<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">{currentLangData.skills.core}</h3>');
c = c.replace(/<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Training & Courses<\/h3>/g, '<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">{currentLangData.skills.training}</h3>');
c = c.replace(/<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 text-center">Domain Expertise<\/h3>/g, '<h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 text-center">{currentLangData.skills.domain}</h3>');

c = c.replace(/<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">Development Lifecycle<\/h3>/g, '<h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">{currentLangData.projects.lifecycle}</h3>');

c = c.replace(/<h4 className="font-bold text-slate-900 dark:text-white">Concept & Ideation<\/h4>/g, '<h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.concept}</h4>');
c = c.replace(/<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Gathering requirements, researching architecture, and outlining database schema for optimal scale.<\/p>/g, '<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.conceptDesc}</p>');

c = c.replace(/<h4 className="font-bold text-slate-900 dark:text-white">Prototyping & UI Design<\/h4>/g, '<h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.prototyping}</h4>');
c = c.replace(/<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Designing clean, responsive user interfaces using Tailwind CSS and interactive wireframes.<\/p>/g, '<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.prototypingDesc}</p>');

c = c.replace(/<h4 className="font-bold text-slate-900 dark:text-white">Full-Stack Implementation<\/h4>/g, '<h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.fullstack}</h4>');
c = c.replace(/<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Building API layers, implementing business logic in Node.js, and integrating frontend views with React.<\/p>/g, '<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.fullstackDesc}</p>');

c = c.replace(/<h4 className="font-bold text-slate-900 dark:text-white">Deployment & Optimization<\/h4>/g, '<h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.deployment}</h4>');
c = c.replace(/<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Containerizing applications, setting up CI\/CD pipelines, and ensuring zero-downtime deployment.<\/p>/g, '<p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.deploymentDesc}</p>');

// Profile Stats
c = c.replace(/<span className="text-\[10px\] text-fuchsia-500 uppercase tracking-widest font-bold">Years Experience<\/span>/g, '<span className="text-[10px] text-fuchsia-500 uppercase tracking-widest font-bold">{currentLangData.profile.yearsText}</span>');
c = c.replace(/<span className="text-\[10px\] text-fuchsia-500 uppercase tracking-widest font-bold">Projects Completed<\/span>/g, '<span className="text-[10px] text-fuchsia-500 uppercase tracking-widest font-bold">{currentLangData.profile.projectsText}</span>');
c = c.replace(/<span className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-1">6\+<\/span>/g, '<span className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-1">{currentLangData.profile.yearsExp}</span>');
c = c.replace(/<span className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-1">12\+<\/span>/g, '<span className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-1">{currentLangData.profile.projects}</span>');

// Buttons / Text
c = c.replace(/Download Resume/g, "{currentLangData.hero.downloadCV}");
c = c.replace(/View Profile/g, "{currentLangData.hero.viewProfile}");
c = c.replace(/LET'S TALK/g, "{currentLangData.nav.letsTalk}");
c = c.replace(/Total Repositories/g, "{currentLangData.projects.totalRepos}");
c = c.replace(/Total Stars/g, "{currentLangData.projects.totalStars}");
c = c.replace(/Hours Coding/g, "{currentLangData.projects.hoursCoding}");
c = c.replace(/ALL/g, "{currentLangData.projects.all}");
c = c.replace(/<span className="font-bold">Live Demo<\/span>/g, '<span className="font-bold">{currentLangData.projects.liveDemo}</span>');
c = c.replace(/<span className="font-bold">Source Code<\/span>/g, '<span className="font-bold">{currentLangData.projects.sourceCode}</span>');

c = c.replace(/<h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">GitHub Contribution Activity<\/h2>/g, '<h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{currentLangData.github.title}</h2>');
c = c.replace(/<p className="text-sm font-bold tracking-widest text-slate-500 uppercase mt-1">Ongoing Full-Stack Journey<\/p>/g, '<p className="text-sm font-bold tracking-widest text-slate-500 uppercase mt-1">{currentLangData.github.subtitle}</p>');
c = c.replace(/Less/g, "{currentLangData.github.less}");
c = c.replace(/More/g, "{currentLangData.github.more}");

c = c.replace(/Send a Message/g, "{currentLangData.contact.sendMessage}");
c = c.replace(/Process & Send/g, "{currentLangData.contact.processSend}");
c = c.replace(/© \{new Date\(\)\.getFullYear\(\)\} AL AMIN • DESIGNED WITH PROFESSIONAL INTEGRITY/g, '© {new Date().getFullYear()} AL AMIN • {currentLangData.footer.designed}');
c = c.replace(/All rights reserved\./g, "{currentLangData.footer.rights}");

// Re-map the projects, testimonials to use currentLangData array
c = c.replace(/filteredProjects\.map\(\(project/g, "currentLangData.projectsList.filter(p => projectFilter === 'ALL' || p.tech.includes(projectFilter)).map((project");
c = c.replace(/testimonials\.map/g, "currentLangData.testimonialsList.map");
c = c.replace(/coreSkills\.map/g, "currentLangData.skills.coreSkills.map");

// Fix Section Headings
c = c.replace(/<SectionHeading subtitle="Discover" title="Profile & Highlights" \/>/g, '<SectionHeading subtitle={currentLangData.profile.subtitle} title={currentLangData.profile.title} />');
c = c.replace(/<SectionHeading subtitle="Journey" title="Professional Resume" \/>/g, '<SectionHeading subtitle={currentLangData.resume.subtitle} title={currentLangData.resume.title} />');
c = c.replace(/<SectionHeading subtitle="Capabilities" title="Skills Matrix" \/>/g, '<SectionHeading subtitle={currentLangData.skills.subtitle} title={currentLangData.skills.title} />');
c = c.replace(/<SectionHeading subtitle="Portfolio" title="Featured Projects" \/>/g, '<SectionHeading subtitle={currentLangData.projects.subtitle} title={currentLangData.projects.title} />');
c = c.replace(/<SectionHeading subtitle="Feedback" title="Client & Student Reviews" \/>/g, '<SectionHeading subtitle={currentLangData.testimonials.subtitle} title={currentLangData.testimonials.title} />');

// We should fix mapping over courses in App.tsx
c = c.replace(/courses\.map/g, "currentLangData.skills.trainingList.map");

// Let's add currentLangData also inside GithubHeatmap.
// Actually, GithubHeatmap doesn't take language prop. Let's pass language.
c = c.replace(/const GithubHeatmap = \(\) => {/g, 'const GithubHeatmap = ({ language }: { language: string }) => {\n  const currentLangData = tData[language as keyof typeof tData];');
c = c.replace(/<GithubHeatmap \/>/g, '<GithubHeatmap language={language} />');

fs.writeFileSync('src/App.tsx', c);
