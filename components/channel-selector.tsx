"use client";

import { useState, useRef, useEffect } from "react";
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
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const projectSelectorTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const projectSelectorIsAnimating = useRef(false);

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

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (projectSelectorTimeoutRef.current) {
        clearTimeout(projectSelectorTimeoutRef.current);
      }
    };
  }, []);



  const trigger = (
    <SelectTrigger
      className={cn(
        "h-11 transition-all duration-200 rounded-lg [&>span>svg]:hidden [&>svg]:hidden justify-start border-0 shadow-none bg-[#f2f2f2] hover:bg-[#eeeeee] active:bg-[#e8e8e8] overflow-hidden cursor-pointer",
        sidebarMode === "expanded" ? "w-full px-3" : "w-11 px-0 group-hover/sidebar:w-full group-hover/sidebar:px-3"
      )}
    >
      <div className="flex items-center w-full">
        { }
        <div className="w-[20px] h-[20px] flex items-center justify-center flex-shrink-0">
          <Avatar className="h-[20px] w-[20px] rounded-lg">
            <AvatarImage src={currentProject?.logo_url || "/logo.png"} alt={currentProject?.name || "Project"} className="object-contain" />
            <AvatarFallback className="rounded-lg bg-primary text-white text-[6px] font-bold">
              {currentProject ? getInitials(currentProject.name) : "?"}
            </AvatarFallback>
          </Avatar>
        </div>

        { }
        <div className={cn(
          "flex items-center gap-2 flex-1 overflow-hidden transition-all duration-200 ml-[5px]",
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

  const handleOpenChange = (open: boolean) => {
    // Prevent multiple rapid closing calls
    if (!open && projectSelectorIsAnimating.current) {
      return;
    }

    // Clear any existing timeout
    if (projectSelectorTimeoutRef.current) {
      clearTimeout(projectSelectorTimeoutRef.current);
      projectSelectorTimeoutRef.current = null;
    }

    if (open) {
      // Cancel any closing animation
      projectSelectorIsAnimating.current = false;
      setIsClosing(false);
      // Only update state if it's not already open to prevent re-renders
      if (!isOpen) {
        setIsOpen(true);
      }
    } else {
      // Prevent closing if already closed
      if (!isOpen) {
        return;
      }
      // Start closing animation
      projectSelectorIsAnimating.current = true;
      setIsClosing(true);
      // Wait for animation to complete before setting isOpen to false
      projectSelectorTimeoutRef.current = setTimeout(() => {
        setIsOpen(false);
        setIsClosing(false);
        projectSelectorIsAnimating.current = false;
        projectSelectorTimeoutRef.current = null;
      }, 300);
    }
  };

  return (
    <Select
      value={currentProjectId}
      onValueChange={handleChange}
      open={isOpen}
      onOpenChange={handleOpenChange}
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
      <SelectContent
        align="start"
        style={{ width: "var(--row-width)" }}
        viewportClassName="h-auto w-full min-w-[var(--radix-select-trigger-width)]"
        className={cn(
          "rounded-[5px] [&_[data-highlighted]]:bg-[#eeeeee] [&_[data-highlighted]]:active:bg-[#e8e8e8] project-select-dropdown",
          isClosing && "project-select-dropdown-closing"
        )}
      >
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id} className="text-sm py-1.5 cursor-pointer rounded-[5px] !data-[highlighted]:bg-[#eeeeee] !data-[highlighted]:rounded-[5px] !focus:bg-[#eeeeee] !focus:rounded-[5px] !active:bg-[#e8e8e8] !active:rounded-[5px]">
            <div className="flex items-center gap-1.5">
              <Avatar className="h-4 w-4 rounded-md bg-transparent flex-shrink-0">
                <AvatarImage src={project.logo_url || "/logo.png"} alt={project.name} className="object-contain" />
                <AvatarFallback className="rounded-md bg-primary/10 text-primary text-[8px] font-bold">
                  {getInitials(project.name)}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm">{project.name}</span>
            </div>
          </SelectItem>
        ))}
        {currentProjectId && onOpenSettings && (
          <>
            <SelectSeparator className="h-px bg-[#e2e5e9]" />
            <SelectItem value="__settings__" className="text-[13px] py-1.5 cursor-pointer rounded-[5px] !data-[highlighted]:bg-[#eeeeee] !data-[highlighted]:rounded-[5px] !focus:bg-[#eeeeee] !focus:rounded-[5px] !active:bg-[#e8e8e8] !active:rounded-[5px]">
              <div className="flex items-center gap-1.5">
                <Settings className="h-3.5 w-3.5" />
                <span className="text-[13px]">Project Settings</span>
              </div>
            </SelectItem>
          </>
        )}
        <SelectSeparator />
        <SelectItem value="new-channel" className="text-[13px] py-1.5 cursor-pointer rounded-[5px] !data-[highlighted]:bg-[#eeeeee] !data-[highlighted]:rounded-[5px] !focus:bg-[#eeeeee] !focus:rounded-[5px] !active:bg-[#e8e8e8] !active:rounded-[5px]">
          <div className="flex items-center gap-1.5">
            <PlusCircle className="h-3.5 w-3.5" />
            <span className="text-[13px]">Create Project</span>
          </div>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
