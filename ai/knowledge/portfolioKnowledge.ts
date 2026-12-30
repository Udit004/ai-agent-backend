export type KnowledgeCategory =
  | "profile"
  | "skills"
  | "experience"
  | "certificates"
  | "projects";

export interface KnowledgeChunk {
  id: string;
  category: KnowledgeCategory;
  title: string;
  tags: string[];
  content: string;
  alwaysInclude?: boolean;
}

export const PORTFOLIO_IDENTITY_ANCHOR = `Udit Kumar Tiwari is a Full-Stack Developer & AI Specialist.`;

export const portfolioKnowledgeBase: KnowledgeChunk[] = [
  {
    id: "profile-overview",
    category: "profile",
    title: "Udit Kumar Tiwari — Profile, Bio & Contact",
    tags: [
      "udit",
      "tiwari",
      "bio",
      "about",
      "contact",
      "email",
      "hire",
      "freelance",
      "remote",
      "github",
      "linkedin",
      "website",
      "portfolio",
      "resume",
      "links",
      "social",
    ],
    alwaysInclude: true,
    content: `Name: Udit Kumar Tiwari
Role: Full-Stack Developer & AI Specialist
Website: https://udittiwari.in (also https://uditportfolio-six.vercel.app/)
Email: rajankumart266@gmail.com
GitHub: https://github.com/Udit004
LinkedIn: https://www.linkedin.com/in/udit-kumar-tiwari-2b2a15216
Availability: Open to full-time roles, freelance projects, remote work, and AI/web development collaborations.
Summary: Passionate Full-Stack Developer specializing in React, Next.js, TypeScript, Node.js, MongoDB, Docker, and production AI/agentic systems (Gemini, LangGraph, Vercel AI SDK, RAG, FastAPI). Focused on building fast, scalable, and user-friendly web applications.`,
  },
  {
    id: "skills-core-and-full",
    category: "skills",
    title: "Technical Skills & Production Stack",
    tags: [
      "skills",
      "stack",
      "tech",
      "technologies",
      "tools",
      "frontend",
      "backend",
      "database",
      "databases",
      "cloud",
      "devops",
      "languages",
      "react",
      "nextjs",
      "typescript",
      "nodejs",
      "mongodb",
      "docker",
      "kubernetes",
      "aws",
      "python",
      "fastapi",
      "ai",
    ],
    content: `Core Daily Production Stack: Next.js (Full-Stack React), React (UI Architecture), TypeScript (Type Safety), Node.js (Backend Runtime), MongoDB (Primary NoSQL), Docker (Containers).
Frontend Development: Next.js, React, Tailwind CSS, TanStack Query, Zustand, Axios, HTML5, CSS3, Framer Motion, Redux.
Backend & Databases: Node.js, Express, Fastify, FastAPI, Flask, MongoDB, PostgreSQL, MySQL, Firebase, Supabase, Prisma ORM, Redis, BullMQ, Socket.IO, WebSockets, Inngest.
AI & Agentic Systems: Google Gemini, Vercel AI SDK, LangGraph, LangChain, Mem0, Pinecone, CatBoost, OpenRouter, RAG pipelines, OpenTelemetry & LangSmith observability.
Cloud & DevOps: Vercel, Docker, Docker Compose, Kubernetes (k3s), AWS, Git, GitHub, GitHub Actions, Render, Prometheus, Grafana, Loki, Tempo.
Programming Languages: TypeScript, JavaScript, Python, C++, C, Java.`,
  },
  {
    id: "experience-history",
    category: "experience",
    title: "Work Experience & Engineering Background",
    tags: [
      "experience",
      "work",
      "internship",
      "intern",
      "arclogiq",
      "job",
      "career",
      "background",
      "history",
    ],
    content: `1. Software Development Intern — ArclogiQ Softwares Pvt. Ltd. (16 Sep 2025 – 29 Dec 2025, 3 months)
   - Worked on real-world production web development projects, building responsive web applications, collaborating with engineering teams, and following industry best practices.
2. Web Development Intern (Sept 2025 – Present) & Self-Learning / Full-Stack Projects (Jan 2025 – Present)
   - Built 5+ production full-stack and AI-powered applications, mastered React, Next.js, TypeScript, Node.js, microservices, Docker/k3s deployments, and agentic AI workflows.`,
  },
  {
    id: "certificates-awards",
    category: "certificates",
    title: "Certifications & Credentials",
    tags: [
      "certificate",
      "certificates",
      "certification",
      "aws",
      "nptel",
      "iiit",
      "arclogiq",
      "training",
      "achievements",
    ],
    content: `1. Software Development Internship — ArclogiQ Softwares Pvt. Ltd. (16 Sep 2025 – 29 Dec 2025, 3 Months)
2. AWS Academy Graduate - Cloud Foundations — AWS Academy (Issued 24 May 2026, 20 Hours)
3. Privacy and Security in Online Social Media — NPTEL · IIIT Hyderabad (Jul – Oct 2026, Score: 80%, Elite Certification)`,
  },
  {
    id: "projects-overview",
    category: "projects",
    title: "Projects Overview (10+ Applications)",
    tags: [
      "project",
      "projects",
      "built",
      "work",
      "portfolio",
      "featured",
      "apps",
      "summary",
      "list",
    ],
    content: `Udit has built 10+ projects spanning AI-powered platforms, full-stack web apps, desktop automation, and frontend apps:
Featured Projects:
- Vyapar Sathi (AI-Powered Retail Management Platform) — https://www.vyaparsakha.store/
- Coachlix AI Fitness Coaching (AI PWA) — https://coachlix-ai-fitness-coaching.vercel.app/
- SaveServe (Food Redistribution Platform) — https://save-serve-phi.vercel.app/
- Alumni Networking App (MERN Social Platform) — https://alumni-networking.vercel.app/
- Advanced To-Do List (AI + ML + Socket.IO PWA) — https://advance-to-do-list-app.vercel.app/
Other Projects:
- AI-Powered Portfolio Website (https://uditportfolio-six.vercel.app/)
- EU Citizen Wallet Portal (Next.js + TypeScript + Supabase)
- Task Automation App (Python + Tkinter Windows GUI installer)
- Rock Paper Scissors Game & Simple Calculator`,
  },
  {
    id: "project-vyapar-sathi",
    category: "projects",
    title: "Project: Vyapar Sathi – AI-Powered Retail Management Platform",
    tags: [
      "vyapar",
      "sathi",
      "vyaparsakha",
      "retail",
      "pos",
      "billing",
      "inventory",
      "catboost",
      "pinecone",
      "mem0",
      "fastapi",
      "langgraph",
      "pwa",
      "bullmq",
      "redis",
    ],
    content: `Vyapar Sathi (Live: https://www.vyaparsakha.store/) is a multi-store AI-powered retail management Progressive Web App (PWA).
Features: POS billing & invoicing, camera-based barcode scanning, offline persistence, inventory & procurement management, customer credit tracking (Khata), staff role management, AI Copilot & real-time voice, and CatBoost demand forecasting.
Tech Stack: Next.js, React, Tailwind CSS, Node.js, Express, MongoDB, Redis, BullMQ, WebSockets, FastAPI, Python, LangGraph, Gemini, Mem0 memory, Pinecone vector search, CatBoost.`,
  },
  {
    id: "project-coachlix",
    category: "projects",
    title: "Project: Coachlix AI Fitness Coaching",
    tags: [
      "coachlix",
      "fitness",
      "coaching",
      "workout",
      "diet",
      "fastify",
      "openrouter",
      "mem0",
      "bullmq",
      "pwa",
    ],
    content: `Coachlix AI Fitness Coaching (Live: https://coachlix-ai-fitness-coaching.vercel.app/, GitHub: https://github.com/Udit004/coachlix-ai-fitness-coaching) is a smart Progressive Web App (PWA) for AI-powered fitness coaching, personalized workout & diet plan management, and real-time Gemini AI chatbot interaction.
Tech Stack: Next.js, JavaScript, Tailwind CSS, Fastify, MongoDB, Redis, BullMQ Worker, Firebase, Cloudinary, Gemini AI, OpenRouter Models, LangChain, LangGraph, Mem0.`,
  },
  {
    id: "project-saveserve",
    category: "projects",
    title: "Project: SaveServe – Food Redistribution Platform",
    tags: [
      "saveserve",
      "food",
      "redistribution",
      "prisma",
      "inngest",
      "fcm",
      "firebase",
      "typescript",
    ],
    content: `SaveServe (Live: https://save-serve-phi.vercel.app/, GitHub: https://github.com/satyam8589/saveserve) is a full-stack web app connecting Food Providers and Recipients to redistribute surplus food and reduce waste.
Features: Separate provider/recipient dashboards, booking & listing management, real-time notifications (Firebase Cloud Messaging), AI-powered analytics reporting, and automated background processing (Inngest).
Tech Stack: Next.js App Router, React, TypeScript, Tailwind CSS, Prisma ORM, MongoDB, Firebase Cloud Messaging, Inngest, Gemini AI, Cloudinary.`,
  },
  {
    id: "project-alumni-and-todo",
    category: "projects",
    title: "Projects: Alumni Networking App & Advanced To-Do List",
    tags: [
      "alumni",
      "networking",
      "forum",
      "redux",
      "todo",
      "to-do",
      "mern",
      "socketio",
      "machine learning",
    ],
    content: `1. Alumni Networking App (Live: https://alumni-networking.vercel.app/, GitHub: https://github.com/Udit004/alumni-networking.git): Full-stack platform for alumni and students to connect, share opportunities, and use discussion forums. Stack: React, Redux, Tailwind CSS, Node.js, Express, MongoDB, Firebase.
2. Advanced To-Do List (Live: https://advance-to-do-list-app.vercel.app/, GitHub: https://github.com/Udit004/Advance-to-do-list-app): AI-powered PWA for task management with ML priority prediction, Gemini AI productivity assistance, and real-time collaboration via Socket.IO. Stack: MERN, JavaScript, Tailwind CSS, Framer Motion, Socket.IO, Gemini AI, Machine Learning.`,
  },
  {
    id: "project-other-apps",
    category: "projects",
    title: "Projects: Portfolio, EU Citizen Wallet, Task Automation & Games",
    tags: [
      "portfolio",
      "eu",
      "wallet",
      "supabase",
      "digilocker",
      "python",
      "tkinter",
      "automation",
      "desktop",
      "windows",
      "calculator",
      "rock paper scissors",
    ],
    content: `1. AI-Powered Portfolio Website (Live: https://uditportfolio-six.vercel.app/, GitHub: https://github.com/Udit004/Udit004.github.io.git): Next.js/React portfolio with dark/light mode, Framer Motion animations, and an AI chatbot with voice interaction.
2. EU Citizen Wallet Portal (GitHub: https://github.com/Udit004/eu-citizen-wallet-portal): DigiLocker-style personal document storage portal using Next.js, TypeScript, Tailwind CSS, Supabase, and Cloudinary.
3. Task Automation App (GitHub: https://github.com/Udit004/automated-window-task.git): Python + Tkinter + PyInstaller Windows desktop GUI to automate repetitive file operations and app launches.
4. Frontend Games/Utilities: Rock Paper Scissors Game (https://udit004.github.io/Rock-Paper-Scissor-Game-/) and Simple Calculator (https://udit004.github.io/simple-Calculator/).`,
  },
];
