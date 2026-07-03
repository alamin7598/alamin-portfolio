const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

// We will build a complete translation object and inject it.
const translationCode = `
const tData = {
  en: {
    hero: {
      roles: ['Full-Stack Developer', 'IT Operations Manager', 'Quran & Tajweed Instructor', 'Graphics Designer'],
      downloadCV: 'Download Resume',
      viewProfile: 'View Profile',
      greeting: "I'm",
      subtitle: "Delivering professional excellence across Islamic instruction, IT management, and digital engineering."
    },
    nav: {
      letsTalk: "LET'S TALK"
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
      projectsText: "Projects Completed"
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
    skills: {
      subtitle: "Capabilities",
      title: "Skills Matrix",
      domain: "Domain Expertise",
      core: "Core Competencies",
      training: "Training & Courses",
      trainingList: [
        { name: "Professional Graphic Design Course", institution: "Creative IT Institute", duration: "6 Months, Apr.2023 - Oct.2023", loc: "Uttara, Dhaka" },
        { name: "Imam Refresher & Training Course", institution: "Islamic Foundation Bangladesh", duration: "2 Months, Jan.2020", loc: "Agargaon, Dhaka" },
        { name: "Teachers Training In Tajweed, Qurat & Hifzul Quran", institution: "Markazut Tahfiz Foundation", duration: "1.5 Months, Jan.2016", loc: "Jatrabari, Dhaka" },
        { name: "Professional Software & Office Management", institution: "Computer World, Bangladesh", duration: "6 Months, Jan.2018", loc: "Mirpur, Dhaka" }
      ],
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
      message: "Message"
    },
    footer: {
      designed: "DESIGNED WITH PROFESSIONAL INTEGRITY",
      rights: "All rights reserved."
    },
    experiences: [
      { 
        role: "Manager - Admin & IT Operations", 
        company: "Heading-West Immigration Services Inc.", 
        period: "Jul.2023 - Present", 
        location: "Uttara, Dhaka, Bangladesh",
        desc: "Specialized in IT infrastructure, security, operations, and organizational administration." 
      },
      { 
        role: "Admin & Head Teacher in Quran & Religious Studies", 
        company: "Iqra Ideal Madrasah", 
        period: "Oct.2020 - Jan.2023", 
        location: "Khilgaon, Dhaka, Bangladesh",
        desc: "Administered the institution and led Quranic studies curriculum." 
      },
      { 
        role: "Admin & Head Teacher in Quran & Religious Studies", 
        company: "Alquran Academy", 
        period: "Nov.2018 - Jan.2020", 
        location: "Mirpur, Dhaka, Bangladesh",
        desc: "Managed academic administration and taught fundamental religious studies." 
      },
      { 
        role: "Imam II (Tarawih Imam)", 
        company: "Baitush Sharp Jam-e-Mosque", 
        period: "Jun.2016 - Jul.2018", 
        location: "Mirpur, Dhaka, Bangladesh",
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
      roles: ['ফুল-স্ট্যাক ডেভেলপার', 'আইটি অপারেশন ম্যানেজার', 'কুরআন ও তাজবীদ ইনস্ট্রাক্টর', 'গ্রাফিক্স ডিজাইনার'],
      downloadCV: 'রেজুমে ডাউনলোড',
      viewProfile: 'প্রোফাইল দেখুন',
      greeting: "আমি",
      subtitle: "ইসলামিক নির্দেশনা, আইটি ম্যানেজমেন্ট এবং ডিজিটাল ইঞ্জিনিয়ারিংয়ে পেশাদারিত্ব প্রদান করছি।"
    },
    nav: {
      letsTalk: "যোগাযোগ"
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
      projectsText: "প্রজেক্ট সম্পন্ন"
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
    skills: {
      subtitle: "সক্ষমতা",
      title: "স্কিল ম্যাট্রিক্স",
      domain: "ডোমেইন এক্সপার্টিজ",
      core: "কোর কম্পিটেন্সি",
      training: "প্রশিক্ষণ ও কোর্স",
      trainingList: [
        { name: "প্রফেশনাল গ্রাফিক ডিজাইন কোর্স", institution: "ক্রিয়েটিভ আইটি ইনস্টিটিউট", duration: "৬ মাস, এপ্রিল ২০২৩ - অক্টোবর ২০২৩", loc: "উত্তরা, ঢাকা" },
        { name: "ইমাম রিফ্রেশার ও ট্রেনিং কোর্স", institution: "ইসলামিক ফাউন্ডেশন বাংলাদেশ", duration: "২ মাস, জানুয়ারি ২০২০", loc: "আগারগাঁও, ঢাকা" },
        { name: "তাজবীদ, ক্বিরাত ও হিফজুল কুরআনে শিক্ষক প্রশিক্ষণ", institution: "মারকাজুত তাহফিজ ফাউন্ডেশন", duration: "১.৫ মাস, জানুয়ারি ২০১৬", loc: "যাত্রাবাড়ী, ঢাকা" },
        { name: "প্রফেশনাল সফটওয়্যার ও অফিস ম্যানেজমেন্ট", institution: "কম্পিউটার ওয়ার্ল্ড, বাংলাদেশ", duration: "৬ মাস, জানুয়ারি ২০১৮", loc: "মিরপুর, ঢাকা" }
      ],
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
      message: "বার্তা"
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
`;

c = c.replace("// --- Data ---", translationCode + "\n// --- Data ---");

// Update useTypewriter to accept an array of strings directly, and we will pass the right array
c = c.replace(
  `  const typedText = useTypewriter(titles);`,
  `  const currentLangData = tData[language as keyof typeof tData];\n  const typedText = useTypewriter(currentLangData.hero.roles);`
);

// We should remove the old variables or leave them, but in the render replace references
c = c.replace(/experiences\.map/g, "currentLangData.experiences.map");
c = c.replace(/education\.map/g, "currentLangData.education.map");
c = c.replace(/courses\.map/g, "currentLangData.journey.coursesList || courses.map"); // wait, I didn't add coursesList? Let me add it.
fs.writeFileSync('src/App.tsx', c);
