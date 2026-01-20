import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export function useProject() {
  const [projectId, setProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) {
      setProjectId(savedProjectId);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setProjectId(customEvent.detail);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, []);

  return { projectId, loading };
}
