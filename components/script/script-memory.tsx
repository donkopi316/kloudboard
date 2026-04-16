"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Brain, Trash2, Loader2, CheckCircle2, XCircle, Star } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { Database } from "@/lib/types/database.types";

type ContextItem = Database["public"]["Tables"]["context_items"]["Row"] & {
  projects?: { name: string };
};

type PendingMemory = Database["public"]["Tables"]["pending_memories"]["Row"] & {
  scripts?: { title: string };
};

interface ScriptMemoryProps {
  projectId: string;
}

export function ScriptMemory({ projectId }: ScriptMemoryProps) {
  const [activeMemories, setActiveMemories] = useState<ContextItem[]>([]);
  const [pendingMemories, setPendingMemories] = useState<PendingMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { toast } = useToast();
  const supabase = createClient();

  useEffect(() => {
    loadData();
  }, [projectId]);

  async function loadData() {
    const { data: activeData } = await supabase
      .from("context_items")
      .select("*, projects(name)")
      .eq("status", "active")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    setActiveMemories(activeData || []);

    const { data: pendingData } = await supabase
      .from("pending_memories")
      .select("*, scripts(title)")
      .eq("project_id", projectId)
      .order("confidence_score", { ascending: false });

    setPendingMemories(pendingData || []);
    setLoading(false);
  }

  const handleDeleteActive = async (id: string) => {
    setDeletingId(id);
    const { error } = await supabase
      .from("context_items")
      .delete()
      .eq("id", id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete memory",
        variant: "destructive",
      });
    } else {
      setActiveMemories(activeMemories.filter(item => item.id !== id));
      toast({
        title: "Deleted",
        description: "Memory removed",
      });
    }
    setDeletingId(null);
  };

  const handleApprovePending = async (id: string) => {
    setProcessingId(id);
    try {
      const response = await apiFetch('/api/memory/pending/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memoryId: id, action: 'approve' }),
      });

      if (!response.ok) throw new Error('Failed to approve');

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
    }
    setProcessingId(null);
  };

  const handleRejectPending = async (id: string) => {
    setProcessingId(id);
    try {
      const response = await apiFetch('/api/memory/pending/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memoryId: id, action: 'reject' }),
      });

      if (!response.ok) throw new Error('Failed to reject');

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
    }
    setProcessingId(null);
  };

  const handleApproveAll = async () => {
    if (pendingMemories.length === 0) return;

    try {
      const response = await apiFetch('/api/memory/pending/approve-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });

      if (!response.ok) throw new Error('Failed to approve all');

      const data = await response.json();
      
      setPendingMemories([]);
      await loadData();
      
      toast({
        title: "All Approved! 🎉",
        description: `${data.approved} memories added`,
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
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <Tabs defaultValue={pendingMemories.length > 0 ? "pending" : "active"} className="flex-1 flex flex-col">
        <div className="px-6 pt-4 pb-2">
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
        </div>

        <TabsContent value="pending" className="flex-1 overflow-y-auto px-6 pb-6">
          {pendingMemories.length === 0 ? (
            <Card className="p-12 text-center">
              <Brain className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Pending Memories</h3>
              <p className="text-muted-foreground">
                Finalize your script to generate new learnings
              </p>
            </Card>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground">
                  {pendingMemories.length} memory{pendingMemories.length === 1 ? '' : 'ies'} waiting for review
                </p>
                <Button onClick={handleApproveAll} variant="default" size="sm">
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Approve All
                </Button>
              </div>

              <div className="space-y-4">
                {pendingMemories.map((memory) => (
                  <Card key={memory.id} className="p-4">
                    <div className="flex items-start gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={getTypeColor(memory.type)}>
                            {getTypeIcon(memory.type)} {getTypeLabel(memory.type)}
                          </Badge>
                          {renderConfidenceStars(memory.confidence_score)}
                        </div>
                        
                        <h3 className="font-semibold mb-2 text-sm">{memory.title}</h3>
                        <p className="text-xs text-muted-foreground mb-3">
                          {memory.content}
                        </p>
                        
                        <div className="bg-muted/50 rounded-lg p-2 mb-2">
                          <p className="text-xs font-medium text-muted-foreground mb-1">
                            Why this is important:
                          </p>
                          <p className="text-xs">{memory.reasoning}</p>
                        </div>

                        {memory.scripts && (
                          <p className="text-xs text-muted-foreground">
                            From: "{memory.scripts.title}"
                          </p>
                        )}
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
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRejectPending(memory.id)}
                          disabled={processingId === memory.id}
                        >
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="active" className="flex-1 overflow-y-auto px-6 pb-6">
          {activeMemories.length === 0 ? (
            <Card className="p-12 text-center">
              <Brain className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Active Memories</h3>
              <p className="text-muted-foreground">
                Approve pending memories or finalize more scripts
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {activeMemories.map((memory) => (
                <Card key={memory.id} className="p-3 hover:shadow-md transition-shadow">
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
                      className="flex-shrink-0 h-8 w-8"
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
  );
}
