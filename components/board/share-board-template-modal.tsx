"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { useAffiliate } from "@/hooks/use-affiliate";
import {
  Gift,
  Loader2,
  Copy,
  Check,
  Columns3,
  Tag,
  LayoutGrid,
  RefreshCw,
} from "lucide-react";
import type { Board } from "@/lib/types/video.types";
import type { BoardTemplate } from "@/lib/types/board-template.types";

interface ShareBoardTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  board: Board;
}

interface BoardStats {
  stageCount: number;
  labelCount: number;
  cardCount: number;
}

export function ShareBoardTemplateModal({
  open,
  onOpenChange,
  projectId,
  board,
}: ShareBoardTemplateModalProps) {
  const [template, setTemplate] = useState<BoardTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [includeCards, setIncludeCards] = useState(false);
  const [includeLabels, setIncludeLabels] = useState(true);
  // Track saved state to detect unsaved changes
  const [savedIncludeCards, setSavedIncludeCards] = useState(false);
  const [savedIncludeLabels, setSavedIncludeLabels] = useState(true);
  const [stats, setStats] = useState<BoardStats>({ stageCount: 0, labelCount: 0, cardCount: 0 });
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const { toast } = useToast();
  const { promoter } = useAffiliate();

  const hasUnsavedChanges = template !== null && (includeCards !== savedIncludeCards || includeLabels !== savedIncludeLabels);

  useEffect(() => {
    if (!open) return;
    setTemplate(null);
    setCopied(false);
    setIncludeCards(false);
    setIncludeLabels(true);
    setLoading(true);

    (async () => {
      try {
        // Fetch existing templates + board stats in parallel
        const [templatesRes, stagesRes, videosRes, labelsRes] = await Promise.all([
          apiFetch("/api/board-templates"),
          apiFetch(`/api/projects/${projectId}/stages?board_id=${board.id}`),
          apiFetch(`/api/projects/${projectId}/videos?board_id=${board.id}`),
          apiFetch(`/api/projects/${projectId}/labels`),
        ]);

        if (templatesRes.ok) {
          const data = await templatesRes.json();
          const templates: BoardTemplate[] = data.templates || [];
          const match = templates.find((t) => t.name === board.name);
          if (match) {
            setTemplate(match);
            const cards = (match as any).include_cards ?? false;
            const labels = (match as any).include_labels ?? true;
            setIncludeCards(cards);
            setIncludeLabels(labels);
            setSavedIncludeCards(cards);
            setSavedIncludeLabels(labels);
          }
        }

        let stageCount = 0, cardCount = 0, labelCount = 0;
        if (stagesRes.ok) {
          const data = await stagesRes.json();
          stageCount = (data.stages || []).length;
        }
        if (videosRes.ok) {
          const data = await videosRes.json();
          cardCount = (data.videos || []).length;
        }
        if (labelsRes.ok) {
          const data = await labelsRes.json();
          labelCount = (Array.isArray(data) ? data : data.labels || []).length;
        }
        setStats({ stageCount, labelCount, cardCount });
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    })();
  }, [open, board, projectId]);

  const getShareUrl = (t: BoardTemplate) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const identifier = t.slug || t.id;
    const base = t.share_url || `${origin}/b/${identifier}`;
    const params = new URLSearchParams();
    if (t.affiliate_code) params.set("ref", t.affiliate_code);
    // Append FirstPromoter via token so referral clicks are tracked
    if (promoter?.referral_link) {
      try {
        const fpVia = new URL(promoter.referral_link).searchParams.get("via");
        if (fpVia) params.set("via", fpVia);
      } catch {
        // silent
      }
    }
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Link copied!" });
    } catch {
      toast({ title: "Failed to copy", variant: "destructive" });
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}/save-as-template`,
        {
          method: "POST",
          body: JSON.stringify({
            name: board.name,
            description: board.description || undefined,
            visibility: "shared",
            include_cards: includeCards,
            include_labels: includeLabels,
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        setTemplate(data.template);
        toast({ title: "Template published!" });
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to publish",
          variant: "destructive",
        });
      }
    } catch {
      toast({ title: "Error", description: "Failed to publish", variant: "destructive" });
    } finally {
      setPublishing(false);
    }
  };

  const handleUpdate = async () => {
    if (!template) return;
    setUpdating(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}/save-as-template`,
        {
          method: "POST",
          body: JSON.stringify({
            name: board.name,
            description: board.description || undefined,
            visibility: "shared",
            template_id: template.id,
            include_cards: includeCards,
            include_labels: includeLabels,
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        setTemplate(data.template);
        setSavedIncludeCards(includeCards);
        setSavedIncludeLabels(includeLabels);
        toast({ title: "Template updated!" });
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to update",
          variant: "destructive",
        });
      }
    } catch {
      toast({ title: "Error", description: "Failed to update", variant: "destructive" });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={(v) => {
      if (!v && hasUnsavedChanges) {
        setShowDiscardConfirm(true);
        return;
      }
      onOpenChange(v);
    }}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Share & Earn</DialogTitle>
        <DialogDescription className="sr-only">
          Share your board template and earn affiliate commission
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-orange-50 flex items-center justify-center shrink-0">
            <Gift className="h-4 w-4 text-orange-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">Share & Earn</h2>
            <p className="text-xs text-gray-500 truncate">{board.name}</p>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-[52px] rounded-xl" />
              <Skeleton className="h-9 rounded-lg" />
              <Skeleton className="h-9 rounded-lg" />
            </div>
          ) : template ? (
            /* ── SHARE VIEW ── */
            <>
              {/* Commission callout */}
              <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">40% lifetime commission</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Every signup through your link = recurring revenue.
                </p>
              </div>

              {/* Share link */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                  Your link
                </label>
                <div className="flex items-center gap-1.5">
                  <div
                    className="flex-1 h-9 px-3 rounded-lg border border-[#E4E7EB] bg-gray-50 flex items-center min-w-0 cursor-pointer hover:bg-gray-100 transition-colors"
                    onClick={() => handleCopy(getShareUrl(template))}
                  >
                    <span className="text-xs text-gray-600 truncate">
                      {getShareUrl(template)}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 w-9 p-0 shrink-0"
                    onClick={() => handleCopy(getShareUrl(template))}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-green-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>

              {/* What's shared — editable toggles */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                  Sharing
                </label>
                <div className="rounded-xl border border-[#E4E7EB] divide-y divide-[#E4E7EB]">
                  <div className="flex items-center justify-between px-3.5 py-2 bg-gray-50/80">
                    <div className="flex items-center gap-2.5">
                      <Columns3 className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-[13px] text-gray-700">Columns</span>
                      <span className="text-[11px] text-gray-400">{stats.stageCount}</span>
                    </div>
                    <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Always included</span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <Tag className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-[13px] text-gray-700">Labels</span>
                      <span className="text-[11px] text-gray-400">{stats.labelCount}</span>
                    </div>
                    <Switch checked={includeLabels} onCheckedChange={setIncludeLabels} />
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <LayoutGrid className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-[13px] text-gray-700">Cards</span>
                      <span className="text-[11px] text-gray-400">{stats.cardCount}</span>
                    </div>
                    <Switch checked={includeCards} onCheckedChange={setIncludeCards} />
                  </div>
                </div>
              </div>

              {/* Affiliate info */}
              <p className="text-[11px] text-gray-400 leading-relaxed">
                Earnings are tracked via our affiliate partner. Check your email for an invite to set up your payout dashboard.
              </p>

              {/* Usage stats */}
              {template.use_count > 0 && (
                <p className="text-[11px] text-gray-400 text-right">
                  {template.use_count} {template.use_count === 1 ? "use" : "uses"}
                </p>
              )}
            </>
          ) : (
            /* ── PUBLISH VIEW ── */
            <>
              {/* Commission callout */}
              <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">40% lifetime commission</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Share your board setup. Every signup = recurring revenue.
                </p>
              </div>

              {/* What to share */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                  What to share
                </label>
                <div className="rounded-xl border border-[#E4E7EB] divide-y divide-[#E4E7EB]">
                  {/* Columns — always included */}
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-gray-50/80">
                    <div className="flex items-center gap-2.5">
                      <Columns3 className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-sm text-gray-700">Columns</span>
                      <span className="text-[11px] text-gray-400">{stats.stageCount}</span>
                    </div>
                    <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Always included</span>
                  </div>

                  {/* Labels */}
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Tag className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-sm text-gray-700">Labels</span>
                      <span className="text-[11px] text-gray-400">{stats.labelCount}</span>
                    </div>
                    <Switch checked={includeLabels} onCheckedChange={setIncludeLabels} />
                  </div>

                  {/* Cards */}
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <LayoutGrid className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-sm text-gray-700">Cards</span>
                      <span className="text-[11px] text-gray-400">{stats.cardCount}</span>
                    </div>
                    <Switch checked={includeCards} onCheckedChange={setIncludeCards} />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 rounded-b-2xl">
          {!loading && template ? (
            <>
              {hasUnsavedChanges ? (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={handleUpdate}
                  disabled={updating}
                >
                  {updating ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Save Changes
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={() => handleCopy(getShareUrl(template))}
                >
                  {copied ? (
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                  ) : (
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Copy Link
                </Button>
              )}
            </>
          ) : !loading ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-gray-900 text-white hover:bg-gray-800"
                onClick={handlePublish}
                disabled={publishing}
              >
                {publishing && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Publish
              </Button>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>

    <AlertDialog open={showDiscardConfirm} onOpenChange={setShowDiscardConfirm}>
      <AlertDialogContent className="sm:max-w-[400px] p-0 gap-0 border-[#E4E7EB] rounded-2xl shadow-2xl">
        <AlertDialogHeader className="px-5 pt-5 pb-0">
          <AlertDialogTitle className="text-base font-semibold text-gray-900">Discard changes?</AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-gray-500 mt-1">
            You have unsaved changes to your sharing settings. They will be lost if you close now.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="px-5 py-4 flex items-center justify-end gap-2">
          <AlertDialogCancel className="border-0 shadow-none h-9">
            Keep editing
          </AlertDialogCancel>
          <Button
            size="sm"
            className="bg-red-600 text-white hover:bg-red-700 shadow-sm"
            onClick={() => {
              setShowDiscardConfirm(false);
              setIncludeCards(savedIncludeCards);
              setIncludeLabels(savedIncludeLabels);
              onOpenChange(false);
            }}
          >
            Discard
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
