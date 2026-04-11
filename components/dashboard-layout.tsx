"use client";

import { ReactNode, lazy, Suspense, useEffect, useState, useRef, useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  RouteTransitionProvider,
  RouteTransitionMainBar,
} from "@/contexts/route-transition-context";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, useSidebar } from "@/contexts/sidebar-context";
import { AiPanelProvider, useAiPanel } from "@/contexts/ai-panel-context";
import { cn } from "@/lib/utils";
import { PanelLeftOpen } from "lucide-react";

const GlobalAiChatPanel = lazy(() =>
  import("@/components/ai-chat-panel").then((mod) => ({ default: mod.GlobalAiChatPanel }))
);

const KLOUDIE_CORNER_KEY = "kloudie-corner"; // stores corner index: 0=TL, 1=TR, 2=BL, 3=BR
const CORNER_PADDING = 16;
const BUTTON_SIZE = 52;

type CornerIndex = 0 | 1 | 2 | 3;

function getCornerPos(corner: CornerIndex, w: number, h: number): { x: number; y: number } {
  const r = w - BUTTON_SIZE - CORNER_PADDING;
  const b = h - BUTTON_SIZE - CORNER_PADDING;
  switch (corner) {
    case 0: return { x: CORNER_PADDING, y: CORNER_PADDING };
    case 1: return { x: r, y: CORNER_PADDING };
    case 2: return { x: CORNER_PADDING, y: b };
    case 3: return { x: r, y: b };
  }
}

function nearestCorner(x: number, y: number, w: number, h: number): CornerIndex {
  let best: CornerIndex = 3;
  let minDist = Infinity;
  for (const i of [0, 1, 2, 3] as CornerIndex[]) {
    const c = getCornerPos(i, w, h);
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < minDist) { minDist = d; best = i; }
  }
  return best;
}

function DraggableKloudie({ onClick }: { onClick: () => void }) {
  const [corner, setCorner] = useState<CornerIndex>(3); // default bottom-right
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const hasDragged = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);

  const getContainer = useCallback(() => {
    if (!mainRef.current) mainRef.current = document.querySelector("main");
    return mainRef.current;
  }, []);

  // Compute pixel position from corner index + current container size
  const recomputePos = useCallback((c: CornerIndex) => {
    const main = document.querySelector("main");
    if (!main) return;
    setPos(getCornerPos(c, main.clientWidth, main.clientHeight));
  }, []);

  // Load saved corner on mount
  useEffect(() => {
    let c: CornerIndex = 3; // default bottom-right
    try {
      const saved = localStorage.getItem(KLOUDIE_CORNER_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (parsed >= 0 && parsed <= 3) c = parsed as CornerIndex;
      }
      // Migrate old pixel-based storage
      const oldPos = localStorage.getItem("kloudie-position");
      if (oldPos) {
        const p = JSON.parse(oldPos);
        const main = document.querySelector("main");
        if (main) c = nearestCorner(p.x, p.y, main.clientWidth, main.clientHeight);
        localStorage.removeItem("kloudie-position");
        localStorage.setItem(KLOUDIE_CORNER_KEY, String(c));
      }
    } catch {}
    setCorner(c);
    recomputePos(c);
  }, [recomputePos]);

  // Re-compute pixel position on resize or main dimension changes
  useEffect(() => {
    const update = () => recomputePos(corner);
    window.addEventListener("resize", update);
    const main = document.querySelector("main");
    let observer: ResizeObserver | undefined;
    if (main) {
      observer = new ResizeObserver(update);
      observer.observe(main);
    }
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [corner, recomputePos]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!pos) return;
    hasDragged.current = false;
    setIsDragging(true);
    dragRef.current = { startX: e.clientX, startY: e.clientY, originX: pos.x, originY: pos.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [pos]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasDragged.current = true;

    const container = getContainer();
    if (!container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    const newX = Math.max(8, Math.min(w - BUTTON_SIZE - 8, dragRef.current.originX + dx));
    const newY = Math.max(8, Math.min(h - BUTTON_SIZE - 8, dragRef.current.originY + dy));
    setPos({ x: newX, y: newY });
  }, [getContainer]);

  const handlePointerUp = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);

    if (!hasDragged.current) {
      onClick();
      return;
    }

    // Snap to nearest corner and persist the corner index
    if (pos) {
      const container = getContainer();
      const w = container?.clientWidth ?? 800;
      const h = container?.clientHeight ?? 600;
      const c = nearestCorner(pos.x, pos.y, w, h);
      setCorner(c);
      setPos(getCornerPos(c, w, h));
      try { localStorage.setItem(KLOUDIE_CORNER_KEY, String(c)); } catch {}
    }
  }, [pos, onClick, getContainer]);

  if (!pos) return null;

  return (
    <div
      className={cn(
        "absolute z-40 rounded-full shadow-lg hover:shadow-xl cursor-grab active:cursor-grabbing select-none touch-none",
        !isDragging && "transition-[left,top] duration-200 ease-out"
      )}
      style={{ left: pos.x, top: pos.y, width: BUTTON_SIZE, height: BUTTON_SIZE }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <img
        src="/kloudie-white-hollow.png"
        alt="kloudie"
        className="rounded-full bg-[#3478f2] p-1.5 pointer-events-none"
        style={{ width: BUTTON_SIZE, height: BUTTON_SIZE }}
        draggable={false}
      />
    </div>
  );
}

interface DashboardLayoutProps {
  children: ReactNode;
  userEmail: string;
  userName?: string;
  projects?: Array<{ id: string; name: string }>;
  currentProjectId?: string;
}

function DashboardLayoutInner({
  children,
  userEmail,
  userName,
  projects = [],
  currentProjectId,
}: DashboardLayoutProps) {
  const { mode, setMode } = useSidebar();
  const { isOpen: aiOpen, toggle, close, suppressLayoutAiPanel } = useAiPanel();
  const pathname = usePathname();
  const isOnKloudie = pathname === "/kloudie";
  const showMainAiPanel = aiOpen && !isOnKloudie && !suppressLayoutAiPanel;

  // Auto-close panel when navigating to /kloudie
  useEffect(() => {
    if (isOnKloudie && aiOpen) close();
  }, [isOnKloudie, aiOpen, close]);

  // Cmd+J to toggle AI panel (disabled on /kloudie)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "j") {
        e.preventDefault();
        if (!isOnKloudie) toggle();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggle, isOnKloudie]);

  return (
    <div className={cn("h-screen w-screen flex overflow-hidden rounded-xl transition-[padding] duration-300", mode === "hidden" ? "p-1.5" : "pt-1.5 pr-1.5 pb-1.5 pl-0")} style={{ backgroundColor: "hsl(var(--sidebar))" }}>
      <div className="transition-all duration-300 ease-in-out min-w-0" style={{ width: mode === "hidden" ? 0 : undefined }}>
        <DashboardSidebar
          projects={projects}
          currentProjectId={currentProjectId}
          userEmail={userEmail}
          userName={userName}
        />
      </div>

      <main className={cn("relative flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#fafbfc] shadow-lg shadow-black/5 transition-[margin,border-radius] duration-300", mode === "hidden" ? "rounded-xl" : "rounded-r-xl")}>
        {mode === "hidden" && (
          <button
            type="button"
            aria-label="Expand sidebar"
            className="hidden lg:flex absolute left-4 top-4 z-30 h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white shadow-sm text-gray-500 hover:bg-gray-50 hover:text-gray-900"
            onClick={() => setMode("expanded")}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <RouteTransitionMainBar />
        {children}

        {/* Floating draggable Kloudie — hidden when review modal owns Kloudie (suppressLayoutAiPanel) */}
        {!aiOpen && !isOnKloudie && !suppressLayoutAiPanel && <DraggableKloudie onClick={toggle} />}
      </main>

      {/* AI Panel — hidden on /kloudie and while ReviewViewer shows Kloudie (avoids duplicate GlobalAiChatPanel) */}
      <div
        className={cn(
          "shrink-0 transition-all duration-300 ease-in-out overflow-hidden",
          showMainAiPanel ? "w-[340px] ml-1" : "w-0"
        )}
      >
        {showMainAiPanel && (
          <div className="w-[340px] h-full overflow-hidden rounded-xl bg-[#fafbfc] shadow-lg shadow-black/5">
            <Suspense fallback={null}>
              <GlobalAiChatPanel />
            </Suspense>
          </div>
        )}
      </div>

    </div>
  );
}

export function DashboardLayout(props: DashboardLayoutProps) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AiPanelProvider>
          <RouteTransitionProvider>
            <DashboardLayoutInner {...props} />
          </RouteTransitionProvider>
        </AiPanelProvider>
      </SidebarProvider>
    </TooltipProvider>
  );
}
