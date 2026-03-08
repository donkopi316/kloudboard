"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface DriveHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export function DriveHeader({ searchQuery, onSearchChange }: DriveHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">Drive</h1>
        <p className="text-muted-foreground mt-1">All your files and assets, in one place.</p>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative w-full max-w-md md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-10 w-full pl-10 pr-4 bg-white border-gray-200"
          />
        </div>
      </div>
    </header>
  );
}
