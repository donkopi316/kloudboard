export const dynamic = "force-dynamic";
import { Metadata } from "next";
import { getAllPosts } from "@/lib/blog/posts";
import { BLOG_CATEGORIES } from "@/lib/blog/types";
import { BlogIndex } from "@/components/blog/blog-index";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Insights, tutorials, and updates from the kloudboard team. Learn how top content creators manage their teams, workflows, and payments.",
  openGraph: {
    title: "Blog | kloudboard",
    description:
      "Insights, tutorials, and updates from the kloudboard team. Learn how top content creators manage their teams, workflows, and payments.",
    url: "https://app.kloudboard.com/blog",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "kloudboard Blog",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Blog | kloudboard",
    description:
      "Insights, tutorials, and updates from the kloudboard team.",
    images: ["/og-image.png"],
  },
  alternates: {
    canonical: "https://app.kloudboard.com/blog",
  },
};

export default function BlogPage() {
  const posts = getAllPosts();

  // JSON-LD for blog listing
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "kloudboard Blog",
    description:
      "Insights, tutorials, and updates from the kloudboard team.",
    url: "https://app.kloudboard.com/blog",
    publisher: {
      "@type": "Organization",
      name: "kloudboard",
      url: "https://app.kloudboard.com",
      logo: {
        "@type": "ImageObject",
        url: "https://app.kloudboard.com/icon-512x512.png",
      },
    },
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      url: `https://app.kloudboard.com/blog/${post.slug}`,
      datePublished: post.publishedAt,
      ...(post.updatedAt && { dateModified: post.updatedAt }),
      author: {
        "@type": "Person",
        name: post.author.name,
      },
      image: `https://app.kloudboard.com/og-image.png`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BlogIndex posts={posts} categories={BLOG_CATEGORIES} />
    </>
  );
}
