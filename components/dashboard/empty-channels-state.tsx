"use client";

import { Button } from "@/components/ui/button";
import { Youtube, Plus } from "lucide-react";

interface EmptyChannelsStateProps {
  onConnect: () => void;
}

export function EmptyChannelsState({ onConnect }: EmptyChannelsStateProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] px-4">
      <div className="max-w-sm text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <Youtube className="h-6 w-6 text-muted-foreground" />
        </div>

        <h2 className="text-lg font-medium text-foreground mb-2">
          No channels connected
        </h2>
        <p className="text-sm text-muted-foreground mb-6">
          Connect your YouTube channel to start tracking analytics and revenue.
        </p>

        <Button onClick={onConnect} size="sm">
          <Plus className="h-4 w-4 mr-1.5" />
          Connect Channel
        </Button>
      </div>
    </div>
  );
}
