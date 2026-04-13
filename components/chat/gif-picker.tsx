'use client';

import React, { useEffect, useState, useCallback, useRef } from "react";
import { apiFetch } from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Search, Loader2 } from "lucide-react";

export interface GifResult {
  id: string;
  url: string;
  width?: number;
  height?: number;
  previewUrl?: string;
  provider?: "giphy" | string;
  title?: string | null;
}

interface GifPickerProps {
  projectId: string;
  onSelect: (gif: GifResult) => void;
}

export function GifPicker({ projectId, onSelect }: GifPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GifResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gifCache = useRef(new Map<string, GifResult[]>());

  const fetchGifs = useCallback(
    async (search: string) => {
      const cacheKey = search.trim();
      const cached = gifCache.current.get(cacheKey);
      if (cached) {
        setResults(cached);
        setLoading(false);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("q", search.trim());
        params.set("limit", "24");
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/gifs/search?${params.toString()}`
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Failed to load GIFs");
        }
        const body = await res.json();
        const gifs = Array.isArray(body.gifs) ? body.gifs : [];
        gifCache.current.set(cacheKey, gifs);
        setResults(gifs);
      } catch (e) {
        const message =
          e instanceof Error ? e.message : "Failed to load GIFs";
        setError(message);
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    // Initial trending GIFs (empty query).
    fetchGifs("");
  }, [fetchGifs]);

  useEffect(() => {
    const handle = setTimeout(() => {
      fetchGifs(query);
    }, 400);
    return () => clearTimeout(handle);
  }, [query, fetchGifs]);

  return (
    <div className="w-[360px] h-[320px] flex flex-col bg-white border border-[#E4E7EB] rounded-xl shadow-lg overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#E4E7EB] bg-gray-50">
        <div className="flex items-center gap-2 flex-1">
          <Search className="h-4 w-4 text-gray-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search GIFs"
            className="h-8 border-0 bg-transparent px-0 text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>
        {loading && (
          <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
        )}
      </div>

      {error && (
        <div className="px-3 py-2 text-xs text-red-600 bg-red-50 border-b border-red-100">
          {error}
        </div>
      )}

      <ScrollArea className="flex-1">
        {results.length === 0 && !loading ? (
          <div className="h-full flex items-center justify-center text-xs text-gray-400 px-4 text-center">
            No GIFs found. Try another search term.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 p-3">
            {results.map((gif) => (
              <button
                key={gif.id}
                type="button"
                onClick={() => onSelect(gif)}
                className="relative group rounded-lg overflow-hidden border border-transparent hover:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <div className="aspect-4/3 bg-gray-100">
                  <img
                    src={gif.previewUrl || gif.url}
                    alt={gif.title || "GIF"}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </ScrollArea>

      <div className="px-3 py-1.5 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
        <span className="text-[10px] text-gray-400">
          Powered by GIF search
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px] text-gray-500"
          onClick={() => fetchGifs("")}
        >
          Clear search
        </Button>
      </div>
    </div>
  );
}

