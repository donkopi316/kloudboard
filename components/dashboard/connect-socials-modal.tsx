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
} from "lucide-react";
import { cn } from "@/lib/utils";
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
  onConnect: (platform: SocialPlatform) => Promise<void>;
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
  const [loadingPlatform, setLoadingPlatform] = useState<SocialPlatform | null>(
    null,
  );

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

  const handleConnect = async (platform: SocialPlatform) => {
    setLoadingPlatform(platform);
    try {
      await onConnect(platform);
    } finally {
      setLoadingPlatform(null);
    }
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    setLoadingPlatform(platform);
    try {
      await onDisconnect(platform);
    } finally {
      setLoadingPlatform(null);
    }
  };

  const connectedCount = connections.filter(
    (c) => c.is_connected === true || !!c.access_token
  ).length;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-lg overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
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
            const isLoading = loadingPlatform === platform;

            return (
              <div
                key={platform}
                className={cn(
                  "group flex items-center justify-between p-4 rounded-xl border transition-all duration-200",
                  connected
                    ? "bg-green-50/50 border-green-100"
                    : "bg-white border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm",
                )}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105",
                      "bg-white shadow-sm border border-[#E4E7EB]",
                    )}
                  >
                    {platformIcons[platform]}
                  </div>
                  <div>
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
                      <div className="flex items-center gap-1 mt-1 text-xs text-red-600 font-medium">
                        <AlertCircle className="h-3 w-3" />
                        {connection.connection_error}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {connected && connection?.channel_url && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-gray-400 hover:text-gray-600"
                      onClick={() =>
                        window.open(connection.channel_url!, "_blank")
                      }
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  )}

                  {connected &&
                    onRefreshStats &&
                    SOCIAL_STATS_REFRESH_PLATFORMS.includes(platform) && (
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        title="Refresh follower counts and stats from the platform"
                        onClick={() => void onRefreshStats(platform)}
                        disabled={
                          isLoading ||
                          refreshingStatsPlatform === platform ||
                          refreshingAllStats
                        }
                        className="h-8 gap-1 text-xs text-gray-600"
                      >
                        {refreshingStatsPlatform === platform ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Sync
                      </Button>
                    )}

                  {connected ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDisconnect(platform)}
                      disabled={isLoading}
                      className="h-8 text-xs text-gray-500 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors"
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Disconnect"
                      )}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleConnect(platform)}
                      disabled={isLoading}
                      className="h-8 text-xs font-medium min-w-[80px] rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                    >
                      {isLoading ? (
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
        <div className="px-6 py-4 border-t border-[#E4E7EB] bg-gray-50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500 max-w-[280px]">
              <span className="font-medium">Privacy:</span> We only access
              public analytics. Credentials are never stored.
            </p>
            <div className="flex items-center gap-2 shrink-0">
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
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
