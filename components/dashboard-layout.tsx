"use client";

import { ReactNode, lazy, Suspense, useEffect, useState, useRef, useCallback } from "react";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, useSidebar } from "@/contexts/sidebar-context";
import { AiPanelProvider, useAiPanel } from "@/contexts/ai-panel-context";
import { cn } from "@/lib/utils";

const GlobalAiChatPanel = lazy(() =>
  import("@/components/ai-chat-panel").then((mod) => ({ default: mod.GlobalAiChatPanel }))
);

const KLOUDIE_STORAGE_KEY = "kloudie-position";
const SNAP_DISTANCE = 60; // px — how close to a corner before snapping
const CORNER_PADDING = 16; // px — padding from edges when snapped
const BUTTON_SIZE = 52;

function snapToCorner(x: number, y: number, w: number, h: number): { x: number; y: number } {
  const corners = [
    { x: CORNER_PADDING, y: CORNER_PADDING }, // top-left
    { x: w - BUTTON_SIZE - CORNER_PADDING, y: CORNER_PADDING }, // top-right
    { x: CORNER_PADDING, y: h - BUTTON_SIZE - CORNER_PADDING }, // bottom-left
    { x: w - BUTTON_SIZE - CORNER_PADDING, y: h - BUTTON_SIZE - CORNER_PADDING }, // bottom-right
  ];

  let nearest = corners[0];
  let minDist = Infinity;
  for (const corner of corners) {
    const dist = Math.hypot(x - corner.x, y - corner.y);
    if (dist < minDist) { minDist = dist; nearest = corner; }
  }
  return nearest;
}

function DraggableKloudie({ onClick }: { onClick: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const hasDragged = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);

  // Always snap to the nearest corner based on current container size
  const snapToNearestCorner = useCallback((p: { x: number; y: number }) => {
    const main = document.querySelector("main");
    if (!main) return p;
    return snapToCorner(p.x, p.y, main.clientWidth, main.clientHeight);
  }, []);

  // Load saved position — always snap to a corner
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KLOUDIE_STORAGE_KEY);
      if (saved) {
        setPos(snapToNearestCorner(JSON.parse(saved)));
        return;
      }
    } catch {}
    // Default: bottom-left
    const main = document.querySelector("main");
    const h = main?.clientHeight ?? 600;
    setPos({ x: CORNER_PADDING, y: h - BUTTON_SIZE - CORNER_PADDING });
  }, [snapToNearestCorner]);

  // Re-snap on window resize so button always stays in a corner
  useEffect(() => {
    const handleResize = () => {
      setPos(prev => prev ? snapToNearestCorner(prev) : prev);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [snapToNearestCorner]);

  const getContainer = useCallback(() => {
    if (!mainRef.current) {
      mainRef.current = document.querySelector("main");
    }
    return mainRef.current;
  }, []);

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

    // Snap to nearest corner if close enough
    if (pos) {
      const container = getContainer();
      const w = container?.clientWidth ?? 800;
      const h = container?.clientHeight ?? 600;
      const snapped = snapToCorner(pos.x, pos.y, w, h);
      setPos(snapped);
      try { localStorage.setItem(KLOUDIE_STORAGE_KEY, JSON.stringify(snapped)); } catch {}
    }
  }, [pos, onClick, getContainer]);

  if (!pos) return null;

  return (
    <div
      className={cn(
        "absolute z-30 rounded-full shadow-lg hover:shadow-xl cursor-grab active:cursor-grabbing select-none touch-none",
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
  userAvatarUrl?: string;
  projects?: Array<{ id: string; name: string }>;
  currentProjectId?: string;
}

function DashboardLayoutInner({
  children,
  userEmail,
  userName,
  userAvatarUrl,
  projects = [],
  currentProjectId,
}: DashboardLayoutProps) {
  const { collapsed } = useSidebar();
  const { isOpen: aiOpen, toggle } = useAiPanel();

  // Cmd+J to toggle AI panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "j") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggle]);

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#131525] p-3 pl-0">
      <div className="transition-all duration-300 ease-in-out" style={{ width: collapsed ? 0 : undefined }}>
        <DashboardSidebar
          collapsed={collapsed}
          projects={projects}
          currentProjectId={currentProjectId}
          userEmail={userEmail}
          userName={userName}
          userAvatarUrl={userAvatarUrl}
        />
      </div>

      <main className="relative flex-1 flex flex-col min-w-0 h-full overflow-hidden rounded-2xl bg-white transition-[margin] duration-300">
        {children}

        {/* Floating draggable Kloudie button */}
        {!aiOpen && <DraggableKloudie onClick={toggle} />}
      </main>

      {/* AI Panel — inline flex column, pushes main content left */}
      <div
        className={cn(
          "shrink-0 transition-all duration-300 ease-in-out overflow-hidden",
          aiOpen ? "w-[340px] ml-1" : "w-0"
        )}
      >
        <div className="w-[340px] h-full overflow-hidden bg-white rounded-2xl">
          <Suspense fallback={null}>
            <GlobalAiChatPanel />
          </Suspense>
        </div>
      </div>

    </div>
  );
}

export function DashboardLayout(props: DashboardLayoutProps) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AiPanelProvider>
          <DashboardLayoutInner {...props} />
        </AiPanelProvider>
      </SidebarProvider>
    </TooltipProvider>
  );
}
