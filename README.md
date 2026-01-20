# Kloud-New Frontend Overview

This document provides a senior-level, comprehensive overview of the Kloud-New frontend codebase. It is designed to give engineers, architects, and maintainers a clear understanding of the system's structure, major functions, and integration points.

---

## Table of Contents

1. [Architecture](#architecture)
2. [Core Functions & Features](#core-functions--features)
3. [Key Components & Hooks](#key-components--hooks)
4. [Configuration & Tooling](#configuration--tooling)
5. [Integration with Backend](#integration-with-backend)
6. [Getting Started](#getting-started)
7. [Contributing](#contributing)
8. [References](#references)

---

## Architecture

- **Framework:** Next.js (React, App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS, PostCSS
- **State Management:** React Context, custom hooks
- **API Communication:** Axios
- **Directory Structure:**
  - `app/` — Routing, layouts, and pages
  - `components/` — Modular, feature-based UI components
  - `contexts/` — React Context providers for global state
  - `hooks/` — Custom React hooks for business logic
  - `lib/` — Utility libraries (e.g., API clients, Supabase)
  - `public/` — Static assets
  - `scripts/` — Automation and build scripts

---

## Core Functions & Features

- **Authentication:**
  - Email/password and Google OAuth via Supabase
  - Session management and protected routes
- **Dashboard:**
  - Personalized widgets, filters, and layouts
  - Sidebar navigation and quick actions
- **Chat:**
  - Real-time messaging, history, notifications
  - Profile pictures, reactions, performance optimizations
- **Calendar & Events:**
  - Event creation, editing, Google Calendar integration
- **Economy/Finance:**
  - Income/expense tracking, category management, analytics
- **Drive/Storage:**
  - File uploads, sharing, management
- **Notifications:**
  - Real-time and persistent notifications, preferences
- **Onboarding:**
  - Guided onboarding flows and modals
- **Settings & Profile:**
  - User preferences, account management
- **UI/UX:**
  - Responsive layouts, skeleton loaders, modals, reusable UI primitives

---

## Key Components & Hooks

- **Components:**
  - Modularized by feature (e.g., `dashboard-sidebar.tsx`, `chat/`, `calendar/`, `economy/`)
  - Shared UI: Buttons, modals, navigation, skeletons, Radix UI primitives
- **Contexts:**
  - `auth-context.tsx`: Auth state and user context
  - `dashboard-layout-context.tsx`: Dashboard state
  - `upload-context.tsx`: File upload state
- **Hooks:**
  - `use-auth.ts`: Authentication logic
  - `use-economy-data.ts`: Finance data fetching and state
  - Additional hooks for feature-specific logic

---

## Configuration & Tooling

- **Environment:** `.env.local` for runtime config
- **Linting/Formatting:** ESLint, Prettier
- **Styling:** Tailwind config, PostCSS
- **Build/Deploy:** Vercel, Next.js scripts

---

## Integration with Backend

- **API Endpoints:**
  - User Registration: `POST /api/auth/register`
  - User Login: `POST /api/auth/login`
  - Token Verification: `POST /api/auth/verify`
  - Token Refresh: `POST /api/auth/refresh`
  - User Profile: `POST /api/auth/me`
- **Authentication Flow:**
  - Email/password and OAuth handled via Supabase and backend
  - Tokens stored in localStorage, session managed via context

---

## Getting Started

```bash
cd kloud-new/frontend
npm install
npm run dev
```

---

## Contributing

- Follow code style and linting rules
- Write modular, testable code
- Document new features in `kloudboard/`
- Use feature folders for scalability

---

## References

- See `kloudboard/` for architecture, migration, and feature documentation
- Review scripts in project root for setup and automation
- [Next.js Documentation](https://nextjs.org/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Radix UI Documentation](https://www.radix-ui.com/docs)
- [Tailwind CSS](https://tailwindcss.com)

---

_For further details, refer to the codebase and documentation in kloudboard/._
