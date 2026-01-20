"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Check,
  ExternalLink,
  Loader2,
  AlertCircle
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SocialPlatform,
  SocialConnection,
  PLATFORM_CONFIGS,
  ALL_PLATFORMS
} from "@/lib/types/social.types";
import * as simpleIcons from 'simple-icons';

interface SimpleIcon {
  title: string;
  slug: string;
  hex: string;
  path: string;
}

interface ConnectSocialsModalProps {
  open: boolean;
  onClose: () => void;
  connections: SocialConnection[];
  onConnect: (platform: SocialPlatform) => Promise<void>;
  onDisconnect: (platform: SocialPlatform) => Promise<void>;
}

const getBrandIcon = (platform: SocialPlatform): SimpleIcon | undefined => {
  const iconMap: Record<SocialPlatform, keyof typeof simpleIcons> = {
    youtube: 'siYoutube',
    instagram: 'siInstagram',
    tiktok: 'siTiktok',
    facebook: 'siFacebook',
    twitter: 'siX',
  };

  const iconKey = iconMap[platform];
  return simpleIcons[iconKey] as unknown as SimpleIcon;
};

export function ConnectSocialsModal({
  open,
  onClose,
  connections,
  onConnect,
  onDisconnect,
}: ConnectSocialsModalProps) {
  const [loadingPlatform, setLoadingPlatform] = useState<SocialPlatform | null>(null);

  const isConnected = (platform: SocialPlatform) => {
    return connections.some(c => c.platform === platform && c.is_connected);
  };

  const getConnection = (platform: SocialPlatform) => {
    return connections.find(c => c.platform === platform);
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

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xl p-0 overflow-hidden bg-white/95 backdrop-blur-xl border-border/50 shadow-2xl">
        <div className="p-6 border-b border-[#eceef0] bg-muted/20">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-tight">Connect Your Channels</DialogTitle>
            <DialogDescription className="text-[#6f7e92] mt-1.5">
              Link your social media accounts to track analytics and revenue across all platforms.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6 space-y-4 max-h-[600px] overflow-y-auto">
          {ALL_PLATFORMS.map((platform) => {
            const config = PLATFORM_CONFIGS[platform];
            const connected = isConnected(platform);
            const connection = getConnection(platform);
            const isLoading = loadingPlatform === platform;
            const brandIcon = getBrandIcon(platform);

            return (
              <div
                key={platform}
                className={cn(
                  "group flex items-center justify-between p-4 rounded-xl border transition-all duration-200",
                  connected
                    ? "bg-emerald-50/30 border-[#eceef0] hover:border-emerald-200/50"
                    : "bg-card hover:bg-muted/30 border-[#eceef0] hover:border-[#eceef0] hover:shadow-sm"
                )}
              >
                <div className="flex items-center gap-4">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105",
                    "bg-white shadow-sm ring-1 ring-black/5"
                  )}>
                    {brandIcon && (
                      <svg
                        role="img"
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill={connected ? `#${brandIcon.hex}` : `#${brandIcon.hex}`}
                        style={{ color: `#${brandIcon.hex}` }}
                      >
                        <path d={brandIcon.path} />
                      </svg>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground tracking-tight">{config.name}</span>
                      {connected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-700 uppercase tracking-wider">
                          <Check className="h-3 w-3" />
                          Connected
                        </span>
                      )}
                    </div>
                    {connected && connection?.platform_username ? (
                      <p className="text-sm text-[#6f7e92]">
                        @{connection.platform_username}
                      </p>
                    ) : (
                      <p className="text-sm text-[#6f7e92]">{config.description}</p>
                    )}
                    {connection?.connection_error && (
                      <div className="flex items-center gap-1 mt-1 text-xs text-red-600 font-medium">
                        <AlertCircle className="h-3 w-3" />
                        {connection.connection_error}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {connected && connection?.channel_url && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-muted-foreground hover:text-foreground"
                      onClick={() => window.open(connection.channel_url!, '_blank')}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  )}

                  {connected ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDisconnect(platform)}
                      disabled={isLoading}
                      className="text-muted-foreground hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors"
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Disconnect"
                      )}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleConnect(platform)}
                      disabled={isLoading}
                      className={cn(
                        "font-medium min-w-[90px] rounded-lg transition-all border-0",
                        "bg-[#2463eb] text-white hover:bg-[#4a7cf5] active:bg-[#1d4ed8]"
                      )}
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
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

        <div className="p-4 bg-muted/30 border-t border-[#eceef0]">
          <p className="text-xs text-center text-[#6f7e92] max-w-md mx-auto">
            <span className="font-semibold">Privacy note:</span> We only access public analytics data from your channels.
            Your login credentials are never stored.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
