"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCompletion } from "@ai-sdk/react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  Save,
  Loader2,
  Wand2,
  FileText,
  Lightbulb
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Database } from "@/lib/types/database.types";

type Script = Database["public"]["Tables"]["scripts"]["Row"];
type ContextItem = Database["public"]["Tables"]["context_items"]["Row"];

interface ScriptEditorProps {
  script: Script;
  projectId: string;
  contextItems: ContextItem[];
  totalScripts: number;
}

export function ScriptEditor({ script, projectId, contextItems, totalScripts }: ScriptEditorProps) {
  const [content, setContent] = useState(script.content);
  const [selectedText, setSelectedText] = useState("");
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number } | null>(null);
  const [rewriteInstruction, setRewriteInstruction] = useState("");
  const [generatePrompt, setGeneratePrompt] = useState("");
  const [saving, setSaving] = useState(false);
  const [showRewritePanel, setShowRewritePanel] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  const {
    completion: generatedScript,
    isLoading: isGenerating,
    complete: generateScript,
    setCompletion: setGeneratedScript,
  } = useCompletion({
    api: "/api/generate-script",
    body: {
      projectId,
      scriptTitle: script.title,
    },
    onFinish: () => {
      toast({
        title: "Script generated!",
        description: "Review and edit the AI-generated script below.",
      });
    },
    onError: (error) => {
      toast({
        title: "Generation failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const {
    completion: rewrittenText,
    isLoading: isRewriting,
    complete: rewriteText,
    setCompletion: setRewrittenText,
  } = useCompletion({
    api: "/api/rewrite-text",
    body: {
      projectId,
    },
    onFinish: (prompt, completion) => {
      if (selectionRange && completion) {
        const newContent =
          content.substring(0, selectionRange.start) +
          completion +
          content.substring(selectionRange.end);
        setContent(newContent);
        setSelectedText("");
        setSelectionRange(null);
        setShowRewritePanel(false);
        setRewriteInstruction("");
        setRewrittenText("");

        toast({
          title: "Text rewritten!",
          description: "The selected text has been updated.",
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Rewrite failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleTextSelect = () => {
    if (textareaRef.current) {
      const start = textareaRef.current.selectionStart;
      const end = textareaRef.current.selectionEnd;
      const selected = content.substring(start, end);

      if (selected.length > 0) {
        setSelectedText(selected);
        setSelectionRange({ start, end });
        setShowRewritePanel(true);
      } else {
        setShowRewritePanel(false);
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("scripts")
        .update({ content })
        .eq("id", script.id);

      if (error) throw error;

      toast({
        title: "Saved!",
        description: "Your script has been saved successfully.",
      });

      router.refresh();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    if (!generatePrompt.trim()) {
      toast({
        title: "Missing prompt",
        description: "Please provide instructions for the script.",
        variant: "destructive",
      });
      return;
    }

    await generateScript(generatePrompt);
  };

  const applyGeneratedScript = () => {
    setContent(generatedScript);
    setGeneratedScript("");
    setGeneratePrompt("");
    toast({
      title: "Script applied!",
      description: "You can now edit and save the script.",
    });
  };

  const handleRewrite = async () => {
    if (!rewriteInstruction.trim()) {
      toast({
        title: "Missing instruction",
        description: "Please provide rewrite instructions.",
        variant: "destructive",
      });
      return;
    }

    await rewriteText(rewriteInstruction, {
      body: {
        selectedText,
        instruction: rewriteInstruction,
        projectId,
      },
    });
  };

  useEffect(() => {
    const interval = setInterval(() => {
      if (content !== script.content) {
        handleSave();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [content, script.content]);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {!content && (
            <Card className="border-dashed border-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Generate Script with AI
                </CardTitle>
                <CardDescription>
                  AI has access to {totalScripts > 0 ? `${totalScripts} previous script${totalScripts === 1 ? '' : 's'}` : 'your'} + {contextItems.length} context item{contextItems.length === 1 ? '' : 's'} as the "codebase"
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {totalScripts > 0 && (
                  <div className="bg-primary/10 border border-primary/20 rounded-lg p-3 text-sm">
                    <p className="font-semibold mb-1">🧠 Codebase Learning Active</p>
                    <p className="text-muted-foreground">
                      AI will match the style, voice, and patterns from your {totalScripts} previous script{totalScripts === 1 ? '' : 's'}. The more scripts you add, the better it gets!
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="generate-prompt">What's the new video about?</Label>
                  <Textarea
                    id="generate-prompt"
                    placeholder="Example: Let's make a new video about the rise of AI in 2024. Focus on GPT-4, Midjourney, and autonomous agents. End with 2025 predictions."
                    value={generatePrompt}
                    onChange={(e) => setGeneratePrompt(e.target.value)}
                    rows={4}
                    disabled={isGenerating}
                  />
                  <p className="text-xs text-muted-foreground">
                    Just describe the video idea - AI will handle the rest using your codebase
                  </p>
                </div>
                <Button
                  onClick={handleGenerate}
                  disabled={isGenerating || !generatePrompt.trim()}
                  className="w-full"
                  size="lg"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4" />
                      Generate Script
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {generatedScript && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    Generated Script
                  </span>
                  <Button onClick={applyGeneratedScript}>
                    Apply to Editor
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm max-w-none whitespace-pre-wrap bg-muted p-4 rounded-lg">
                  {generatedScript}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Script Content
                </CardTitle>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Save
                    </>
                  )}
                </Button>
              </div>
              <CardDescription>
                Select text to rewrite with AI • Auto-saves every 30 seconds
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onSelect={handleTextSelect}
                placeholder="Start writing your script here, or generate one with AI above..."
                className="min-h-[600px] font-mono text-base leading-relaxed"
              />
            </CardContent>
          </Card>

          {showRewritePanel && selectedText && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wand2 className="h-5 w-5 text-primary" />
                  Rewrite Selected Text
                </CardTitle>
                <CardDescription>
                  Selected: "{selectedText.substring(0, 100)}
                  {selectedText.length > 100 ? "..." : ""}"
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="rewrite-instruction">
                    How should I rewrite this?
                  </Label>
                  <Input
                    id="rewrite-instruction"
                    placeholder="Example: Make it more engaging, Add more emotion, Simplify the language"
                    value={rewriteInstruction}
                    onChange={(e) => setRewriteInstruction(e.target.value)}
                    disabled={isRewriting}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={handleRewrite}
                    disabled={isRewriting || !rewriteInstruction.trim()}
                    className="flex-1"
                  >
                    {isRewriting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Rewriting...
                      </>
                    ) : (
                      <>
                        <Wand2 className="mr-2 h-4 w-4" />
                        Rewrite
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setShowRewritePanel(false);
                      setSelectedText("");
                      setSelectionRange(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
                {rewrittenText && (
                  <div className="space-y-2">
                    <Label>Preview:</Label>
                    <div className="bg-muted p-3 rounded-lg text-sm">
                      {rewrittenText}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="h-5 w-5" />
                Active Context
              </CardTitle>
              <CardDescription>
                AI uses this context when writing
              </CardDescription>
            </CardHeader>
            <CardContent>
              {contextItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No context items yet. Add some in the project view to improve AI outputs.
                </p>
              ) : (
                <div className="space-y-2">
                  {contextItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-2 border rounded-lg text-sm"
                    >
                      <div className="font-semibold">{item.title}</div>
                      <div className="text-xs text-muted-foreground line-clamp-2">
                        {item.content}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Writing Tips</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <strong>Hook (0-60s):</strong> Tease the payoff, set stakes, hint at secrets
              </div>
              <Separator />
              <div>
                <strong>Pacing:</strong> Each section should flow naturally to the next
              </div>
              <Separator />
              <div>
                <strong>Retention:</strong> Fulfill the promise from your title and hook
              </div>
              <Separator />
              <div>
                <strong>Tone:</strong> Conversational and engaging, not robotic
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
