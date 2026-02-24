# Kloudboard — Product Brief for Launch Video

## What is Kloudboard?

Kloudboard is an all-in-one workspace platform built for content creators, agencies, and video production teams. It replaces the need for 5-7+ separate tools (Trello, Slack, Google Drive, PayPal, Google Calendar, Frame.io) by unifying project management, team chat, file storage, financial tracking, scheduling, and social analytics into a single platform.

**Tagline:** "The all-in-one workspace for content creators, agencies, and video production teams."

---

## Who is it for?

| Audience | Use Case |
|----------|----------|
| Solo content creators | Manage entire production workflow, deadlines, and finances in one place |
| YouTube / social media creators | Track videos from idea to publish with checklists, assignments, and analytics |
| Creative agencies | Coordinate multiple clients, projects, and freelancers with role-based permissions |
| Video production teams | Assign tasks, review files collaboratively, manage payouts to contractors |
| Freelancer networks | Give contributors their own wallet view, track earnings, and process payouts |

---

## Core Features

### 1. Kanban Board (Project Management)
- Multiple boards per project with customizable stages/columns (e.g., Idea → Script → Film → Edit → Review → Publish)
- Drag-and-drop cards between stages
- Each card has: title, description, thumbnail, due dates, team assignments, colored labels, stage-specific checklists, comments, file attachments, linked financials, and activity log
- Completion flow: completing a card auto-generates payout lines for assigned freelancers
- Archive system for completed work
- Board duplication and board templates

### 2. Real-Time Chat
- Public and private channels per project
- Direct messages between team members
- Threaded replies, @mentions, emoji reactions, file sharing
- Typing indicators and unread badges
- Audio notification preferences
- Convert chat messages into tasks or board cards
- Per-channel member permissions

### 3. Drive (File Management)
- Upload, organize, preview, and share files and folders
- Grid and list views with sorting and search
- Built-in document editor (rich text with headings, tables, task lists, mentions, images)
- Frame.io-style file review: annotations (freehand, shapes, arrows, text), threaded comments, timestamp-anchored comments for video
- Storage quota tracking
- Public/private/project-scoped document sharing

### 4. Economy (Financial Management)
**For Owners/Admins:**
- Dashboard with income, expenses, net profit, and pending amounts
- Income and expense tracking with categories, recurring entries, date filtering, and bulk export
- Full payout approval workflow: Pending → Approved → Link Sent → Paid (or Denied)
- Bulk approve/deny/execute payouts
- PDF receipt generation and zip export
- Supported payment methods: PayPal, Payoneer, Bank Transfer, Venmo, Cash App, Zelle, Revolut, Crypto

**For Freelancers (Wallet view):**
- Personal earnings dashboard: earned this month, pending approval, awaiting payout, lifetime earnings
- Earnings chart over time
- Payout history with status tracking
- Pending payouts banner

### 5. Calendar
- Month, week, and day views
- Create and manage events with title, description, date/time, and color
- Auto-displays card deadlines from boards
- Google Calendar sync
- Color-coded by type: events, deadlines, meetings

### 6. Templates
**Checklist Templates:** Pre-built task lists that auto-populate when creating new cards, organized by board stage.

**Board Templates:** Full board snapshots (stages, labels, cards, checklists) that can be:
- Saved from any existing board
- Applied to create new boards instantly
- Shared publicly via link (`/t/{slug}`) with affiliate tracking
- Set to private, workspace, shared, or marketplace visibility

### 7. Social Media Analytics (Dashboard)
- Connect YouTube, Instagram, TikTok, Facebook, X/Twitter accounts
- View subscribers, views, watch hours, revenue, and engagement stats per platform
- Historical analytics charts
- Per-platform refresh

### 8. Tasks
- Lightweight personal task management
- Create tasks with titles and deadlines
- Assign to team members
- Appears as a widget on the dashboard home
- Can be created from chat messages

### 9. Memory (Content Knowledge Base)
- Store content creation insights: competitor analysis, style guides, brand voice, golden hooks/transitions/CTAs
- Confidence scoring for quality/relevance
- Tag-based organization with search
- Lifecycle: Pending → Active → Archived

### 10. Team Management & Permissions
- Invite members via email with role selection
- Four role tiers: **Owner**, **Admin/Team Member**, **Freelancer**, **Guest**
- 150+ granular permissions across all modules
- Custom role creation with any permission combination
- Sidebar dynamically shows/hides navigation and shows lock icons based on permissions
- Per-member payout rate configuration

### 11. Global Search
- Cmd+K / Ctrl+K shortcut
- Search across pages, cards, files, team members, and events
- Category-grouped results with keyboard navigation

---

## User Roles

| Role | Access Level |
|------|-------------|
| **Owner** | Full unrestricted access — billing, settings, team, all data |
| **Admin / Team Member** | Near-full access — boards, cards, chat, economy (configurable) |
| **Freelancer** | Contributor — create/edit cards, chat, view personal wallet; no team financials |
| **Guest** | Minimal — chat only by default |

---

## Key Workflows

### Content Creator Managing Video Production
1. Sign up → 9-step onboarding (profile, availability, project name, usage type, team size, tools, platforms, content formats, payment method)
2. Create board with production stages
3. Create cards, assign team, set deadlines, add checklists
4. Track progress as cards move through stages
5. Upload and review files in Drive
6. Discuss in Chat
7. Track deadlines in Calendar
8. Monitor financials in Economy

### Agency Managing Freelancers
1. Create project → Invite freelancers
2. Freelancers complete 3-step onboarding (profile, availability, bank details)
3. Assign cards on the board
4. Freelancers work through checklists
5. Card completion auto-generates payout lines
6. Admin reviews/approves payouts
7. Payouts executed via chosen payment methods
8. Freelancers track earnings in their Wallet

### Collaborative File Review
1. Upload files to Drive
2. Open for review
3. Add annotations: freehand drawings, shapes, arrows, text comments
4. Thread and resolve comment discussions
5. For video — timestamp-anchored comments
6. Share documents via links

---

## Navigation Structure (Sidebar)

1. **Project Selector** — switch between workspaces, create new
2. **Dashboard** — analytics (owner) or personal overview (freelancer)
3. **Search** — Cmd+K global search
4. **Chat** — with unread badge
5. **Board** — kanban project management
6. **Calendar** — scheduling
7. **Drive** — files and documents
8. **Economy** — finances (shows "My Earnings" for freelancers)
9. **Settings** — project, members, billing
10. *AI Playground* — coming soon
11. *Automations* — coming soon
12. Feedback form + Discord community link
13. User profile menu

---

## Pricing (Beta)

- **Free (Beta):** All features, unlimited team members, 50 GB storage
- **Pro:** Extended capacity, priority support
- Seat-based billing: Team Members $20/mo, Freelancers $5/mo (via Stripe)

---

## Tech Stack

- **Frontend:** Next.js (React), TypeScript, Tailwind CSS, Shadcn/ui
- **Backend:** Supabase (PostgreSQL + Auth + Realtime), Next.js API routes
- **Storage:** Backblaze B2 (S3-compatible)
- **Payments:** Stripe (subscriptions)
- **Editor:** Tiptap (rich text)
- **Drag-and-drop:** dnd-kit
- **Charts:** Recharts
- **AI (coming soon):** Anthropic Claude, OpenAI, Google AI

---

## Upcoming Features

- **AI Playground** — AI-powered content creation tools
- **Automations** — workflow automation engine
- **Scripts** — script editor with AI chat and quality scoring
