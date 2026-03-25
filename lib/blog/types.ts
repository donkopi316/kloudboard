export interface BlogAuthor {
  name: string;
  avatar?: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  content: string; // HTML content
  coverImage?: string; // path in /public/blog/ (recommended 1200x630)
  youtubeId?: string; // YouTube video ID — used for Tutorials category
  category: BlogCategory;
  tags: string[];
  author: BlogAuthor;
  publishedAt: string; // ISO date
  updatedAt?: string; // ISO date
  readingTime: number; // minutes
}

export const BLOG_CATEGORIES = ["All", "Announcements", "Tutorials", "Articles"] as const;

export type BlogCategory = "Announcements" | "Tutorials" | "Articles";
export type BlogCategoryFilter = (typeof BLOG_CATEGORIES)[number];
