import { Metadata } from "next";
import { PublicTemplatePage } from "./public-template-page";
import type { BoardTemplatePublicRow } from "@/lib/types/board-template.types";

function getBackendBase() {
  const raw = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  return raw.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

async function fetchTemplate(slug: string): Promise<BoardTemplatePublicRow | null> {
  try {
    const res = await fetch(
      `${getBackendBase()}/api/board-templates/${slug}`,
      { next: { revalidate: 60 } }
    );
    if (res.ok) {
      const data: unknown = await res.json();
      if (data && typeof data === "object" && "template" in data) {
        const row = (data as { template: BoardTemplatePublicRow | null | undefined })
          .template;
        return row ?? null;
      }
      return null;
    }
  } catch {
    // silent
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const template = await fetchTemplate(slug);

  if (!template) {
    return {
      title: "Template Not Found | Kloudboard",
    };
  }

  return {
    title: `${template.name} | Kloudboard Template`,
    description:
      template.description || `Use the ${template.name} board template on Kloudboard.`,
    openGraph: {
      title: `${template.name} | Kloudboard Template`,
      description:
        template.description || `Use the ${template.name} board template on Kloudboard.`,
      type: "website",
      ...(template.thumbnail_url ? { images: [template.thumbnail_url] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${template.name} | Kloudboard Template`,
      description:
        template.description || `Use the ${template.name} board template on Kloudboard.`,
    },
  };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ref?: string }>;
}) {
  const { slug } = await params;
  const { ref } = await searchParams;
  const template = await fetchTemplate(slug);

  return <PublicTemplatePage template={template} slug={slug} refCode={ref} />;
}
