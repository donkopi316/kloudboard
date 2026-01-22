import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SocialPlatform } from "@/lib/types/social.types";
import * as crypto from "crypto";

function generatePKCE() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64url");
  return { verifier, challenge };
}

const OAUTH_CONFIGS: Record<
  SocialPlatform,
  {
    authUrl: string;
    scopes: string[];
    clientIdEnv: string;
    clientSecretEnv: string;
  }
> = {
  youtube: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scopes: [
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube",
    ],
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET",
  },
  instagram: {
    authUrl: "https://api.instagram.com/oauth/authorize",
    scopes: ["user_profile", "user_media"],
    clientIdEnv: "INSTAGRAM_CLIENT_ID",
    clientSecretEnv: "INSTAGRAM_CLIENT_SECRET",
  },
  tiktok: {
    authUrl: "https://www.tiktok.com/auth/authorize/", // Replace with actual TikTok OAuth URL
    scopes: ["user.info.basic", "video.list"],
    clientIdEnv: "NEXT_PUBLIC_TIKTOK_CLIENT_ID",
    clientSecretEnv: "NEXT_PUBLIC_TIKTOK_CLIENT_SECRET",
  },
  facebook: {
    authUrl: "https://www.facebook.com/v17.0/dialog/oauth", // Replace with actual Facebook OAuth URL
    scopes: ["pages_show_list", "pages_read_engagement", "read_insights"],
    clientIdEnv: "FACEBOOK_CLIENT_ID",
    clientSecretEnv: "FACEBOOK_CLIENT_SECRET",
  },
  twitter: {
    authUrl: "https://twitter.com/i/oauth2/authorize", // Replace with actual Twitter OAuth2 URL
    scopes: ["tweet.read", "users.read", "offline.access"],
    clientIdEnv: "NEXT_PUBLIC_TWITTER_CLIENT_ID",
    clientSecretEnv: "NEXT_PUBLIC_TWITTER_CLIENT_SECRET",
  },
};

const VALID_PLATFORMS: SocialPlatform[] = [
  "youtube",
  "instagram",
  "tiktok",
  "facebook",
  "twitter",
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ platform: string }> },
) {
  try {
    const { platform } = await params;

    if (!VALID_PLATFORMS.includes(platform as SocialPlatform)) {
      return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
    }

    let user = null;
    const authHeader = req.headers.get("authorization");

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } =
          await import("@supabase/supabase-js");
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        );
        const {
          data: { user: tokenUser },
          error: tokenError,
        } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) {
          user = tokenUser;
        }
      } catch (tokenAuthError) {}
    }

    if (!user) {
      const supabase = await createClient();
      const {
        data: { user: cookieUser },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    const config = OAUTH_CONFIGS[platform as SocialPlatform];
    const clientId = process.env[config.clientIdEnv];
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL || (process.env.NEXT_PUBLIC_BASE_URL ? process.env.NEXT_PUBLIC_BASE_URL.replace("/api", "") : "http://localhost:3000")}/api/social/${platform}/callback`;

    if (!clientId) {
      return NextResponse.json(
        {
          error: "not_configured",
          message: `${platform} OAuth is not configured yet. Please add ${config.clientIdEnv} to your environment variables.`,
        },
        { status: 503 },
      );
    }

    const pkce =
      platform === "twitter" || platform === "tiktok" ? generatePKCE() : null;

    const state = Buffer.from(
      JSON.stringify({
        userId: user.id,
        platform,
        timestamp: Date.now(),
        codeVerifier: pkce?.verifier,
      }),
    ).toString("base64url");

    const authUrl = new URL(config.authUrl);
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", config.scopes.join(" "));
    authUrl.searchParams.set("state", state);

    if (platform === "youtube") {
      authUrl.searchParams.set("access_type", "offline");
      authUrl.searchParams.set("prompt", "consent");
    } else if (platform === "twitter" && pkce) {
      authUrl.searchParams.set("code_challenge", pkce.challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
    } else if (platform === "tiktok" && pkce) {
      authUrl.searchParams.set("code_challenge", pkce.challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
    }

    return NextResponse.json({ authUrl: authUrl.toString() });
  } catch (error) {
    console.error("Error generating OAuth URL:", error);
    return NextResponse.json(
      { error: "Failed to generate auth URL" },
      { status: 500 },
    );
  }
}
