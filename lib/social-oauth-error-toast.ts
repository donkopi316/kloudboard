/**
 * Maps OAuth callback query params (error + optional error_description + oauth_platform)
 * to toast title/description. Prefer server-provided error_description when present.
 */
const MAX_DESC_LEN = 520;

export function resolveSocialOAuthErrorToast(params: {
  errorCode: string;
  errorDescription?: string | null;
  oauthPlatform?: string | null;
}): { title: string; description: string } {
  const rawDesc = params.errorDescription?.trim();
  const platform = params.oauthPlatform?.toLowerCase();
  const platformLabel =
    platform === "instagram"
      ? "Instagram"
      : platform === "tiktok"
        ? "TikTok"
        : platform === "youtube"
          ? "YouTube"
          : platform === "facebook"
            ? "Facebook"
            : null;

  const title = platformLabel
    ? `${platformLabel} connection failed`
    : "Connection failed";

  if (rawDesc) {
    return {
      title,
      description:
        rawDesc.length > MAX_DESC_LEN
          ? `${rawDesc.slice(0, MAX_DESC_LEN - 1)}…`
          : rawDesc,
    };
  }

  const fallback: Record<string, string> = {
    no_instagram_business_account:
      "No Instagram professional account is linked to a Facebook Page. Use a Business or Creator account linked to a Facebook Page, then try again.",
    token_exchange_failed:
      "Could not complete login with Meta. Check your app secret, redirect URI, and network.",
    facebook_accounts_error:
      "Could not load Facebook Pages. Grant Page access during login and use an account that manages a Page.",
    instagram_api_error:
      "Could not load your Instagram profile from Meta. Try again in a moment.",
    invalid_state:
      "Login expired or was interrupted. Close the window and try Connect again.",
    not_configured: "This connection is not configured on the server (missing OAuth credentials).",
    no_access_token: "The platform did not return an access token. Try connecting again.",
    migration_required: "A database update is required. Contact support.",
    save_failed: "Could not save your connection. Try again.",
    missing_code_or_state: "Login did not complete. Close the window and try again.",
    cancelled: "You cancelled the login.",
  };

  const desc =
    fallback[params.errorCode] ??
    (params.errorCode.length > 160
      ? `${params.errorCode.slice(0, 157)}…`
      : params.errorCode);

  return { title, description: desc };
}
