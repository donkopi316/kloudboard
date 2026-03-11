import { BlogPost } from "./types";

/**
 * Blog posts registry.
 *
 * To add a new post:
 * 1. Add a new object to this array
 * 2. Set a unique `slug` (becomes the URL: /blog/your-slug)
 * 3. Write `content` as HTML
 * 4. Category: "Announcements" for product updates, "Tutorials" for YouTube videos, "Articles" for SEO content
 * 5. For tutorials, set `youtubeId` (the video ID from the URL) — it auto-generates thumbnails + embeds
 * 6. Sitemap, OG tags, and JSON-LD are all auto-generated
 */
export const blogPosts: BlogPost[] = [
  {
    slug: "getting-started-with-kloudboard",
    title: "Getting Started with kloudboard — Full Walkthrough",
    description:
      "A complete tutorial on setting up your kloudboard workspace, inviting your team, creating your first project board, and managing your content pipeline.",
    content: `
      <p>In this tutorial, Leo walks you through everything you need to know to get started with kloudboard — from signing up to shipping your first video with your team.</p>

      <h2>What you'll learn</h2>

      <ul>
        <li>How to create your workspace and invite team members</li>
        <li>Setting up your first project board with custom columns</li>
        <li>Using the chat environment alongside your board</li>
        <li>Uploading files to the shared drive</li>
        <li>Setting up payment profiles for your freelancers</li>
      </ul>

      <h2>Setting up your workspace</h2>

      <p>After signing up, you'll go through a quick onboarding flow. Choose your role (creator or freelancer) and create your first project. You can always create more projects later.</p>

      <h2>Creating your board</h2>

      <p>Your board is the heart of your content pipeline. Set up columns that match your workflow — for example: Ideas, Scripting, Filming, Editing, Review, Scheduled. Drag cards between columns as work progresses.</p>

      <h2>Inviting your team</h2>

      <p>Go to Settings → Team to invite collaborators. Each member gets their own role and permissions. Freelancers can see only the projects they're assigned to.</p>

      <h2>Next steps</h2>

      <p>Once your workspace is set up, explore the calendar for scheduling, the drive for file management, and the economy section for tracking payments. Check out our other tutorials for deep dives into each feature.</p>
    `,
    youtubeId: "dQw4w9WgXcQ",
    category: "Tutorials",
    tags: ["getting started", "tutorial", "walkthrough", "onboarding"],
    author: { name: "Leo" },
    publishedAt: "2026-03-05T09:00:00Z",
    readingTime: 3,
  },
  {
    slug: "why-content-creators-need-a-workspace",
    title: "Why Content Creators Need a Dedicated Workspace in 2026",
    description:
      "Content teams are drowning in tool sprawl. Here's why an all-in-one workspace built for creators outperforms stitching together generic SaaS tools.",
    content: `
      <p>If you're running a content team in 2026, your tech stack probably looks something like this: Trello for task management, Slack for communication, Google Drive for file storage, Frame.io for video review, PayPal for payments, and a spreadsheet to tie it all together.</p>

      <p>That's six tools, six subscriptions, six places where context gets lost. Every time a team member switches between apps, they lose focus. Every time a file gets shared across platforms, version control breaks down. Every time a payment needs to be tracked, someone opens yet another tab.</p>

      <h2>The Real Cost of Tool Sprawl</h2>

      <p>Studies show that the average knowledge worker switches between apps <strong>1,200 times per day</strong>. For content creators — who juggle creative work, project management, and business operations — this context-switching tax is even higher.</p>

      <p>But the cost isn't just productivity. It's also financial. A typical content team of five people might spend $200–400/month on disconnected tools. More importantly, the <em>integration tax</em> — the time spent moving data between systems — can consume 20% of a team's working hours.</p>

      <h2>What a Creator-First Workspace Looks Like</h2>

      <p>A purpose-built workspace for content creators needs to solve three core problems:</p>

      <ul>
        <li><strong>Project flow</strong> — Kanban boards, calendars, and task management designed for content pipelines, not generic project management</li>
        <li><strong>Team collaboration</strong> — Real-time chat, file sharing, and video review in one place, with context preserved across conversations</li>
        <li><strong>Business operations</strong> — Payments, invoicing, and financial tracking built for the creator economy's unique needs</li>
      </ul>

      <p>This is exactly why we built kloudboard. Instead of forcing creators to adapt to tools designed for enterprise teams, we designed every feature around the workflows content teams actually use.</p>

      <h2>The Compound Effect</h2>

      <p>When your project board, chat, file storage, and payments live in the same workspace, something powerful happens: <strong>information compounds instead of fragments</strong>. A video editor can see the brief, watch the reference clips, discuss changes, and submit their invoice — all without leaving the workspace.</p>

      <p>This isn't just convenient. It fundamentally changes how fast a team can move. Our early users report cutting their production cycles by 30-40% simply by eliminating the overhead of tool-switching.</p>

      <h2>Getting Started</h2>

      <p>If you're ready to consolidate your content team's workflow, start by auditing your current tool stack. Count how many apps your team uses daily, how much you're spending, and — most importantly — how much time you lose to context-switching.</p>

      <p>Then try kloudboard free and see the difference a unified workspace makes.</p>
    `,
    category: "Articles",
    tags: ["productivity", "content creators", "workspace"],
    author: { name: "kloudboard team" },
    publishedAt: "2026-03-01T09:00:00Z",
    readingTime: 5,
  },
  {
    slug: "managing-global-freelancer-payments",
    title: "How to Manage Global Freelancer Payments Without the Headache",
    description:
      "Paying freelancers across borders shouldn't require three tools and a spreadsheet. Learn how modern creator teams handle global payments efficiently.",
    content: `
      <p>The creator economy is inherently global. Your video editor might be in the Philippines, your thumbnail designer in Brazil, and your scriptwriter in Germany. But while talent knows no borders, payment infrastructure often does.</p>

      <h2>The Current Pain Points</h2>

      <p>Most content creators face three major challenges when paying their global teams:</p>

      <ol>
        <li><strong>Currency conversion fees</strong> — Traditional payment methods can eat 3-5% of every transaction in hidden conversion fees</li>
        <li><strong>Payment tracking</strong> — Without a centralized system, tracking who's been paid, how much, and for what project becomes a spreadsheet nightmare</li>
        <li><strong>Tax compliance</strong> — Different countries have different requirements for contractor payments, and staying compliant is genuinely complex</li>
      </ol>

      <h2>A Better Approach</h2>

      <p>The key insight is that payments shouldn't be separate from project management. When a freelancer completes a milestone on your kanban board, the payment should be just a click away — not a separate workflow in a different app.</p>

      <h2>Best Practices for Global Teams</h2>

      <ul>
        <li><strong>Standardize payment schedules</strong> — Whether it's weekly, bi-weekly, or per-project, consistency builds trust</li>
        <li><strong>Document rates upfront</strong> — Every team member should know their rate and payment terms before starting work</li>
        <li><strong>Centralize records</strong> — All payment history should be searchable and exportable in one place</li>
        <li><strong>Automate where possible</strong> — Recurring payments for ongoing team members should be automatic</li>
      </ul>

      <p>The bottom line: your payment workflow should be as frictionless as your creative workflow. When it is, your team spends less time on admin and more time creating.</p>
    `,
    category: "Articles",
    tags: ["payments", "freelancers", "global teams"],
    author: { name: "kloudboard team" },
    publishedAt: "2026-02-20T09:00:00Z",
    readingTime: 4,
  },
  {
    slug: "kanban-boards-for-video-production",
    title: "The Ultimate Guide to Kanban Boards for Video Production",
    description:
      "How top YouTube teams use kanban boards to ship more content, faster. A practical guide with real workflow examples.",
    content: `
      <p>Kanban boards have been a staple of software development for decades, but they're quietly becoming the secret weapon of high-output content teams. Here's how to set up a kanban workflow that actually works for video production.</p>

      <h2>Why Kanban Works for Video</h2>

      <p>Video production is inherently sequential: ideation → scripting → filming → editing → review → publishing. This maps perfectly to kanban's column-based workflow. Each video card moves through stages, giving the entire team visibility into what's in progress, what's blocked, and what's ready to ship.</p>

      <h2>The Ideal Column Setup</h2>

      <ol>
        <li><strong>Ideas</strong> — Raw concepts, trending topics, viewer requests</li>
        <li><strong>Research & Script</strong> — Topics being developed into full scripts</li>
        <li><strong>Ready to Film</strong> — Scripts approved, everything prepped</li>
        <li><strong>In Production</strong> — Currently being filmed or recorded</li>
        <li><strong>Editing</strong> — In post-production</li>
        <li><strong>Review</strong> — Internal review before publishing</li>
        <li><strong>Scheduled</strong> — Approved and scheduled for release</li>
      </ol>

      <h2>WIP Limits: The Secret Sauce</h2>

      <p>The most common mistake content teams make is having too many videos in progress at once. Set Work-In-Progress (WIP) limits on your columns — especially "Editing" and "Review." If your editor can realistically handle two videos at a time, set the editing column limit to 2. This prevents bottlenecks and forces the team to finish work before starting new projects.</p>

      <h2>Tracking Throughput</h2>

      <p>Once your kanban board is running, start measuring:</p>

      <ul>
        <li><strong>Cycle time</strong> — How long does a video take from idea to published?</li>
        <li><strong>Throughput</strong> — How many videos does your team ship per week/month?</li>
        <li><strong>Bottleneck stages</strong> — Where do cards pile up most often?</li>
      </ul>

      <p>These metrics tell you exactly where to invest to increase output — whether that's hiring another editor, improving your review process, or batching your filming days.</p>
    `,
    category: "Articles",
    tags: ["kanban", "video production", "youtube"],
    author: { name: "kloudboard team" },
    publishedAt: "2026-02-10T09:00:00Z",
    readingTime: 6,
  },
];

// Helper functions
export function getAllPosts(): BlogPost[] {
  return blogPosts.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

export function getPostBySlug(slug: string): BlogPost | undefined {
  return blogPosts.find((p) => p.slug === slug);
}

export function getPostsByCategory(category: string): BlogPost[] {
  if (category === "All") return getAllPosts();
  return getAllPosts().filter((p) => p.category === category);
}

export function getAllSlugs(): string[] {
  return blogPosts.map((p) => p.slug);
}
