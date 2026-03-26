"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ApplyTemplateModal } from "@/components/board-templates/apply-template-modal";
import {
  Columns3,
  Tag,
  LayoutGrid,
  CheckSquare,
  Users,
  ArrowRight,
  Circle,
  Plus,
  Home,
  Search,
  MessagesSquare,
  CalendarDays,
  FolderOpen,
  LineChart,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  Copy,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  BoardTemplatePublicRow,
  BoardTemplateStage,
  BoardTemplateCard,
} from "@/lib/types/board-template.types";
import { getTemplateCardStageName } from "@/lib/board-template-utils";

/* ─── Read-only kanban board preview — pixel-identical to the real board ── */

function PreviewCard({ card, labels }: { card: BoardTemplateCard; labels: { name: string; color: string }[] }) {
  const cardLabels = useMemo(
    () => (card.label_names || []).map((n) => labels.find((l) => l.name === n)).filter(Boolean),
    [card.label_names, labels]
  );
  const checklistTotal = card.checklist_items?.length || 0;

  return (
    <div className="group/card bg-white rounded-xl border border-gray-100 shadow-sm hover:shadow-md hover:border-gray-200 transition-all duration-150 cursor-default">
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Circle className="h-[14px] w-[14px] text-gray-300 shrink-0 stroke-[2]" />
          <h4 className="text-[13px] font-medium text-gray-800 leading-snug truncate min-w-0 flex-1">
            {card.title}
          </h4>
          {/* Labels inline — same as real VideoCard */}
          {cardLabels.length > 0 && (
            <div className="flex items-center gap-1 shrink-0">
              {cardLabels.slice(0, 3).map((label) => (
                <span
                  key={label!.name}
                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium leading-none"
                  style={{ backgroundColor: `${label!.color}18`, color: label!.color }}
                >
                  {label!.name}
                </span>
              ))}
            </div>
          )}
        </div>
        {/* Second row — checklist */}
        {checklistTotal > 0 && (
          <div className="flex items-center gap-2 mt-1.5 ml-[22px]">
            <span className="text-[11px] text-gray-400 flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              {checklistTotal}/{checklistTotal}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function PreviewColumn({
  stage,
  cards,
  labels,
}: {
  stage: BoardTemplateStage;
  cards: BoardTemplateCard[];
  labels: { name: string; color: string }[];
}) {
  const stageName = (stage.name ?? "").trim();
  const stageCards = useMemo(
    () =>
      cards
        .filter((c) => getTemplateCardStageName(c) === stageName)
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [cards, stageName]
  );

  return (
    <div className="px-3 flex-shrink-0 self-stretch">
      <div className="flex flex-col w-[340px] rounded-xl px-2.5 py-2.5 bg-gray-100/80">
        {/* Column header — identical to KanbanColumn */}
        <div className="flex items-center gap-1.5 mb-2.5">
          <Circle className="h-[14px] w-[14px] text-gray-400 flex-shrink-0 stroke-[2]" />
          <span className="text-[13px] font-medium text-gray-700">{stage.name}</span>
        </div>

        {/* Cards */}
        <div className="space-y-1.5 rounded-lg">
          {stageCards.map((card, i) => (
            <PreviewCard key={`${card.title}-${i}`} card={card} labels={labels} />
          ))}

          {/* Empty column — dashed placeholder */}
          {stageCards.length === 0 && (
            <div className="w-full min-h-[100px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex flex-col items-center justify-center gap-1.5 text-gray-400">
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span className="text-[12px] font-medium">Add item</span>
            </div>
          )}
        </div>

        {/* Add item button — only when column has cards */}
        {stageCards.length > 0 && (
          <button className="mt-2 w-full py-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/70 flex items-center justify-center gap-1.5 transition-colors flex-shrink-0">
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="text-[12px] font-medium">Add item</span>
          </button>
        )}
      </div>
    </div>
  );
}

function KanbanPreview({
  stages,
  cards,
  labels,
}: {
  stages: BoardTemplateStage[];
  cards: BoardTemplateCard[];
  labels: { name: string; color: string }[];
}) {
  const sortedStages = useMemo(
    () => [...stages].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [stages]
  );

  return (
    <div className="inline-flex min-h-full pb-4 pt-4 px-3">
      {sortedStages.map((stage, idx) => (
        <PreviewColumn key={stage.id || `${stage.name}-${idx}`} stage={stage} cards={cards} labels={labels} />
      ))}
    </div>
  );
}

/* ─── Main page ─────────────────────────────────────────────────────── */

interface PublicTemplatePageProps {
  template: BoardTemplatePublicRow | null;
  slug: string;
  refCode?: string;
}

export function PublicTemplatePage({
  template,
  slug,
  refCode,
}: PublicTemplatePageProps) {
  const router = useRouter();
  const [applyOpen, setApplyOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);

  // Store affiliate ref code
  useEffect(() => {
    if (refCode) {
      try {
        localStorage.setItem("kloudboard_ref", refCode);
      } catch {
        // silent
      }
    }
  }, [refCode]);

  // Check auth + fetch projects; auto-open modal if returning from login
  useEffect(() => {
    async function checkAuth() {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          setIsLoggedIn(true);
          const { apiFetch } = await import("@/lib/api-client");
          const res = await apiFetch("/api/projects");
          if (res.ok) {
            const data: unknown = await res.json();
            const rows =
              data &&
              typeof data === "object" &&
              "projects" in data &&
              Array.isArray((data as { projects: unknown }).projects)
                ? (data as { projects: Array<{ id?: unknown; name?: unknown }> })
                    .projects
                : [];
            const projectList = rows
              .map((p) => ({
                id: typeof p.id === "string" ? p.id : "",
                name: typeof p.name === "string" ? p.name : "",
              }))
              .filter((p) => p.id !== "");
            setProjects(projectList);

            if (projectList.length > 0) {
              try {
                const autoApply = sessionStorage.getItem("template_auto_apply");
                if (autoApply === slug) {
                  sessionStorage.removeItem("template_auto_apply");
                  setApplyOpen(true);
                }
              } catch {
                // ignore
              }
            }
          }
        }
      } catch {
        // not logged in
      }
    }
    checkAuth();
  }, [slug]);

  const handleUseTemplate = () => {
    if (isLoggedIn && template) {
      if (projects.length === 0) {
        try {
          sessionStorage.setItem("template_auto_apply", slug);
        } catch { /* ignore */ }
        router.push("/dashboard");
        return;
      }
      setApplyOpen(true);
    } else {
      try {
        sessionStorage.setItem("template_auto_apply", slug);
      } catch { /* ignore */ }
      const redirectUrl = `/b/${slug}${refCode ? `?ref=${refCode}` : ""}`;
      router.push(
        `/login?redirect=${encodeURIComponent(redirectUrl)}${refCode ? `&ref=${refCode}` : ""}`
      );
    }
  };

  if (!template) {
    return (
      <div className="min-h-screen bg-[#F0F2F8] flex items-center justify-center">
        <div className="text-center max-w-sm px-6">
          <div className="h-14 w-14 bg-white rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm border border-gray-200">
            <LayoutGrid className="h-7 w-7 text-gray-400" />
          </div>
          <h1 className="text-lg font-semibold text-gray-900 mb-2">
            Template not found
          </h1>
          <p className="text-sm text-gray-500 mb-6">
            This template may have been removed or made private.
          </p>
          <Button
            onClick={() => router.push("/")}
            className="bg-gray-900 text-white hover:bg-gray-800 rounded-full"
          >
            Go to kloudboard
          </Button>
        </div>
      </div>
    );
  }

  const row = template;
  const snapshot = row.snapshot ?? {};
  const includeLabels = row.include_labels !== false;
  const includeCards = row.include_cards !== false;
  const stages =
    row.stages ??
    snapshot.stages ??
    snapshot.columns ??
    [];
  const labels = includeLabels
    ? row.labels ?? snapshot.labels ?? []
    : [];
  const cards: BoardTemplateCard[] = includeCards
    ? row.cards ?? snapshot.cards ?? []
    : [];

  const checklistItemCount = cards.reduce(
    (sum, card) => sum + (card.checklist_items?.length ?? 0),
    0
  );

  const statItems = [
    { icon: Columns3, label: "Stages", count: stages.length },
    { icon: Tag, label: "Labels", count: labels.length },
    { icon: LayoutGrid, label: "Cards", count: cards.length },
    { icon: CheckSquare, label: "Checklist items", count: checklistItemCount },
  ];

  return (
    <div className="h-screen flex flex-col bg-[#F0F2F8] overflow-hidden">
      {/* Nav */}
      <nav className="shrink-0 w-full px-6 md:px-12 lg:px-16 py-5 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold text-gray-900 tracking-tight">
          kloudboard
        </Link>
        <div className="flex items-center gap-4">
          {!isLoggedIn ? (
            <>
              <Link
                href="/login"
                className="text-sm text-gray-500 hover:text-gray-900 transition-colors hidden sm:block"
              >
                Sign in
              </Link>
              <Link
                href="/login?mode=signup"
                className="text-sm font-medium bg-gray-900 text-white hover:bg-gray-800 px-4 py-2 rounded-full transition-colors"
              >
                Get started
              </Link>
            </>
          ) : (
            <Link
              href="/dashboard"
              className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
            >
              Dashboard
            </Link>
          )}
        </div>
      </nav>

      {/* Top hero */}
      <div className="shrink-0 flex flex-col items-center text-center px-6 pt-4 md:pt-6 pb-4">
        <p className="text-xs font-medium text-gray-400 mb-2">
          {template.creator_name
            ? <>{template.creator_name} shared a board template</>
            : <>Board template</>}
          {template.use_count > 0 && (
            <span className="text-gray-300"> · Used by {template.use_count} {template.use_count === 1 ? "person" : "people"}</span>
          )}
        </p>

        <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight mb-1 max-w-2xl">
          {template.name}
        </h1>
        {template.description && (
          <p className="text-sm text-gray-500 mb-3 max-w-md leading-relaxed">
            {template.description}
          </p>
        )}

        {/* Stats */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mb-4 text-xs text-gray-400">
          {statItems.filter((s) => s.count > 0).map(({ icon: Icon, label, count }) => (
            <span key={label} className="flex items-center gap-1">
              <Icon className="h-3 w-3" />
              {count} {label}
            </span>
          ))}
        </div>

        {/* CTA */}
        <Button
          size="lg"
          className="bg-gray-900 text-white hover:bg-gray-800 rounded-full gap-2 px-7 h-11 text-sm font-medium shadow-sm"
          onClick={handleUseTemplate}
        >
          <Copy className="h-3.5 w-3.5" />
          Duplicate to my workspace
        </Button>
      </div>

      {/* Bottom half — dashboard-like frame with sidebar + board */}
      <div className="flex-1 min-h-0 flex overflow-hidden p-2 gap-0 relative">
        {/* Decorative sidebar */}
        <aside className="hidden md:flex w-[200px] shrink-0 bg-[#131525] rounded-l-2xl flex-col text-white overflow-hidden">
          {/* Project name */}
          <div className="px-4 pt-5 pb-3">
            <button className="flex items-center gap-2 w-full text-left">
              <div className="h-7 w-7 rounded-lg bg-white/10 flex items-center justify-center text-[11px] font-bold">
                {template.name.charAt(0).toUpperCase()}
              </div>
              <span className="text-[13px] font-semibold truncate flex-1">{template.name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-white/40 shrink-0" />
            </button>
          </div>

          {/* Nav items */}
          <nav className="flex-1 px-2 space-y-0.5 overflow-hidden">
            {([
              { icon: Home, label: "Dashboard" },
              { icon: Search, label: "Search", shortcut: "⌘K" },
              { divider: true },
              { icon: MessagesSquare, label: "Chat" },
              { icon: LayoutGrid, label: "Board", active: true },
              { icon: CalendarDays, label: "Calendar" },
              { icon: FolderOpen, label: "Drive" },
              { icon: LineChart, label: "Economy" },
              { icon: SlidersHorizontal, label: "Settings" },
              { section: "Agent" },
              { icon: Sparkles, label: "Kloudie", badge: "Soon" },
            ] as const).map((item, i) => {
              if ("divider" in item) {
                return <div key={i} className="h-px bg-white/10 my-2 mx-1" />;
              }
              if ("section" in item) {
                return (
                  <div key={i} className="px-3 pt-4 pb-1">
                    <span className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">{item.section}</span>
                  </div>
                );
              }
              const Icon = item.icon;
              const isActive = "active" in item && item.active;
              return (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-2 h-9 px-3 rounded-lg text-[13px] cursor-default",
                    isActive
                      ? "bg-white/10 text-white font-medium"
                      : "text-white/50"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate flex-1">{item.label}</span>
                  {"shortcut" in item && (
                    <span className="text-[10px] text-white/25 font-mono">{item.shortcut}</span>
                  )}
                  {"badge" in item && (
                    <span className="text-[9px] font-medium bg-white/10 text-white/40 px-1.5 py-0.5 rounded">{item.badge}</span>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Bottom */}
          <div className="px-3 pb-4 mt-auto space-y-1">
            <div className="h-px bg-white/10 mb-2" />
            <div className="flex items-center gap-2 h-9 px-2 rounded-lg text-[12px] text-white/40">
              <div className="h-6 w-6 rounded-full bg-white/10" />
              <span className="truncate">Guest User</span>
            </div>
          </div>
        </aside>

        {/* Main board area */}
        <div className="flex-1 min-w-0 bg-white rounded-r-2xl flex flex-col relative overflow-hidden">
          {/* Board header bar */}
          <div className="shrink-0 h-12 px-5 flex items-center justify-between border-b border-gray-100">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-400">Board</span>
              <span className="text-gray-300">/</span>
              <span className="font-semibold text-gray-900">{template.name}</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-gray-100 rounded-full text-[11px] font-medium text-gray-500">
              <Eye className="h-3 w-3" />
              Preview
            </div>
          </div>

          {/* Kanban content */}
          <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
            <KanbanPreview stages={stages} cards={cards} labels={labels} />
          </div>

          {/* Kloudie bubble */}
          <div className="absolute bottom-4 right-4 z-10">
            <div className="h-12 w-12 rounded-full bg-[#3478f2] shadow-lg flex items-center justify-center cursor-default hover:shadow-xl transition-shadow">
              <img
                src="/kloudie-white-hollow.png"
                alt="Kloudie"
                className="h-full w-full rounded-full p-2 pointer-events-none"
                draggable={false}
              />
            </div>
          </div>
        </div>

        {/* Preview overlay — covers entire dashboard frame (sidebar + header + board) */}
        <div className="absolute inset-0 pointer-events-none z-20 rounded-2xl overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-blue-500/[0.06] via-blue-400/[0.10] to-blue-600/[0.20]" />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[56px] md:text-[72px] font-black text-blue-500/[0.08] uppercase tracking-widest select-none">
              Preview
            </span>
          </div>
          <div className="absolute inset-0 border-2 border-dashed border-blue-300/40 rounded-2xl" />
        </div>
      </div>

      {/* Apply modal */}
      {template && isLoggedIn && (
        <ApplyTemplateModal
          open={applyOpen}
          onOpenChange={setApplyOpen}
          template={template}
          projects={projects}
          onSuccess={(boardId, projectId) => {
            try {
              localStorage.setItem(`selectedBoardId_${projectId}`, boardId);
            } catch { /* ignore */ }
            router.push(`/board?board=${boardId}`);
          }}
        />
      )}
    </div>
  );
}
