"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardLayout } from "@/components/dashboard-layout";
import { Brain, PlusCircle, Trash2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";

interface ContextItem {
  id: string;
  type: string;
  title: string;
  content: string;
  project_id: string;
  created_at: string;
  projects: {
    name: string;
  };
}

interface Project {
  id: string;
  name: string;
}

export default function MemoryPage() {
  const [contextItems, setContextItems] = useState<ContextItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  useEffect(() => {
    async function loadData() {
      const user = useAuth();
      if (!user) {
        router.push("/login");
        return;
      }
      setUser(user);

      const { data: projectsData } = await supabase
        .from("projects")
        .select("*")
        .order("updated_at", { ascending: false });

      setProjects(projectsData || []);
      
      if (projectsData && projectsData.length > 0) {
        setCurrentProjectId(projectsData[0].id);
      }

      const { data } = await supabase
        .from("context_items")
        .select("*, projects(name)")
        .order("created_at", { ascending: false });

      setContextItems(data || []);
      setLoading(false);
    }

    loadData();
  }, []);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const { error } = await supabase
      .from("context_items")
      .delete()
      .eq("id", id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete memory item",
        variant: "destructive",
      });
    } else {
      setContextItems(contextItems.filter(item => item.id !== id));
      toast({
        title: "Deleted",
        description: "Memory item removed",
      });
    }
    setDeletingId(null);
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "competitor": return "bg-purple-500/20 text-purple-600";
      case "style_guide": return "bg-blue-500/20 text-blue-600";
      case "principle": return "bg-primary/20 text-primary";
      case "example": return "bg-orange-500/20 text-orange-600";
      case "reference": return "bg-cyan-500/20 text-cyan-600";
      default: return "bg-secondary text-secondary-foreground";
    }
  };

  const getTypeLabel = (type: string) => {
    return type.replace('_', ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "principle": return "💡";
      case "style_guide": return "📋";
      case "reference": return "🔗";
      case "competitor": return "🎯";
      case "example": return "📝";
      default: return "📌";
    }
  };

  const groupedItems = contextItems.reduce((acc, item) => {
    if (!acc[item.type]) {
      acc[item.type] = [];
    }
    acc[item.type].push(item);
    return acc;
  }, {} as Record<string, ContextItem[]>);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout 
      userEmail={user.email || ""}
      projects={projects}
      currentProjectId={currentProjectId}
    >
      <div className="flex-1 p-8 pt-6">
          <div className="max-w-6xl mx-auto">
            <div className="mb-8">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                  Everything the AI remembers about your channels
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 p-8">
          {contextItems.length === 0 ? (
            <div className="text-center py-20">
              <Brain className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-2xl font-bold mb-2">No memories yet</h2>
              <p className="text-muted-foreground mb-4">
                Write your first script to start building AI memory
              </p>
              <Link href="/dashboard/board">
                <Button>
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Write New Script
                </Button>
              </Link>
            </div>
          ) : (
            <div>
              <div className="mb-6 flex items-center justify-between">
                <p className="text-muted-foreground">
                  {contextItems.length} memory item{contextItems.length === 1 ? '' : 's'} • Auto-learned from conversations
                </p>
                <div className="flex gap-2">
                  {Object.keys(groupedItems).map(type => (
                    <Badge key={type} variant="outline" className={getTypeColor(type)}>
                      {getTypeIcon(type)} {getTypeLabel(type)} ({groupedItems[type].length})
                    </Badge>
                  ))}
                </div>
              </div>
              
              <div className="space-y-8">
                {Object.entries(groupedItems).map(([type, items]) => (
                  <div key={type}>
                    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                      <span>{getTypeIcon(type)}</span>
                      {getTypeLabel(type)}
                      <Badge variant="secondary" className="ml-2">{items.length}</Badge>
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2">
                      {items.map((item) => (
                        <Card key={item.id} className="p-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-xs text-muted-foreground truncate">
                                  {item.projects?.name}
                                </span>
                              </div>
                              <h3 className="font-semibold mb-1 text-sm">{item.title}</h3>
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {item.content}
                              </p>
                              <p className="text-xs text-muted-foreground mt-2">
                                {new Date(item.created_at).toLocaleDateString()}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="flex-shrink-0"
                              onClick={() => handleDelete(item.id)}
                              disabled={deletingId === item.id}
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4 text-destructive" />
                              )}
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
    </DashboardLayout>
  );
}
