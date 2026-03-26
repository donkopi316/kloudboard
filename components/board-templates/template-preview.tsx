"use client";

import type { BoardTemplateStage, BoardTemplateCard } from "@/lib/types/board-template.types";
import { getTemplateCardStageName } from "@/lib/board-template-utils";

interface TemplatePreviewProps {
  stages: BoardTemplateStage[];
  cards: BoardTemplateCard[];
  compact?: boolean;
}

export function TemplatePreview({
  stages,
  cards,
  compact = false,
}: TemplatePreviewProps) {
  const stagesList = Array.isArray(stages) ? stages : [];
  const cardsList = Array.isArray(cards) ? cards : [];

  const sortedStages = [...stagesList].sort(
    (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)
  );

  const cardsByStage = cardsList.reduce<Record<string, number>>((acc, card) => {
    const key = getTemplateCardStageName(card);
    if (key) acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {sortedStages.map((stage) => (
          <div
            key={stage.name}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium"
            style={{
              backgroundColor: `${stage.color}18`,
              color: stage.color,
            }}
          >
            <span>{stage.name}</span>
            {cardsByStage[stage.name] && (
              <span className="opacity-60">
                {cardsByStage[stage.name]}
              </span>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {sortedStages.map((stage) => {
        const sn = (stage.name ?? "").trim();
        const stageCards = cards
          .filter((c) => getTemplateCardStageName(c) === sn)
          .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));

        return (
          <div
            key={stage.name}
            className="flex-shrink-0 w-36 rounded-lg bg-gray-50 border border-gray-100"
          >
            <div className="px-2.5 py-1.5 border-b border-gray-100">
              <div className="flex items-center gap-1.5">
                <div
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: stage.color }}
                />
                <span className="text-[11px] font-medium text-gray-700 truncate">
                  {stage.name}
                </span>
                <span className="text-[10px] text-gray-400 ml-auto tabular-nums">
                  {stageCards.length}
                </span>
              </div>
            </div>
            <div className="p-1.5 space-y-1 max-h-32 overflow-y-auto">
              {stageCards.length === 0 ? (
                <div className="h-6 rounded bg-gray-100/50 border border-dashed border-gray-200" />
              ) : (
                stageCards.slice(0, 4).map((card, i) => (
                  <div
                    key={i}
                    className="px-2 py-1 rounded bg-white border border-gray-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                  >
                    <p className="text-[10px] text-gray-600 truncate">
                      {card.title}
                    </p>
                  </div>
                ))
              )}
              {stageCards.length > 4 && (
                <p className="text-[10px] text-gray-400 text-center py-0.5">
                  +{stageCards.length - 4} more
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
