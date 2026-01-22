"use client";

import { useRouter, usePathname } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectSeparator,
} from "@/components/ui/select";
import { PlusCircle, ChevronsUpDown, Settings } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Project {
  id: string;
  name: string;
  logo_url?: string | null;
}

interface ChannelSelectorProps {
  projects: Project[];
  currentProjectId?: string;
  isCollapsed?: boolean;
  sidebarMode?: "expandable" | "expanded" | "collapsed";
  isVisuallyExpanded?: boolean;
  onOpenSettings?: () => void;
}

export function ChannelSelector({ projects, currentProjectId, isCollapsed, sidebarMode = "expanded", isVisuallyExpanded = true, onOpenSettings }: ChannelSelectorProps) {
  const router = useRouter();
  const pathname = usePathname();

  const currentProject = projects.find(p => p.id === currentProjectId);

  const handleChange = (value: string) => {
    if (value === "__settings__") {
      onOpenSettings?.();
      return;
    }
    if (value === "new-channel") {
      window.dispatchEvent(new CustomEvent("createProject"));
    } else {
      localStorage.setItem("selectedProjectId", value);
      window.dispatchEvent(new CustomEvent("projectChange", { detail: value }));

      router.refresh();
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };



  const trigger = (
    <SelectTrigger
      className={cn(
        "h-11 transition-all duration-200 rounded-lg [&>span>svg]:hidden [&>svg]:hidden justify-start border-0 bg-primary/5 hover:bg-primary/10 overflow-hidden cursor-pointer",
        sidebarMode === "expanded" ? "w-full px-3" : "w-11 px-0 group-hover/sidebar:w-full group-hover/sidebar:px-3"
      )}
    >
      <div className="flex items-center w-full">
        { }
        <div className="w-11 h-11 flex items-center justify-center flex-shrink-0">
          <Avatar className="h-7 w-7 rounded-lg">
            <AvatarImage src={currentProject?.logo_url || "/logo.png"} alt={currentProject?.name || "Project"} className="object-contain" />
            <AvatarFallback className="rounded-lg bg-primary text-white text-sm font-bold">
              {currentProject ? getInitials(currentProject.name) : "?"}
            </AvatarFallback>
          </Avatar>
        </div>

        { }
        <div className={cn(
          "flex items-center gap-2 flex-1 overflow-hidden transition-all duration-200",
          sidebarMode === "expanded"
            ? "opacity-100"
            : "opacity-0 w-0 group-hover/sidebar:w-auto group-hover/sidebar:opacity-100"
        )}>
          <span className="text-sm font-semibold truncate text-gray-900 whitespace-nowrap">
            {currentProject?.name || "Select Project"}
          </span>
          <ChevronsUpDown className="h-4 w-4 text-gray-400 flex-shrink-0 ml-auto" />
        </div>
      </div>
    </SelectTrigger>
  );

  return (
    <Select
      value={currentProjectId}
      onValueChange={handleChange}
    >
      {!isVisuallyExpanded ? (
        <Tooltip>
          <TooltipTrigger asChild>
            {trigger}
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={10}>
            {currentProject?.name || "Select Project"}
          </TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <SelectContent align="start" className="w-[240px]">
        <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
          Projects
        </div>
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id} className="text-sm py-2 cursor-pointer">
            <div className="flex items-center gap-2">
              <Avatar className="h-5 w-5 rounded-md bg-transparent flex-shrink-0">
                <AvatarImage src={project.logo_url || "/logo.png"} alt={project.name} className="object-contain" />
                <AvatarFallback className="rounded-md bg-primary/10 text-primary text-[10px] font-bold">
                  {getInitials(project.name)}
                </AvatarFallback>
              </Avatar>
              <span>{project.name}</span>
            </div>
          </SelectItem>
        ))}
        {currentProjectId && onOpenSettings && (
          <>
            <SelectSeparator />
            <SelectItem value="__settings__" className="text-sm py-2 cursor-pointer">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                <span>Project Settings</span>
              </div>
            </SelectItem>
          </>
        )}
        <SelectSeparator />
        <SelectItem value="new-channel" className="text-sm py-2 cursor-pointer">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-4 w-4" />
            <span>Create Project</span>
          </div>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
