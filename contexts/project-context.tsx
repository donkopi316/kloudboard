"use client";

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";

interface ProjectContextValue {
  projectId: string;
  projects: Array<{ id: string; name: string; user_id?: string; logo_url?: string | null }>;
  setProjectId: (id: string) => void;
  setProjects: (projects: Array<{ id: string; name: string; user_id?: string; logo_url?: string | null }>) => void;
}

const ProjectContext = createContext<ProjectContextValue | undefined>(undefined);

export function ProjectProvider({
  children,
  initialProjectId = "",
  initialProjects = [],
}: {
  children: ReactNode;
  initialProjectId?: string;
  initialProjects?: Array<{ id: string; name: string; user_id?: string; logo_url?: string | null }>;
}) {
  const [projectId, setProjectIdState] = useState(initialProjectId);
  const [projects, setProjects] = useState(initialProjects);

  // Keep in sync when the parent layout changes the prop (e.g. project switch)
  useEffect(() => {
    if (initialProjectId && initialProjectId !== projectId) {
      setProjectIdState(initialProjectId);
    }
  }, [initialProjectId]);

  useEffect(() => {
    if (initialProjects.length > 0) {
      setProjects(initialProjects);
    }
  }, [initialProjects]);

  const setProjectId = useCallback((id: string) => {
    setProjectIdState(id);
    if (id) {
      localStorage.setItem("selectedProjectId", id);
    }
  }, []);

  return (
    <ProjectContext.Provider value={{ projectId, projects, setProjectId, setProjects }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProjectContext(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProjectContext must be used within ProjectProvider");
  return ctx;
}
