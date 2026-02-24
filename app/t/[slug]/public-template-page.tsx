"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TemplatePreview } from "@/components/board-templates/template-preview";
import { ApplyTemplateModal } from "@/components/board-templates/apply-template-modal";
import { Columns3, Tag, LayoutGrid, CheckSquare, Users, ArrowRight } from "lucide-react";
import type { BoardTemplate } from "@/lib/types/board-template.types";

interface PublicTemplatePageProps {
  template: BoardTemplate | null;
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

  useEffect(() => {
    if (refCode) {
      try {
        localStorage.setItem("kloudboard_ref", refCode);
      } catch {
        // silent
      }
    }
  }, [refCode]);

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
          // Fetch projects for the apply modal
          const { apiFetch } = await import("@/lib/api-client");
          const res = await apiFetch("/api/projects");
          if (res.ok) {
            const data = await res.json();
            setProjects(
              (data.projects || []).map((p: any) => ({
                id: p.id,
                name: p.name,
              }))
            );
          }
        }
      } catch {
        // not logged in
      }
    }
    checkAuth();
  }, []);

  const handleUseTemplate = () => {
    if (isLoggedIn && template) {
      setApplyOpen(true);
    } else {
      const redirectUrl = `/t/${slug}${refCode ? `?ref=${refCode}` : ""}`;
      router.push(
        `/login?redirect=${encodeURIComponent(redirectUrl)}${refCode ? `&ref=${refCode}` : ""}`
      );
    }
  };

  if (!template) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center max-w-sm px-6">
          <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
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
            className="bg-gray-900 text-white hover:bg-gray-800"
          >
            Go to Kloudboard
          </Button>
        </div>
      </div>
    );
  }

  const creatorInitials = template.creator_name
    ? template.creator_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  const checklistItemCount = template.cards.reduce(
    (sum, card) => sum + (card.checklist_items?.length || 0),
    0
  );

  const statItems = [
    { icon: Columns3, label: "Stages", count: template.stages.length },
    { icon: Tag, label: "Labels", count: template.labels.length },
    { icon: LayoutGrid, label: "Cards", count: template.cards.length },
    { icon: CheckSquare, label: "Checklist items", count: checklistItemCount },
  ];

  return (
    <div className="min-h-screen bg-[#fbfbfb]">
      {/* Minimal header */}
      <header className="bg-white border-b border-[#E4E7EB]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            onClick={() => router.push("/")}
            className="text-base font-bold text-gray-900 hover:opacity-80 transition-opacity"
          >
            Kloudboard
          </button>
          {!isLoggedIn && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/login")}
              className="text-xs"
            >
              Sign in
            </Button>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        {/* Template info */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {template.name}
          </h1>
          {template.description && (
            <p className="text-base text-gray-500 mb-6 max-w-2xl">
              {template.description}
            </p>
          )}

          {/* Creator */}
          {template.creator_name && (
            <div className="flex items-center gap-2.5 mb-6">
              <Avatar className="h-8 w-8">
                {template.creator_avatar_url && (
                  <AvatarImage src={template.creator_avatar_url} />
                )}
                <AvatarFallback className="text-xs font-medium bg-gray-100 text-gray-500">
                  {creatorInitials}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm font-medium text-gray-700">
                  {template.creator_name}
                </p>
              </div>
            </div>
          )}

          {/* Stats */}
          <div className="flex flex-wrap gap-4 mb-6">
            {statItems.map(({ icon: Icon, label, count }) => (
              <div
                key={label}
                className="flex items-center gap-1.5 text-sm text-gray-500"
              >
                <Icon className="h-4 w-4 text-gray-400" />
                <span className="font-medium tabular-nums">{count}</span>
                <span>{label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5 text-sm text-gray-500">
              <Users className="h-4 w-4 text-gray-400" />
              <span>
                Used by{" "}
                <span className="font-medium tabular-nums">
                  {template.use_count}
                </span>{" "}
                people
              </span>
            </div>
          </div>

          <Button
            size="lg"
            className="bg-gray-900 text-white hover:bg-gray-800 gap-2"
            onClick={handleUseTemplate}
          >
            Use this template
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Full preview */}
        <div className="bg-white rounded-xl border border-[#E4E7EB] p-6">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">
            Template preview
          </h2>
          <TemplatePreview stages={template.stages} cards={template.cards} />
        </div>
      </main>

      {template && isLoggedIn && (
        <ApplyTemplateModal
          open={applyOpen}
          onOpenChange={setApplyOpen}
          template={template}
          projects={projects}
          onSuccess={(boardId) => {
            router.push("/dashboard/board");
          }}
        />
      )}
    </div>
  );
}
