import { Metadata } from "next";
import { PublicTemplatePage } from "./public-template-page";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

async function fetchTemplate(slug: string) {
  try {
    const res = await fetch(
      `${BACKEND_BASE}/api/board-templates/public/${slug}`,
      { next: { revalidate: 60 } }
    );
    if (res.ok) {
      const data = await res.json();
      return data.template || null;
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
      title: "Template Not Found | kloudboard",
    };
  }

  return {
    title: `${template.name} | kloudboard Template`,
    description:
      template.description || `Use the ${template.name} board template on kloudboard.`,
    openGraph: {
      title: `${template.name} | kloudboard Template`,
      description:
        template.description || `Use the ${template.name} board template on kloudboard.`,
      type: "website",
      ...(template.thumbnail_url ? { images: [template.thumbnail_url] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${template.name} | kloudboard Template`,
      description:
        template.description || `Use the ${template.name} board template on kloudboard.`,
    },
  };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ via?: string; ref?: string }>;
}) {
  const { slug } = await params;
  const { via, ref } = await searchParams;
  const refCode = via || ref;
  const template = await fetchTemplate(slug);

  return <PublicTemplatePage template={template} slug={slug} refCode={refCode} />;
}
