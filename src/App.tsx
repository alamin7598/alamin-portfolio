import type { MobileNavKey } from './data/content';
import { moduleOn, type ModuleId } from '../shared/modules';
import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import profileImg from './profile.jpg';
import { useSiteData } from './data/store';
import { MaintenanceScreen } from './components/Maintenance';
import { LANG_LABEL, arabize, fillAr, fontClass, getLang, initialLang, isRtl, loadAr, nextLang, pickL, setLang, toAr, type Lang, tl } from './i18n';
import { addressIn, seoDescription, seoTitle } from '../shared/seo';
import { ProjectsGallery } from './components/ProjectsSection';
const AdminApp = lazy(() => import('./admin/AdminApp').then(m => ({ default: m.AdminApp })));
import { AppointmentSection, BookingPage, startBooking } from './components/Appointment';
import { PAGE_PATH, hrefForSection, pageFromPath, type PageKey } from './data/pages';
// Sections shown on one page only are separate files, loaded when that page opens
const MediaSection = lazy(() => import('./components/MediaSection').then(m => ({ default: m.MediaSection })));
// Whole-screen routes opened from a link: loaded only when visited
const LegalPage = lazy(() => import('./components/LegalPage').then(m => ({ default: m.LegalPage })));
import { BlogSection, BlogPage } from './components/Blog';
import { SiteContext, useSite } from './data/siteContext';
import { BrandMark, CropImg, brandPhoto } from './components/Brand';
import { MobileNav, mobileNavPad } from './components/MobileNav';
import { ProfileCard } from './components/ProfileCard';
import { PlatformCards, AutomationsSection } from './components/Platforms';
import { JourneySection } from './components/Journey';
// The skills radar pulls in a large chart library; load it only when the page needs it.
const SkillsMatrix = React.lazy(() => import('./components/SkillsMatrix').then(m => ({ default: m.SkillsMatrix })));
import { TrainingTimeline } from './components/Training';
const TeachingSection = lazy(() => import('./components/Teaching').then(m => ({ default: m.TeachingSection })));
import { ReviewsCarousel } from './components/Reviews';
const PublicDoc = lazy(() => import('./billing/PublicDoc').then(m => ({ default: m.PublicDoc })));
const VerifyPage = lazy(() => import('./billing/PublicDoc').then(m => ({ default: m.VerifyPage })));
const ReviewFormPage = lazy(() => import('./components/ReviewForm').then(m => ({ default: m.ReviewFormPage })));
import { ContactSection } from './components/ContactSection';
import { VersionBadge } from './components/VersionBadge';
import { TeamPage, TeamSection, teamTitle } from './components/TeamSection';
import { Background3D } from './components/Background3D';
import { ToolkitRings, TechOrbit, Icon3D } from './components/Showcase';
import { GreetingPill, ArabicSalam, WelcomePill, HeroStats, HeroCardFx } from './components/HeroExtras';
import { ServicesSection, FaqSection } from './components/Services';
import { setConversionTracking, useGoogleAnalytics, useSiteTracking } from './components/SiteAnalytics';
import { AnnouncementBar, BAR_H, PromoPopup, useAnnouncement } from './components/Promotions';
import { applyReviewDisplay, reviewDisplayOf, siteLangList } from '../shared/promotions';
import { AtAGlance, ServiceFinder, FloatingBook, FreeGuide } from './components/HomeExtras';
import { ActionLink, BookChooser, CallDialog, CallMenu, HeaderTools, WhatsAppGlyph, buttonText, byWho, openBookChooser } from './components/SiteChrome';
import { HOME_SECTION_RENDERERS } from './components/homeSections';
import { AssistantSlot, NewsletterFooter } from './admin/outreach/site/slots';
import './components/KnowledgeHome'; // home section "Latest lectures & books" (Knowledge)
import './components/CommunitySection'; // registers the Community work home section
import { useLookStyle, useSiteTheme, useTextSize } from './components/useSiteLook';
import { callChannelsOf, hueOf, linkHref, lookColours, lookCss, pickTri, siteLookOf, visibleSections, type MenuLink } from '../shared/siteLook';
import { featureOn, identityOf, type Identity } from '../shared/features';
import type { SiteSettings } from './data/siteData';
import { motion, useScroll, useSpring, animate, useInView, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Menu, X, Download, Phone, Mail, MapPin, Globe, Calendar, CalendarCheck, Heart, Share2,
  Briefcase, GraduationCap, Award, CheckCircle2, ChevronRight, BookOpen,
  Code, Database, Zap, MonitorPlay, Sparkles,
  Moon, Sun, Quote, ExternalLink, Github, Printer, Filter, Languages, Linkedin, Facebook, Twitter, Instagram, Youtube, MessageCircle, ArrowUp, Star, Clock, FolderGit2, Type, ShieldCheck, MessagesSquare, ClipboardList, Rocket, LifeBuoy
} from 'lucide-react';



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
      letsTalk: "BOOK APPOINTMENT", available: "Available"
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
      howTitle: "How I Work",
      howSub: "One clear process for every service",
      how1: "Listen & Understand",
      how1Desc: "A first conversation about your goals, whether it's a website, an IT setup, an AI tool or Quran lessons.",
      how2: "Plan Clearly",
      how2Desc: "A simple plan with scope, timeline and cost, or a lesson plan matched to the learner's level.",
      how3: "Build & Teach",
      how3Desc: "The work moves step by step with regular updates, so you always know where things stand.",
      how4: "Support & Improve",
      how4Desc: "After delivery I stay available for fixes, training and next steps, so the results keep working."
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
      title: "Book an Appointment",
      sendMessage: "Send a Message",
      processSend: "Send Message",
      firstName: "First Name",
      lastName: "Last Name",
      emailAddr: "Email Address",
      message: "Message", description: "Whether you're looking for Islamic instruction, IT consultation, or professional administrative support, feel free to reach out. Open to new projects and professional opportunities.", directCall: "Direct Call / WhatsApp", emailInq: "Email inquiries", socialWeb: "Social & Web"
    },
    footer: {
      designed: "DESIGNED WITH PROFESSIONAL INTEGRITY",
      rights: "All rights reserved.",
      role: "Hafez, Educator & AI Technologist"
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
      letsTalk: "অ্যাপয়েন্টমেন্ট বুক করুন", available: "উন্মুক্ত"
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
      howTitle: "আমি যেভাবে কাজ করি",
      howSub: "প্রতিটি সার্ভিসের জন্য একই পরিষ্কার পদ্ধতি",
      how1: "শুনি ও বুঝি",
      how1Desc: "আপনার লক্ষ্য নিয়ে প্রথম আলোচনা — ওয়েবসাইট, আইটি সেটআপ, এআই টুল বা কুরআন শিক্ষা, যা-ই হোক।",
      how2: "পরিষ্কার পরিকল্পনা",
      how2Desc: "কাজের পরিধি, সময়সূচি ও খরচসহ সহজ পরিকল্পনা, অথবা শিক্ষার্থীর স্তর অনুযায়ী পাঠ পরিকল্পনা।",
      how3: "তৈরি ও শিক্ষাদান",
      how3Desc: "নিয়মিত আপডেটসহ ধাপে ধাপে কাজ এগোয়, তাই আপনি সব সময় জানেন কাজ কোথায় আছে।",
      how4: "সাপোর্ট ও উন্নতি",
      how4Desc: "কাজ শেষের পরও সমস্যা সমাধান, প্রশিক্ষণ ও পরের ধাপের জন্য পাশে থাকি, যাতে ফলাফল টেকসই হয়।"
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
      title: "অ্যাপয়েন্টমেন্ট বুক করুন",
      sendMessage: "বার্তা পাঠান",
      processSend: "বার্তা পাঠান",
      firstName: "প্রথম নাম",
      lastName: "শেষ নাম",
      emailAddr: "ইমেইল ঠিকানা",
      message: "বার্তা", description: "আপনি ইসলামিক নির্দেশনা, আইটি পরামর্শ, বা পেশাদার প্রশাসনিক সহায়তা খুঁজছেন কিনা, নির্দ্বিধায় যোগাযোগ করুন। নতুন প্রকল্প এবং পেশাদার সুযোগের জন্য উন্মুক্ত।", directCall: "সরাসরি কল / হোয়াটসঅ্যাপ", emailInq: "ইমেইল অনুসন্ধান", socialWeb: "সোশ্যাল ও ওয়েব"
    },
    footer: {
      designed: "পেশাদার সততার সাথে ডিজাইন করা হয়েছে",
      rights: "সর্বস্বত্ব সংরক্ষিত।",
      role: "হাফেজ, শিক্ষক ও এআই টেকনোলজিস্ট"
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

/** Bangla for the skill names above; Arabic comes from the dictionary (src/i18n/ar.ts). */
const SKILL_BN: Record<string, string> = {
  'Quranic Studies': 'কুরআন অধ্যয়ন', 'Full-stack Dev': 'ফুল-স্ট্যাক ডেভেলপমেন্ট', 'IT Operations': 'আইটি অপারেশনস',
  'Graphics Design': 'গ্রাফিক্স ডিজাইন', 'Teaching': 'শিক্ষকতা', 'Management': 'ব্যবস্থাপনা',
  'Bangla': 'বাংলা', 'English': 'ইংরেজি', 'Arabic': 'আরবি',
  'Automation AI Systems': 'এআই অটোমেশন সিস্টেম', 'Creative AI': 'ক্রিয়েটিভ এআই', 'AI Prompt Engineering': 'এআই প্রম্পট ইঞ্জিনিয়ারিং',
  'Generative AI': 'জেনারেটিভ এআই', 'Vibe Coding, AI Strategy': 'ভাইব কোডিং ও এআই কৌশল', 'Productivity AI': 'প্রোডাক্টিভিটি এআই',
  'LMS & eSkooly': 'LMS ও eSkooly', 'Office365': 'Office 365', 'System & Networking': 'সিস্টেম ও নেটওয়ার্কিং',
  'Android & iOS': 'Android ও iOS', 'Windows & Mac OS': 'Windows ও macOS', 'Win & NAS Server': 'Windows ও NAS সার্ভার',
};
const skillL = (name: string) => tl(name, SKILL_BN[name] ?? name);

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

const expIcons: [typeof Briefcase, string, string][] = [
  [Briefcase, '#38bdf8', '#4f46e5'],
  [GraduationCap, '#f0abfc', '#9333ea'],
  [Award, '#fcd34d', '#ea580c'],
  [Star, '#86efac', '#059669'],
];
const eduIcons: [typeof Briefcase, string, string][] = [
  [GraduationCap, '#f0abfc', '#9333ea'],
  [GraduationCap, '#93c5fd', '#2563eb'],
  [Award, '#fcd34d', '#d97706'],
  [Award, '#fda4af', '#e11d48'],
  [Star, '#86efac', '#059669'],
];

// --- Sub-components ---
const PAGE_TEXT: Record<Exclude<PageKey, 'home'>, (who?: Identity) => { title: string; sub: string }> = {
  about: (who = 'person') => ({ title: byWho(who, tl('About me', 'আমার পরিচিতি', 'نبذة عني'), tl('About us', 'আমাদের পরিচিতি', 'من نحن')), sub: tl('Hafez, educator and AI technologist — my story, education, experience, skills and tools.', 'হাফেজ, শিক্ষক ও এআই টেকনোলজিস্ট — আমার গল্প, শিক্ষা, অভিজ্ঞতা, দক্ষতা ও টুলস।', 'حافظ ومعلّم وتقني ذكاء اصطناعي — قصتي وتعليمي وخبرتي ومهاراتي وأدواتي.') }),
  teaching: () => ({ title: tl('Quran & Islamic teaching', 'কুরআন ও ইসলামী শিক্ষা', 'تعليم القرآن والعلوم الإسلامية'), sub: tl('Online Quran, Tajweed and Islamic studies classes — courses, monthly plans and a free trial class.', 'অনলাইনে কুরআন, তাজবীদ ও ইসলামী শিক্ষার ক্লাস — কোর্স, মাসিক প্ল্যান ও ফ্রি ট্রায়াল ক্লাস।', 'دروس القرآن والتجويد والعلوم الإسلامية عبر الإنترنت — دورات وخطط شهرية ودرس تجريبي مجاني.') }),
  services: () => ({ title: tl('Services', 'সার্ভিস', 'الخدمات'), sub: tl('AI-driven websites, AI agents and automation, IT and admin operations — and the platforms I work with.', 'এআই-চালিত ওয়েবসাইট, এআই এজেন্ট ও অটোমেশন, আইটি ও অ্যাডমিন অপারেশনস — আর যেসব প্ল্যাটফর্মে কাজ করি।', 'مواقع مدعومة بالذكاء الاصطناعي، ووكلاء ذكاء اصطناعي وأتمتة، وعمليات تقنية وإدارية — والمنصات التي أعمل عليها.') }),
  projects: () => ({ title: tl('Projects', 'প্রজেক্ট', 'المشاريع'), sub: tl('Live websites and tools I have built, with what each one does.', 'আমার তৈরি লাইভ ওয়েবসাইট ও টুলস, প্রতিটি কী কাজ করে তা সহ।', 'مواقع وأدوات حيّة بنيتها، مع ما يقدّمه كل منها.') }),
  media: () => ({ title: tl('Videos & photos', 'ভিডিও ও ছবি', 'فيديوهات وصور'), sub: tl('Quran recitations, Salah teaching, class recordings and moments.', 'কুরআন তিলাওয়াত, নামাজ শিক্ষা, ক্লাসের রেকর্ডিং ও বিভিন্ন মুহূর্ত।', 'تلاوات قرآنية وتعليم الصلاة وتسجيلات الدروس ولحظات مختارة.') }),
};

/** Title block for the detail pages (the home page has the hero instead). */
const PageIntro = ({ page, who }: { page: Exclude<PageKey, 'home'>; who: Identity }) => {
  const { title, sub } = PAGE_TEXT[page](who);
  return (
    <section className="relative gutter-x pt-[calc(var(--nav-h)_+_2.5rem)] pb-4">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-fuchsia-300/30 via-transparent to-transparent dark:from-fuchsia-600/20" />
      <div className="container-site">
        <nav aria-label={tl('Breadcrumb', 'পথনির্দেশ', 'مسار التنقل')} className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
          <a href="/" className="hover:text-fuchsia-500">{tl('Home', 'হোম', 'الرئيسية')}</a><ChevronRight size={13} /><span className="text-slate-700 dark:text-slate-200">{title}</span>
        </nav>
        <h1 className="font-display text-[clamp(2rem,1.5rem+2.4vw,3.25rem)] font-bold leading-tight text-slate-900 dark:text-white">{title}</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">{sub}</p>
      </div>
    </section>
  );
};

const pickLines = (b: { en: string[]; bn: string[]; ar?: string[] }, l: Lang) => (l === 'ar' ? (b.ar?.length ? b.ar : b.en) : b[l]?.length ? b[l] : b.en);

/** Home page: a short invitation to the teaching page. */
const TeachingTeaser = ({ lang }: { lang: Lang }) => {
  const t = useSite().content.teaching;
  const courses = t.courses.filter(c => c.visible).slice(0, 3);
  return (
    <section id="teaching-teaser" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        <div className="relative grid items-center gap-8 overflow-hidden rounded-[2rem] border border-emerald-300/40 bg-gradient-to-br from-emerald-50 via-white to-fuchsia-50 p-6 shadow-xl dark:border-emerald-500/20 dark:from-[#04261f] dark:via-[#0b0222] dark:to-[#1a0640] sm:p-10 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-[12px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300"><BookOpen size={14} />{tl('Quran & Islamic studies', 'কুরআন ও ইসলামিক স্টাডিজ', 'القرآن والدراسات الإسلامية')}</span>
            <h2 className="mt-4 font-display text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] font-bold leading-tight text-slate-900 dark:text-white">{tl('Learn Quran & Tajweed online, one step at a time', 'অনলাইনে কুরআন ও তাজবীদ শিখুন, ধাপে ধাপে', 'تعلّم القرآن والتجويد عبر الإنترنت خطوة بخطوة')}</h2>
            <p className="mt-3 max-w-xl text-slate-600 dark:text-slate-300">{tl('Live classes with a Hafez for children and adults — recitation with Tajweed, Hifz guidance and Islamic basics. Start with a free trial class.', 'একজন হাফেজের সাথে শিশু ও বড়দের লাইভ ক্লাস — তাজবীদসহ তিলাওয়াত, হিফজ নির্দেশনা ও ইসলামের মৌলিক শিক্ষা। শুরু করুন একটি ফ্রি ট্রায়াল ক্লাস দিয়ে।', 'دروس مباشرة مع حافظ للأطفال والكبار — تلاوة بالتجويد وتوجيه للحفظ وأساسيات الإسلام. ابدأ بدرس تجريبي مجاني.')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => { startBooking(''); document.getElementById('appointment')?.scrollIntoView({ behavior: 'smooth' }); }} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 hover:brightness-110"><CalendarCheck size={16} />{tl('Book a free trial class', 'ফ্রি ট্রায়াল ক্লাস বুক করুন', 'احجز درسًا تجريبيًا مجانيًا')}</button>
              <a href={PAGE_PATH.teaching} className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 hover:border-fuchsia-400 dark:border-white/15 dark:text-slate-200">{tl('Courses & plans', 'কোর্স ও প্ল্যান দেখুন', 'الدورات والخطط')}<ChevronRight size={16} /></a>
            </div>
          </div>
          {courses.length === 0 && (
            <ul className="grid gap-3">
              {[
                [tl('Recitation with Tajweed', 'তাজবীদসহ তিলাওয়াত', 'التلاوة بالتجويد'), tl('Correct letters, rules and a beautiful, natural voice.', 'সঠিক উচ্চারণ, নিয়ম আর সুন্দর স্বাভাবিক কণ্ঠ।', 'نطق صحيح وأحكام وصوت جميل طبيعي.')],
                [tl('Hifz guidance', 'হিফজ নির্দেশনা', 'توجيه الحفظ'), tl('A steady plan for memorising and revising.', 'মুখস্থ আর ঝালাইয়ের জন্য নিয়মিত পরিকল্পনা।', 'خطة ثابتة للحفظ والمراجعة.')],
                [tl('Islamic basics for all ages', 'সব বয়সীদের জন্য ইসলামী মৌলিক শিক্ষা', 'أساسيات الإسلام لجميع الأعمار'), tl('Salah, duas and good character — for children and adults.', 'নামাজ, দোয়া ও উত্তম চরিত্র — শিশু ও বড়দের জন্য।', 'الصلاة والأدعية وحسن الخلق — للأطفال والكبار.')],
              ].map(([h, d]) => (
                <li key={h} className="flex gap-3 rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-500" />
                  <span><span className="block font-bold text-slate-900 dark:text-white">{h}</span><span className="text-[13px] text-slate-600 dark:text-slate-300">{d}</span></span>
                </li>
              ))}
            </ul>
          )}
          {courses.length > 0 && (
            <ul className="grid gap-3">
              {courses.map(c => (
                <li key={c.id} className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center justify-between gap-2"><span className="font-bold text-slate-900 dark:text-white">{c.name}</span><span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[12px] font-bold text-emerald-700 dark:text-emerald-300">{pickL(c.level, lang)}</span></div>
                  <p className="mt-1 line-clamp-2 text-[13px] text-slate-600 dark:text-slate-300">{(pickLines(c.points, lang)).join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

const SectionHeading = ({ title, subtitle }: { title: string, subtitle: string }) => (
  <motion.div 
    initial={{ opacity: 0, y: 30 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-50px" }}
    transition={{ duration: 0.6 }}
    className="mb-12"
  >
    <h2 className="text-fuchsia-700 dark:text-fuchsia-400 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
      <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500"></span>
      {subtitle}
    </h2>
    <h3 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
  </motion.div>
);




// --- Social links (hidden when URL is empty) ---
const SocialLinks = ({ s, size, className, big = false }: { s: SiteSettings, size: number, className: string, big?: boolean }) => {
  const items = [
    { url: s.linkedin, title: 'LinkedIn', Icon: Linkedin, hover: 'hover:bg-[#0A66C2]' },
    { url: s.facebook, title: 'Facebook', Icon: Facebook, hover: 'hover:bg-[#1877F2]' },
    { url: s.github, title: 'GitHub', Icon: Github, hover: 'hover:bg-[#333]' },
    { url: s.instagram, title: 'Instagram', Icon: Instagram, hover: 'hover:bg-[#E4405F]' },
    { url: s.whatsapp ? `https://wa.me/${s.whatsapp}` : '', title: 'WhatsApp', Icon: MessageCircle, hover: 'hover:bg-[#25D366]' },
    { url: s.youtube, title: 'YouTube', Icon: Youtube, hover: 'hover:bg-[#FF0000]' },
    { url: s.twitter, title: 'X / Twitter', Icon: Twitter, hover: 'hover:bg-black' },
    { url: s.website, title: tl('Website', 'ওয়েবসাইট', 'الموقع'), Icon: Globe, hover: 'hover:bg-fuchsia-600' },
  ].filter(i => i.url);
  return (
    <div className={className}>
      {items.map(({ url, title, Icon, hover }) => (
        <a key={title} href={url} target="_blank" rel="noreferrer" title={title} aria-label={title}
          className={`${big ? 'w-10 h-10' : 'w-9 h-9'} bg-slate-100 dark:bg-white/5 ${hover} rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-white hover:border-transparent hover:-translate-y-0.5 transition-all border border-slate-300 dark:border-white/10`}>
          <Icon size={size} />
        </a>
      ))}
    </div>
  );
};

// --- Main App Component ---




const ROLE_MS = 3200;
/** Rotating roles in a glass pill: soft blur cross-fade plus a slim progress bar. Pauses on hover/focus. */
const RoleCarousel = ({ roles }: { roles: string[] }) => {
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const reduce = useReducedMotion();
  const count = roles.length;

  React.useEffect(() => { setIndex(0); }, [roles]);
  React.useEffect(() => {
    if (paused || count < 2) return;
    const timer = setTimeout(() => setIndex(prev => (prev + 1) % count), ROLE_MS);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  if (!count) return null;
  const role = roles[index % count];

  return (
    <div
      className="hero-roles mt-4 sm:mt-5 flex w-full flex-col items-center gap-2.5 px-2"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
    >
      <div className="hero-role-slot flex h-[4.25rem] w-full items-center justify-center sm:h-14" aria-live="polite" aria-atomic="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={index}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97, filter: 'blur(8px)' }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97, filter: 'blur(8px)' }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex max-w-full items-center gap-2.5 rounded-2xl border border-fuchsia-300/60 bg-white/70 px-4 py-2.5 shadow-lg shadow-fuchsia-900/10 backdrop-blur-md dark:border-fuchsia-400/25 dark:bg-white/[0.06] dark:shadow-fuchsia-950/40 sm:rounded-full sm:px-6"
          >
            <Sparkles size={16} className="shrink-0 text-amber-500 dark:text-amber-300" aria-hidden="true" />
            <span className="text-balance text-[15px] font-semibold leading-snug text-fuchsia-700 dark:text-fuchsia-200 sm:text-lg">{role}</span>
          </motion.div>
        </AnimatePresence>
      </div>
      {count > 1 && (
        <div className="h-[3px] w-24 overflow-hidden rounded-full bg-slate-300/60 dark:bg-white/10" aria-hidden="true">
          <motion.div
            key={`${index}-${paused}`}
            className="h-full origin-left rounded-full bg-gradient-to-r from-fuchsia-500 via-purple-500 to-amber-400"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: paused || reduce ? 0.2 : ROLE_MS / 1000, ease: 'linear' }}
          />
        </div>
      )}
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



const WhatsAppWidget = ({ language, phoneNumber, who }: { language: string, phoneNumber: string, who: Identity }) => {
  const [isOpen, setIsOpen] = useState(false);
  
  const templates = language === "bn" ? [
    "আসসালামু আলাইকুম, আমি আপনার সার্ভিস সম্পর্কে জানতে চাই।",
    "আমি আপনার সাথে একটি প্রজেক্ট নিয়ে আলোচনা করতে চাই।",
    "আপনার কনসালটেন্সি ফি কত?",
    "আমার আইটি সাপোর্ট প্রয়োজন।"
  ] : language === "ar" ? [
    "السلام عليكم، أودّ معرفة المزيد عن خدماتك.",
    "أودّ مناقشة مشروع معك.",
    "كم رسوم الاستشارة لديك؟",
    "أحتاج إلى دعم تقني."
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
    <div className="flex flex-col items-end rtl:items-start pointer-events-auto">
      <AnimatePresence>
        {isOpen && (
          <motion.div role="dialog" aria-label={tl('WhatsApp message', 'WhatsApp মেসেজ', 'رسالة واتساب')}
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl p-4 shadow-xl shadow-fuchsia-900/10 w-72"
          >
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <MessageCircle size={18} className="text-green-500" />
              <span className="font-bold text-slate-800 dark:text-white text-sm">
                {byWho(who, tl('How can I help you?', 'কিভাবে সাহায্য করতে পারি?', 'كيف يمكنني مساعدتك؟'), tl('How can we help you?', 'কিভাবে সাহায্য করতে পারি?', 'كيف يمكننا مساعدتك؟'))}
              </span>
            </div>
            <div className="space-y-2">
              {templates.map((text, i) => (
                <button 
                  key={i}
                  onClick={() => handleTemplateClick(text)}
                  className="w-full text-start text-xs bg-slate-50 dark:bg-[#05011a] hover:bg-green-50 dark:hover:bg-green-900/20 text-slate-700 dark:text-slate-300 hover:text-green-600 dark:hover:text-green-400 p-2 rounded-lg transition-colors border border-transparent hover:border-green-200 dark:hover:border-green-900/50"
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
        aria-label={isOpen ? tl('Close WhatsApp messages', 'WhatsApp মেসেজ বন্ধ করুন', 'إغلاق رسائل واتساب') : tl('Message on WhatsApp', 'WhatsApp-এ মেসেজ করুন', 'راسلني على واتساب')}
        aria-expanded={isOpen}
        className="h-[44px] w-[44px] 2xl:h-[48px] 2xl:w-[48px] bg-[#25D366] hover:bg-[#1ebd5a] text-white rounded-full flex items-center justify-center shadow-lg shadow-green-500/30 transition-transform hover:scale-110 active:scale-95 shrink-0"
      >
        {isOpen ? <X size={20} /> : (
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" viewBox="0 0 16 16">
            <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232"/>
          </svg>
        )}
      </button>
    </div>
  );
};

const AiChatbotWidget = ({ language, settings }: { language: string, settings: SiteSettings }) => {
  const [isOpen, setIsOpen] = useState(false);
  // The greeting is built on every render, so it follows a language switch; only the conversation is kept.
  const greeting = { role: 'bot' as const, text: tl('Assalamu Alaikum! I am Al Amin\'s AI Assistant. How can I help you?', 'আসসালামু আলাইকুম! আমি আল আমিনের এআই অ্যাসিস্ট্যান্ট। আমি আপনাকে কীভাবে সাহায্য করতে পারি?') };
  const [conversation, setMessages] = useState<{role: 'user'|'bot', text: string}[]>([]);
  const messages = [greeting, ...conversation];
  const [input, setInput] = useState('');

  const suggestions = language === 'ar' ? [
    'ما الخدمات التي تقدمها؟',
    'كم رسوم الاستشارة؟',
    'كيف أتواصل معك؟'
  ] : language === 'bn' ? [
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
      let reply = tl('Sorry, I am currently programmed for basic info only. If you need specific details, please contact via WhatsApp.', 'দুঃখিত, আমি বর্তমানে শুধু সাধারণ তথ্যের জন্য প্রোগ্রাম করা। আপনার যদি বিশেষ কিছু জানার থাকে তবে অনুগ্রহ করে WhatsApp এ যোগাযোগ করুন।');
      const lowerInput = textToSend.toLowerCase();
      if (lowerInput.includes('fee') || lowerInput.includes('ফি') || lowerInput.includes('رسوم')) {
         reply = tl('My consultancy fee depends on the service. Please message on WhatsApp for details.', 'আমার কনসালটেন্সি ফি সাধারণত সেবার উপর নির্ভর করে। বিস্তারিত জানতে WhatsApp এ মেসেজ দিন।');
      } else if (lowerInput.includes('skill') || lowerInput.includes('দক্ষতা') || lowerInput.includes('skil') || lowerInput.includes('সার্ভিস') || lowerInput.includes('service')) {
         reply = tl('I am skilled in Full-Stack Web Development, IT Management, and Islamic Instruction and provide related services.', 'আমি ফুল স্ট্যাক ওয়েব ডেভেলপমেন্ট, আইটি ম্যানেজমেন্ট এবং ইসলামিক নির্দেশনায় দক্ষ এবং এ বিষয়ক সার্ভিস প্রদান করি।');
      } else if (lowerInput.includes('hello') || lowerInput.includes('hi') || lowerInput.includes('সালাম')) {
         reply = tl('Hello! How can I assist you today?', 'ওয়ালাইকুম আসসালাম! বলুন কীভাবে সহায়তা করতে পারি?');
      } else if (lowerInput.includes('contact') || lowerInput.includes('যোগাযোগ') || lowerInput.includes('تواصل')) {
         reply = language === 'ar' ? 'يمكنك التواصل معي مباشرة عبر واتساب (' + settings.phone + ') أو البريد الإلكتروني (' + settings.email + ').' : language === 'bn' ? 'আপনি আমার সাথে সরাসরি WhatsApp (' + settings.phone + ') অথবা Email (' + settings.email + ') এর মাধ্যমে যোগাযোগ করতে পারেন।' : 'You can contact me directly via WhatsApp (' + settings.phone + ') or Email (' + settings.email + ').';
      }
      setMessages(prev => [...prev, { role: 'bot', text: reply }]);
    }, 1000);
  };

  return (
    <div className="flex flex-col items-end rtl:items-start pointer-events-auto">
      <AnimatePresence>
        {isOpen && (
          <motion.div role="dialog" aria-label={tl('AI Assistant', 'এআই অ্যাসিস্ট্যান্ট')} 
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl shadow-xl shadow-fuchsia-900/10 w-80 overflow-hidden flex flex-col h-[26rem]"
          >
            <div className="flex items-center gap-2 p-4 bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white">
              <Sparkles size={18} />
              <span className="font-bold text-sm">
                {tl('AI Assistant', 'এআই অ্যাসিস্ট্যান্ট')}
              </span>
              <button onClick={() => setIsOpen(false)} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="ms-auto flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-white/20">
                <X size={16} />
              </button>
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-[#12042b]/50">
              {messages.map((msg, idx) => (
                <div key={idx} className={'flex ' + (msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={(msg.role === 'user' ? 'bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white rounded-tr-sm shadow-md' : 'bg-white dark:bg-[#0d0436] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-tl-sm shadow-sm') + ' max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed'}>
                    {msg.text}
                  </div>
                </div>
              ))}
              
              {messages.length === 1 && (
                <div className="flex flex-col gap-2 mt-4 pt-2">
                  <span className="text-xs text-slate-400 dark:text-slate-400 font-medium px-1">
                    {tl('Suggested queries:', 'সাধারণ জিজ্ঞাসা:')}
                  </span>
                  {suggestions.map((suggestion, idx) => (
                    <button 
                      key={idx}
                      onClick={() => handleSend(suggestion)}
                      className="text-left text-[13px] bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 hover:bg-fuchsia-50 dark:hover:bg-fuchsia-900/20 text-slate-700 dark:text-slate-300 hover:text-fuchsia-600 dark:hover:text-fuchsia-400 p-2 rounded-lg transition-colors shadow-sm"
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
                aria-label={tl('Your message', 'আপনার মেসেজ', 'رسالتك')}
                placeholder={tl('Type a message...', 'মেসেজ টাইপ করুন...')}
                className="flex-1 bg-slate-100 dark:bg-[#05011a] border border-slate-200 dark:border-slate-800 rounded-full px-4 py-2 text-[13px] outline-none focus:border-fuchsia-500 dark:text-white"
              />
              <button 
                onClick={() => handleSend()}
                aria-label={tl('Send', 'পাঠান', 'إرسال')}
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
        aria-label={isOpen ? tl('Close the AI assistant', 'এআই অ্যাসিস্ট্যান্ট বন্ধ করুন', 'إغلاق المساعد الذكي') : tl('Open the AI assistant', 'এআই অ্যাসিস্ট্যান্ট খুলুন', 'فتح المساعد الذكي')}
        aria-expanded={isOpen}
        className="h-[44px] w-[44px] 2xl:h-[48px] 2xl:w-[48px] bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-700 hover:to-purple-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-fuchsia-500/30 transition-transform hover:scale-110 active:scale-95 shrink-0"
      >
        {isOpen ? <X size={20} /> : <Sparkles size={22} />}
      </button>
    </div>
  );
};

/* Blog pages live at real paths (/blog, /blog/<slug>) so search engines can index them. */
const blogPath = () => {
  const p = window.location.pathname.replace(/\/+$/, '');
  return p === '/blog' ? '#blog/all' : p.startsWith('/blog/') ? `#blog/${p.slice(6)}` : '';
};
/** /terms and /privacy are real addresses (server-rendered for search engines and agents); #terms still works. */
const legalPath = () => {
  const p = window.location.pathname.replace(/\/+$/, '');
  return p === '/terms' ? '#terms' : p === '/privacy' ? '#privacy' : '';
};
// The /terms and /privacy addresses win over a hash, so /privacy#section opens the policy at that section.
const currentRoute = () => blogPath() || legalPath() || window.location.hash;
/** Old one-page links (/#teaching, /#project-x …) move to the page that now holds that section. */
const HOME_ALSO = ['services', 'projects'];
const movePageHash = () => {
  if ((pageFromPath() ?? 'home') !== 'home') return;
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (!id || HOME_ALSO.includes(id)) return;
  const to = hrefForSection(id);
  if (to && !to.startsWith('/#')) window.location.replace(to);
};

/** Old shared links (#blog/<slug>) move to the new address. */
/** /contact is the home page's contact section. */
const moveContactPath = () => {
  if (window.location.pathname.replace(/\/+$/, '') === '/contact') window.history.replaceState(null, '', '/#contact');
};

const moveOldBlogLink = () => {
  const h = window.location.hash;
  if (!h.startsWith('#blog/')) return;
  const slug = h.slice(6);
  window.history.replaceState(null, '', !slug || slug === 'all' ? '/blog' : `/blog/${slug}`);
};

export default function App() {
  const rawSite = useSiteData();
  // Settings → Website: colours, theme, background, header, footer, home sections, booking chooser (shared/siteLook.ts)
  const look = useMemo(() => siteLookOf(rawSite.data.settings), [rawSite.data.settings]);
  const who = identityOf(rawSite.data.settings);
  const [route, setRoute] = useState(() => { moveContactPath(); moveOldBlogLink(); movePageHash(); return currentRoute(); });
  useEffect(() => {
    const onNav = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onNav);
    window.addEventListener('popstate', onNav);
    return () => { window.removeEventListener('hashchange', onNav); window.removeEventListener('popstate', onNav); };
  }, []);
  // Shared links (#projects, #contact, #project-<id> …) must land on their section. The page is built
  // after load, so the browser's own jump finds nothing; retry while content above settles, and stop
  // as soon as the visitor scrolls or taps themselves.
  useEffect(() => {
    const raw = decodeURIComponent(window.location.hash.slice(1));
    if (blogPath() || !raw || ['admin', 'terms', 'privacy', 'review'].includes(raw) || raw.startsWith('blog/') || raw.startsWith('booking/')) return;
    const id = raw.startsWith('project-') ? 'projects' : raw;
    let cancelled = false;
    const stop = () => { cancelled = true; };
    const events = ['wheel', 'touchmove', 'keydown', 'pointerdown', 'hashchange'] as const;
    events.forEach(e => window.addEventListener(e, stop, { passive: true }));
    const go = () => { if (!cancelled) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' }); };
    const timers = [0, 200, 600, 1200].map(ms => window.setTimeout(go, ms));
    // Sections above can still grow (images, saved content) after that; follow the page as it settles for a few seconds.
    let frame = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(go); });
    ro.observe(document.body);
    const done = window.setTimeout(() => ro.disconnect(), 8000);
    return () => { timers.forEach(clearTimeout); clearTimeout(done); cancelAnimationFrame(frame); ro.disconnect(); events.forEach(e => window.removeEventListener(e, stop)); };
  }, []);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => { if (!mobileMenuOpen) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileMenuOpen(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [mobileMenuOpen]);
  // Light / dark / same as the device: the visitor's pick, else the owner's default (dark unless changed)
  const theme = useSiteTheme(look.look.theme, rawSite.ctx.configured);
  const isDarkMode = theme.dark;
  const [language, setLanguageState] = useState<Lang>(initialLang);
  // Switching to Arabic first loads the Arabic dictionary (a separate file), then shows the page in Arabic.
  const setLanguage = (l: Lang) => { if (l === 'ar') loadAr().then(() => setLanguageState('ar'), () => setLanguageState('ar')); else setLanguageState(l); };
  setLang(language);
  // Arabic: every { en, bn } value also gets its Arabic (stored, else the built-in dictionary, else English)
  const site = useMemo(() => (language === 'ar' ? { ...rawSite, data: fillAr(rawSite.data), ctx: fillAr(rawSite.ctx) } : rawSite), [rawSite, language]);
  useGoogleAnalytics(rawSite.data.settings.gaId);
  // Settings → Integrations → Tracking (Tag Manager, Meta Pixel, Clarity, Google Ads), same rules as Analytics
  useSiteTracking(rawSite.data.settings.tracking);
  setConversionTracking(rawSite.data.settings.tracking);
  // Settings → Website → Languages: the language button offers only the languages switched on
  const siteLangs = siteLangList(rawSite.data.settings);
  const nextSiteLang = (l: Lang): Lang => siteLangs[(siteLangs.indexOf(l) + 1) % siteLangs.length] || 'en';
  useEffect(() => { if (!siteLangs.includes(language)) setLanguageState('en'); }, [siteLangs.join(), language]); // eslint-disable-line react-hooks/exhaustive-deps
  // Settings → Promotions: announcement bar (moves the fixed menu down while it shows) and the offer pop-up
  const promoTz = rawSite.ctx.appointments.timezone || 'Asia/Dhaka';
  const bar = useAnnouncement(rawSite.data.settings, language, promoTz);
  const reviewDisplay = reviewDisplayOf(rawSite.data.settings);
  const siteCtx = site.ctx;
  const page: PageKey = pageFromPath() ?? 'home';
  // Home page tab title and description in the visitor's language (Dashboard → Site settings & SEO).
  // Detail pages, the blog and the legal pages set their own.
  const seo = rawSite.data.settings.seo;
  useEffect(() => {
    if (page !== 'home' || blogPath() || /^#(blog\/|booking\/|terms|privacy|review|admin)/.test(window.location.hash)) return;
    document.title = seoTitle(seo, language);
    document.querySelector('meta[name="description"]')?.setAttribute('content', seoDescription(seo, language));
  }, [page, language, seo]);
  // A #section link whose section lives on another page goes to that page.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = decodeURIComponent(a.getAttribute('href')!.slice(1));
      if (!id || document.getElementById(id)) return;
      const to = hrefForSection(id);
      if (!to || to.split('#')[0] === (window.location.pathname.replace(/\/+$/, '') || '/')) return;
      e.preventDefault();
      window.location.href = to;
    };
    // A changed #section that is not on this page (typed, or an old link) also moves to its page
    const onHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id || document.getElementById(id) || HOME_ALSO.includes(id)) return;
      const to = hrefForSection(id);
      if (to && to.split('#')[0] !== (window.location.pathname.replace(/\/+$/, '') || '/')) window.location.replace(to);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('hashchange', onHash);
    return () => { document.removeEventListener('click', onClick); window.removeEventListener('hashchange', onHash); };
  }, []);
  useEffect(() => {
    if (page === 'home') return;
    const prev = document.title;
    document.title = `${PAGE_TEXT[page](who).title} | ${tl('Al Amin', 'আল আমিন', 'الأمين')}`;
    return () => { document.title = prev; };
  }, [page, language, who]);
  const brand = siteCtx.content.branding;
  const navOn = siteCtx.content.mobileNav.enabled;
  const [fontSizeIndex, setFontSizeIndex] = useTextSize(); // 0 = Small, 1 = Normal, 2 = Large
  const [showScroll, setShowScroll] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  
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
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl(language) ? 'rtl' : 'ltr';
    try { localStorage.setItem('site-lang', language); } catch { /* ignore */ }
    // A language version's address (?lang=bn) follows the switch, so a shared link opens in the same language.
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('lang') || language !== 'en') {
        if (language === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', language);
        if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u.href);
      }
    } catch { /* ignore */ }
  }, [language]);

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
  
  const arData = useMemo(() => arabize(tData.en), [language === 'ar']); // again once the Arabic dictionary has loaded
  const currentLangData = (language === 'ar' ? arData : tData[language]) as typeof tData.en;

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  
  const handleResume = async (e: React.MouseEvent) => {
    e.preventDefault();
    // Settings → Home & portfolio → CV / resume: the owner's own link first
    if (look.cvUrl) { window.open(look.cvUrl, '_blank', 'noopener'); return; }
    try {
      const r = await fetch('/Al_Amin_Resume.pdf', { method: 'HEAD' });
      if (r.ok && (r.headers.get('content-type') || '').includes('pdf')) {
        const a = document.createElement('a'); a.href = '/Al_Amin_Resume.pdf'; a.download = 'Al_Amin_Resume.pdf'; a.click();
        return;
      }
    } catch { /* fall through to print */ }
    window.print();
  };

  // Modules switched off in the dashboard (Settings → Modules) leave the menu, footer and page.
  const mod = (m: ModuleId) => moduleOn(site.data.settings as { modulesOff?: unknown }, m);
  const fset = site.data.settings as Parameters<typeof featureOn>[0];
  // Settings → Header & footer → Header menu: Home plus up to five links (pages, sections or addresses)
  const PAGE_NAME: Record<string, () => string> = {
    home: () => tl('Home', 'হোম', 'الرئيسية'), about: () => tl('About', 'পরিচিতি', 'نبذة'), teaching: () => tl('Teaching', 'শিক্ষকতা', 'التدريس'),
    services: () => tl('Services', 'সার্ভিস', 'الخدمات'), projects: () => tl('Projects', 'প্রজেক্ট', 'المشاريع'), media: () => tl('Media', 'মিডিয়া', 'الوسائط'),
    blog: () => tl('Blog', 'ব্লগ', 'المدونة'), books: () => tl('Books', 'বই', 'الكتب'), lectures: () => tl('Lectures', 'আলোচনা', 'المحاضرات'),
    events: () => tl('Events', 'অনুষ্ঠান', 'الفعاليات'), questions: () => tl('Q&A', 'প্রশ্নোত্তর', 'سؤال وجواب'), contact: () => tl('Contact', 'যোগাযোগ', 'تواصل'), privacy: () => tl('Privacy Policy', 'গোপনীয়তা নীতি', 'سياسة الخصوصية'),
    terms: () => tl('Terms & Conditions', 'শর্তাবলি', 'الشروط والأحكام'), appointment: () => tl('Book', 'বুক করুন', 'احجز'),
    testimonials: () => tl('Reviews', 'রিভিউ', 'التقييمات'), faq: () => tl('FAQ', 'প্রশ্নোত্তর', 'الأسئلة الشائعة'), profile: () => tl('Profile', 'প্রোফাইল', 'الملف الشخصي'),
    resume: () => tl('Resume', 'রেজুমে', 'السيرة الذاتية'), journey: () => tl('Journey', 'যাত্রা', 'المسيرة'), skills: () => tl('Skills', 'দক্ষতা', 'المهارات'),
    platforms: () => tl('Platforms', 'প্ল্যাটফর্ম', 'المنصات'), automations: () => tl('Automations', 'অটোমেশন', 'الأتمتة'),
  };
  type NavLink = { name: string; href: string; newTab?: boolean };
  const toNav = (l: MenuLink): NavLink => ({ name: pickTri(l.label, language) || PAGE_NAME[l.value]?.() || l.value, href: linkHref(l, fset), newTab: l.newTab });
  const nav: NavLink[] = [
    ...(look.header.home ? [{ name: PAGE_NAME.home(), href: '/' }] : []),
    ...look.header.links.map(toNav),
  ].filter(l => l.href);
  const footerLinks: NavLink[] = look.footer.links.map(toNav).filter(l => l.href);
  const linkAttrs = (l: NavLink) => (l.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {});
  // The phone's bottom bar drops buttons of switched-off modules (and the floating "Book" button when bookings are off).
  const NAV_KEY_MODULE: Partial<Record<MobileNavKey, ModuleId>> = { classes: 'teaching', book: 'bookings', blog: 'blog', media: 'media', reviews: 'reviews' };
  const mobileNavCfg = { ...siteCtx.content.mobileNav, items: siteCtx.content.mobileNav.items.filter(k => !NAV_KEY_MODULE[k] || mod(NAV_KEY_MODULE[k]!)), desktopButton: siteCtx.content.mobileNav.desktopButton !== false && mod('bookings') };
  const callChannels = callChannelsOf(site.data.settings as Parameters<typeof callChannelsOf>[0]);
  const bookingAction = (a: string) => a === 'chooser' || a === 'tutoring' || a === 'service';
  // A button is left out when what it opens is switched off (tutoring classes, bookings, a WhatsApp number, the call list).
  const buttonOn = (b: { show: boolean; action: string }) => b.show
    && !(bookingAction(b.action) && !mod('bookings'))
    && !(b.action === 'tutoring' && !featureOn(fset, 'tutoring'))
    && !(b.action === 'whatsapp' && !site.data.settings.whatsapp.replace(/\D/g, ''))
    && !(b.action === 'call' && !callChannels.length);
  const hb = look.header;
  const waHref = `https://wa.me/${site.data.settings.whatsapp.replace(/\D/g, '')}`;

  // Display controls: language · text size · theme menus in one pill (Settings → Header & footer → Header buttons)
  const prefBtn = 'flex h-[34px] w-[34px] items-center justify-center rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] shadow-sm transition-all hover:scale-105 hover:border-fuchsia-300 dark:hover:border-fuchsia-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400';
  const adminLabel = tl('Admin login', 'অ্যাডমিন লগইন');
  const toolsPill = (withAdmin: boolean, id: string) => (
    <HeaderTools id={id} lang={language} langs={siteLangs} onLang={setLanguage} theme={theme.choice} onTheme={theme.set} dark={isDarkMode}
      size={fontSizeIndex} onSize={setFontSizeIndex} show={{ language: hb.language.show, theme: hb.theme.show, textSize: hb.textSize.show }}
      extra={withAdmin && (
        <>
          {/* Admin sits in the same pill on tablet/desktop; phones get it in the menu to keep the bar uncluttered */}
          <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-slate-300 dark:bg-white/15 sm:block" />
          <a href="#admin" className={`${prefBtn} hidden sm:flex`} title={adminLabel} aria-label={adminLabel}><ShieldCheck size={15} className="text-sky-500 dark:text-sky-400" /></a>
        </>
      )} />
  );
  const prefTools = toolsPill(false, 'page-tools');
  // Colours and background for the public site only (removed while the dashboard is open)
  const lookStyle = useMemo(() => lookCss(look.look), [look.look]);
  useLookStyle(lookStyle, route !== '#admin');
  const lookHues = useMemo(() => { const c = lookColours(look.look); return [hueOf(c.primary), hueOf(c.secondary)] as [number, number]; }, [look.look]);

  const leave = () => { if (legalPath()) { window.location.href = '/'; return; } window.location.hash = ''; window.scrollTo(0, 0); };
  // Client links to invoices / quotations, and the public "is this genuine?" check
  const billingKey = /^\/i\/([A-Za-z0-9._-]+)\/?$/.exec(window.location.pathname)?.[1];
  if (billingKey) return <Suspense fallback={null}><PublicDoc docKey={billingKey} /></Suspense>;
  if (window.location.pathname.replace(/\/+$/, '') === '/verify') return <Suspense fallback={null}><VerifyPage /></Suspense>;
  if (route === '#admin') return <Suspense fallback={null}><AdminApp exit={leave} /></Suspense>;
  // Settings → Maintenance mode: visitors see "Back soon" (the signed-in owner gets the site from /api/site)
  if (rawSite.maintenance) return <MaintenanceScreen message={rawSite.maintenance.message} lang={language} />;
  if (route === '#terms' || route === '#privacy') {
    const kind = route === '#terms' ? 'terms' : 'privacy';
    return <Suspense fallback={null}><LegalPage kind={kind} lang={language} settings={site.data.settings} exit={leave} other={() => { window.location.href = kind === 'terms' ? '/privacy' : '/terms'; }} /></Suspense>;
  }
  if (route.startsWith('#blog/') && moduleOn(site.data.settings as { modulesOff?: unknown }, 'blog')) {
    const toBlog = () => { window.location.href = '/#blog'; };
    return <BlogPage route={route} lang={language} exit={toBlog} tools={prefTools} nav={navOn ? <MobileNav cfg={mobileNavCfg} whatsapp={site.data.settings.whatsapp} onHome={false} activeKey="blog" /> : null} />;
  }
  if (route === '#review' && moduleOn(site.data.settings as { modulesOff?: unknown }, 'reviews')) {
    const toReviews = () => { window.location.hash = '#testimonials'; setTimeout(() => document.getElementById('testimonials')?.scrollIntoView(), 80); };
    return <Suspense fallback={null}><ReviewFormPage lang={language} exit={toReviews} tools={prefTools} /></Suspense>;
  }
  if (route.startsWith('#booking/')) return <BookingPage token={route.slice(9)} lang={language} exit={leave} settings={site.data.settings} />;
  // Team → "My team on the website": /team (server-rendered by api/team.ts; the members come with /api/site only while it is on)
  if (window.location.pathname.replace(/\/+$/, '') === '/team') return <TeamPage members={siteCtx.team} lang={language} settings={site.data.settings} exit={() => { window.location.href = '/'; }} />;

  // ---------- page blocks (the home page draws them in the owner's order: Settings → Home & portfolio → Sections & order)
  const heading = (subtitle: string, title: string) => <SectionHeading subtitle={subtitle} title={title} />;
  const actionIcon = (a: string) => a === 'tutoring' ? <GraduationCap size={18} /> : a === 'service' ? <Briefcase size={18} /> : a === 'contact' ? <Mail size={18} /> : a === 'whatsapp' ? <WhatsAppGlyph size={18} /> : a === 'call' ? <Phone size={18} /> : a === 'link' ? <ChevronRight size={18} /> : <CalendarCheck size={18} />;
  const heroButtons = look.heroButtons.map((b, i) => ({ b, i })).filter(x => buttonOn(x.b));
  const heroSection = (
    <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="home" className="relative min-h-[100svh] flex flex-col items-center justify-center pt-[calc(var(--nav-h)_+_0.75rem)] pb-10 gutter-x">
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-fuchsia-300/40 via-transparent to-transparent dark:from-fuchsia-500/20"></div>
      </div>
      
      <div className="z-10 container-site flex flex-col items-center">
        <div className="w-full text-center flex flex-col items-center bg-white/40 dark:bg-[#090226]/40 backdrop-blur-xl border border-white/20 dark:border-white/10 hero-card px-5 pt-5 pb-8 sm:px-10 lg:px-14 lg:pt-6 lg:pb-10 rounded-[2rem] lg:rounded-[2.5rem] shadow-2xl relative isolate overflow-hidden"><HeroCardFx />
          <div className="mb-3 w-full flex justify-center"><GreetingPill lang={language} /></div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mb-5 flex flex-col items-center gap-2.5"><ArabicSalam lang={language} /><WelcomePill lang={language} /></motion.div>

          <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
          transition={{ opacity: { duration: 0.5 }, scale: { duration: 0.5 }, y: { repeat: Infinity, duration: 4, ease: "easeInOut" } }}
          className="hero-photo mb-6 relative mx-auto w-32 h-32 sm:w-40 sm:h-40 lg:w-44 lg:h-44"
        >
          <div className="absolute -inset-5 rounded-full bg-fuchsia-500/30 blur-2xl" />
          <div className="absolute -inset-[5px] rounded-full motion-safe:animate-[spin_8s_linear_infinite]" style={{ background: 'conic-gradient(from 0deg, var(--look-a, #d946ef), var(--look-b, #6366f1), #22d3ee, var(--look-a, #d946ef))' }} />
          <div className="absolute inset-0 rounded-full overflow-hidden bg-white ring-4 ring-white dark:ring-[#090226] shadow-2xl">
            <CropImg src={brandPhoto(brand)} crop={brand.heroCrop} alt={currentLangData.hero.name} />
          </div>
        </motion.div>

        
        <motion.h1 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="hero-title text-[clamp(2.5rem,1.6rem+3.2vw,4.5rem)] font-display font-bold tracking-tight text-slate-900 dark:text-white mb-3 leading-none"
        >
          {currentLangData.hero.greeting} <span className="text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 via-purple-400 to-amber-300">{currentLangData.hero.name}</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="hero-identity text-sm sm:text-base font-semibold sm:uppercase tracking-wide sm:tracking-[0.2em] text-slate-600 dark:text-slate-300"
        >
          {tl('Hafez, Educator & AI Technologist', 'হাফেজ, শিক্ষক ও এআই টেকনোলজিস্ট')}
        </motion.p>

        <RoleCarousel roles={siteCtx.content.heroRoles[language]} />
        {/* Settings → Home & portfolio → Home page top: two big buttons (Book a Class · Hire Me for a Project) */}
        {heroButtons.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="hero-ctas mt-5 flex w-full max-w-xl flex-col items-stretch justify-center gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
            {heroButtons.map(({ b, i }) => (
              <ActionLink key={i} b={b} whatsapp={site.data.settings.whatsapp} testId={`hero-btn-${i + 1}`}
                className={i === 0
                  ? 'group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-[15px] font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fuchsia-400/40'
                  : 'group inline-flex items-center justify-center gap-2 rounded-full border-2 border-fuchsia-400/70 bg-white/70 px-6 py-3 text-[15px] font-bold text-fuchsia-700 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-fuchsia-500 hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fuchsia-400/40 dark:border-fuchsia-400/40 dark:bg-white/[0.06] dark:text-fuchsia-100 dark:hover:bg-white/10'}>
                {actionIcon(b.action)}{buttonText(b, language, who)}
              </ActionLink>
            ))}
          </motion.div>
        )}
        <HeroStats lang={language} projects={site.data.projects.filter(p => p.visible).length} categories={new Set(site.data.projects.filter(p => p.visible).map(p => p.category)).size} />
        </div>
      </div>
    </motion.section>
  );
  const servicesSection = <ServicesSection lang={language} whatsapp={site.data.settings.whatsapp} heading={heading(byWho(who, tl('What I do', 'আমি যা করি', 'ما أقدّمه'), tl('What we do', 'আমরা যা করি', 'ما نقدّمه')), tl('Services & Expertise', 'আমার সার্ভিসসমূহ'))} />;
  const projectsSection = (
    <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="projects" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30 bg-slate-50 dark:bg-[#12042b]/50">
      <div className="container-site">
        <SectionHeading subtitle={currentLangData.projects.subtitle} title={currentLangData.projects.title} />

        <ProjectsGallery projects={site.data.projects} categories={site.data.categories} lang={language} limit={page === 'home' ? 3 : undefined} />
        {page === 'home' && <div className="mt-8 text-center"><a href={PAGE_PATH.projects} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-6 py-3 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">{tl('See all projects', 'সব প্রজেক্ট দেখুন', 'عرض كل المشاريع')}<ChevronRight size={16} /></a></div>}

        {/* How I Work: one process for every service */}
        {page === 'projects' && <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="mt-16">
          <div className="mb-8 text-center">
            <h3 className="font-display text-xl font-bold uppercase tracking-widest text-slate-900 dark:text-white">{currentLangData.projects.howTitle}</h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{currentLangData.projects.howSub}</p>
          </div>
          <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            <span aria-hidden="true" className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[3.25rem] hidden h-px bg-gradient-to-r from-fuchsia-500/0 via-fuchsia-500/50 to-fuchsia-500/0 lg:block" />
            {[
              [MessagesSquare, currentLangData.projects.how1, currentLangData.projects.how1Desc],
              [ClipboardList, currentLangData.projects.how2, currentLangData.projects.how2Desc],
              [Rocket, currentLangData.projects.how3, currentLangData.projects.how3Desc],
              [LifeBuoy, currentLangData.projects.how4, currentLangData.projects.how4Desc],
            ].map(([Icon, title, desc], idx) => {
              const I = Icon as typeof Rocket;
              return (
                <li key={idx} className="relative flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm transition-colors hover:border-fuchsia-400/60 dark:border-white/10 dark:bg-[#12042b]/80">
                  <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30">
                    <I size={24} />
                    <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs font-bold text-slate-900 ring-2 ring-white dark:ring-[#12042b]">{idx + 1}</span>
                  </span>
                  <h4 className="mt-4 font-bold text-slate-900 dark:text-white">{title as string}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{desc as string}</p>
                </li>
              );
            })}
          </ol>
        </motion.div>}

      </div>
    </motion.section>
  );
  const reviewsSection = (reviewDisplay.pages as string[]).includes(page) && mod('reviews') ? <ReviewsCarousel lang={language} items={applyReviewDisplay(site.data.testimonials, reviewDisplay)} heading={<SectionHeading subtitle={currentLangData.testimonials.subtitle} title={currentLangData.testimonials.title} />} /> : null;
  const contactSection = <ContactSection booking={mod('bookings') ? <AppointmentSection bare lang={language} settings={site.data.settings} /> : undefined} heading={<SectionHeading subtitle={currentLangData.contact.subtitle} title={currentLangData.contact.title} />} />;
  const homeBlock = (k: string): React.ReactNode => {
    switch (k) {
      case 'hero': return heroSection;
      case 'finder': return <ServiceFinder lang={language} whatsapp={site.data.settings.whatsapp} />;
      case 'glance': return <AtAGlance lang={language} projects={site.data.projects.filter(p => p.visible).length} onResume={handleResume} />;
      case 'services': return servicesSection;
      case 'teaching': return <TeachingTeaser lang={language} />;
      case 'projects': return projectsSection;
      case 'about': return (
        <section id="about" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
          <div className="container-site">
            {heading(currentLangData.profile.subtitle, currentLangData.profile.title)}
            <ProfileCard lang={language} settings={site.data.settings} photo={brandPhoto(brand)} name={currentLangData.hero.name} onResume={handleResume} social={<SocialLinks s={site.data.settings} size={15} className="flex items-center gap-2" />} />
            <div className="mt-6 text-center"><a href={PAGE_PATH.about} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-6 py-3 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">{PAGE_TEXT.about(who).title}<ChevronRight size={16} /></a></div>
          </div>
        </section>
      );
      case 'journey': return <JourneySection lang={language} />;
      case 'platforms': return <PlatformCards lang={language} heading={heading(tl('Where I work', 'আমার কাজের ক্ষেত্র'), tl('Platforms & Workflows', 'প্ল্যাটফর্ম ও ওয়ার্কফ্লো'))} />;
      case 'automations': return <AutomationsSection lang={language} />;
      case 'media': return <Suspense fallback={<div className="min-h-[40vh]" />}><MediaSection lang={language} settings={site.data.settings} heading={heading(tl('Media', 'মিডিয়া'), siteCtx.content.media.heading[language])} /></Suspense>;
      case 'reviews': return reviewsSection;
      case 'blog': return <BlogSection lang={language} heading={heading(tl('Blog', 'ব্লগ'), tl('Articles & Insights', 'লেখা ও ভাবনা'))} />;
      case 'faq': return <FaqSection lang={language} heading={heading(tl('Good to know', 'জানতে চান?'), tl('Frequently Asked Questions', 'সচরাচর জিজ্ঞাসিত প্রশ্ন'))} />;
      case 'leadMagnet': return <FreeGuide lang={language} />;
      case 'contact': return contactSection;
      case 'team': return <TeamSection members={siteCtx.team} lang={language} heading={heading(tl('Who I work with', 'যাঁদের সাথে কাজ করি', 'من أعمل معهم'), teamTitle(site.data.settings))} />;
      // Sections added by other parts of the site (Programs, My team, Community …): src/components/homeSections.tsx
      default: return HOME_SECTION_RENDERERS[k]?.({ lang: language, settings: site.data.settings, heading }) ?? null;
    }
  };
  const homeKeys = visibleSections(look.sections, fset, k => k === 'team' || !!HOME_SECTION_RENDERERS[k]);
  return (
    <SiteContext.Provider value={siteCtx}>
    <div className={`min-h-screen bg-transparent text-slate-800 dark:text-slate-200 selection:bg-fuchsia-500/30 selection:text-fuchsia-200 ${fontClass(language)} ${navOn ? mobileNavPad : ''}`} style={bar.visible ? { paddingTop: BAR_H } : undefined}>
      
      {look.look.background === 'aurora' && <Background3D dark={isDarkMode} hues={lookHues} />}
      <AnnouncementBar {...bar} lang={language} />
      <motion.div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-fuchsia-400 to-purple-600 z-[100] origin-left" style={{ scaleX }} />
      
      {/* Navigation (Settings → Header & footer) */}
      <nav style={bar.visible ? { top: BAR_H } : undefined} className={`fixed w-full z-50 transition-all duration-300 ${isScrolled ? 'bg-white dark:bg-[#05011a]/95 backdrop-blur-md border-b border-fuchsia-200 dark:border-fuchsia-900/30 py-4 shadow-lg' : 'bg-transparent py-6'}`}>
        <div className="container-site gutter-x !max-w-[calc(var(--container)_+_2_*_var(--gutter))] flex justify-between items-center gap-4">
          <a href="#home" className="flex items-center gap-3 shrink-0 me-2 sm:me-6">
            <BrandMark b={brand} capOnPhone alt={`${currentLangData.hero.name} logo`} />
            <div className={`flex flex-col leading-none ${brand.showName ? '' : 'sr-only'}`}>
              <div className="flex items-center gap-2">
                <span className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white uppercase whitespace-nowrap">{currentLangData.hero.name}</span>
              </div>
            </div>
          </a>

          {/* Desktop Nav */}
          <div className="hidden xl:flex items-center gap-4 2xl:gap-6">
            {nav.map((link) => (
              <a key={link.href + link.name} href={link.href} {...linkAttrs(link)}
                className="text-[12.5px] font-bold text-slate-600 dark:text-slate-300 hover:text-fuchsia-400 transition-colors uppercase tracking-wider 2xl:tracking-widest whitespace-nowrap">
                {link.name}
              </a>
            ))}
            {buttonOn(hb.book) && <ActionLink b={hb.book} whatsapp={site.data.settings.whatsapp} testId="header-book" className="ms-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2 text-[12.5px] font-bold text-white shadow-md shadow-fuchsia-900/25 transition hover:brightness-110"><CalendarCheck size={14} />{buttonText(hb.book, language, who, 'header')}</ActionLink>}
            {hb.call.show && <CallMenu id="header-call" channels={callChannels} lang={language} who={who} label={pickTri(hb.call.label, language)} withText={!!pickTri(hb.call.label, language)}
              buttonClassName="inline-flex h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-full border border-fuchsia-300/70 bg-white/70 px-2.5 text-[12.5px] font-bold text-fuchsia-700 shadow-sm transition hover:border-fuchsia-400 dark:border-fuchsia-400/30 dark:bg-white/[0.06] dark:text-fuchsia-200 aria-expanded:border-fuchsia-500" />}
            {hb.whatsapp.show && site.data.settings.whatsapp.replace(/\D/g, '') && <a href={waHref} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp" className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#25D366] text-white shadow-md shadow-green-900/20 transition hover:scale-105"><WhatsAppGlyph size={18} /></a>}
            <div className="ms-1">{toolsPill(true, 'tools')}</div>
          </div>

          {/* Mobile Nav Toggle */}
          <div className="xl:hidden flex items-center gap-3">
            {hb.call.show && <span className="hidden sm:block"><CallMenu id="header-call-m" channels={callChannels} lang={language} who={who} buttonClassName="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-fuchsia-300/70 bg-white/70 text-fuchsia-700 dark:border-fuchsia-400/30 dark:bg-white/[0.06] dark:text-fuchsia-200" /></span>}
            {toolsPill(true, 'tools-m')}
            <button 
              className="-m-2 flex h-11 w-11 items-center justify-center text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:text-white"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? tl('Close menu', 'মেনু বন্ধ করুন', 'إغلاق القائمة') : tl('Open menu', 'মেনু খুলুন', 'فتح القائمة')}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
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
              className="fixed inset-0 top-[76px] bg-black/20 dark:bg-black/50 backdrop-blur-sm z-40 xl:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.div id="mobile-menu" 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
            className="xl:hidden absolute top-full left-0 w-full max-h-[calc(100svh-6rem)] overflow-y-auto bg-white dark:bg-[#05011a] border-b border-fuchsia-200 dark:border-fuchsia-900/30 py-4 px-6 flex flex-col gap-4 shadow-xl z-50 rounded-b-2xl"
          >
            {/* The header links, then the footer's (so every page stays one tap away on a phone) */}
            {[...nav, ...footerLinks.filter(f => !nav.some(n => n.href === f.href))].map((link) => (
              <a key={link.href + link.name} href={link.href} {...linkAttrs(link)}
                onClick={() => setMobileMenuOpen(false)}
                className="text-[12.5px] font-bold uppercase tracking-widest py-2 text-slate-600 dark:text-slate-300 hover:text-fuchsia-400 transition-colors"
              >
                {link.name}
              </a>
            ))}
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
              {buttonOn(hb.book) && <ActionLink b={hb.book} whatsapp={site.data.settings.whatsapp} onDone={() => setMobileMenuOpen(false)} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2.5 text-[13px] font-bold text-white"><CalendarCheck size={15} />{buttonText(hb.book, language, who, 'header')}</ActionLink>}
              {hb.whatsapp.show && site.data.settings.whatsapp.replace(/\D/g, '') && <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2.5 text-[13px] font-bold text-white"><WhatsAppGlyph size={15} />WhatsApp</a>}
              {hb.call.show && callChannels.length > 0 && <button type="button" onClick={() => { setMobileMenuOpen(false); window.dispatchEvent(new CustomEvent('open-call-menu')); }} className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300 px-4 py-2.5 text-[13px] font-bold text-fuchsia-700 dark:border-fuchsia-400/40 dark:text-fuchsia-200"><Phone size={15} />{pickTri(hb.call.label, language) || byWho(who, tl('Call me', 'কল করুন', 'اتصل بي'), tl('Call us', 'কল করুন', 'اتصل بنا'))}</button>}
            </div>
            <a href="#admin" onClick={() => setMobileMenuOpen(false)} className="sm:hidden mt-1 inline-flex items-center gap-2 border-t border-slate-200 dark:border-white/10 pt-4 text-[12.5px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 hover:text-fuchsia-400 transition-colors">
              <ShieldCheck size={15} className="text-sky-500 dark:text-sky-400" />{adminLabel}
            </a>
          </motion.div>
          </>
        )}
      </nav>

      {page === 'home' ? homeKeys.map(k => <React.Fragment key={k}>{homeBlock(k)}</React.Fragment>) : <PageIntro page={page} who={who} />}

      {page === 'about' && (<>
      {/* Profile & Highlights Section */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="profile" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
        <div className="container-site">
          <SectionHeading subtitle={currentLangData.profile.subtitle} title={currentLangData.profile.title} />
          <ProfileCard lang={language} settings={site.data.settings} photo={brandPhoto(brand)} name={currentLangData.hero.name} onResume={handleResume} social={<SocialLinks s={site.data.settings} size={15} className="flex items-center gap-2" />} />

          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mt-8 relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 sm:p-8 backdrop-blur">
            <HoverGlowBackground />
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
              <Award className="text-fuchsia-500" /> {(currentLangData.profile as any).highlights}
            </h3>
            <div className="grid gap-6 md:grid-cols-2 text-base text-slate-700 dark:text-slate-200 leading-[1.8]">
              {currentLangData.profile.aboutTexts.map((t, i) => (
                <p key={i} className="flex gap-3">
                  <ChevronRight size={18} className="text-fuchsia-500 shrink-0 mt-0.5" />
                  <span dangerouslySetInnerHTML={{ __html: t }}></span>
                </p>
              ))}
            </div>
          </motion.div>
        </div>
      </motion.section>

      {/* Resume Section (Experience & Education) */}
      <motion.section initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} id="resume" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30 bg-white dark:bg-[#12042b]/50">
        <div className="container-site">
          <SectionHeading subtitle={currentLangData.resume.subtitle} title={currentLangData.resume.title} />
          
          <div className="grid lg:grid-cols-2 gap-12">
            
            {/* Experience Column */}
            <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-lg bg-fuchsia-900/30 flex items-center justify-center">
                  <Briefcase className="text-fuchsia-500" size={20} />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Experience & Positions', 'অভিজ্ঞতা ও পদসমূহ', 'الخبرات والمناصب')}</h3>
              </div>
              
              <div className="space-y-6 border-l-2 border-slate-200 dark:border-slate-200 dark:border-slate-800/50 ml-4 py-2">
                {currentLangData.experiences.map((exp, i) => (
                  <div key={i} className="relative pl-8">
                    <div className={`absolute top-0 -left-[9px] w-4 h-4 rounded-full border-4 border-[#05011a] ${i === 0 ? 'bg-fuchsia-500' : 'bg-slate-600'}`}></div>
                    <div className="relative bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 py-6 px-5 sm:pr-6 sm:pl-24 rounded-xl hover:border-fuchsia-300 dark:border-fuchsia-900/50 transition-colors"><Icon3D className="relative mb-4 sm:mb-0 sm:absolute sm:left-5 sm:top-6" icon={expIcons[i % expIcons.length][0]} from={expIcons[i % expIcons.length][1]} to={expIcons[i % expIcons.length][2]} />
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-2 gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">{exp.role}</h4>
                        <span className="shrink-0 inline-block px-3 py-1 bg-fuchsia-900/20 text-fuchsia-500 text-[13px] font-bold rounded-full uppercase tracking-wider h-fit">
                          {exp.period}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{exp.company}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-3 font-medium">
                        <MapPin size={12} /> {exp.location}
                      </div>
                      {exp.desc && <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{exp.desc}</p>}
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
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Academic Background', 'শিক্ষাগত যোগ্যতা', 'المؤهلات العلمية')}</h3>
              </div>
              
              <div className="space-y-6 border-l-2 border-slate-200 dark:border-slate-200 dark:border-slate-800/50 ml-4 py-2">
                {currentLangData.education.map((edu, i) => (
                  <div key={i} className="relative pl-8">
                    <div className="absolute top-0 -left-[9px] w-4 h-4 rounded-full border-4 border-[#05011a] bg-slate-600"></div>
                    <div className="relative bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 py-6 px-5 sm:pr-6 sm:pl-24 rounded-xl hover:border-fuchsia-300 dark:border-fuchsia-900/50 transition-colors"><Icon3D className="relative mb-4 sm:mb-0 sm:absolute sm:left-5 sm:top-6" icon={eduIcons[i % eduIcons.length][0]} from={eduIcons[i % eduIcons.length][1]} to={eduIcons[i % eduIcons.length][2]} />
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-2 gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-white pr-4">{edu.degree}</h4>
                        <span className="shrink-0 inline-block px-3 py-1 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[13px] font-bold rounded-full uppercase tracking-wider h-fit">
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

      {/* ===== Profile story ===== */}
      <JourneySection lang={language} />
      <TrainingTimeline lang={language} list={currentLangData.trainings.list} heading={<SectionHeading subtitle={currentLangData.trainings.subtitle} title={currentLangData.trainings.title} />} />

      {/* ===== Skills ===== */}
      <Suspense fallback={<section id="skills" className="section-pad min-h-[80vh]" />}><SkillsMatrix lang={language} radar={radarData.map(r => ({ ...r, subject: skillL(r.subject) }))} groups={skillBars.map(g => ({ ...g, skills: g.skills.map(x => ({ ...x, name: skillL(x.name) })) }))} core={currentLangData.skills.coreSkills} domainTitle={currentLangData.skills.domain} coreTitle={currentLangData.skills.core} heading={<SectionHeading subtitle={currentLangData.skills.subtitle} title={currentLangData.skills.title} />} /></Suspense>
      <ToolkitRings lang={language} items={skillBars[1].skills.map(x => ({ ...x, name: skillL(x.name) }))} heading={<SectionHeading subtitle={tl('AI & automation', 'এআই ও অটোমেশন')} title={tl('My AI Toolkit', 'আমার এআই টুলকিট')} />} />
      <TechOrbit lang={language} photo={<CropImg src={brandPhoto(brand)} crop={brand.heroCrop} alt={currentLangData.hero.name} />} heading={<SectionHeading subtitle={tl('Technology', 'প্রযুক্তি')} title={tl('Tech Stack & Tools', 'টেক স্ট্যাক ও টুলস')} />} />
      </>)}

      {/* ===== Services ===== */}
      {page === 'services' && servicesSection}
      {page === 'services' && <PlatformCards lang={language} heading={<SectionHeading subtitle={tl('Where I work', 'আমার কাজের ক্ষেত্র')} title={tl('Platforms & Workflows', 'প্ল্যাটফর্ম ও ওয়ার্কফ্লো')} />} />}
      {page === 'services' && <AutomationsSection lang={language} />}

      {/* ===== Teaching ===== */}
      {page === 'teaching' && mod('teaching') && <Suspense fallback={<div className="min-h-[60vh]" />}><TeachingSection lang={language} settings={site.data.settings} heading={<SectionHeading subtitle={tl('Quran & Islamic Studies', 'কুরআন ও ইসলামিক স্টাডিজ')} title={tl('Teaching Experience', 'শিক্ষকতার অভিজ্ঞতা')} />} /></Suspense>}

      {/* ===== Projects ===== */}
      {page === 'projects' && projectsSection}
      {/* ===== Media (photos & videos) ===== */}
      {page === 'media' && mod('media') && <Suspense fallback={<div className="min-h-[60vh]" />}><MediaSection lang={language} settings={site.data.settings} heading={<SectionHeading subtitle={tl('Media', 'মিডিয়া')} title={siteCtx.content.media.heading[language]} />} /></Suspense>}

      {/* ===== Social proof & answers ===== */}
      {/* ===== Blog ===== */}
      {(page === 'teaching' || page === 'projects') && reviewsSection}


      {/* ===== Contact & booking ===== */}
      {page !== 'home' && contactSection}


      {/* Footer (Settings → Header & footer → Footer) */}
      <motion.footer initial={{opacity: 0, y: 50}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, margin: "-50px"}} transition={{duration: 0.6}} className="gutter-x pt-14 pb-8 bg-slate-100 dark:bg-[#07011a]/80 border-t border-slate-200 dark:border-fuchsia-900/30 relative overflow-hidden">
        <div className="container-site">
          {(() => {
            const set = site.data.settings;
            const ft = look.footer;
            const head = 'text-[12.5px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-400 mb-4';
            const lnk = 'hover:text-fuchsia-500 transition-colors';
            // First column: the header menu (without Contact, it has its own column); second: the footer's own links.
            const groups: { title: string; links: NavLink[] }[] = [
              { title: tl('Explore', 'এক্সপ্লোর', 'استكشف'), links: nav.filter(l => l.href !== '#contact') },
              { title: tl('Resources', 'রিসোর্স', 'مصادر'), links: footerLinks },
            ].filter(g => g.links.length);
            const contactCol = ft.showContact || (ft.showCallMenu && callChannels.length > 0);
            return (
              <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <div className="flex items-center gap-3">
                    <BrandMark b={brand} size={56} status={false} alt={`${currentLangData.hero.name} logo`} />
                    <div>
                      <div className="font-display text-lg font-bold text-slate-900 dark:text-white">{currentLangData.hero.name}</div>
                      <div className="text-xs font-semibold text-amber-600 dark:text-amber-300">{(currentLangData.footer as any).role || 'Hafez, Educator & AI Technologist'}</div>
                    </div>
                  </div>
                  <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-300">{tl('Delivering professional excellence across Islamic instruction, IT operations and AI-driven web development.', 'ইসলামী শিক্ষা, আইটি অপারেশনস ও এআই-চালিত ওয়েব ডেভেলপমেন্টে পেশাদারিত্বের সাথে সেবা দিচ্ছি।')}</p>
                  {ft.showSocial && <SocialLinks s={set} size={16} className="mt-5 flex flex-wrap gap-3" />}
                </div>
                {groups.map(g => (
                  <nav key={g.title} aria-label={g.title} className="lg:col-span-2">
                    <h5 className={head}>{g.title}</h5>
                    <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                      {g.links.map(l => <li key={l.href + l.name}><a href={l.href} {...linkAttrs(l)} className={lnk}>{l.name}</a></li>)}
                    </ul>
                  </nav>
                ))}
                {contactCol && (
                  <div className="lg:col-span-4">
                    <h5 className={head}>{tl('Contact', 'যোগাযোগ', 'تواصل')}</h5>
                    {ft.showContact && (
                      <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                        {set.phone && <li className="flex items-start gap-2"><Phone size={15} className="mt-0.5 text-fuchsia-500 shrink-0" /><a href={`tel:${set.phone.replace(/[^\d+]/g, '')}`} className={lnk}>{set.phone}</a></li>}
                        {set.email && <li className="flex items-start gap-2"><Mail size={15} className="mt-0.5 text-fuchsia-500 shrink-0" /><a href={`mailto:${set.email}`} className={`break-all ${lnk}`}>{set.email}</a></li>}
                        {set.address && <li className="flex items-start gap-2"><MapPin size={15} className="mt-0.5 text-fuchsia-500 shrink-0" /><span>{addressIn(set, getLang())}</span></li>}
                      </ul>
                    )}
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      {mod('bookings') && <a href="#appointment" onClick={e => { e.preventDefault(); openBookChooser(); }} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-fuchsia-900/30 hover:opacity-90"><CalendarCheck size={15} />{tl('Book a session', 'সেশন বুক করুন')}</a>}
                      {ft.showCallMenu && <CallMenu id="footer-call" channels={callChannels} lang={language} who={who} side="top" align="start" withText
                        buttonClassName="inline-flex items-center gap-2 rounded-xl border border-fuchsia-300 bg-white/70 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-fuchsia-700 transition hover:border-fuchsia-500 dark:border-fuchsia-400/30 dark:bg-white/[0.04] dark:text-fuchsia-200 aria-expanded:border-fuchsia-500" />}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {/* Newsletter signup (Marketing → Newsletter): only while it is on and email is set up */}
          <NewsletterFooter language={language} />
          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200 dark:border-white/10 pt-6 lg:flex-row">
            <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-start">
              <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate-500" data-testid="footer-copyright">{pickTri(look.footer.copyright, language).replace(/\{year\}/g, String(new Date().getFullYear())) || `© ${new Date().getFullYear()} ${tl('Al Amin', 'আল আমিন', 'الأمين')} • ${currentLangData.footer.designed}`}</div>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] font-semibold text-slate-600 dark:text-slate-300 lg:justify-start">
                <a href="/terms" className="hover:text-fuchsia-500 transition-colors">{tl('Terms & Conditions', 'শর্তাবলি')}</a>
                <span aria-hidden className="text-slate-400">•</span>
                <a href="/privacy" className="hover:text-fuchsia-500 transition-colors">{tl('Privacy Policy', 'গোপনীয়তা নীতি')}</a>
              </div>
              {/* Version badge (p1-version): v0.6.0 · What's new → /whats-new; Settings → Version → Website */}
              <VersionBadge settings={site.data.settings} />
              {/* /Version badge */}
            </div>
          </div>
        </div>
      </motion.footer>

      
      {/* Toast Notification */}
      <motion.div 
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: toastMessage ? 1 : 0, y: toastMessage ? 0 : 50, scale: toastMessage ? 1 : 0.9 }}
        transition={{ duration: 0.3 }}
        className={`fixed ${navOn ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-8' : 'bottom-8'} left-1/2 -translate-x-1/2 z-50 pointer-events-none`}
      >
        <div className="bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 border border-slate-800">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      </motion.div>

      {/* Floating Action Buttons */}
      <div className={`fixed ${navOn ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]' : 'bottom-4'} right-3 sm:right-6 md:bottom-6 z-[100] flex flex-col-reverse gap-2.5 sm:gap-3 items-end pointer-events-none rtl:left-3 rtl:right-auto rtl:items-start sm:rtl:left-6`}>
        <WhatsAppWidget language={language} phoneNumber={site.data.settings.whatsapp} who={who} />
        {/* Website assistant (Marketing → Assistant chats): the real chat when it is on, else the simple helper */}
        <AssistantSlot language={language} whatsapp={site.data.settings.whatsapp} fallback={<AiChatbotWidget language={language} settings={site.data.settings} />} />
        <AnimatePresence>
          {showScroll && (
            <motion.button
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.3 }}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label={tl('Back to top', 'উপরে যান', 'العودة إلى الأعلى')}
              className={`h-[44px] w-[44px] 2xl:h-[48px] 2xl:w-[48px] p-[2px] bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-full shadow-xl shadow-fuchsia-900/20 hover:scale-110 transition-all flex items-center justify-center shrink-0 pointer-events-auto`}
            >
              <div className="w-full h-full rounded-full bg-slate-50 dark:bg-[#030014] text-slate-900 dark:text-white flex items-center justify-center transition-all hover:bg-transparent hover:text-white">
                <ArrowUp size={20} />
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <FloatingBook enabled={mobileNavCfg.desktopButton} />
      {/* "Book" anywhere opens the Tutoring / Service chooser; a "call" button opens the call sheet */}
      <BookChooser types={siteCtx.appointments.types} settings={fset} look={look} lang={language} />
      <CallDialog channels={callChannels} lang={language} who={who} />
      <MobileNav cfg={mobileNavCfg} whatsapp={site.data.settings.whatsapp} onHome />
      <PromoPopup settings={rawSite.data.settings} lang={language} tz={promoTz} bookingsOn={mod('bookings')} />
    </div>
    </SiteContext.Provider>
  );
}
