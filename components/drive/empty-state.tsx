"use client";

import { HardDrive, Upload, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  onUpload: () => void;
  onCreateFolder: () => void;
}

export function EmptyState({ onUpload, onCreateFolder }: EmptyStateProps) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex flex-col items-center text-center max-w-md">
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-slate-100">
          <HardDrive className="h-12 w-12 text-slate-500" />
        </div>
        <h3 className="mb-3 text-2xl font-bold text-gray-900">
          No files yet
        </h3>
        <p className="mb-8 text-base text-gray-600 leading-relaxed">
          Upload files or create folders to get started
        </p>
        <div className="flex items-center justify-center gap-3">
          <Button 
            onClick={onCreateFolder} 
            variant="outline" 
            className="gap-2 h-[36px] px-5 font-medium !rounded-[5px] !border-[#E0E7ED] !bg-white !text-gray-900 hover:!bg-gray-50 hover:!border-gray-300 active:!bg-gray-100 shadow-none hover:shadow-none"
          >
            <FolderPlus className="h-4 w-4 !text-gray-900" />
            New Folder
          </Button>
          <Button 
            onClick={onUpload} 
            className="gap-2 h-[36px] px-5 font-medium !rounded-[5px] !bg-[#2563EB] !text-white hover:!bg-[#1d4ed8] active:!bg-[#1e40af] !border-0 shadow-none hover:shadow-none"
          >
            <Upload className="h-4 w-4 !text-white" />
            Upload Files
          </Button>
        </div>
      </div>
    </div>
  );
}
