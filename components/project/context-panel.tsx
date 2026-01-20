"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Database } from "@/lib/types/database.types";

type ContextItem = Database["public"]["Tables"]["context_items"]["Row"];

interface ContextPanelProps {
  projectId: string;
  contextItems: ContextItem[];
}

const contextTypeLabels: Record<string, string> = {
  competitor: "Competitor",
  style_guide: "Style Guide",
  principle: "Principle",
  example: "Example",
  other: "Other",
  learned_principle: "Learned Principle",
  reference: "Reference",
  style_preference: "Style Preference",
};

const contextTypeColors: Record<string, string> = {
  competitor: "bg-primary",
  style_guide: "bg-primary",
  principle: "bg-primary",
  example: "bg-primary",
  other: "bg-secondary",
  learned_principle: "bg-green-500",
  reference: "bg-blue-500",
  style_preference: "bg-purple-500",
};

export function ContextPanel({ projectId, contextItems }: ContextPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<ContextItem["type"]>("principle");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase.from("context_items").insert({
        project_id: projectId,
        type,
        title,
        content,
      });

      if (error) throw error;

      toast({
        title: "Context added",
        description: "Your context item has been saved!",
      });

      setShowForm(false);
      setTitle("");
      setContent("");
      router.refresh();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase
        .from("context_items")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: "Context deleted",
        description: "The context item has been removed.",
      });

      router.refresh();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return (
    <Card className="sticky top-4">
      <CardHeader>
        <CardTitle>Context Library</CardTitle>
        <CardDescription>
          Store competitors, style guides, and principles for consistent scriptwriting
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!showForm ? (
          <Button
            onClick={() => setShowForm(true)}
            variant="outline"
            className="w-full"
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Add Context
          </Button>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="type">Type</Label>
              <Select
                value={type}
                onValueChange={(value) => setType(value as ContextItem["type"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="competitor">Competitor</SelectItem>
                  <SelectItem value="style_guide">Style Guide</SelectItem>
                  <SelectItem value="principle">Principle</SelectItem>
                  <SelectItem value="example">Example</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="context-title">Title</Label>
              <Input
                id="context-title"
                placeholder="e.g., Hook Structure"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="context-content">Content</Label>
              <Textarea
                id="context-content"
                placeholder="Describe the context..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
                rows={4}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={loading} className="flex-1">
                {loading ? "Saving..." : "Save"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {contextItems.length > 0 && (
          <>
            <Separator />
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {contextItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 border rounded-lg space-y-2 hover:bg-accent transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className={contextTypeColors[item.type]}>
                          {contextTypeLabels[item.type]}
                        </Badge>
                      </div>
                      <h4 className="font-semibold text-sm truncate">
                        {item.title}
                      </h4>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(item.id)}
                      className="h-8 w-8 flex-shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-3">
                    {item.content}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
