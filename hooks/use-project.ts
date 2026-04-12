import { useState, useEffect } from "react";

function readProjectId(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem("selectedProjectId") ?? "";
  } catch {
    return "";
  }
}

export function useProject() {
  const [projectId, setProjectId] = useState<string>(readProjectId);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setProjectId(customEvent.detail);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, []);

  return { projectId, loading: false };
}
