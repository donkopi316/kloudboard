"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Play } from "lucide-react";
import { BlogPost } from "@/lib/blog/types";
import { getAllPosts } from "@/lib/blog/posts";

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/** Extract h2 headings from HTML content for table of contents */
function extractHeadings(html: string): { id: string; text: string }[] {
  const regex = /<h2[^>]*>(.*?)<\/h2>/gi;
  const headings: { id: string; text: string }[] = [];
  let match;
  while ((match = regex.exec(html)) !== null) {
    const text = match[1].replace(/<[^>]*>/g, "").trim();
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    headings.push({ id, text });
  }
  return headings;
}

/** Add id attributes to h2 tags in content */
function addHeadingIds(html: string): string {
  return html.replace(/<h2([^>]*)>(.*?)<\/h2>/gi, (_match, attrs, content) => {
    const text = content.replace(/<[^>]*>/g, "").trim();
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `<h2${attrs} id="${id}">${content}</h2>`;
  });
}

function ShareLinks({ title, slug }: { title: string; slug: string }) {
  const url = `https://kloudboard.com/blog/${slug}`;

  return (
    <div>
      <p className="text-sm font-medium text-gray-900 mb-3">Share this</p>
      <div className="flex items-center gap-3">
        <a
          href={`https://x.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-gray-400 hover:text-gray-900 transition-colors"
          aria-label="Share on X"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </a>
        <a
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-gray-400 hover:text-gray-900 transition-colors"
          aria-label="Share on LinkedIn"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
          </svg>
        </a>
      </div>
    </div>
  );
}

function TableOfContents({ headings }: { headings: { id: string; text: string }[] }) {
  if (headings.length === 0) return null;

  return (
    <nav>
      <div className="border-t border-gray-200 mb-4" />
      <ul className="space-y-2">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              className="text-sm text-gray-500 hover:text-gray-900 transition-colors leading-snug block"
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function RelatedPosts({ currentSlug }: { currentSlug: string }) {
  const related = getAllPosts()
    .filter((p) => p.slug !== currentSlug)
    .slice(0, 2);

  if (related.length === 0) return null;

  return (
    <section className="mt-20">
      <h2 className="text-2xl font-bold text-gray-900 mb-8">Related articles</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
        {related.map((post) => {
          const isVideo = !!post.youtubeId;
          const thumb = isVideo
            ? `https://img.youtube.com/vi/${post.youtubeId}/maxresdefault.jpg`
            : post.coverImage;

          return (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="group block">
              <div className="relative overflow-hidden rounded-xl bg-gray-100 aspect-[16/10] mb-4">
                {thumb ? (
                  <Image
                    src={thumb}
                    alt={post.title}
                    fill
                    className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    {...(isVideo ? { unoptimized: true } : {})}
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-gray-50 to-gray-200" />
                )}
                {isVideo && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="h-10 w-10 rounded-full bg-black/60 flex items-center justify-center">
                      <Play className="h-4 w-4 text-white ml-0.5" fill="white" />
                    </div>
                  </div>
                )}
              </div>
              <p className="text-sm text-gray-500">{post.category.toLowerCase()}</p>
              <h3 className="mt-1 text-lg font-semibold text-gray-900 group-hover:text-gray-600 transition-colors line-clamp-2">
                {post.title}
              </h3>
              <p className="mt-2 text-sm text-gray-400">
                <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function BlogArticle({ post }: { post: BlogPost }) {
  const headings = extractHeadings(post.content);
  const contentWithIds = addHeadingIds(post.content);

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 md:py-20">
      {/* Back link */}
      <Link
        href="/blog"
        className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-900 transition-colors mb-10"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All posts
      </Link>

      <div className="flex gap-16">
        {/* Main content */}
        <article className="flex-1 min-w-0 max-w-2xl">
          {/* Meta line */}
          <p className="text-sm text-gray-500">
            Published{" "}
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            {" in "}
            <span>{post.category.toLowerCase()}</span>
          </p>

          {/* Title */}
          <h1 className="mt-3 text-3xl md:text-4xl font-bold text-gray-900 tracking-tight leading-tight">
            {post.title}
          </h1>

          {/* YouTube embed for tutorials */}
          {post.youtubeId && (
            <div className="mt-8 relative rounded-xl overflow-hidden bg-black aspect-video">
              <iframe
                src={`https://www.youtube.com/embed/${post.youtubeId}`}
                title={post.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 w-full h-full"
              />
            </div>
          )}

          {/* Cover image (non-video posts) */}
          {!post.youtubeId && post.coverImage && (
            <div className="relative overflow-hidden rounded-xl bg-gray-100 aspect-[16/9] mt-8">
              <Image
                src={post.coverImage}
                alt={post.title}
                fill
                className="object-cover"
                priority
              />
            </div>
          )}

          {/* Author */}
          <p className="mt-6 text-sm text-gray-500">
            Author: <span className="font-medium text-gray-900">{post.author.name}</span>
          </p>

          {/* Article content */}
          <div
            className="mt-8 prose prose-gray max-w-none
              prose-headings:font-bold prose-headings:tracking-tight prose-headings:text-gray-900
              prose-h2:text-xl prose-h2:mt-10 prose-h2:mb-4
              prose-h3:text-lg prose-h3:mt-8 prose-h3:mb-3
              prose-p:text-gray-600 prose-p:leading-relaxed
              prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline
              prose-strong:text-gray-900 prose-strong:font-semibold
              prose-ul:text-gray-600 prose-ol:text-gray-600
              prose-li:text-gray-600
              prose-blockquote:border-l-gray-300 prose-blockquote:text-gray-500"
            dangerouslySetInnerHTML={{ __html: contentWithIds }}
          />

          {/* Related articles */}
          <RelatedPosts currentSlug={post.slug} />

          {/* CTA banner */}
          <div className="mt-16 rounded-2xl overflow-hidden bg-gradient-to-br from-[#2563eb] to-[#3b82f6] px-8 py-10 text-center">
            <Image
              src="/logo-inverted.png"
              alt="kloudboard"
              width={36}
              height={36}
              className="mx-auto mb-3"
            />
            <h3 className="text-xl font-bold text-white">
              The workspace for creative teams
            </h3>
            <p className="mt-1.5 text-sm text-white/60">
              Manage projects, pay your team, and ship content faster.
            </p>
            <a
              href="https://app.kloudboard.com/login?mode=signup"
              className="inline-flex items-center mt-5 px-6 py-2.5 bg-white text-[#2563eb] text-sm font-semibold rounded-full hover:bg-white/90 transition-colors"
            >
              Get started free
            </a>
            <p className="mt-2.5 text-xs text-white/40">
              No credit card required
            </p>
          </div>
        </article>

        {/* Right sidebar — sticky */}
        <aside className="hidden lg:block w-52 flex-shrink-0">
          <div className="sticky top-28 space-y-8">
            {/* Reading time */}
            <p className="text-sm text-gray-500">{post.readingTime} min read</p>

            {/* Table of contents */}
            <TableOfContents headings={headings} />

            {/* Share */}
            <ShareLinks title={post.title} slug={post.slug} />
          </div>
        </aside>
      </div>
    </div>
  );
}
