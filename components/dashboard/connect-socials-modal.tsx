"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Check,
  ExternalLink,
  Loader2,
  AlertCircle,
  Link2,
  RefreshCw,
  Plug,
  MoreHorizontal,
  Unplug,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SocialPlatform,
  SocialConnection,
  PLATFORM_CONFIGS,
  ALL_PLATFORMS,
  SOCIAL_STATS_REFRESH_PLATFORMS,
} from "@/lib/types/social.types";
import {
  SiYoutube,
  SiInstagram,
  SiTiktok,
  SiFacebook,
  SiX,
} from "react-icons/si";

interface ConnectSocialsModalProps {
  open: boolean;
  onClose: () => void;
  connections: SocialConnection[];
  onConnect: (
    platform: SocialPlatform,
    options?: { reconnect?: boolean },
  ) => Promise<void>;
  onDisconnect: (platform: SocialPlatform) => Promise<void>;
  /** Pull latest follower/stats from the platform API (YouTube, X, TikTok, Instagram). */
  onRefreshStats?: (platform: SocialPlatform) => void | Promise<void>;
  refreshingStatsPlatform?: SocialPlatform | null;
  /** Refresh every connected platform that supports stats sync. */
  onRefreshAllStats?: () => void | Promise<void>;
  refreshingAllStats?: boolean;
}

const platformIcons: Record<SocialPlatform, React.ReactNode> = {
  youtube: <SiYoutube className="h-5 w-5" style={{ color: "#FF0000" }} />,
  instagram: <SiInstagram className="h-5 w-5" style={{ color: "#E4405F" }} />,
  tiktok: <SiTiktok className="h-5 w-5" style={{ color: "#000000" }} />,
  facebook: <SiFacebook className="h-5 w-5" style={{ color: "#1877F2" }} />,
  twitter: <SiX className="h-5 w-5" style={{ color: "#000000" }} />,
};

export function ConnectSocialsModal({
  open,
  onClose,
  connections,
  onConnect,
  onDisconnect,
  onRefreshStats,
  refreshingStatsPlatform = null,
  onRefreshAllStats,
  refreshingAllStats = false,
}: ConnectSocialsModalProps) {
  const [pending, setPending] = useState<{
    platform: SocialPlatform;
    action: "oauth" | "disconnect";
  } | null>(null);

  const isRowBusy = (platform: SocialPlatform) =>
    pending?.platform === platform;

  const isOAuthPending = (platform: SocialPlatform) =>
    pending?.platform === platform && pending.action === "oauth";

  const isDisconnectPending = (platform: SocialPlatform) =>
    pending?.platform === platform && pending.action === "disconnect";

  const isConnected = (platform: SocialPlatform) => {
    const p = platform.toLowerCase();
    return connections.some(
      (c) =>
        (typeof c.platform === 'string' ? c.platform.toLowerCase() : c.platform) === p &&
        (c.is_connected === true || !!c.access_token)
    );
  };

  const getConnection = (platform: SocialPlatform) => {
    const p = platform.toLowerCase();
    return connections.find(
      (c) => (typeof c.platform === 'string' ? c.platform.toLowerCase() : c.platform) === p
    );
  };

  const handleOAuth = async (
    platform: SocialPlatform,
    reconnect?: boolean,
  ) => {
    setPending({ platform, action: "oauth" });
    try {
      await onConnect(platform, reconnect ? { reconnect: true } : undefined);
    } finally {
      setPending(null);
    }
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    setPending({ platform, action: "disconnect" });
    try {
      await onDisconnect(platform);
    } finally {
      setPending(null);
    }
  };

  const connectedCount = connections.filter(
    (c) => c.is_connected === true || !!c.access_token
  ).length;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Connect Your Channels</DialogTitle>
        <DialogDescription className="sr-only">
          Link your social media accounts to track analytics
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-6 py-5 border-b border-[#E4E7EB]">
          <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
            <Link2 className="h-5 w-5 text-gray-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              Connect Your Channels
            </h2>
            <p className="text-sm text-gray-500">
              {connectedCount > 0
                ? `${connectedCount} platform${connectedCount > 1 ? "s" : ""} connected`
                : "Link your social accounts to track analytics"}
            </p>
          </div>
        </div>

        {/* Platform List */}
        <div className="px-5 py-4 pb-6 space-y-2.5">
          {ALL_PLATFORMS.map((platform) => {
            const config = PLATFORM_CONFIGS[platform];
            const connected = isConnected(platform);
            const connection = getConnection(platform);
            const rowBusy = isRowBusy(platform);
            const oauthPending = isOAuthPending(platform);
            const disconnectPending = isDisconnectPending(platform);
            const hasConnectionError = !!connection?.connection_error;

            return (
              <div
                key={platform}
                className={cn(
                  "group flex items-center justify-between gap-3 p-4 rounded-xl border transition-all duration-200 min-w-0",
                  connected
                    ? hasConnectionError
                      ? "bg-amber-50/40 border-amber-200"
                      : "bg-green-50/50 border-green-100"
                    : "bg-white border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm",
                )}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shrink-0",
                      "bg-white shadow-sm border border-[#E4E7EB]",
                    )}
                  >
                    {platformIcons[platform]}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900 text-sm">
                        {config.name}
                      </span>
                      {connected && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">
                          <Check className="h-2.5 w-2.5" />
                          Connected
                        </span>
                      )}
                    </div>
                    {connected && connection?.platform_username ? (
                      <p className="text-xs text-gray-500">
                        @{connection.platform_username}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-500 max-w-[200px]">
                        {config.description}
                      </p>
                    )}
                    {connection?.connection_error && (
                      <div className="mt-1 space-y-0.5 max-w-[200px]">
                        <div className="flex items-start gap-1 text-xs text-red-600 font-medium min-w-0">
                          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{connection.connection_error}</span>
                        </div>
                        <p className="text-[11px] text-amber-800/90">
                          Use Reconnect to sign in again and fix this.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 justify-end shrink-0">
                  {connected ? (
                    <>
                      {hasConnectionError && (
                        <Button
                          variant="default"
                          size="sm"
                          type="button"
                          title="Sign in again to refresh your authorization"
                          onClick={() => void handleOAuth(platform, true)}
                          disabled={rowBusy}
                          className="h-8 gap-1 text-xs bg-gray-900 text-white hover:bg-gray-800"
                        >
                          {oauthPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plug className="h-3.5 w-3.5" />
                          )}
                          Reconnect
                        </Button>
                      )}

                      {onRefreshStats &&
                        SOCIAL_STATS_REFRESH_PLATFORMS.includes(platform) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            title="Sync stats from the platform"
                            onClick={() => void onRefreshStats(platform)}
                            disabled={
                              rowBusy ||
                              refreshingStatsPlatform === platform ||
                              refreshingAllStats
                            }
                            className="h-8 w-8 text-gray-500 hover:text-gray-900"
                          >
                            {refreshingStatsPlatform === platform ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            title="More actions"
                            disabled={rowBusy}
                            className="h-8 w-8 text-gray-500 hover:text-gray-900"
                          >
                            {disconnectPending || (oauthPending && !hasConnectionError) ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <MoreHorizontal className="h-4 w-4" />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          sideOffset={6}
                          className="w-[200px] p-1 rounded-xl border-gray-200/70 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-4px_rgba(16,24,40,0.10)]"
                        >
                          {connection?.platform_username && (
                            <div className="px-2.5 pt-2 pb-1.5">
                              <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
                                {config.name}
                              </p>
                              <p className="text-[12px] font-medium text-gray-700 truncate">
                                @{connection.platform_username}
                              </p>
                            </div>
                          )}
                          {connection?.platform_username && (
                            <DropdownMenuSeparator className="my-1 bg-gray-100" />
                          )}
                          {connection?.channel_url && (
                            <DropdownMenuItem
                              onClick={() =>
                                window.open(connection.channel_url!, "_blank")
                              }
                              className="px-2.5 py-1.5 text-[13px] font-medium text-gray-700 rounded-md gap-2.5 [&>svg]:!size-3.5 [&>svg]:text-gray-400"
                            >
                              <ExternalLink />
                              Open channel
                            </DropdownMenuItem>
                          )}
                          {!hasConnectionError && (
                            <DropdownMenuItem
                              onClick={() => void handleOAuth(platform, true)}
                              className="px-2.5 py-1.5 text-[13px] font-medium text-gray-700 rounded-md gap-2.5 [&>svg]:!size-3.5 [&>svg]:text-gray-400"
                            >
                              <Plug />
                              Reconnect
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator className="my-1 bg-gray-100" />
                          <DropdownMenuItem
                            onClick={() => handleDisconnect(platform)}
                            className="px-2.5 py-1.5 text-[13px] font-medium text-red-600 rounded-md gap-2.5 focus:text-red-600 focus:bg-red-50 [&>svg]:!size-3.5 [&>svg]:text-red-500"
                          >
                            <Unplug />
                            Disconnect
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => void handleOAuth(platform)}
                      disabled={rowBusy}
                      className="h-8 text-xs font-medium min-w-[88px] rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                    >
                      {oauthPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Connect"
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          {connectedCount > 0 && onRefreshAllStats && (
            <Button
              size="sm"
              variant="outline"
              type="button"
              disabled={refreshingAllStats}
              onClick={() => void onRefreshAllStats()}
              className="text-xs gap-1.5"
            >
              {refreshingAllStats ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Sync all
            </Button>
          )}
          <Button
            size="sm"
            onClick={onClose}
            className="text-xs font-medium bg-gray-900 text-white hover:bg-gray-800"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
