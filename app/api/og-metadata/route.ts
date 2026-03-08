import { NextRequest, NextResponse } from "next/server";

const OG_CACHE = new Map<string, { data: OGData; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

interface OGData {
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
  url: string;
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");
  if (!url) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  // Validate URL
  let parsed: URL;
  try {
    parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "Invalid URL protocol" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  // Check cache
  const cached = OG_CACHE.get(url);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return NextResponse.json(cached.data);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Kloudboard/1.0; +https://kloudboard.com)",
        Accept: "text/html",
      },
      redirect: "follow",
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return NextResponse.json({ error: "Failed to fetch URL" }, { status: 502 });
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return NextResponse.json({ url, title: parsed.hostname } as OGData);
    }

    // Only read first 50KB to extract OG tags
    const reader = response.body?.getReader();
    if (!reader) {
      return NextResponse.json({ url, title: parsed.hostname } as OGData);
    }

    let html = "";
    const decoder = new TextDecoder();
    let bytesRead = 0;
    const MAX_BYTES = 50 * 1024;

    while (bytesRead < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
      bytesRead += value.length;
      // Stop early if we've passed </head>
      if (html.includes("</head>")) break;
    }
    reader.cancel();

    const ogData = extractOGData(html, parsed, url);

    OG_CACHE.set(url, { data: ogData, timestamp: Date.now() });

    return NextResponse.json(ogData);
  } catch (error: any) {
    if (error.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out" }, { status: 504 });
    }
    return NextResponse.json({ error: "Failed to fetch metadata" }, { status: 502 });
  }
}

function extractOGData(html: string, parsed: URL, originalUrl: string): OGData {
  const getMeta = (property: string): string | undefined => {
    // Match og:X, twitter:X meta tags
    const regex = new RegExp(
      `<meta[^>]*(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']|<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
      "i",
    );
    const match = html.match(regex);
    return match?.[1] || match?.[2] || undefined;
  };

  const getTitle = (): string | undefined => {
    const ogTitle = getMeta("og:title");
    if (ogTitle) return ogTitle;
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    return titleMatch?.[1]?.trim() || undefined;
  };

  const getFavicon = (): string | undefined => {
    const iconMatch = html.match(
      /<link[^>]*rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]*href=["']([^"']*)["']/i,
    );
    if (!iconMatch?.[1]) return `${parsed.origin}/favicon.ico`;
    const href = iconMatch[1];
    if (href.startsWith("http")) return href;
    if (href.startsWith("//")) return `${parsed.protocol}${href}`;
    if (href.startsWith("/")) return `${parsed.origin}${href}`;
    return `${parsed.origin}/${href}`;
  };

  let image = getMeta("og:image");
  if (image && !image.startsWith("http")) {
    if (image.startsWith("//")) image = `${parsed.protocol}${image}`;
    else if (image.startsWith("/")) image = `${parsed.origin}${image}`;
    else image = `${parsed.origin}/${image}`;
  }

  return {
    url: originalUrl,
    title: getTitle(),
    description: getMeta("og:description") || getMeta("description"),
    image,
    siteName: getMeta("og:site_name") || parsed.hostname.replace(/^www\./, ""),
    favicon: getFavicon(),
  };
}
