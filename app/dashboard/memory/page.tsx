"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Brain, PlusCircle, Trash2, Loader2, CheckCircle2, XCircle, Star } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Database, MemoryType } from "@/lib/types/database.types";
import { tokenCall } from "@/lib/axios";
import { useAuth } from "@/contexts/auth-context";
type ContextItem = Database["public"]["Tables"]["context_items"]["Row"] & {
  projects?: { name: string };
};

type PendingMemory = Database["public"]["Tables"]["pending_memories"]["Row"];

interface Project {
  id: string;
  name: string;
}

export default function MemoryPage() {
  const [activeMemories, setActiveMemories] = useState<ContextItem[]>([]);
  const [pendingMemories, setPendingMemories] = useState<PendingMemory[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const { user: authUser, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading) {
      loadData();
    }
  }, [authLoading]);

  async function loadData() {
    if (!authUser?.id) {
      if (!authLoading) {
        router.push("/login");
      }
      return;
    }

    try {
      const { data: projectsResponse } = await tokenCall.get('/projects');
      const projectsData = projectsResponse?.data?.projects || projectsResponse?.projects || [];
      setProjects(projectsData);
      
      if (projectsData && projectsData.length > 0) {
        setCurrentProjectId(projectsData[0].id);
      }

      const { data: activeResponse } = await tokenCall.get('/memory/active');
      const activeData = activeResponse?.data?.memories || activeResponse?.memories || [];
      setActiveMemories(activeData);

      const { data: pendingResponse } = await tokenCall.get('/memory/pending');
      const pendingData = pendingResponse?.data?.memories || pendingResponse?.memories || [];
      setPendingMemories(pendingData);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleDeleteActive = async (id: string) => {
    setDeletingId(id);
    try {
      await tokenCall.delete(`/memory/active/${id}`);
      setActiveMemories(activeMemories.filter(item => item.id !== id));
      toast({
        title: "Deleted",
        description: "Memory removed",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete memory",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleApprovePending = async (id: string) => {
    setProcessingId(id);
    try {
      await tokenCall.post('/memory/pending/approve', { memoryId: id, action: 'approve' });
      setPendingMemories(pendingMemories.filter(m => m.id !== id));
      await loadData();
      
      toast({
        title: "Approved! ✅",
        description: "Memory added to active memories",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to approve memory",
        variant: "destructive",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectPending = async (id: string) => {
    setProcessingId(id);
    try {
      await tokenCall.post('/memory/pending/approve', { memoryId: id, action: 'reject' });
      setPendingMemories(pendingMemories.filter(m => m.id !== id));
      
      toast({
        title: "Rejected",
        description: "Memory removed",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to reject memory",
        variant: "destructive",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleApproveAll = async () => {
    if (pendingMemories.length === 0) return;

    try {
      const { data } = await tokenCall.post('/memory/pending/approve-all', { projectId: currentProjectId });
      
      setPendingMemories([]);
      await loadData();
      
      toast({
        title: "All Approved! 🎉",
        description: `${data?.approved || pendingMemories.length} memories added`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to approve all memories",
        variant: "destructive",
      });
    }
  };

  const getTypeColor = (type: string) => {
    if (type.startsWith('golden_')) return "bg-yellow-500/20 text-yellow-600";
    if (type.startsWith('learned_')) return "bg-blue-500/20 text-blue-600";
    if (type.includes('preference')) return "bg-purple-500/20 text-purple-600";
    if (type.includes('pattern')) return "bg-green-500/20 text-green-600";
    return "bg-secondary text-secondary-foreground";
  };

  const getTypeLabel = (type: string) => {
    return type.replace(/_/g, ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const getTypeIcon = (type: string) => {
    if (type.startsWith('golden_')) return "⭐";
    if (type.includes('principle')) return "💡";
    if (type.includes('style')) return "📋";
    if (type.includes('pattern')) return "🔄";
    if (type.includes('audience')) return "👥";
    if (type.includes('brand')) return "🎨";
    return "📌";
  };

  const renderConfidenceStars = (score: number) => {
    const stars = Math.round(score * 5);
    return (
      <div className="flex items-center gap-0.5">
        {[...Array(5)].map((_, i) => (
          <Star
            key={i}
            className={`h-3 w-3 ${i < stars ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`}
          />
        ))}
        <span className="text-xs text-muted-foreground ml-1">
          {(score * 100).toFixed(0)}%
        </span>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563eb]" />
      </div>
    );
  }

  return (
    <div className="flex-1 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Memory</h1>
          </div>

          <Tabs defaultValue={pendingMemories.length > 0 ? "pending" : "active"} className="w-full">
            <TabsList className="grid w-full max-w-md grid-cols-2">
              <TabsTrigger value="pending" className="relative">
                Pending
                {pendingMemories.length > 0 && (
                  <Badge variant="destructive" className="ml-2 h-5 w-5 p-0 flex items-center justify-center">
                    {pendingMemories.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="active">
                Active ({activeMemories.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-6">
              {pendingMemories.length === 0 ? (
                <Card className="p-12 text-center">
                  <Brain className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Pending Memories</h3>
                  <p className="text-muted-foreground mb-4">
                    Create content to generate new learnings
                  </p>
                  <Link href="/dashboard/board">
                    <Button>
                      <PlusCircle className="mr-2 h-4 w-4" />
                      Create Content
                    </Button>
                  </Link>
                </Card>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm text-muted-foreground">
                      {pendingMemories.length} memory{pendingMemories.length === 1 ? '' : 'ies'} waiting for review
                    </p>
                    <Button onClick={handleApproveAll} variant="default">
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Approve All
                    </Button>
                  </div>

                  <div className="space-y-4">
                    {pendingMemories.map((memory) => (
                      <Card key={memory.id} className="p-6">
                        <div className="flex items-start gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Badge className={getTypeColor(memory.type)}>
                                {getTypeIcon(memory.type)} {getTypeLabel(memory.type)}
                              </Badge>
                              {renderConfidenceStars(memory.confidence_score)}
                            </div>
                            
                            <h3 className="font-semibold mb-2">{memory.title}</h3>
                            <p className="text-sm text-muted-foreground mb-3">
                              {memory.content}
                            </p>
                            
                            <div className="bg-muted/50 rounded-lg p-3 mb-3">
                              <p className="text-xs font-medium text-muted-foreground mb-1">
                                Why this is important:
                              </p>
                              <p className="text-sm">{memory.reasoning}</p>
                            </div>

                          </div>

                          <div className="flex flex-col gap-2">
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleApprovePending(memory.id)}
                              disabled={processingId === memory.id}
                            >
                              {processingId === memory.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle2 className="mr-2 h-4 w-4" />
                                  Approve
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRejectPending(memory.id)}
                              disabled={processingId === memory.id}
                            >
                              <XCircle className="mr-2 h-4 w-4" />
                              Reject
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="active" className="mt-6">
              {activeMemories.length === 0 ? (
                <Card className="p-12 text-center">
                  <Brain className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Active Memories</h3>
                  <p className="text-muted-foreground">
                    Approve pending memories or create more content
                  </p>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {activeMemories.map((memory) => (
                    <Card key={memory.id} className="p-4 hover:shadow-md transition-shadow">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className={getTypeColor(memory.type)}>
                              {getTypeIcon(memory.type)} {getTypeLabel(memory.type)}
                            </Badge>
                            {memory.source !== 'manual' && (
                              <Badge variant="outline" className="text-xs">
                                Auto-learned
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-semibold mb-1 text-sm">{memory.title}</h3>
                          <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                            {memory.content}
                          </p>
                          {memory.usage_count > 0 && (
                            <p className="text-xs text-muted-foreground">
                              Used {memory.usage_count} time{memory.usage_count === 1 ? '' : 's'}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="flex-shrink-0"
                          onClick={() => handleDeleteActive(memory.id)}
                          disabled={deletingId === memory.id}
                        >
                          {deletingId === memory.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4 text-destructive" />
                          )}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
  );
}
