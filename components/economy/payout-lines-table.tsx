"use client";

import { useState, useEffect } from "react";
import { PayoutLineWithDetails, PayoutLineStatus } from "@/lib/types/economy.types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Check, X, DollarSign, MoreHorizontal, ExternalLink, AlertCircle, Edit, Eye, Undo2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";

interface PayoutLinesTableProps {
  payoutLines: PayoutLineWithDetails[];
  selectedIds: string[];
  onSelectChange: (ids: string[]) => void;
  onApprove: (ids: string[]) => void;
  onDeny: (ids: string[], reason?: string) => void;
  onPayout: (ids: string[]) => void;
  onViewVideo: (videoId: string) => void;
  onEditAmount?: (id: string, amount: number, notes?: string) => void;
  onReopen?: (id: string) => void;
  showActions: boolean;
  loading?: boolean;
  viewType: "approvals" | "payout_queue" | "history";
  canApprove?: boolean;
  canPayout?: boolean;
  /** When true, hides the freelancer column (used for My Earnings / wallet view). */
  hideFreelancerColumn?: boolean;
  /** When true, do not render an outer border around the table (used inside already-bordered cards). */
  borderless?: boolean;
  /** Scroll to and emphasize this row (e.g. from /economy?payoutLineId=). */
  highlightPayoutLineId?: string;
  /** Required when `freelancerClaimEnabled` — used for GET .../claim-url */
  projectId?: string;
  /** Freelancer My Earnings: show "Open claim link" for `link_sent` rows */
  freelancerClaimEnabled?: boolean;
}

const statusConfig: Record<
  PayoutLineStatus,
  { label: string; color: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending_approval: {
    label: "Pending",
    color: "bg-gray-100 text-gray-700 hover:!bg-gray-100 cursor-default",
    variant: "secondary",
  },
  approved_unpaid: {
    label: "Approved",
    color: "bg-blue-50 text-blue-700 hover:!bg-blue-50 cursor-default",
    variant: "default",
  },
  pending_payout: {
    label: "Pending",
    color: "bg-amber-50 text-amber-800 hover:!bg-amber-50 cursor-default",
    variant: "default",
  },
  link_sent: {
    label: "Link sent",
    color: "bg-blue-50 text-blue-700 hover:!bg-blue-50 cursor-default",
    variant: "default",
  },
  denied: {
    label: "Denied",
    color: "bg-gray-100 text-gray-500 hover:!bg-gray-100 cursor-default",
    variant: "secondary",
  },
  paid: {
    label: "Paid",
    color: "bg-gray-900 text-white hover:!bg-gray-900 cursor-default",
    variant: "default",
  },
};

export function PayoutLinesTable({
  payoutLines,
  selectedIds,
  onSelectChange,
  onApprove,
  onDeny,
  onPayout,
  onViewVideo,
  onEditAmount,
  onReopen,
  showActions,
  loading,
  viewType,
  canApprove = true,
  canPayout = true,
  hideFreelancerColumn = false,
  borderless = false,
  highlightPayoutLineId,
  projectId,
  freelancerClaimEnabled = false,
}: PayoutLinesTableProps) {
  const { toast } = useToast();
  const [claimingLineId, setClaimingLineId] = useState<string | null>(null);
  const [editingLine, setEditingLine] = useState<PayoutLineWithDetails | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [denyingLine, setDenyingLine] = useState<PayoutLineWithDetails | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [viewingLine, setViewingLine] = useState<PayoutLineWithDetails | null>(null);

  const formatCurrency = (amount: number, currency = "USD") => {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  };

  const getInitials = (name: string | null, email: string) => {
    if (name) return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
    return email[0].toUpperCase();
  };

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectChange(selectedIds.filter(i => i !== id));
    } else {
      onSelectChange([...selectedIds, id]);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === payoutLines.length) {
      onSelectChange([]);
    } else {
      onSelectChange(payoutLines.map(p => p.id));
    }
  };

  const handleEditOpen = (line: PayoutLineWithDetails) => {
    setEditingLine(line);
    setEditAmount(String(line.amount));
    setEditNotes(line.notes || "");
  };

  const handleEditSave = () => {
    if (editingLine && onEditAmount) {
      const amount = parseFloat(editAmount);
      if (!isNaN(amount) && amount >= 0) {
        onEditAmount(editingLine.id, amount, editNotes || undefined);
        setEditingLine(null);
      }
    }
  };

  const handleDenyOpen = (line: PayoutLineWithDetails) => {
    setDenyingLine(line);
    setDenyReason("");
  };

  const handleDenyConfirm = () => {
    if (denyingLine) {
      onDeny([denyingLine.id], denyReason || undefined);
      setDenyingLine(null);
    }
  };

  const openClaimUrl = async (line: PayoutLineWithDetails) => {
    if (!projectId?.trim() || line.status !== "link_sent") return;
    setClaimingLineId(line.id);
    try {
      const res = await apiFetch(
        `/api/projects/${encodeURIComponent(projectId)}/economy/payout-lines/${encodeURIComponent(line.id)}/claim-url`,
        { cache: "no-store" },
      );
      const data = (await res.json().catch(() => ({}))) as { url?: string | null };
      if (!res.ok) {
        toast({
          title: "Could not open claim link",
          description: typeof (data as { message?: string }).message === "string"
            ? (data as { message: string }).message
            : "Try again or use the link from your email.",
          variant: "destructive",
        });
        return;
      }
      if (data.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
      } else {
        toast({
          title: "Link not ready",
          description: "Check your email for the payment link or try again later.",
        });
      }
    } catch {
      toast({
        title: "Could not open claim link",
        description: "Check your connection and try again.",
        variant: "destructive",
      });
    } finally {
      setClaimingLineId(null);
    }
  };

  useEffect(() => {
    const id = highlightPayoutLineId?.trim();
    if (!id || payoutLines.length === 0) return;
    if (!payoutLines.some((l) => l.id === id)) return;
    const t = window.setTimeout(() => {
      const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"');
      document.querySelector(`[data-payout-line-id="${escaped}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 120);
    return () => window.clearTimeout(t);
  }, [highlightPayoutLineId, payoutLines]);

  if (payoutLines.length === 0) {
    return (
      <div className="text-center py-16 bg-gray-50 rounded-xl">
        <p className="text-gray-500">No payout lines found</p>
      </div>
    );
  }

  return (
    <div className={borderless ? "rounded-lg overflow-hidden" : "border rounded-lg overflow-hidden"}>
      <Table>
        <TableHeader className={borderless ? "[&_tr]:border-b-0" : undefined}>
          <TableRow className="bg-muted/50">
            {showActions && (
              <TableHead className="w-12">
                <Checkbox
                  checked={selectedIds.length === payoutLines.length}
                  onCheckedChange={toggleSelectAll}
                />
              </TableHead>
            )}
            {!hideFreelancerColumn && <TableHead>Freelancer</TableHead>}
            <TableHead>Project</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Date</TableHead>
            {showActions && <TableHead className="w-12"></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody className={borderless ? "[&_tr]:border-0" : undefined}>
          {payoutLines.map((line) => {
            const status = statusConfig[line.status];
            const isHighlighted =
              !!highlightPayoutLineId?.trim() && line.id === highlightPayoutLineId.trim();
            return (
              <TableRow
                key={line.id}
                data-payout-line-id={line.id}
                data-no-hover={borderless ? "true" : undefined}
                className={`group ${isHighlighted ? "bg-blue-50/90 ring-2 ring-inset ring-blue-400/70" : ""}`}
              >
                {showActions && (
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.includes(line.id)}
                      onCheckedChange={() => toggleSelect(line.id)}
                    />
                  </TableCell>
                )}
                {!hideFreelancerColumn && (
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        {line.freelancer?.avatar_url && (
                          <AvatarImage src={line.freelancer.avatar_url} />
                        )}
                        <AvatarFallback className="text-xs">
                          {getInitials(line.freelancer_name, line.freelancer_email)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-sm">
                          {line.freelancer_name || line.freelancer_email}
                        </p>
                        {line.freelancer_name && (
                          <p className="text-xs text-muted-foreground">
                            {line.freelancer_email}
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                )}
                <TableCell>
                  <button
                    onClick={() => line.video_id && onViewVideo(line.video_id)}
                    className="text-sm hover:underline text-left truncate max-w-[200px] block"
                    disabled={!line.video_id}
                  >
                    {line.video_title || "Unknown project"}
                  </button>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {line.needs_rate && (
                      <span title="No rate set">
                        <AlertCircle className="h-4 w-4 text-blue-500" />
                      </span>
                    )}
                    <span className={`font-medium ${line.needs_rate ? "text-blue-600" : ""}`}>
                      {formatCurrency(line.amount, line.currency)}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={status.variant} className={status.color}>
                      {status.label}
                    </Badge>
                    {freelancerClaimEnabled &&
                      line.status === "link_sent" &&
                      projectId?.trim() && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={claimingLineId === line.id}
                          onClick={() => openClaimUrl(line)}
                        >
                          {claimingLineId === line.id ? "Opening…" : "Open claim link"}
                        </Button>
                      )}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {format(new Date(line.created_at), "MMM d, yyyy")}
                </TableCell>
                {showActions && (
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        { }
                        <DropdownMenuItem onClick={() => setViewingLine(line)}>
                          <Eye className="h-4 w-4 mr-2" />
                          View Details
                        </DropdownMenuItem>

                        { }
                        {(line.status === "pending_approval" || line.status === "approved_unpaid") && onEditAmount && (
                          <DropdownMenuItem onClick={() => handleEditOpen(line)}>
                            <Edit className="h-4 w-4 mr-2" />
                            Edit Amount
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuSeparator />

                        { }
                        {viewType === "approvals" && canApprove && (
                          <>
                            <DropdownMenuItem onClick={() => onApprove([line.id])}>
                              <Check className="h-4 w-4 mr-2" />
                              Approve
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDenyOpen(line)} className="text-gray-500">
                              <X className="h-4 w-4 mr-2" />
                              Decline
                            </DropdownMenuItem>
                          </>
                        )}

                        { }
                        {viewType === "payout_queue" && canPayout && (
                          <>
                            <DropdownMenuItem onClick={() => onPayout([line.id])}>
                              <DollarSign className="h-4 w-4 mr-2" />
                              Pay
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDenyOpen(line)} className="text-gray-500">
                              <X className="h-4 w-4 mr-2" />
                              Decline
                            </DropdownMenuItem>
                          </>
                        )}

                        { }
                        {line.status === "denied" && onReopen && (
                          <DropdownMenuItem onClick={() => onReopen(line.id)}>
                            <Undo2 className="h-4 w-4 mr-2" />
                            Reopen
                          </DropdownMenuItem>
                        )}

                        { }
                        {line.video_id && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onViewVideo(line.video_id!)}>
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Go to Video
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {loading && (
        <div className="absolute inset-0 bg-background/50 flex items-center justify-center">
          <div className="space-y-2 w-3/4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        </div>
      )}

      { }
      <Dialog open={!!editingLine} onOpenChange={(open) => !open && setEditingLine(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Payout Amount</DialogTitle>
            <DialogDescription>
              Adjust the payout amount for {editingLine?.freelancer_name || editingLine?.freelancer_email}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                <Input
                  id="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="pl-7"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea
                id="notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Add a note about this adjustment..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingLine(null)}>Cancel</Button>
            <Button onClick={handleEditSave}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      { }
      <Dialog open={!!denyingLine} onOpenChange={(open) => !open && setDenyingLine(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline Payout</DialogTitle>
            <DialogDescription>
              Decline the payout of {denyingLine && formatCurrency(denyingLine.amount)} for {denyingLine?.freelancer_name || denyingLine?.freelancer_email}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="reason">Reason (optional)</Label>
              <Textarea
                id="reason"
                value={denyReason}
                onChange={(e) => setDenyReason(e.target.value)}
                placeholder="Explain why this payout is being declined..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDenyingLine(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDenyConfirm}>Decline Payout</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      { }
      <Dialog open={!!viewingLine} onOpenChange={(open) => !open && setViewingLine(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Payout Details</DialogTitle>
          </DialogHeader>
          {viewingLine && (
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12">
                  {viewingLine.freelancer?.avatar_url && (
                    <AvatarImage src={viewingLine.freelancer.avatar_url} />
                  )}
                  <AvatarFallback>
                    {getInitials(viewingLine.freelancer_name, viewingLine.freelancer_email)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{viewingLine.freelancer_name || viewingLine.freelancer_email}</p>
                  {viewingLine.freelancer_name && (
                    <p className="text-sm text-muted-foreground">{viewingLine.freelancer_email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <p className="text-sm text-muted-foreground">Amount</p>
                  <p className="text-lg font-semibold">{formatCurrency(viewingLine.amount, viewingLine.currency)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <Badge variant={statusConfig[viewingLine.status].variant} className={statusConfig[viewingLine.status].color}>
                    {statusConfig[viewingLine.status].label}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="text-sm">{format(new Date(viewingLine.created_at), "MMM d, yyyy 'at' h:mm a")}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Project</p>
                  <p className="text-sm">{viewingLine.video_title || "Unknown"}</p>
                </div>
              </div>

              {viewingLine.notes && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground">Notes</p>
                  <p className="text-sm mt-1">{viewingLine.notes}</p>
                </div>
              )}

              {viewingLine.denial_reason && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground">Decline Reason</p>
                  <p className="text-sm mt-1 text-gray-600">{viewingLine.denial_reason}</p>
                </div>
              )}

              {viewingLine.paid_at && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground">Paid</p>
                  <p className="text-sm">{format(new Date(viewingLine.paid_at), "MMM d, yyyy 'at' h:mm a")}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingLine(null)}>Close</Button>
            {viewingLine?.video_id && (
              <Button onClick={() => { onViewVideo(viewingLine.video_id!); setViewingLine(null); }}>
                <ExternalLink className="h-4 w-4 mr-2" />
                Go to Video
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
