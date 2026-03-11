"use client";

import { useState, useCallback } from "react";
import { apiFetch } from "@/lib/api-client";
import type {
  BoardTemplateListItem,
  BoardTemplatePreview,
  MarketplaceTemplateItem,
} from "@/lib/types/board-template.types";
import type { BoardVisibility } from "@/lib/types/video.types";

export function useBoardTemplates() {
  const [templates, setTemplates] = useState<BoardTemplateListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [marketplaceTemplates, setMarketplaceTemplates] = useState<MarketplaceTemplateItem[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Hit the Next.js API route that reads templates from Supabase
      // and returns them in BoardTemplateListItem shape.
      const res = await apiFetch("/api/boards/templates");
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      } else {
        setError("Failed to fetch templates");
      }
    } catch {
      setError("Failed to fetch templates");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMarketplaceTemplates = useCallback(async () => {
    setMarketplaceLoading(true);
    try {
      const res = await apiFetch("/api/boards/templates/marketplace");
      if (res.ok) {
        const data = await res.json();
        setMarketplaceTemplates(data.templates || []);
      }
    } catch {
      // silent
    } finally {
      setMarketplaceLoading(false);
    }
  }, []);

  const fetchTemplatePreview = useCallback(
    async (boardId: string): Promise<BoardTemplatePreview | null> => {
      try {
        const res = await apiFetch(`/api/boards/templates/${boardId}/preview`);
        if (res.ok) {
          const data = await res.json();
          return data.template || data;
        }
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  const useTemplate = useCallback(
    async (
      boardId: string,
      projectId: string,
      name: string
    ): Promise<{ id: string; name: string } | null> => {
      try {
        const res = await apiFetch(`/api/boards/templates/${boardId}/use`, {
          method: "POST",
          body: JSON.stringify({ project_id: projectId, name }),
        });
        if (res.ok) {
          const data = await res.json();
          return data.board || null;
        }
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  const deleteTemplate = useCallback(
    async (templateId: string): Promise<boolean> => {
      try {
        const res = await apiFetch(`/api/boards/templates/${templateId}`, {
          method: "DELETE",
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    []
  );

  const updateTemplateVisibility = useCallback(
    async (templateId: string, visibility: BoardVisibility): Promise<boolean> => {
      try {
        const res = await apiFetch(`/api/boards/templates/${templateId}`, {
          method: "PATCH",
          body: JSON.stringify({ visibility }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    []
  );

  return {
    templates,
    loading,
    error,
    fetchTemplates,
    marketplaceTemplates,
    marketplaceLoading,
    fetchMarketplaceTemplates,
    fetchTemplatePreview,
    useTemplate,
    deleteTemplate,
    updateTemplateVisibility,
  };
}
