"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Play } from "lucide-react";
import { BlogPost, BlogCategoryFilter, BLOG_CATEGORIES } from "@/lib/blog/types";

interface BlogIndexProps {
  posts: BlogPost[];
  categories: readonly string[];
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function BlogCard({ post }: { post: BlogPost }) {
  const isVideo = !!post.youtubeId;
  const thumbnail = isVideo
    ? `https://img.youtube.com/vi/${post.youtubeId}/maxresdefault.jpg`
    : post.coverImage;

  return (
    <Link href={`/blog/${post.slug}`} className="group block">
      <article>
        {/* Cover image / video thumbnail */}
        <div className="relative overflow-hidden rounded-xl bg-gray-100 aspect-[16/10] mb-4">
          {thumbnail ? (
            <Image
              src={thumbnail}
              alt={post.title}
              fill
              className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
              {...(isVideo ? { unoptimized: true } : {})}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-gray-50 to-gray-200" />
          )}
          {/* Play button overlay for videos */}
          {isVideo && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-12 w-12 rounded-full bg-black/60 flex items-center justify-center group-hover:bg-black/80 transition-colors">
                <Play className="h-5 w-5 text-white ml-0.5" fill="white" />
              </div>
            </div>
          )}
        </div>

        {/* Category */}
        <p className="text-sm text-gray-500 mb-1.5">
          {post.category.toLowerCase()}
        </p>

        {/* Title */}
        <h2 className="text-lg font-semibold text-gray-900 group-hover:text-gray-600 transition-colors line-clamp-2 leading-snug">
          {post.title}
        </h2>

        {/* Description */}
        {post.description && (
          <p className="mt-1.5 text-sm text-gray-500 line-clamp-2">
            {post.description}
          </p>
        )}

        {/* Author + date */}
        <p className="mt-3 text-sm text-gray-400">
          {post.author.name}
          <span className="mx-1.5">&middot;</span>
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
        </p>
      </article>
    </Link>
  );
}

export function BlogIndex({ posts, categories }: BlogIndexProps) {
  const [activeCategory, setActiveCategory] = useState<BlogCategoryFilter>("All");

  const filteredPosts =
    activeCategory === "All"
      ? posts
      : posts.filter((p) => p.category === activeCategory);

  return (
    <div className="max-w-6xl mx-auto px-6 py-16 md:py-24">
      <div className="flex flex-col md:flex-row gap-12 md:gap-16">
        {/* Left sidebar */}
        <aside className="md:w-56 flex-shrink-0">
          <div className="md:sticky md:top-28">
            <h1 className="text-4xl font-bold text-gray-900 tracking-tight">
              Blog
            </h1>
            <p className="mt-2 text-sm text-gray-500 leading-relaxed">
              Product updates and insights from the kloudboard team
            </p>

            {/* Category nav */}
            <nav className="mt-8 flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat as BlogCategoryFilter)}
                  className={`text-left text-sm py-1.5 px-2 md:px-0 rounded-md md:rounded-none whitespace-nowrap transition-colors ${
                    activeCategory === cat
                      ? "font-semibold text-gray-900"
                      : "text-gray-400 hover:text-gray-700"
                  }`}
                >
                  {cat === "All" ? "Latest" : cat}
                </button>
              ))}
            </nav>
          </div>
        </aside>

        {/* Right content — card grid */}
        <div className="flex-1 min-w-0">
          {filteredPosts.length === 0 ? (
            <p className="text-gray-400 py-16 text-center">No posts yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-12">
              {filteredPosts.map((post) => (
                <BlogCard key={post.slug} post={post} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
