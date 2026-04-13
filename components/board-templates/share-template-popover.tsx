"use client";

import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { useAffiliate } from "@/hooks/use-affiliate";
import { Check, Copy, Globe, Lock } from "lucide-react";
import type { BoardTemplate } from "@/lib/types/board-template.types";

interface ShareTemplatePopoverProps {
  template: BoardTemplate;
  onVisibilityChange?: (isPublic: boolean) => void;
  children: React.ReactNode;
}

export function ShareTemplatePopover({
  template,
  onVisibilityChange,
  children,
}: ShareTemplatePopoverProps) {
  const [isPublic, setIsPublic] = useState(template.is_public);
  const [copied, setCopied] = useState(false);
  const [toggling, setToggling] = useState(false);
  const { toast } = useToast();
  const { promoter } = useAffiliate();

  const identifier = template.slug || template.id;
  const buildShareUrl = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const base = template.share_url || `${origin}/b/${identifier}`;
    const params = new URLSearchParams();
    if (template.affiliate_code) params.set("ref", template.affiliate_code);
    if (promoter?.referral_link) {
      try {
        const fpVia = new URL(promoter.referral_link).searchParams.get("via");
        if (fpVia) params.set("via", fpVia);
      } catch { /* silent */ }
    }
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const shareUrl = buildShareUrl();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Error",
        description: "Failed to copy link",
        variant: "destructive",
      });
    }
  };

  const handleToggleVisibility = async (checked: boolean) => {
    setToggling(true);
    try {
      const res = await apiFetch(
        `/api/board-templates/${template.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ is_public: checked }),
        }
      );

      if (res.ok) {
        setIsPublic(checked);
        onVisibilityChange?.(checked);
        toast({
          title: checked ? "Template is now public" : "Template is now private",
        });
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to update visibility",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to update visibility",
        variant: "destructive",
      });
    } finally {
      setToggling(false);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end" sideOffset={8}>
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isPublic ? (
                <Globe className="h-4 w-4 text-gray-500" />
              ) : (
                <Lock className="h-4 w-4 text-gray-500" />
              )}
              <span className="text-sm font-medium text-gray-700">
                {isPublic ? "Public" : "Private"}
              </span>
            </div>
            <Switch
              checked={isPublic}
              onCheckedChange={handleToggleVisibility}
              disabled={toggling}
            />
          </div>

          {isPublic && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-gray-500">
                Share link
              </label>
              <div className="flex gap-2">
                <Input
                  value={shareUrl}
                  readOnly
                  className="h-8 text-xs bg-gray-50"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 shrink-0"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-green-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-gray-400">
                Anyone with this link can preview and use this template
              </p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
