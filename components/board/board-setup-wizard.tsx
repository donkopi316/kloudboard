"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BoardIcon } from "@/components/icons/board-icon";

interface BoardSetupWizardProps {
  projectId: string;
  onColumnsCreated: () => void;
  onCreateColumn: () => void;
}

export function BoardSetupWizard({
  onCreateColumn,
}: BoardSetupWizardProps) {
  return (
    <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
      <div className="text-center max-w-sm">
        <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
          <BoardIcon size={28} className="text-gray-400" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-2">
          Set up your board
        </h2>
        <p className="text-sm text-gray-500 mb-6">
          Create columns to organize your workflow. Common setups include Todo, In Progress, and Done.
        </p>
        <Button
          onClick={() => onCreateColumn()}
          className="bg-gray-900 text-white hover:bg-gray-800"
        >
          <Plus className="h-4 w-4 mr-2" />
          Create first column
        </Button>
      </div>
    </div>
  );
}
