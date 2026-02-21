import { useState, useRef, useCallback, useMemo } from "react";

type CheckState = true | false | "indeterminate";

interface UseMultiSelectOptions {
  /** Ordered list of all visible item IDs (for shift+click range) */
  flatItemIds: string[];
}

export function useMultiSelect({ flatItemIds }: UseMultiSelectOptions) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIdRef = useRef<string | null>(null);

  const toggleItem = useCallback(
    (id: string, event?: React.MouseEvent) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);

        // Shift+click → select range from last clicked
        if (event?.shiftKey && lastClickedIdRef.current) {
          const lastIdx = flatItemIds.indexOf(lastClickedIdRef.current);
          const currIdx = flatItemIds.indexOf(id);
          if (lastIdx !== -1 && currIdx !== -1) {
            const [start, end] = lastIdx < currIdx ? [lastIdx, currIdx] : [currIdx, lastIdx];
            for (let i = start; i <= end; i++) {
              next.add(flatItemIds[i]);
            }
            return next;
          }
        }

        // Cmd/Ctrl+click or plain click → toggle
        if (next.has(id)) next.delete(id);
        else next.add(id);

        return next;
      });
      lastClickedIdRef.current = id;
    },
    [flatItemIds],
  );

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      // If all are selected, deselect all. Otherwise select all.
      if (flatItemIds.length > 0 && flatItemIds.every((id) => prev.has(id))) {
        return new Set();
      }
      return new Set(flatItemIds);
    });
  }, [flatItemIds]);

  const toggleGroup = useCallback((ids: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastClickedIdRef.current = null;
  }, []);

  const isSelected = useCallback((id: string) => selectedIds.has(id), [selectedIds]);

  const selectedCount = selectedIds.size;

  const getCheckState = useCallback(
    (ids: string[]): CheckState => {
      if (ids.length === 0) return false;
      const count = ids.filter((id) => selectedIds.has(id)).length;
      if (count === 0) return false;
      if (count === ids.length) return true;
      return "indeterminate";
    },
    [selectedIds],
  );

  const selectedIdArray = useMemo(() => Array.from(selectedIds), [selectedIds]);

  return {
    selectedIds,
    selectedIdArray,
    selectedCount,
    toggleItem,
    toggleAll,
    toggleGroup,
    clearSelection,
    isSelected,
    getCheckState,
  };
}
