import React, { useState, useEffect } from 'react';
import profileImg from './profile.jpg';
import { motion, useScroll, useSpring, animate, useInView, AnimatePresence } from 'motion/react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import {
  Menu, X, Download, Phone, Mail, MapPin, Globe, Calendar, Heart, Share2,
  Briefcase, GraduationCap, Award, CheckCircle2, ChevronRight,
  Code, Database, Zap, MonitorPlay, Sparkles,
  Moon, Sun, Quote, ExternalLink, Github, Printer, Filter, Languages, Linkedin, Facebook, Twitter, Instagram, Youtube, MessageCircle, ArrowUp, Star, Clock, FolderGit2, Type
} from 'lucide-react';

const DigitalClock = ({ language }: { language: string }) => {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dateFormatter = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const timeFormatter = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  return (
    <div className="fixed bottom-6 left-4 md:left-6 z-[90] flex flex-col items-start gap-1 px-4 py-3 bg-gradient-to-br from-white/90 to-white/60 dark:from-[#0d0436]/95 dark:to-[#05011a]/80 backdrop-blur-md border border-white/60 dark:border-fuchsia-900/40 rounded-2xl shadow-lg shadow-fuchsia-900/10 hover:shadow-fuchsia-900/20 transition-all duration-300 pointer-events-auto scale-[0.85] md:scale-90 origin-bottom-left">
      <div className="flex items-center gap-2 mb-0.5">
        <Clock size={14} className="text-fuchsia-500 animate-pulse" />
        <span className="text-[10px] font-bold tracking-widest uppercase text-slate-500 dark:text-slate-400">
           {language === 'bn' ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh'}
        </span>
      </div>
      
      <div className="flex flex-col">
        <div className="text-[11px] text-slate-700 dark:text-slate-200 font-bold uppercase tracking-wider mb-1">
          {dateFormatter.format(time)}
        </div>
        <div className="text-lg font-mono font-bold text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-600 to-purple-600 dark:from-fuchsia-400 dark:to-purple-400 tracking-tight leading-none">
          {timeFormatter.format(time)}
        </div>
      </div>
    </div>
  );
};



const radarData = [
  { subject: 'Quranic Studies', A: 95, fullMark: 100 },
  { subject: 'Full-stack Dev', A: 85, fullMark: 100 },
  { subject: 'IT Operations', A: 90, fullMark: 100 },
  { subject: 'Graphics Design', A: 80, fullMark: 100 },
  { subject: 'Teaching', A: 95, fullMark: 100 },
  { subject: 'Management', A: 85, fullMark: 100 },
];


// --- Animated Counter Component ---
const AnimatedCounter = ({ from, to, duration = 2 }: { from: number, to: number, duration?: number }) => {
  const nodeRef = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(nodeRef, { once: true });

  React.useEffect(() => {
    if (inView) {
      const controls = animate(from, to, {
        duration,
        onUpdate(value) {
          if (nodeRef.current) {
            nodeRef.current.textContent = value.toFixed(0);
          }
        },
      });
      return () => controls.stop();
    }
  }, [from, to, duration, inView]);

  return <span ref={nodeRef}>{from}</span>;
};

// --- Typewriter Hook ---



const tData = {
  en: {
    hero: {
      roles: [
        'Quran Reciter',
        'Quran & Tajweed Instructor',
        'Islamic Religious & Moral Instructor',
        'Corporate Admin & Operations Professional',
        'AI Agent Integrator & Custom GPT Builder',
        'Social Media & Digital Marketing Specialist',
        'AI Driven Graphics Designer',
        'AI Driven Full-Stack Web Engineer'
      ],
      downloadCV: "Download Resume",
      printPortfolio: "Print Portfolio",
      exploreProfile: "Explore Profile",
      viewProfile: "View Profile",
      name: "AL AMIN",
      greeting: "I'M",
      subtitle: "Delivering professional excellence across Islamic instruction, IT management, and digital engineering."
    },
    nav: {
      letsTalk: "LET'S TALK", available: "Available"
    },
    profile: {
      subtitle: "Discover",
      title: "Profile & Highlights",
      personalInfo: "Personal Info",
      email: "Email",
      phone: "Phone / WhatsApp",
      location: "Location",
      locValue: "Dhaka, Bangladesh",
      aboutMe: "About Me",
      aboutTexts: [
        "I am Al Amin, a Native Bengali speaker and a <strong>Hafez of the Holy Quran</strong> with a strong academic background in Al-Quran & Islamic Studies from Islamic Arabic University, Dhaka, Bangladesh.",
        "I have over <strong>6 years of professional experience</strong> as Admin, Head Teacher, and Accountant in various Islamic educational institutions in Dhaka, alongside teaching Quran and Islamic basic knowledge as a dedicated instructor.",
        "Currently serving as a <strong>Manager – Admin & IT Operations</strong>, I specialize in IT infrastructure, system administration, organizational operations, and security management, combined with strong expertise in digital tools, LMS platforms, and office automation systems.",
        "I also possess practical skills in Quran recitation, Tajweed, teaching, graphics design, website development, networking, and <strong>AI-powered productivity tools</strong>."
      ],
      yearsExp: "6+",
      yearsText: "Years Experience",
      projects: "12+",
      projectsText: "Projects Completed", multiFunc: "Multi-Functional", expertiseFields: "Expertise Fields", techAndAdmin: "Technical & Administrative Expertise", name: "Al Amin", openToCollab: "I am currently open to new opportunities and collaborations. Feel free to reach out!", dob: "Date of Birth", dobValue: "07/05/1998 (Chandpur)", maritalStatus: "Marital Status", maritalStatusValue: "Married", website: "Website", highlights: "Career Highlights"
    },
    resume: {
      subtitle: "Journey",
      title: "Professional Resume",
      experience: "Professional Experience",
      education: "Education Background"
    },
    journey: {
      subtitle: "Milestones",
      title: "Learning & Certification",
      courses: "Professional Training",
      learningSkills: "Learning & Tech Stack"
    },
    
    trainings: {
      subtitle: "Upskilling",
      title: "Training | Course | Bootcamp",
      list: [
        { name: "Professional Graphic Design Course", institution: "Creative IT Institute", duration: "6 Months, Apr.2023 - Oct.2023", loc: "Uttara, Dhaka" },
        { name: "Advanced Meta Marketing Bootcamp", institution: "Step Up Marketing Consultancy Firm", duration: "2024", loc: "Online/Dhaka" },
        { name: "Imam Refresher & Training Course", institution: "Islamic Foundation Bangladesh", duration: "2 Months, Jan.2020", loc: "Agargaon, Dhaka" },
        { name: "Teachers Training In Tajweed, Qurat & Hifzul Quran", institution: "Markazut Tahfiz Foundation", duration: "1.5 Months, Jan.2016", loc: "Jatrabari, Dhaka" },
        { name: "Professional Software & Office Management", institution: "Computer World, Bangladesh", duration: "6 Months, Jan.2018", loc: "Mirpur, Dhaka" }
      ]
    },
    skills: {
      subtitle: "Capabilities",
      title: "Skills Matrix",
      domain: "Domain Expertise",
      core: "Core Competencies",
      coreSkills: [
        "Quran Recitation", "Advance Tajweed", "Teaching Activity", 
        "Motivational Speech", "Institution Manage", "Social & Streaming", 
        "Software Manage", "eLearning, eSecurity", "Creativity & Solving", "Computing & ICT"
      ]
    },
    projects: {
      subtitle: "Portfolio",
      title: "Featured Projects",
      totalRepos: "Total Repositories",
      totalStars: "Total Stars",
      hoursCoding: "Hours Coding",
      all: "ALL",
      liveDemo: "Live Demo",
      sourceCode: "Source Code",
      lifecycle: "Development Lifecycle",
      concept: "Concept & Ideation",
      conceptDesc: "Gathering requirements, researching architecture, and outlining database schema for optimal scale.",
      prototyping: "Prototyping & UI Design",
      prototypingDesc: "Designing clean, responsive user interfaces using Tailwind CSS and interactive wireframes.",
      fullstack: "Full-Stack Implementation",
      fullstackDesc: "Building API layers, implementing business logic in Node.js, and integrating frontend views with React.",
      deployment: "Deployment & Optimization",
      deploymentDesc: "Containerizing applications, setting up CI/CD pipelines, and ensuring zero-downtime deployment."
    },
    github: {
      title: "GitHub Contribution Activity",
      subtitle: "Ongoing Full-Stack Journey",
      less: "Less",
      more: "More"
    },
    testimonials: {
      subtitle: "Feedback",
      title: "Client & Student Reviews"
    },
    contact: {
      subtitle: "Connect",
      title: "Get in Touch",
      sendMessage: "Send a Message",
      processSend: "Process & Send",
      firstName: "First Name",
      lastName: "Last Name",
      emailAddr: "Email Address",
      message: "Message", description: "Whether you're looking for Islamic instruction, IT consultation, or professional administrative support, feel free to reach out. Open to new projects and professional opportunities.", directCall: "Direct Call / WhatsApp", emailInq: "Email inquiries", socialWeb: "Social & Web"
    },
    footer: {
      designed: "DESIGNED WITH PROFESSIONAL INTEGRITY",
      rights: "All rights reserved.",
      role: "Hafez, Instructor & IT Professional"
    },
    experiences: [
      { 
        role: "Manager - Admin & IT Operations", 
        company: "Heading-West Immigration Services Inc.", 
        period: "Jul.2023 - Present", 
        location: "Uttara, {currentLangData.profile.locValue}",
        desc: "Specialized in IT infrastructure, security, operations, and organizational administration." 
      },
      { 
        role: "Admin & Head Teacher in Quran & Religious Studies", 
        company: "Iqra Ideal Madrasah", 
        period: "Oct.2020 - Jan.2023", 
        location: "Khilgaon, {currentLangData.profile.locValue}",
        desc: "Administered the institution and led Quranic studies curriculum." 
      },
      { 
        role: "Admin & Head Teacher in Quran & Religious Studies", 
        company: "Alquran Academy", 
        period: "Nov.2018 - Jan.2020", 
        location: "Mirpur, {currentLangData.profile.locValue}",
        desc: "Managed academic administration and taught fundamental religious studies." 
      },
      { 
        role: "Imam II (Tarawih Imam)", 
        company: "Baitush Sharp Jam-e-Mosque", 
        period: "Jun.2016 - Jul.2018", 
        location: "Mirpur, {currentLangData.profile.locValue}",
        desc: "Served as Tarawih Imam alongside regular prayer responsibilities." 
      }
    ],
    education: [
      { 
        degree: "Master's Degree in Al-Quran & Islamic Studies", 
        institution: "Darunnazat SKM (Islamic Arabic University)", 
        period: "2022 - 2024", 
        location: "Demra, Dhaka" 
      },
      { 
        degree: "Bachelor's Degree in Al-Quran & Islamic Studies", 
        institution: "Darunnazat SKM (Islamic Arabic University)", 
        period: "2017 - 2022", 
        location: "Demra, Dhaka" 
      },
      { 
        degree: "Alim (Higher Secondary Certificate) in General / Arts", 
        institution: "Shah Ali Kamil Madrasah", 
        period: "Jul.2014 - Dec.2016", 
        location: "Mirpur, Dhaka" 
      },
      { 
        degree: "Dakhil (Secondary School Certificate) in General / Arts", 
        institution: "Munshirhat EHI Alim Madrasah", 
        period: "Jan.2012 - Mar.2014", 
        location: "Faridgonj, Chandpur" 
      },
      { 
        degree: "Hifzul Quran (Memorize the Holy Quran)", 
        institution: "Darul Ihsan Trust & Darul Uloom Dhaka", 
        period: "Jul.2007 - Jun.2011", 
        location: "Saver & Mirpur, Dhaka" 
      }
    ],
    projectsList: [
      { 
        title: "BPL Dream (SPA)", 
        desc: "A responsive single-page application for player selection and validation system built with React, Tailwind, and DaisyUI.",
        tech: ["React", "TailwindCSS", "DaisyUI"],
        github: "#",
        live: "#"
      },
      { 
        title: "Countries Explorer", 
        desc: "Interactive web app integrating REST APIs to display country details with dynamic filtering, dark mode, and state management.",
        tech: ["React", "REST API", "Recharts"],
        github: "#",
        live: "#"
      },
      { 
        title: "AI-Powered Course Dashboard", 
        desc: "A modern full-stack application featuring role-based access control, secure authentication, and a clean UI.",
        tech: ["Next.js", "Node.js", "MongoDB"],
        github: "#",
        live: "#"
      }
    ],
    testimonialsList: [
      { name: "Rafiqul Islam", role: "Quran Student", quote: "Al Amin's Tajweed instruction is incredibly clear and patient. My recitation has improved immensely under his guidance." },
      { name: "Sarah Ahmed", role: "Client", quote: "His IT support is flawless. Resolved our server issues quickly and set up an efficient workflow for our entire team." },
      { name: "Mahmud Hasan", role: "Parent", quote: "A dedicated teacher who truly cares about his students' spiritual and academic growth. Highly recommended." }
    ]
  },
  bn: {
    hero: {
      roles: [
        'কুরআন তিলাওয়াতকারী',
        'কুরআন ও তাজবীদ প্রশিক্ষক',
        'ইসলামিক ধর্মীয় ও নৈতিক প্রশিক্ষক',
        'কর্পোরেট অ্যাডমিন এবং অপারেশন প্রফেশনাল',
        'এআই এজেন্ট ইন্টিগ্রেটর এবং কাস্টম জিপিটি বিল্ডার',
        'সোশ্যাল মিডিয়া ও ডিজিটাল মার্কেটিং স্পেশালিস্ট',
        'এআই চালিত গ্রাফিক্স ডিজাইনার',
        'এআই চালিত ফুল-স্ট্যাক ওয়েব ইঞ্জিনিয়ার'
      ],
      downloadCV: "রিজিউমি ডাউনলোড",
      printPortfolio: "পোর্টফোলিও প্রিন্ট",
      exploreProfile: "প্রোফাইল দেখুন",
      viewProfile: "প্রোফাইল দেখুন",
      name: "আল আমিন",
      greeting: "আমি",
      subtitle: "ইসলামিক নির্দেশনা, আইটি ম্যানেজমেন্ট এবং ডিজিটাল ইঞ্জিনিয়ারিংয়ে পেশাদারিত্ব প্রদান করছি।"
    },
    nav: {
      letsTalk: "যোগাযোগ", available: "উন্মুক্ত"
    },
    profile: {
      subtitle: "আবিষ্কার",
      title: "প্রোফাইল ও হাইলাইটস",
      personalInfo: "ব্যক্তিগত তথ্য",
      email: "ইমেইল",
      phone: "ফোন / হোয়াটসঅ্যাপ",
      location: "অবস্থান",
      locValue: "ঢাকা, বাংলাদেশ",
      aboutMe: "আমার সম্পর্কে",
      aboutTexts: [
        "আমি আল আমিন, একজন নেটিভ বাংলা ভাষাভাষী এবং <strong>কুরআনের হাফেজ</strong>, ইসলামী আরবি বিশ্ববিদ্যালয়, ঢাকা থেকে আল-কুরআন ও ইসলামিক স্টাডিজে শক্তিশালী একাডেমিক ব্যাকগ্রাউন্ড রয়েছে।",
        "ঢাকায় বিভিন্ন ইসলামী শিক্ষা প্রতিষ্ঠানে অ্যাডমিন, প্রধান শিক্ষক এবং হিসাবরক্ষক হিসেবে আমার <strong>৬ বছরেরও বেশি পেশাদার অভিজ্ঞতা</strong> রয়েছে, পাশাপাশি একজন নিবেদিত প্রশিক্ষক হিসেবে কুরআন এবং ইসলামী মৌলিক জ্ঞান শিক্ষাদান করছি।",
        "বর্তমানে <strong>ম্যানেজার - অ্যাডমিন এবং আইটি অপারেশনস</strong> হিসেবে কর্মরত আছি। আইটি পরিকাঠামো, সিস্টেম অ্যাডমিনিস্ট্রেশন, প্রাতিষ্ঠানিক অপারেশন এবং সিকিউরিটি ম্যানেজমেন্টে আমার বিশেষ দক্ষতা রয়েছে, যার সাথে ডিজিটাল টুলস, এলএমএস প্ল্যাটফর্ম এবং অফিস অটোমেশন সিস্টেমে আমার শক্তিশালী দক্ষতা রয়েছে।",
        "আমি কুরআন তেলাওয়াত, তাজবীদ, শিক্ষাদান, গ্রাফিক্স ডিজাইন, ওয়েবসাইট ডেভেলপমেন্ট, নেটওয়ার্কিং এবং <strong>এআই-চালিত প্রোডাক্টিভিটি টুলস</strong>-এ ব্যবহারিক দক্ষতারও অধিকারী।"
      ],
      yearsExp: "৬+",
      yearsText: "বছরের অভিজ্ঞতা",
      projects: "১২+",
      projectsText: "প্রজেক্ট সম্পন্ন", multiFunc: "মাল্টি-ফাংশনাল", expertiseFields: "দক্ষতার ক্ষেত্রসমূহ", techAndAdmin: "প্রযুক্তিগত ও প্রশাসনিক দক্ষতা", name: "আল আমিন", openToCollab: "আমি বর্তমানে নতুন সুযোগ এবং সহযোগিতার জন্য উন্মুক্ত। নির্দ্বিধায় যোগাযোগ করুন!", dob: "জন্ম তারিখ", dobValue: "০৭/০৫/১৯৯৮ (চাঁদপুর)", maritalStatus: "বৈবাহিক অবস্থা", maritalStatusValue: "বিবাহিত", website: "ওয়েবসাইট", highlights: "ক্যারিয়ার হাইলাইটস"
    },
    resume: {
      subtitle: "যাত্রা",
      title: "পেশাদার রেজুমে",
      experience: "পেশাদার অভিজ্ঞতা",
      education: "শিক্ষাগত যোগ্যতা"
    },
    journey: {
      subtitle: "মাইলস্টোনস",
      title: "লার্নিং ও সার্টিফিকেশন",
      courses: "পেশাদার প্রশিক্ষণ",
      learningSkills: "লার্নিং ও টেক স্ট্যাক"
    },

    trainings: {
      subtitle: "দক্ষতা বৃদ্ধি",
      title: "ট্রেনিং | কোর্স | বুটক্যাম্প",
      list: [
        { name: "প্রফেশনাল গ্রাফিক ডিজাইন কোর্স", institution: "ক্রিয়েটিভ আইটি ইনস্টিটিউট", duration: "৬ মাস, এপ্রিল ২০২৩ - অক্টোবর ২০২৩", loc: "উত্তরা, ঢাকা" },
        { name: "অ্যাডভান্স মেটা মার্কেটিং বুটক্যাম্প", institution: "স্টেপ আপ মার্কেটিং কনসালটেন্সি ফার্ম", duration: "২০২৪", loc: "অনলাইন/ঢাকা" },
        { name: "ইমাম রিফ্রেশার ও ট্রেনিং কোর্স", institution: "ইসলামিক ফাউন্ডেশন বাংলাদেশ", duration: "২ মাস, জানুয়ারি ২০২০", loc: "আগারগাঁও, ঢাকা" },
        { name: "তাজবীদ, ক্বিরাত ও হিফজুল কুরআনে শিক্ষক প্রশিক্ষণ", institution: "মারকাজুত তাহফিজ ফাউন্ডেশন", duration: "১.৫ মাস, জানুয়ারি ২০১৬", loc: "যাত্রাবাড়ী, ঢাকা" },
        { name: "প্রফেশনাল সফটওয়্যার ও অফিস ম্যানেজমেন্ট", institution: "কম্পিউটার ওয়ার্ল্ড, বাংলাদেশ", duration: "৬ মাস, জানুয়ারি ২০১৮", loc: "মিরপুর, ঢাকা" }
      ]
    },
    skills: {
      subtitle: "সক্ষমতা",
      title: "স্কিল ম্যাট্রিক্স",
      domain: "ডোমেইন এক্সপার্টিজ",
      core: "কোর কম্পিটেন্সি",
      coreSkills: [
        "কুরআন তেলাওয়াত", "অ্যাডভান্স তাজবীদ", "শিক্ষাদান কার্যক্রম", 
        "মোটিভেশনাল স্পিচ", "প্রতিষ্ঠান পরিচালনা", "সোশ্যাল ও স্ট্রিমিং", 
        "সফটওয়্যার পরিচালনা", "ই-লার্নিং, ই-সিকিউরিটি", "সৃজনশীলতা ও সমস্যা সমাধান", "কম্পিউটিং এবং আইসিটি"
      ]
    },
    projects: {
      subtitle: "পোর্টফোলিও",
      title: "ফিচার্ড প্রজেক্টস",
      totalRepos: "মোট রিপোজিটরি",
      totalStars: "মোট স্টার",
      hoursCoding: "কোডিং ঘন্টা",
      all: "সবগুলো",
      liveDemo: "লাইভ ডেমো",
      sourceCode: "সোর্স কোড",
      lifecycle: "ডেভেলপমেন্ট লাইফসাইকেল",
      concept: "ধারণা ও আইডিয়েশন",
      conceptDesc: "সর্বোত্তম স্কেলের জন্য প্রয়োজনীয়তা সংগ্রহ করা, আর্কিটেকচার নিয়ে গবেষণা করা এবং ডেটাবেস স্কিমা আউটলাইন করা।",
      prototyping: "প্রোটোটাইপিং ও ইউআই ডিজাইন",
      prototypingDesc: "টেইলউইন্ড সিএসএস এবং ইন্টারেক্টিভ ওয়্যারফ্রেম ব্যবহার করে ক্লিন, রেসপন্সিভ ইউজার ইন্টারফেস ডিজাইন করা।",
      fullstack: "ফুল-স্ট্যাক বাস্তবায়ন",
      fullstackDesc: "এপিআই লেয়ার তৈরি করা, Node.js এ বিজনেস লজিক ইমপ্লিমেন্ট করা এবং React এর সাথে ফ্রন্টএন্ড ভিউ ইন্টিগ্রেট করা।",
      deployment: "ডিপ্লয়মেন্ট ও অপ্টিমাইজেশন",
      deploymentDesc: "অ্যাপ্লিকেশন কনটেইনারাইজ করা, সিআই/সিডি পাইপলাইন সেটআপ করা এবং জিরো-ডাউনটাইম ডিপ্লয়মেন্ট নিশ্চিত করা।"
    },
    github: {
      title: "গিটহাব কন্ট্রিবিউশন অ্যাক্টিভিটি",
      subtitle: "চলমান ফুল-স্ট্যাক যাত্রা",
      less: "কম",
      more: "বেশি"
    },
    testimonials: {
      subtitle: "মতামত",
      title: "ক্লায়েন্ট ও স্টুডেন্ট রিভিউ"
    },
    contact: {
      subtitle: "সংযোগ",
      title: "যোগাযোগ করুন",
      sendMessage: "বার্তা পাঠান",
      processSend: "প্রক্রিয়া ও পাঠান",
      firstName: "প্রথম নাম",
      lastName: "শেষ নাম",
      emailAddr: "ইমেইল ঠিকানা",
      message: "বার্তা", description: "আপনি ইসলামিক নির্দেশনা, আইটি পরামর্শ, বা পেশাদার প্রশাসনিক সহায়তা খুঁজছেন কিনা, নির্দ্বিধায় যোগাযোগ করুন। নতুন প্রকল্প এবং পেশাদার সুযোগের জন্য উন্মুক্ত।", directCall: "সরাসরি কল / হোয়াটসঅ্যাপ", emailInq: "ইমেইল অনুসন্ধান", socialWeb: "সোশ্যাল ও ওয়েব"
    },
    footer: {
      designed: "পেশাদার সততার সাথে ডিজাইন করা হয়েছে",
      rights: "সর্বস্বত্ব সংরক্ষিত।"
    },
    experiences: [
      { 
        role: "ম্যানেজার - অ্যাডমিন এবং আইটি অপারেশনস", 
        company: "Heading-West Immigration Services Inc.", 
        period: "জুলাই ২০২৩ - বর্তমান", 
        location: "উত্তরা, ঢাকা, বাংলাদেশ",
        desc: "আইটি ইনফ্রাস্ট্রাকচার, সিকিউরিটি, অপারেশন এবং প্রাতিষ্ঠানিক প্রশাসনে বিশেষ পারদর্শী।" 
      },
      { 
        role: "অ্যাডমিন ও প্রধান শিক্ষক (কুরআন ও ধর্মীয় শিক্ষা)", 
        company: "ইকরা আইডিয়াল মাদ্রাসা", 
        period: "অক্টোবর ২০২০ - জানুয়ারি ২০২৩", 
        location: "খিলগাঁও, ঢাকা, বাংলাদেশ",
        desc: "প্রতিষ্ঠান পরিচালনা এবং কুরআন অধ্যয়নের পাঠ্যক্রম পরিচালনা।" 
      },
      { 
        role: "অ্যাডমিন ও প্রধান শিক্ষক (কুরআন ও ধর্মীয় শিক্ষা)", 
        company: "আল কুরআন একাডেমি", 
        period: "নভেম্বর ২০১৮ - জানুয়ারি ২০২০", 
        location: "মিরপুর, ঢাকা, বাংলাদেশ",
        desc: "একাডেমিক প্রশাসন পরিচালনা এবং মৌলিক ধর্মীয় অধ্যয়ন শেখানো।" 
      },
      { 
        role: "ইমাম ২ (তারাবীহ ইমাম)", 
        company: "বায়তুশ শারফ জামে মসজিদ", 
        period: "জুন ২০১৬ - জুলাই ২০১৮", 
        location: "মিরপুর, ঢাকা, বাংলাদেশ",
        desc: "নিয়মিত প্রার্থনার দায়িত্বের পাশাপাশি তারাবীহ ইমাম হিসেবে দায়িত্ব পালন।" 
      }
    ],
    education: [
      { 
        degree: "মাস্টার্স ডিগ্রি (আল-কুরআন ও ইসলামিক স্টাডিজ)", 
        institution: "দারুন্নাজাত এসকেএম (ইসলামিক আরবি বিশ্ববিদ্যালয়)", 
        period: "২০২২ - ২০২৪", 
        location: "ডেমরা, ঢাকা" 
      },
      { 
        degree: "স্নাতক ডিগ্রি (আল-কুরআন ও ইসলামিক স্টাডিজ)", 
        institution: "দারুন্নাজাত এসকেএম (ইসলামিক আরবি বিশ্ববিদ্যালয়)", 
        period: "২০১৭ - ২০২২", 
        location: "ডেমরা, ঢাকা" 
      },
      { 
        degree: "আলিম (উচ্চ মাধ্যমিক সার্টিফিকেট) সাধারণ/কলা", 
        institution: "শাহ আলী কামিল মাদ্রাসা", 
        period: "জুলাই ২০১৪ - ডিসেম্বর ২০১৬", 
        location: "মিরপুর, ঢাকা" 
      },
      { 
        degree: "দাখিল (মাধ্যমিক স্কুল সার্টিফিকেট) সাধারণ/কলা", 
        institution: "মুন্সিরহাট ইএইচআই আলিম মাদ্রাসা", 
        period: "জানুয়ারি ২০১২ - মার্চ ২০১৪", 
        location: "ফরিদগঞ্জ, চাঁদপুর" 
      },
      { 
        degree: "হিফজুল কুরআন (কুরআন মুখস্থ করা)", 
        institution: "দারুল ইহসান ট্রাস্ট এবং দারুল উলূম ঢাকা", 
        period: "জুলাই ২০০৭ - জুন ২০১১", 
        location: "সাভার ও মিরপুর, ঢাকা" 
      }
    ],
    projectsList: [
      { 
        title: "বিপিএল ড্রিম (SPA)", 
        desc: "রিঅ্যাক্ট, টেইলউইন্ড এবং ডেইজিইউআই দিয়ে তৈরি প্লেয়ার সিলেকশন এবং ভ্যালিডেশন সিস্টেমের জন্য একটি রেসপন্সিভ সিঙ্গেল-পেজ অ্যাপ্লিকেশন।",
        tech: ["React", "TailwindCSS", "DaisyUI"],
        github: "#",
        live: "#"
      },
      { 
        title: "কান্ট্রি এক্সপ্লোরার", 
        desc: "ডাইনামিক ফিল্টারিং, ডার্ক মোড এবং স্টেট ম্যানেজমেন্ট সহ দেশের বিবরণ প্রদর্শনের জন্য REST APIs সংহত করে ইন্টারেক্টিভ ওয়েব অ্যাপ।",
        tech: ["React", "REST API", "Recharts"],
        github: "#",
        live: "#"
      },
      { 
        title: "এআই-পাওয়ার্ড কোর্স ড্যাশবোর্ড", 
        desc: "রোল-ভিত্তিক অ্যাক্সেস কন্ট্রোল, নিরাপদ প্রমাণীকরণ এবং একটি ক্লিন ইউআই বৈশিষ্ট্যযুক্ত একটি আধুনিক ফুল-স্ট্যাক অ্যাপ্লিকেশন।",
        tech: ["Next.js", "Node.js", "MongoDB"],
        github: "#",
        live: "#"
      }
    ],
    testimonialsList: [
      { name: "রফিকুল ইসলাম", role: "কুরআনের ছাত্র", quote: "আল আমিনের তাজবীদের নির্দেশনা অবিশ্বাস্যভাবে স্পষ্ট এবং ধৈর্যশীল। উনার নির্দেশনায় আমার তেলাওয়াত ব্যাপক উন্নতি হয়েছে।" },
      { name: "সারা আহমেদ", role: "ক্লায়েন্ট", quote: "উনার আইটি সাপোর্ট ত্রুটিহীন। আমাদের সার্ভারের সমস্যা দ্রুত সমাধান করেছেন এবং আমাদের পুরো টিমের জন্য একটি কার্যকরী ওয়ার্কফ্লো সেট আপ করেছেন।" },
      { name: "মাহমুদ হাসান", role: "অভিভাবক", quote: "একজন নিবেদিতপ্রাণ শিক্ষক যিনি তার ছাত্রদের আধ্যাত্মিক ও শিক্ষাগত বৃদ্ধির ব্যাপারে সত্যই যত্নশীল। অত্যন্ত সুপারিশকৃত।" }
    ]
  }
};

// --- Data ---
const experiences = [
  { 
    role: "Manager - Admin & IT Operations", 
    company: "Heading-West Immigration Services Inc.", 
    period: "Jul.2023 - Present", 
    location: "Uttara, {currentLangData.profile.locValue}",
    desc: "Specialized in IT infrastructure, security, operations, and organizational administration." 
  },
  { 
    role: "Admin & Head Teacher in Quran & Religious Studies", 
    company: "Iqra Ideal Madrasah", 
    period: "Oct.2020 - Jan.2023", 
    location: "Khilgaon, {currentLangData.profile.locValue}",
    desc: "Administered the institution and led Quranic studies curriculum." 
  },
  { 
    role: "Admin & Head Teacher in Quran & Religious Studies", 
    company: "Alquran Academy", 
    period: "Nov.2018 - Jan.2020", 
    location: "Mirpur, {currentLangData.profile.locValue}",
    desc: "Managed academic administration and taught fundamental religious studies." 
  },
  { 
    role: "Imam II (Tarawih Imam)", 
    company: "Baitush Sharp Jam-e-Mosque", 
    period: "Jun.2016 - Jul.2018", 
    location: "Mirpur, {currentLangData.profile.locValue}",
    desc: "Served as Tarawih Imam alongside regular prayer responsibilities." 
  }
];

const education = [
  { 
    degree: "Master's Degree in Al-Quran & Islamic Studies", 
    institution: "Darunnazat SKM (Islamic Arabic University)", 
    period: "2022 - 2024", 
    location: "Demra, Dhaka" 
  },
  { 
    degree: "Bachelor's Degree in Al-Quran & Islamic Studies", 
    institution: "Darunnazat SKM (Islamic Arabic University)", 
    period: "2017 - 2022", 
    location: "Demra, Dhaka" 
  },
  { 
    degree: "Alim (Higher Secondary Certificate) in General / Arts", 
    institution: "Shah Ali Kamil Madrasah", 
    period: "Jul.2014 - Dec.2016", 
    location: "Mirpur, Dhaka" 
  },
  { 
    degree: "Dakhil (Secondary School Certificate) in General / Arts", 
    institution: "Munshirhat EHI Alim Madrasah", 
    period: "Jan.2012 - Mar.2014", 
    location: "Faridgonj, Chandpur" 
  },
  { 
    degree: "Hifzul Quran (Memorize the Holy Quran)", 
    institution: "Darul Ihsan Trust & Darul Uloom Dhaka", 
    period: "Jul.2007 - Jun.2011", 
    location: "Saver & Mirpur, Dhaka" 
  }
];

const courses = [
  { name: "Professional Graphic Design Course", institution: "Creative IT Institute", duration: "6 Months, Apr.2023 - Oct.2023", loc: "Uttara, Dhaka" },
  { name: "Imam Refresher & Training Course", institution: "Islamic Foundation Bangladesh", duration: "2 Months, Jan.2020", loc: "Agargaon, Dhaka" },
  { name: "Teachers Training In Tajweed, Qurat & Hifzul Quran", institution: "Markazut Tahfiz Foundation", duration: "1.5 Months, Jan.2016", loc: "Jatrabari, Dhaka" },
  { name: "Professional Software & Office Management", institution: "Computer World, Bangladesh", duration: "6 Months, Jan.2018", loc: "Mirpur, Dhaka" }
];

const learningSkills = [
  { name: "Frontend Engineering (React, Next.js, Tailwind CSS)", pct: 10, icon: MonitorPlay, color: "text-blue-400" },
  { name: "Backend APIs & Database (Node.js, Express, MongoDB)", pct: 8, icon: Database, color: "text-purple-400" },
  { name: "TypeScript & ES6+ Advanced Concepts", pct: 5, icon: Code, color: "text-indigo-400" },
  { name: "AI-Assisted Coding (Cursor, Agentic Dev, AI Tools)", pct: 10, icon: Sparkles, color: "text-fuchsia-400" },
  { name: "Authentication, Security & Payment Integration", pct: 5, icon: Zap, color: "text-pink-400" }
];

const skillBars = [
  {
    category: "Languages",
    skills: [
      { name: "Bangla", pct: 95 },
      { name: "English", pct: 55 },
      { name: "Arabic", pct: 45 }
    ]
  },
  {
    category: "AI Tools & Automation",
    skills: [
      { name: "Automation AI Systems", pct: 100 },
      { name: "Creative AI", pct: 95 },
      { name: "AI Prompt Engineering", pct: 90 },
      { name: "Generative AI", pct: 85 },
      { name: "Vibe Coding, AI Strategy", pct: 85 },
      { name: "Productivity AI", pct: 60 }
    ]
  },
  {
    category: "Software & Productivity",
    skills: [
      { name: "LMS & eSkooly", pct: 100 },
      { name: "Canva", pct: 95 },
      { name: "Google Workspace", pct: 90 },
      { name: "Office365", pct: 85 },
      { name: "System & Networking", pct: 85 },
      { name: "Adobe CC", pct: 60 }
    ]
  },
  {
    category: "Operating Systems",
    skills: [
      { name: "Android & iOS", pct: 100 },
      { name: "Windows & Mac OS", pct: 100 },
      { name: "Win & NAS Server", pct: 90 }
    ]
  }
];

const coreSkills = [
  "Quran Recitation", "Advance Tajweed", "Teaching Activity", 
  "Motivational Speech", "Institution Manage", "Social & Streaming", 
  "Software Manage", "eLearning, eSecurity", "Creativity & Solving", "Computing & ICT"
];

const testimonials = [
  { name: "Rafiqul Islam", role: "Quran Student", quote: "Al Amin's Tajweed instruction is incredibly clear and patient. My recitation has improved immensely under his guidance." },
  { name: "Sarah Ahmed", role: "Client", quote: "His IT support is flawless. Resolved our server issues quickly and set up an efficient workflow for our entire team." },
  { name: "Mahmud Hasan", role: "Parent", quote: "A dedicated teacher who truly cares about his students' spiritual and academic growth. Highly recommended." }
];

const projects = [
  { 
    title: "BPL Dream (SPA)", 
    desc: "A responsive single-page application for player selection and validation system built with React, Tailwind, and DaisyUI.",
    tech: ["React", "TailwindCSS", "DaisyUI"],
    github: "#",
    live: "#"
  },
  { 
    title: "Countries Explorer", 
    desc: "Interactive web app integrating REST APIs to display country details with dynamic filtering, dark mode, and state management.",
    tech: ["React", "REST API", "Recharts"],
    github: "#",
    live: "#"
  },
  { 
    title: "AI-Powered Course Dashboard", 
    desc: "A modern full-stack application featuring role-based access control, secure authentication, and a clean UI.",
    tech: ["Next.js", "Node.js", "MongoDB"],
    github: "#",
    live: "#"
  }
];

// --- Sub-components ---
const SectionHeading = ({ title, subtitle }: { title: string, subtitle: string }) => (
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
);


// --- GitHub Heatmap Component ---
const GithubHeatmap = ({ language }: { language: string }) => {
  const currentLangData = tData[language as keyof typeof tData];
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
    <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-4 mb-10">
          <div className="w-12 h-12 bg-fuchsia-900/20 flex items-center justify-center rounded-xl border border-fuchsia-200 dark:border-fuchsia-900/30">
            <Github size={24} className="text-fuchsia-500" />
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{currentLangData.github.title}</h2>
            <p className="text-sm font-bold tracking-widest text-slate-500 uppercase mt-1">{currentLangData.github.subtitle}</p>
          </div>
        </div>
        
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl overflow-x-auto">
          <div className="min-w-[800px]">
            <div className="flex gap-1">
              {weeks.map((week, i) => (
                <div key={i} className="flex flex-col gap-1">
                  {week.map((day, j) => (
                    <div 
                      key={j} 
                      className={`w-3 h-3 rounded-sm ${getColor(day)} hover:ring-1 hover:ring-fuchsia-300 transition-all cursor-pointer`}
                      title={`${day * 3} contributions`}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-end gap-2 text-xs font-bold text-slate-500">
              {currentLangData.github.less}
              <div className="w-3 h-3 rounded-sm bg-slate-200 dark:bg-slate-800/50" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-900/40" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-700/60" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-500/80" />
              <div className="w-3 h-3 rounded-sm bg-fuchsia-400" />
              {currentLangData.github.more}
            </div>
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
};

// --- Main App Component ---




const RoleCarousel = ({ roles }: { roles: string[] }) => {
  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % roles.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [roles]);

  return (
    <div className="h-16 sm:h-12 w-full flex justify-center items-center relative overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          className="absolute w-full text-center text-fuchsia-500 font-bold px-4 leading-tight text-lg md:text-xl"
        >
          {roles[index]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};



const Marquee = ({ items }: { items: string[] }) => {
  return (
    <div className="relative flex overflow-hidden w-full select-none" style={{ maskImage: 'linear-gradient(to right, transparent, black 10%, black 90%, transparent)' }}>
      <motion.div
        animate={{ x: ["0%", "-50%"] }}
        transition={{
          repeat: Infinity,
          ease: "linear",
          duration: 30,
        }}
        className="flex shrink-0 gap-3"
      >
        {[...items, ...items, ...items, ...items].map((item, i) => (
          <span key={i} className="px-4 py-2 bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-800/50 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 rounded-lg flex items-center gap-2 hover:border-fuchsia-300 dark:border-fuchsia-500/50 transition-colors whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500 shrink-0"></span>
            {item}
          </span>
        ))}
      </motion.div>
    </div>
  );
};



const HoverGlowBackground = () => (
  <>
    <div className="absolute -right-10 -top-10 w-32 h-32 bg-fuchsia-500/5 rounded-full blur-2xl group-hover:bg-fuchsia-500/20 transition-all duration-700 pointer-events-none z-0"></div>
    <div className="absolute right-0 bottom-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/20 transition-all duration-700 pointer-events-none z-0"></div>
  </>
);

const Spotlight = () => {
  const [mousePosition, setMousePosition] = React.useState({ x: -1000, y: -1000 });
  
  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-300"
      style={{
        background: `radial-gradient(600px circle at ${mousePosition.x}px ${mousePosition.y}px, rgba(217, 70, 239, 0.08), transparent 40%)`,
      }}
    />
  );
};



const WhatsAppWidget = ({ currentLangData, language }: { currentLangData: any, language: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  const phoneNumber = "8801850539299";
  
  const templates = language === "bn" ? [
    "আসসালামু আলাইকুম, আমি আপনার সার্ভিস সম্পর্কে জানতে চাই।",
    "আমি আপনার সাথে একটি প্রজেক্ট নিয়ে আলোচনা করতে চাই।",
    "আপনার কনসালটেন্সি ফি কত?",
    "আমার আইটি সাপোর্ট প্রয়োজন।"
  ] : [
    "Assalamu Alaikum, I want to know about your services.",
    "I would like to discuss a project with you.",
    "What is your consultancy fee?",
    "I need IT support."
  ];

  const handleTemplateClick = (text: string) => {
    window.open(`https://wa.me/${phoneNumber}?text=${encodeURIComponent(text)}`, "_blank");
    setIsOpen(false);
  };

  return (
    <div className="flex flex-col items-end pointer-events-auto">
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl p-4 shadow-xl shadow-fuchsia-900/10 w-72"
          >
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <MessageCircle size={18} className="text-green-500" />
              <span className="font-bold text-slate-800 dark:text-white text-sm">
                {language === "bn" ? "কিভাবে সাহায্য করতে পারি?" : "How can I help you?"}
              </span>
            </div>
            <div className="space-y-2">
              {templates.map((text, i) => (
                <button 
                  key={i}
                  onClick={() => handleTemplateClick(text)}
                  className="w-full text-left text-xs bg-slate-50 dark:bg-[#05011a] hover:bg-green-50 dark:hover:bg-green-900/20 text-slate-700 dark:text-slate-300 hover:text-green-600 dark:hover:text-green-400 p-2 rounded-lg transition-colors border border-transparent hover:border-green-200 dark:hover:border-green-900/50"
                >
                  {text}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-[#25D366] hover:bg-[#1ebd5a] text-white rounded-full flex items-center justify-center shadow-lg shadow-green-500/30 transition-transform hover:scale-110 active:scale-95 shrink-0"
      >
        {isOpen ? <X size={24} /> : (
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="currentColor" viewBox="0 0 16 16">
            <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232"/>
          </svg>
        )}
      </button>
    </div>
  );
};

const AiChatbotWidget = ({ currentLangData, language }: { currentLangData: any, language: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{role: 'user'|'bot', text: string}[]>([
    { role: 'bot', text: language === 'bn' ? 'আসসালামু আলাইকুম! আমি আল আমিনের এআই অ্যাসিস্ট্যান্ট। আমি আপনাকে কীভাবে সাহায্য করতে পারি?' : 'Assalamu Alaikum! I am Al Amin\'s AI Assistant. How can I help you?' }
  ]);
  const [input, setInput] = useState('');

  const suggestions = language === 'bn' ? [
    'আপনার সার্ভিসগুলো কী কী?',
    'কনসালটেন্সি ফি কত?',
    'আপনার সাথে কীভাবে যোগাযোগ করব?'
  ] : [
    'What services do you offer?',
    'What is your consultancy fee?',
    'How can I contact you?'
  ];

  const handleSend = (textOverride?: string) => {
    const textToSend = textOverride || input;
    if (!textToSend.trim()) return;
    setMessages(prev => [...prev, { role: 'user', text: textToSend }]);
    if (!textOverride) setInput('');
    
    setTimeout(() => {
      let reply = language === 'bn' ? 'দুঃখিত, আমি বর্তমানে শুধু সাধারণ তথ্যের জন্য প্রোগ্রাম করা। আপনার যদি বিশেষ কিছু জানার থাকে তবে অনুগ্রহ করে WhatsApp এ যোগাযোগ করুন।' : 'Sorry, I am currently programmed for basic info only. If you need specific details, please contact via WhatsApp.';
      const lowerInput = textToSend.toLowerCase();
      if (lowerInput.includes('fee') || lowerInput.includes('ফি')) {
         reply = language === 'bn' ? 'আমার কনসালটেন্সি ফি সাধারণত সেবার উপর নির্ভর করে। বিস্তারিত জানতে WhatsApp এ মেসেজ দিন।' : 'My consultancy fee depends on the service. Please message on WhatsApp for details.';
      } else if (lowerInput.includes('skill') || lowerInput.includes('দক্ষতা') || lowerInput.includes('skil') || lowerInput.includes('সার্ভিস') || lowerInput.includes('service')) {
         reply = language === 'bn' ? 'আমি ফুল স্ট্যাক ওয়েব ডেভেলপমেন্ট, আইটি ম্যানেজমেন্ট এবং ইসলামিক নির্দেশনায় দক্ষ এবং এ বিষয়ক সার্ভিস প্রদান করি।' : 'I am skilled in Full-Stack Web Development, IT Management, and Islamic Instruction and provide related services.';
      } else if (lowerInput.includes('hello') || lowerInput.includes('hi') || lowerInput.includes('সালাম')) {
         reply = language === 'bn' ? 'ওয়ালাইকুম আসসালাম! বলুন কীভাবে সহায়তা করতে পারি?' : 'Hello! How can I assist you today?';
      } else if (lowerInput.includes('contact') || lowerInput.includes('যোগাযোগ')) {
         reply = language === 'bn' ? 'আপনি আমার সাথে সরাসরি WhatsApp (+8801850539299) অথবা Email (alaminbd7598@gmail.com) এর মাধ্যমে যোগাযোগ করতে পারেন।' : 'You can contact me directly via WhatsApp (+8801850539299) or Email (alaminbd7598@gmail.com).';
      }
      setMessages(prev => [...prev, { role: 'bot', text: reply }]);
    }, 1000);
  };

  return (
    <div className="flex flex-col items-end pointer-events-auto">
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl shadow-xl shadow-fuchsia-900/10 w-80 overflow-hidden flex flex-col h-[26rem]"
          >
            <div className="flex items-center gap-2 p-4 bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white">
              <Sparkles size={18} />
              <span className="font-bold text-sm">
                {language === 'bn' ? 'এআই অ্যাসিস্ট্যান্ট' : 'AI Assistant'}
              </span>
              <button onClick={() => setIsOpen(false)} className="ml-auto hover:bg-white/20 p-1 rounded-md transition-colors">
                <X size={16} />
              </button>
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-[#05011a]">
              {messages.map((msg, idx) => (
                <div key={idx} className={'flex ' + (msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={(msg.role === 'user' ? 'bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white rounded-tr-sm shadow-md' : 'bg-white dark:bg-[#0d0436] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-tl-sm shadow-sm') + ' max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed'}>
                    {msg.text}
                  </div>
                </div>
              ))}
              
              {messages.length === 1 && (
                <div className="flex flex-col gap-2 mt-4 pt-2">
                  <span className="text-xs text-slate-400 dark:text-slate-500 font-medium px-1">
                    {language === 'bn' ? 'সাধারণ জিজ্ঞাসা:' : 'Suggested queries:'}
                  </span>
                  {suggestions.map((suggestion, idx) => (
                    <button 
                      key={idx}
                      onClick={() => handleSend(suggestion)}
                      className="text-left text-[12px] bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 hover:bg-fuchsia-50 dark:hover:bg-fuchsia-900/20 text-slate-700 dark:text-slate-300 hover:text-fuchsia-600 dark:hover:text-fuchsia-400 p-2 rounded-lg transition-colors shadow-sm"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            <div className="p-3 bg-white dark:bg-[#0d0436] border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <input 
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSend()}
                placeholder={language === 'bn' ? 'মেসেজ টাইপ করুন...' : 'Type a message...'}
                className="flex-1 bg-slate-100 dark:bg-[#05011a] border border-slate-200 dark:border-slate-800 rounded-full px-4 py-2 text-[13px] outline-none focus:border-fuchsia-500 dark:text-white"
              />
              <button 
                onClick={() => handleSend()}
                className="w-9 h-9 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity shadow-md"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-700 hover:to-purple-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-fuchsia-500/30 transition-transform hover:scale-110 active:scale-95 shrink-0"
      >
        {isOpen ? <X size={24} /> : <Sparkles size={28} />}
      </button>
    </div>
  );
};

export default function App() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true); // default to dark mode
  const [language, setLanguage] = useState<'en' | 'bn'>('en');
  const [fontSizeIndex, setFontSizeIndex] = useState(1); // 0 = Small, 1 = Normal, 2 = Large
  const [formData, setFormData] = useState({ firstName: '', lastName: '', email: '', message: '' });
  const [formErrors, setFormErrors] = useState({ firstName: '', lastName: '', email: '', message: '' });
  const [showScroll, setShowScroll] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  
  useEffect(() => {
    const sizes = ['14px', '16px', '18px'];
    document.documentElement.style.fontSize = sizes[fontSizeIndex];
  }, [fontSizeIndex]);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const [projectFilter, setProjectFilter] = useState('All');
  const allTechs = ['All', ...Array.from(new Set(projects.flatMap(p => p.tech)))];
  const filteredProjects = projectFilter === 'All' ? projects : projects.filter(p => p.tech.includes(projectFilter));
  
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });



  
  useEffect(() => {
    const checkScrollTop = () => {
      if (!showScroll && window.pageYOffset > 400) {
        setShowScroll(true);
      } else if (showScroll && window.pageYOffset <= 400) {
        setShowScroll(false);
      }
    };
    window.addEventListener('scroll', checkScrollTop);
    return () => window.removeEventListener('scroll', checkScrollTop);
  }, [showScroll]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const titles = [
    "Quran Reciter",
    "Islamic Instructor",
    "Corporate Operations Professional",
    "AI-Driven Full Stack Web Engineer"
  ];
  
  const currentLangData = tData[language as keyof typeof tData];

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  
  const validateForm = (e: React.FormEvent) => {
    e.preventDefault();
    let valid = true;
    const newErrors = { firstName: '', lastName: '', email: '', message: '' };
    
    if (!formData.firstName.trim()) {
        newErrors.firstName = language === 'en' ? 'First name is required' : 'নাম আবশ্যক';
        valid = false;
    }
    if (!formData.lastName.trim()) {
        newErrors.lastName = language === 'en' ? 'Last name is required' : 'পদবী আবশ্যক';
        valid = false;
    }
    if (!formData.email.trim()) {
        newErrors.email = language === 'en' ? 'Email is required' : 'ইমেইল আবশ্যক';
        valid = false;
    } else if (!/^[^s@]+@[^s@]+.[^s@]+$/.test(formData.email)) {
        newErrors.email = language === 'en' ? 'Invalid email format' : 'ইমেইল সঠিক নয়';
        valid = false;
    }
    if (!formData.message.trim()) {
        newErrors.message = language === 'en' ? 'Message is required' : 'বার্তা আবশ্যক';
        valid = false;
    }
    
    setFormErrors(newErrors);
    
    if (valid) {
        setToastMessage(language === 'en' ? 'Message sent successfully!' : 'সফলভাবে বার্তা পাঠানো হয়েছে!');
        setFormData({ firstName: '', lastName: '', email: '', message: '' });
    }
  };

  const content = {
    en: {
        nav: [
            { name: 'Home', href: '#home' },
            { name: 'Profile', href: '#profile' },
            { name: 'Journey', href: '#journey' },
            { name: 'Skills', href: '#skills' },
            { name: 'Projects', href: '#projects' },
            { name: 'Feedback', href: '#testimonials' }
        ],
        hero: {
            greeting: "I'm",
            cta: "{t.hero.cta}",
            subtitle: "{t.hero.subtitle}"
        }
    },
    bn: {
    hero: {
      roles: [
        'কুরআন তিলাওয়াতকারী',
        'কুরআন ও তাজবীদ প্রশিক্ষক',
        'ইসলামিক ধর্মীয় ও নৈতিক প্রশিক্ষক',
        'কর্পোরেট অ্যাডমিন এবং অপারেশন প্রফেশনাল',
        'এআই এজেন্ট ইন্টিগ্রেটর এবং কাস্টম জিপিটি বিল্ডার',
        'সোশ্যাল মিডিয়া ও ডিজিটাল মার্কেটিং স্পেশালিস্ট',
        'এআই চালিত গ্রাফিক্স ডিজাইনার',
        'এআই চালিত ফুল-স্ট্যাক ওয়েব ইঞ্জিনিয়ার'
      ],
      downloadCV: "রিজিউমি ডাউনলোড",
      printPortfolio: "পোর্টফোলিও প্রিন্ট",
      exploreProfile: "প্রোফাইল দেখুন",
      viewProfile: "প্রোফাইল দেখুন",
      name: "আল আমিন",
      greeting: "আমি",
      subtitle: "ইসলামিক নির্দেশনা, আইটি ম্যানেজমেন্ট এবং ডিজিটাল ইঞ্জিনিয়ারিংয়ে পেশাদারিত্ব প্রদান করছি।"
    },
    nav: [
            { name: 'হোম', href: '#home' },
            { name: 'প্রোফাইল', href: '#profile' },
            { name: 'যাত্রা', href: '#journey' },
            { name: 'দক্ষতা', href: '#skills' },
            { name: 'প্রজেক্ট', href: '#projects' },
            { name: 'মতামত', href: '#testimonials' }
        ],
        
    }
  };
  const t = content[language];


  const navLinks = [
    { name: 'Home', href: '#home' },
    { name: 'Profile', href: '#profile' },
    { name: 'Resume', href: '#resume' },
    { name: 'Journey', href: '#journey' },
    { name: 'Skills', href: '#skills' },
    { name: 'Projects', href: '#projects' },
    { name: 'Feedback', href: '#testimonials' },
    { name: 'Contact', href: '#contact' },
  ];

  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-[#030014] text-slate-800 dark:text-slate-200 selection:bg-fuchsia-500/30 selection:text-fuchsia-200 ${language === 'bn' ? 'font-bengali' : 'font-sans'}`}>
      
      <motion.div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-fuchsia-400 to-purple-600 z-[100] origin-left" style={{ scaleX }} />
      <DigitalClock language={language} />
      
      {/* Navigation */}
      <nav className={`fixed w-full z-50 transition-all duration-300 ${isScrolled ? 'bg-white dark:bg-[#05011a]/95 backdrop-blur-md border-b border-fuchsia-200 dark:border-fuchsia-900/30 py-4 shadow-lg' : 'bg-transparent py-6'}`}>
        <div className="max-w-6xl mx-auto px-6 flex justify-between items-center">
          <a href="#home" className="flex items-center gap-3">
            <div className="w-10 h-10 bg-fuchsia-600 rounded-lg flex items-center justify-center font-bold text-black text-xl overflow-hidden shrink-0 border border-fuchsia-300 dark:border-fuchsia-900/50">
              <img src={profileImg} alt="Al Amin" className="w-full h-full object-cover" onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
                (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
              }} />
              <span className="hidden">AA</span>
            </div>
            <div className="flex flex-col leading-none">
              <div className="flex items-center gap-2">
                <span className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white uppercase">{currentLangData.hero.name}</span>
                <span className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-[9px] font-bold text-green-600 dark:text-green-400 uppercase tracking-widest">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                  </span>
                  {(currentLangData.nav as any).available}
                </span>
              </div>
            </div>
          </a>
          
          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-6">
            {t.nav.map((link) => (
              <a 
                key={link.name} 
                href={link.href}
                className="text-[11px] font-bold text-slate-600 dark:text-slate-400 hover:text-fuchsia-400 transition-colors uppercase tracking-widest"
              >
                {link.name}
              </a>
            ))}
            <a href="#contact" className="ml-2 p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded group transition-all"><div className="px-5 py-2 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white rounded text-[11px] font-bold tracking-wider transition-all h-full flex items-center justify-center">{currentLangData.nav.letsTalk}</div></a>
            <button
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="ml-2 w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
              title="Toggle Language"
            >
              <Languages size={16} />
            </button>
            <button
              onClick={() => setFontSizeIndex((prev) => (prev + 1) % 3)}
              className="ml-2 w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
              title="Toggle Font Size"
            >
              <Type size={16} />
            </button>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="ml-2 w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
              title="Toggle Dark Mode"
            >
              {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>

          {/* Mobile Nav Toggle */}
          <div className="md:hidden flex items-center gap-4">
            <button
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
            >
              <Languages size={16} />
            </button>
            <button
              onClick={() => setFontSizeIndex((prev) => (prev + 1) % 3)}
              className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
            >
              <Type size={16} />
            </button>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors"
            >
              {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button 
              className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:text-white"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Menu */}
        {mobileMenuOpen && (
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
              animate={{ opacity: 1, y: 0 }}
            className="md:hidden absolute top-full left-0 w-full bg-white dark:bg-[#05011a] border-b border-fuchsia-200 dark:border-fuchsia-900/30 py-4 px-6 flex flex-col gap-4 shadow-xl z-50 rounded-b-2xl"
          >
            {t.nav.map((link) => (
              <a 
                key={link.name} 
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-[11px] font-bold uppercase tracking-widest py-2 text-slate-600 dark:text-slate-400 hover:text-fuchsia-400 transition-colors"
              >
                {link.name}
              </a>
            ))}
          </motion.div>
          </>
        )}
      </nav>

      {/* Hero Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="home" className="relative min-h-screen flex flex-col items-center justify-center pt-24 pb-10 px-6">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-fuchsia-900/20 via-[#030014] to-[#030014]"></div>
        </div>
        
        <div className="z-10 w-full max-w-4xl mx-auto flex flex-col items-center">
          <div className="w-full text-center flex flex-col items-center bg-white/40 dark:bg-[#090226]/40 backdrop-blur-xl border border-white/20 dark:border-white/10 p-10 md:p-16 rounded-[3rem] shadow-2xl relative">
            <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
            transition={{ opacity: { duration: 0.5 }, scale: { duration: 0.5 }, y: { repeat: Infinity, duration: 4, ease: "easeInOut" } }}
            className="mb-8 w-28 h-28 md:w-36 md:h-36 rounded-2xl overflow-hidden border border-fuchsia-300 dark:border-fuchsia-900/50 flex items-center justify-center bg-white dark:bg-[#090226] mx-auto shadow-xl shadow-fuchsia-900/20"
          >
            <img src={profileImg} alt="Al Amin" className="w-full h-full object-cover" onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
            }} />
            <span className="hidden font-display text-4xl font-bold text-slate-900 dark:text-white">AA</span>
          </motion.div>
          
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-fuchsia-500 font-bold tracking-widest uppercase text-[10px] sm:text-xs mb-4"
          >{language === "bn" ? "আসসালামু আলাইকুম ওয়ারাহমাতুল্লাহ" : "Assalamu Alaikum Wa-rahmatullah"}</motion.h2>
          
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-5xl md:text-7xl font-display font-bold tracking-tight text-slate-900 dark:text-white mb-6 leading-none"
          >
            {currentLangData.hero.greeting} <span className="text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 to-blue-400">{currentLangData.hero.name}</span>
          </motion.h1>
          
          <RoleCarousel roles={currentLangData.hero.roles} />
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="flex flex-wrap items-center justify-center gap-4 mt-2"
          >
            <a href="/Al_Amin_Resume.pdf" download className="group p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg shadow-lg shadow-fuchsia-900/20 tracking-widest uppercase transition-all hover:scale-105 active:scale-95">
              <div className="flex items-center justify-center gap-2 px-7 py-3 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white text-xs font-bold rounded-lg transition-all h-full">
                <Download size={16} className="group-hover:-translate-y-0.5 transition-transform" />
                {currentLangData.hero.downloadCV}
              </div>
            </a>
            <button 
              onClick={() => window.print()}
              className="group p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg shadow-lg shadow-fuchsia-900/20 tracking-widest uppercase transition-all hover:scale-105 active:scale-95"
            >
              <div className="flex items-center justify-center gap-2 px-7 py-3 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white text-xs font-bold rounded-lg transition-all h-full">
                <Printer size={16} className="group-hover:scale-110 transition-transform" />
                {currentLangData.hero.printPortfolio}
              </div>
            </button>
            <a 
              href="#profile" 
              className="group p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg shadow-lg shadow-fuchsia-900/20 tracking-widest uppercase transition-all hover:scale-105 active:scale-95"
            >
              <div className="flex items-center justify-center gap-2 px-7 py-3 bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white text-xs font-bold rounded-lg transition-all h-full">
                {currentLangData.hero.exploreProfile}
              </div>
            </a>
          </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Profile & {(currentLangData.profile as any).highlights} Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="profile" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.profile.subtitle} title={currentLangData.profile.title} />
          
          <div className="grid lg:grid-cols-12 gap-8">
            {/* Left: Info Card */}
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="lg:col-span-4 bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex flex-col h-full relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
            >
              <HoverGlowBackground />
              <div className="absolute top-0 right-0 w-32 h-32 bg-fuchsia-600/5 rounded-bl-full z-0 pointer-events-none"></div>
              
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-6 z-10 border-b border-slate-200 dark:border-slate-800 pb-4">{currentLangData.profile.personalInfo}</h3>
              
              <div className="space-y-6 flex-1 z-10">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <Mail size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.email}</p>
                    <a href="mailto:alaminbd7598@gmail.com" className="text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-fuchsia-400 break-all">alaminbd7598@gmail.com</a>
                  </div>
                </div>
                
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <Phone size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.phone}</p>
                    <a href="tel:+8801850539299" className="text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-fuchsia-400">+880 1850-539299</a>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <MapPin size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{currentLangData.profile.location}</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">H-30, R-16, S-12, Uttara, Dhaka-1230</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <Calendar size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.profile as any).dob}</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{(currentLangData.profile as any).dobValue}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <Heart size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.profile as any).maritalStatus}</p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{(currentLangData.profile as any).maritalStatusValue}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 flex items-center justify-center shrink-0">
                    <Globe size={16} className="text-fuchsia-500" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.profile as any).website}</p>
                    <a href="http://www.alamin.us" target="_blank" rel="noreferrer" className="text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-fuchsia-400">www.alamin.us</a>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right: {(currentLangData.profile as any).highlights} */}
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="lg:col-span-8 flex flex-col gap-6"
            >
              <div className="bg-slate-100 dark:bg-[#0d0436] border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 p-8 rounded-2xl flex-1 relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
              >
                <HoverGlowBackground />
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                  <Award className="text-fuchsia-500" /> {(currentLangData.profile as any).highlights}
                </h3>
                
                <div className="space-y-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  <p className="flex gap-3">
                    <ChevronRight size={18} className="text-fuchsia-500 shrink-0 mt-0.5" />
                    <span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[0] }}></span>
                  </p>
                  <p className="flex gap-3">
                    <ChevronRight size={18} className="text-fuchsia-500 shrink-0 mt-0.5" />
                    <span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[1] }}></span>
                  </p>
                  <p className="flex gap-3">
                    <ChevronRight size={18} className="text-fuchsia-500 shrink-0 mt-0.5" />
                    <span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[2] }}></span>
                  </p>
                  <p className="flex gap-3">
                    <ChevronRight size={18} className="text-fuchsia-500 shrink-0 mt-0.5" />
                    <span dangerouslySetInnerHTML={{ __html: currentLangData.profile.aboutTexts[3] }}></span>
                  </p>
                </div>

                <div className="flex gap-6 mt-10 pt-8 border-t border-slate-200 dark:border-slate-200 dark:border-slate-800/50">
                  <div className="flex flex-col">
                    <span className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-1">{currentLangData.profile.yearsExp}</span>
                    <span className="text-[10px] text-fuchsia-500 uppercase tracking-widest font-bold">{currentLangData.profile.yearsText}</span>
                  </div>
                  <div className="w-px h-12 bg-slate-200 dark:bg-slate-800"></div>
                  <div className="flex flex-col">
                    <span className="font-display text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white mb-1 whitespace-nowrap">{(currentLangData.profile as any).multiFunc}</span>
                    <span className="text-[10px] text-fuchsia-500 uppercase tracking-widest font-bold">{(currentLangData.profile as any).expertiseFields}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Resume Section (Experience & Education) */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="resume" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30 bg-white dark:bg-[#05011a]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.resume.subtitle} title={currentLangData.resume.title} />
          
          <div className="grid lg:grid-cols-2 gap-12">
            
            {/* Experience Column */}
            <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-lg bg-fuchsia-900/30 flex items-center justify-center">
                  <Briefcase className="text-fuchsia-500" size={20} />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{language === "bn" ? "অভিজ্ঞতা ও পদসমূহ" : "Experience & Positions"}</h3>
              </div>
              
              <div className="space-y-6 border-l-2 border-slate-200 dark:border-slate-200 dark:border-slate-800/50 ml-4 py-2">
                {currentLangData.experiences.map((exp, i) => (
                  <div key={i} className="relative pl-8">
                    <div className={`absolute top-0 -left-[9px] w-4 h-4 rounded-full border-4 border-[#05011a] ${i === 0 ? 'bg-fuchsia-500' : 'bg-slate-600'}`}></div>
                    <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-xl hover:border-fuchsia-300 dark:border-fuchsia-900/50 transition-colors">
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-2 gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">{exp.role}</h4>
                        <span className="shrink-0 inline-block px-3 py-1 bg-fuchsia-900/20 text-fuchsia-500 text-[10px] font-bold rounded-full uppercase tracking-wider h-fit">
                          {exp.period}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{exp.company}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-3 font-medium">
                        <MapPin size={12} /> {exp.location}
                      </div>
                      {exp.desc && <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{exp.desc}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Education Column */}
            <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-lg bg-fuchsia-900/30 flex items-center justify-center">
                  <GraduationCap className="text-fuchsia-500" size={20} />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{language === "bn" ? "শিক্ষাগত যোগ্যতা" : "Academic Background"}</h3>
              </div>
              
              <div className="space-y-6 border-l-2 border-slate-200 dark:border-slate-200 dark:border-slate-800/50 ml-4 py-2">
                {currentLangData.education.map((edu, i) => (
                  <div key={i} className="relative pl-8">
                    <div className="absolute top-0 -left-[9px] w-4 h-4 rounded-full border-4 border-[#05011a] bg-slate-600"></div>
                    <div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-xl hover:border-fuchsia-300 dark:border-fuchsia-900/50 transition-colors">
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-2 gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-white pr-4">{edu.degree}</h4>
                        <span className="shrink-0 inline-block px-3 py-1 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold rounded-full uppercase tracking-wider h-fit">
                          {edu.period}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{edu.institution}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                        <MapPin size={12} /> {edu.location}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

          </div>
        </div>
      </motion.section>

      {/* Learning Journey Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="journey" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl h-[400px] bg-purple-600/10 blur-[100px] rounded-full pointer-events-none"></div>
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="mb-12">
            <h2 className="text-purple-500 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>{language === "bn" ? "বর্তমান ফোকাস" : "Current Focus"}</h2>
            <h3 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <Sparkles className="text-fuchsia-500" size={28} /> {language === "bn" ? "এআই-চালিত ফুল স্ট্যাক ওয়েব ইঞ্জিনিয়ারিং" : "AI-Driven Full Stack Web Engineering"}</h3>
            <p className="text-slate-600 dark:text-slate-400 mt-4 max-w-2xl text-sm leading-relaxed">
              {language === 'bn' 
                ? <><span className="text-slate-900 dark:text-white font-bold">প্রোগ্রামিং হিরো</span>-এর সাথে আমি সম্প্রতি একটি বিস্তৃত বুটক্যাম্প শুরু করেছি আধুনিক ওয়েব ইঞ্জিনিয়ারিং শেখার জন্য। এআই-চালিত ওয়ার্কফ্লো এবং Next.js থেকে শুরু করে MongoDB এবং রোল-বেসড অ্যাক্সেস কন্ট্রোল (RBAC) সবকিছু এক্সপ্লোর করছি।</>
                : <>I have recently started a comprehensive bootcamp with <span className="text-slate-900 dark:text-white font-bold">Programming Hero</span> to master modern web engineering. Exploring everything from AI-assisted workflows and Next.js to MongoDB and role-based access control.</>
              }
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              {learningSkills.map((skill, idx) => (
                <div key={idx} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
                >
                  <HoverGlowBackground />
                  <div className="absolute inset-0 bg-gradient-to-r from-fuchsia-900/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <div className="flex items-center justify-between mb-4 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center border border-slate-200 dark:border-slate-800 ${skill.color}`}>
                        <skill.icon size={18} />
                      </div>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{skill.name}</span>
                    </div>
                    <span className="text-xs font-bold text-fuchsia-400 bg-fuchsia-900/20 px-2.5 py-1 rounded-full">{skill.pct}%</span>
                  </div>
                  <div className="h-2 w-full bg-slate-200 dark:bg-[#130545] rounded-full overflow-hidden border border-slate-200 dark:border-slate-200 dark:border-slate-800/50 relative z-10">
                    <motion.div 
                      initial={{ width: 0 }}
                      whileInView={{ width: `${skill.pct}%` }}
                      transition={{ duration: 1.5, ease: 'easeOut', delay: idx * 0.1 }}
                      className={`h-full rounded-full ${skill.color.replace('text-', 'bg-')}`}
                    ></motion.div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden lg:flex items-center justify-center bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl relative overflow-hidden">
               <div className="absolute inset-0 opacity-20 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-fuchsia-900 via-[#090226] to-[#090226]"></div>
               <div className="text-center relative z-10">
                 <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-fuchsia-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-fuchsia-900/50">
                    <Code size={40} className="text-slate-900 dark:text-white" />
                 </div>
                 <h4 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">{language === "bn" ? "ক্রমাগত বৃদ্ধি" : "Continuous Growth"}</h4>
                 <p className="text-sm text-slate-600 dark:text-slate-400">Embracing the AI-First approach to build robust, scalable applications.</p>
               </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Skills Matrix Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="skills" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.skills.subtitle} title={currentLangData.skills.title} />
          
          <div className="grid lg:grid-cols-12 gap-8">
            {/* Core Capabilities & General */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }} 
              whileInView={{ opacity: 1, y: 0 }} 
              viewport={{ once: true }}
              className="lg:col-span-5 flex flex-col gap-8"
            >

              <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-5 md:p-8 rounded-2xl flex-1 flex flex-col justify-center overflow-hidden relative group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
              >
                <HoverGlowBackground />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6 text-center">{currentLangData.skills.domain}</h3>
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
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-5 md:p-8 rounded-2xl overflow-hidden relative group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
              >
                <HoverGlowBackground />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">{currentLangData.skills.core}</h3>
                <Marquee items={currentLangData.skills.coreSkills} />
              </motion.div>

              </motion.div>

            {/* Data-driven Skill Bars */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }} 
              whileInView={{ opacity: 1, y: 0 }} 
              viewport={{ once: true, margin: "-100px" }}
              className="lg:col-span-7 grid sm:grid-cols-2 gap-6 content-start"
            >
              {skillBars.map((group, groupIdx) => (
                <div key={groupIdx} className={`bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-5 md:p-8 rounded-2xl overflow-hidden relative group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md ${groupIdx === 2 || groupIdx === 3 ? 'sm:col-span-2 md:col-span-1 lg:col-span-2 xl:col-span-1' : ''}`}
                >
                  <HoverGlowBackground />
                  <h3 className="text-sm font-bold text-fuchsia-500 mb-6 uppercase tracking-widest">{group.category}</h3>
                  <div className="space-y-5">
                    {group.skills.map((skill, i) => (
                      <div key={i}>
                        <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider mb-2">
                          <span className="text-slate-700 dark:text-slate-300">{skill.name}</span>
                          <span className="text-fuchsia-500">{skill.pct}%</span>
                        </div>
                        <div className="h-2 w-full bg-slate-200 dark:bg-[#130545] rounded-full overflow-hidden border border-slate-200 dark:border-slate-800/50">
                          <motion.div 
                            initial={{ width: 0 }}
                            whileInView={{ width: `${skill.pct}%` }}
                            transition={{ duration: 1, ease: 'easeOut', delay: i * 0.1 }}
                            className="h-full bg-fuchsia-600 rounded-full"
                          ></motion.div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </motion.div>
            
          </div>
        </div>
      </motion.section>

      
      {/* Training & Bootcamp Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="trainings" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30 bg-slate-50 dark:bg-[#05011a]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.trainings.subtitle} title={currentLangData.trainings.title} />
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {currentLangData.trainings.list.map((course, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors flex flex-col h-full shadow-sm hover:shadow-md"
              >
                <HoverGlowBackground />
                
                <div className="w-14 h-14 bg-slate-50 dark:bg-[#0d0436] rounded-xl border border-slate-200 dark:border-slate-800/50 flex items-center justify-center mb-6 shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300">
                  <GraduationCap className="text-fuchsia-500" size={28} />
                </div>
                
                <div className="flex-1 z-10 flex flex-col">
                  <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-3 leading-tight group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400 transition-colors">{course.name}</h4>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-8 flex-1">{course.institution}</p>
                  
                  <div className="mt-auto pt-5 border-t border-slate-100 dark:border-slate-800/50 space-y-3">
                    <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <Calendar size={12} className="text-fuchsia-500" />
                      </div>
                      <span>{course.duration}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <MapPin size={12} className="text-fuchsia-500" />
                      </div>
                      <span>{course.loc}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>


      {/* Featured Projects Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="projects" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30 bg-slate-50 dark:bg-[#05011a]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.projects.subtitle} title={currentLangData.projects.title} />

          {/* Project Stats Widget */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6 relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
            >
              <HoverGlowBackground />
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <FolderGit2 size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={42} />+
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">{currentLangData.projects.totalRepos}</div>
              </div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ delay: 0.1 }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6 relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
            >
              <HoverGlowBackground />
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <Star size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={128} />
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">{currentLangData.projects.totalStars}</div>
              </div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ delay: 0.2 }}
              className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex items-center gap-6 relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
            >
              <HoverGlowBackground />
              <div className="w-14 h-14 rounded-full bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                <Clock size={24} className="text-fuchsia-500" />
              </div>
              <div>
                <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">
                  <AnimatedCounter from={0} to={1500} />+
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mt-1">{currentLangData.projects.hoursCoding}</div>
              </div>
            </motion.div>
          </div>

          <div className="flex flex-wrap gap-2 mb-8">
            {allTechs.map((tech) => (
              <button
                key={tech}
                onClick={() => setProjectFilter(tech)}
                className={`px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors border ${
                  projectFilter === tech 
                    ? 'bg-fuchsia-600 text-black border-fuchsia-600' 
                    : 'bg-white dark:bg-[#090226] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-fuchsia-500/50 hover:text-fuchsia-500'
                }`}
              >
                {tech}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {currentLangData.projectsList.filter(p => projectFilter === 'ALL' || p.tech.includes(projectFilter)).map((project, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md relative"
              >
                <HoverGlowBackground />
                <div className="h-48 bg-slate-200 dark:bg-slate-800 relative overflow-hidden flex items-center justify-center">
                  <Code size={48} className="text-slate-400 dark:text-slate-600 group-hover:scale-110 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-100 dark:from-[#090226] to-transparent opacity-50"></div>
                </div>
                <div className="p-6">
                  <h4 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">{project.title}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 min-h-[60px]">{project.desc}</p>
                  
                  <div className="flex flex-wrap gap-2 mb-6">
                    {project.tech.map((t, idx) => (
                      <span key={idx} className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-800">{t}</span>
                    ))}
                  </div>
                  
                  <div className="flex items-center gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/50">
                    <a href={project.live} className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-600 hover:text-fuchsia-500 transition-colors uppercase tracking-wider">
                      <ExternalLink size={14} /> Live Demo
                    </a>
                    <a href={project.github} className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 transition-colors uppercase tracking-wider">
                      <Github size={14} /> Source
                    </a>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Project Lifecycle Timeline */}
          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="mt-16 bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">{currentLangData.projects.lifecycle}</h3>
            <div className="relative border-l-2 border-fuchsia-200 dark:border-fuchsia-900/30 ml-4 md:ml-1/2 space-y-8 pb-4">
              
              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:pr-12 md:text-right relative">
                  <div className="absolute left-0 md:left-auto md:-right-2 w-4 h-4 rounded-full bg-fuchsia-500 border-4 border-white dark:border-[#090226] top-1"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.concept}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.conceptDesc}</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:ml-auto md:pl-12 relative">
                  <div className="absolute left-0 md:-left-2 w-4 h-4 rounded-full bg-slate-400 dark:bg-slate-600 border-4 border-white dark:border-[#090226] top-1 hover:bg-fuchsia-500 transition-colors"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.prototyping}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.prototypingDesc}</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:pr-12 md:text-right relative">
                  <div className="absolute left-0 md:left-auto md:-right-2 w-4 h-4 rounded-full bg-slate-400 dark:bg-slate-600 border-4 border-white dark:border-[#090226] top-1 hover:bg-fuchsia-500 transition-colors"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.fullstack}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.fullstackDesc}</p>
                </div>
              </div>

              <div className="relative pl-8 md:pl-0">
                <div className="md:w-1/2 md:ml-auto md:pl-12 relative">
                  <div className="absolute left-0 md:-left-2 w-4 h-4 rounded-full bg-fuchsia-500 border-4 border-white dark:border-[#090226] top-1"></div>
                  <h4 className="font-bold text-slate-900 dark:text-white">{currentLangData.projects.deployment}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{currentLangData.projects.deploymentDesc}</p>
                </div>
              </div>

            </div>
          </motion.div>

        </div>
      </motion.section>

      <GithubHeatmap language={language} />

      {/* Testimonials Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="testimonials" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
        <div className="max-w-6xl mx-auto">
          <SectionHeading subtitle={currentLangData.testimonials.subtitle} title={currentLangData.testimonials.title} />
          <div className="grid md:grid-cols-3 gap-6">
            {currentLangData.testimonialsList.map((test, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl relative overflow-hidden group hover:border-fuchsia-400 dark:hover:border-fuchsia-500/50 transition-colors shadow-sm hover:shadow-md"
              >
                <HoverGlowBackground />
                <Quote size={40} className="text-slate-100 dark:text-slate-800 absolute top-6 right-6" />
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed relative z-10 mb-8 italic">
                  "{test.quote}"
                </p>
                <div className="flex items-center gap-4 relative z-10">
                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center font-bold text-fuchsia-500">
                    {test.name.charAt(0)}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{test.name}</div>
                    <div className="text-xs text-fuchsia-500 font-medium uppercase tracking-wider mt-0.5">{test.role}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Contact Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="contact" className="py-24 bg-white dark:bg-[#05011a] px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
        <div className="max-w-5xl mx-auto">
          <SectionHeading subtitle={currentLangData.contact.subtitle} title={currentLangData.contact.title} />
          
          <div className="grid md:grid-cols-2 gap-12">
            <motion.div initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
              <p className="text-slate-600 dark:text-slate-400 mb-10 leading-relaxed text-sm">
                {(currentLangData.contact as any).description}
              </p>

              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                    <Phone size={20} className="text-fuchsia-500" />
                  </div>
                  <div className="pt-1">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.contact as any).directCall}</div>
                    <a href="tel:+8801850539299" className="text-base font-bold text-slate-800 dark:text-slate-200 hover:text-fuchsia-400 transition-colors">
                      +880 1850-539299
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                    <Mail size={20} className="text-fuchsia-500" />
                  </div>
                  <div className="pt-1">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.contact as any).emailInq}</div>
                    <a href="mailto:alaminbd7598@gmail.com" className="text-base font-bold text-slate-800 dark:text-slate-200 hover:text-fuchsia-400 transition-colors break-all">
                      alaminbd7598@gmail.com
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-fuchsia-900/20 flex items-center justify-center shrink-0 border border-fuchsia-200 dark:border-fuchsia-900/30">
                    <Share2 size={20} className="text-fuchsia-500" />
                  </div>
                  <div className="pt-1">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">{(currentLangData.contact as any).socialWeb}</div>
                    <div className="flex items-center gap-4 mt-2">
                      <a href="#" className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-200 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800">
                        <Linkedin size={14} />
                      </a>
                      <a href="#" className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-200 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800">
                        <Facebook size={14} />
                      </a>
                      <a href="#" className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-200 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800">
                        <Twitter size={14} />
                      </a>
                      <a href="http://www.alamin.us" target="_blank" rel="noreferrer" className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-200 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800">
                        <Globe size={14} />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
              <h3 className="text-fuchsia-500 text-xs font-bold uppercase tracking-widest mb-6">{currentLangData.contact.sendMessage}</h3>
              <form className="space-y-5" onSubmit={validateForm}>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{language === 'en' ? 'First Name' : 'প্রথম নাম'}</label>
                    <input type="text" value={formData.firstName} onChange={(e) => setFormData({...formData, firstName: e.target.value})} className={`w-full bg-slate-100 dark:bg-[#0d0436] border ${formErrors.firstName ? 'border-red-500' : 'border-slate-200 dark:border-slate-800/50'} rounded-lg px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-fuchsia-300 dark:border-fuchsia-500/50 focus:bg-slate-200 dark:bg-[#130545] transition-colors`} placeholder={language === 'en' ? 'John' : 'জন'} />
                    {formErrors.firstName && <div className="text-xs text-red-500 mt-1">{formErrors.firstName}</div>}
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{language === 'en' ? 'Last Name' : 'শেষ নাম'}</label>
                    <input type="text" value={formData.lastName} onChange={(e) => setFormData({...formData, lastName: e.target.value})} className={`w-full bg-slate-100 dark:bg-[#0d0436] border ${formErrors.lastName ? 'border-red-500' : 'border-slate-200 dark:border-slate-800/50'} rounded-lg px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-fuchsia-300 dark:border-fuchsia-500/50 focus:bg-slate-200 dark:bg-[#130545] transition-colors`} placeholder={language === 'en' ? 'Doe' : 'ডো'} />
                    {formErrors.lastName && <div className="text-xs text-red-500 mt-1">{formErrors.lastName}</div>}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{language === 'en' ? 'Email Address' : 'ইমেইল ঠিকানা'}</label>
                  <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className={`w-full bg-slate-100 dark:bg-[#0d0436] border ${formErrors.email ? 'border-red-500' : 'border-slate-200 dark:border-slate-800/50'} rounded-lg px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-fuchsia-300 dark:border-fuchsia-500/50 focus:bg-slate-200 dark:bg-[#130545] transition-colors`} placeholder="john@example.com" />
                  {formErrors.email && <div className="text-xs text-red-500 mt-1">{formErrors.email}</div>}
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{language === 'en' ? 'Message' : 'বার্তা'}</label>
                  <textarea rows={4} value={formData.message} onChange={(e) => setFormData({...formData, message: e.target.value})} className={`w-full relative resize-none bg-slate-100 dark:bg-[#0d0436] border ${formErrors.message ? 'border-red-500' : 'border-slate-200 dark:border-slate-800/50'} rounded-lg px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-fuchsia-300 dark:border-fuchsia-500/50 focus:bg-slate-200 dark:bg-[#130545] transition-colors`} placeholder={language === 'en' ? 'How can I help you?' : 'আমি কীভাবে সাহায্য করতে পারি?'}></textarea>
                  {formErrors.message && <div className="text-xs text-red-500 mt-1">{formErrors.message}</div>}
                </div>
                <button type="submit" className="w-full p-px bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-lg group transition-all mt-2"><div className="w-full bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white group-hover:bg-transparent group-hover:text-white font-bold py-3.5 text-xs rounded-lg transition-all uppercase tracking-widest text-center h-full flex items-center justify-center">{currentLangData.contact.processSend}</div></button>
              </form>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Footer */}
      <motion.footer initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} className="px-8 py-8 bg-slate-50 dark:bg-[#030014] border-t border-slate-200 dark:border-slate-200 dark:border-slate-800/30 flex flex-col items-center justify-center text-center relative overflow-hidden group">
        <HoverGlowBackground />
        <div className="relative z-10 w-full flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 bg-fuchsia-900/20 text-fuchsia-500 rounded-xl overflow-hidden flex items-center justify-center font-bold text-xl mb-5 border border-fuchsia-200 dark:border-fuchsia-900/30">
          <img src={profileImg} alt="Al Amin" className="w-full h-full object-cover" onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
            (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
          }} />
          <span className="hidden">AA</span>
        </div>
        <div className="flex flex-wrap justify-center gap-4 mb-5">
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="LinkedIn">
            <Linkedin size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="Facebook">
            <Facebook size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="GitHub">
            <Github size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="Instagram">
            <Instagram size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="WhatsApp">
            <MessageCircle size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="YouTube">
            <Youtube size={18} />
          </a>
          <a href="#" className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#090226] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-fuchsia-500 hover:bg-slate-300 dark:hover:bg-[#130545] transition-colors border border-slate-300 dark:border-slate-800" title="Twitter/X">
            <Twitter size={18} />
          </a>
        </div>
        <div className="text-[11px] text-slate-500 font-bold tracking-wider uppercase mb-2">
          © {new Date().getFullYear()} AL AMIN • {currentLangData.footer.designed}
        </div>
        <div className="text-[10px] text-slate-600 uppercase tracking-widest mt-1 font-bold">{(currentLangData.footer as any).role || 'Hafez, Instructor & IT Professional'}
        </div>
      </div>
      </motion.footer>

      
      {/* Toast Notification */}
      <motion.div 
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: toastMessage ? 1 : 0, y: toastMessage ? 0 : 50, scale: toastMessage ? 1 : 0.9 }}
        transition={{ duration: 0.3 }}
        className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-50 pointer-events-none`}
      >
        <div className="bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 border border-slate-800">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      </motion.div>

      {/* Floating Action Buttons */}
      <div className="fixed bottom-6 right-6 z-[100] flex flex-col-reverse gap-4 items-end pointer-events-none">
        <WhatsAppWidget currentLangData={currentLangData} language={language} />
        <AiChatbotWidget currentLangData={currentLangData} language={language} />
        <AnimatePresence>
          {showScroll && (
            <motion.button
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.3 }}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className={`w-14 h-14 p-[2px] bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-full shadow-xl shadow-fuchsia-900/20 hover:scale-110 transition-all flex items-center justify-center shrink-0 pointer-events-auto`}
            >
              <div className="w-full h-full rounded-full bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white flex items-center justify-center transition-all hover:bg-transparent hover:text-white">
                <ArrowUp size={24} />
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
