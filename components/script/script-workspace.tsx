"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PromptBox } from "@/components/ui/chatgpt-prompt-input";
import { ArrowLeft, Sparkles, Loader2, Download, CheckCircle2, Undo2, Redo2, AlertTriangle, Presentation } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Database } from "@/lib/types/database.types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TeleprompterModal } from "./teleprompter-modal";

type Script = Database["public"]["Tables"]["scripts"]["Row"];

interface ScriptWorkspaceProps {
  script: Script;
  projectId: string;
}

export function ScriptWorkspace({ script: initialScript, projectId }: ScriptWorkspaceProps) {
  const [script, setScript] = useState(initialScript);
  const [content, setContent] = useState(initialScript.content);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const [contentHistory, setContentHistory] = useState<string[]>([initialScript.content]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [revertDialogOpen, setRevertDialogOpen] = useState(false);
  const [messageToRevert, setMessageToRevert] = useState<string | null>(null);

  const [teleprompterOpen, setTeleprompterOpen] = useState(false);

  const [selectedText, setSelectedText] = useState("");
  const [selectionStart, setSelectionStart] = useState(0);
  const [selectionEnd, setSelectionEnd] = useState(0);
  const [showInlineChat, setShowInlineChat] = useState(false);
  const [inlinePrompt, setInlinePrompt] = useState("");
  const [inlineLoading, setInlineLoading] = useState(false);

  const [messageScriptStates, setMessageScriptStates] = useState<Map<string, string>>(
    new Map([[initialScript.content, initialScript.content]])
  );

  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  const { messages, append, isLoading, setMessages, reload } = useChat({
    api: '/api/chat-script',
    id: script.id, 
    body: {
      scriptId: script.id,
      projectId,
      scriptContent: content,
    },
    onError: (error) => {
      console.error('=== CHAT ERROR ===');
      console.error('Error object:', error);
      console.error('Error message:', error.message);
      console.error('Error name:', error.name);
      console.error('Error stack:', error.stack);
      console.error('Error cause:', error.cause);
      console.error('==================');
      toast({
        title: "Chat Error",
        description: error.message || "Failed to send message. Check console for details.",
        variant: "destructive",
      });
    },
    onResponse: (response) => {
      console.log('=== CHAT RESPONSE ===');
      console.log('Status:', response.status);
      console.log('Status text:', response.statusText);
      console.log('Headers:', Object.fromEntries(response.headers.entries()));
      console.log('OK:', response.ok);
      console.log('=====================');
    },
    onFinish: async (message) => {
      console.log('=== CHAT FINISHED ===');
      console.log('Message:', message);
      console.log('Message ID:', message.id);
      console.log('=====================');

      const { data: updatedScript } = await supabase
        .from('scripts')
        .select('content')
        .eq('id', script.id)
        .single();

      const { error: insertError } = await supabase.from('chat_messages').insert({
        id: message.id, 
        script_id: script.id,
        role: message.role,
        content: message.content,
        metadata: { script_content_after: updatedScript?.content || content },
      });

      if (insertError) {
        console.error('Error saving AI message:', insertError);
        console.error('Error details:', JSON.stringify(insertError, null, 2));
        console.error('Error message:', insertError.message);
        console.error('Error code:', insertError.code);
      }

      if (updatedScript) {
        const newContent = updatedScript.content;

        const newHistory = contentHistory.slice(0, historyIndex + 1);
        newHistory.push(newContent);
        setContentHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);

        setContent(newContent);
        toast({
          title: "Script Updated",
          description: "AI has updated your script",
        });
      }

      if (updatedScript) {
        setMessageScriptStates(prev => {
          const newMap = new Map(prev);
          newMap.set(message.id, updatedScript.content);
          return newMap;
        });
      }

    },
  });

  const handleChatSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const message = formData.get("message") as string;

    console.log('=== SUBMIT HANDLER ===');
    console.log('Message:', message);

    if (!message?.trim()) {
      console.log('Empty message, skipping');
      return;
    }

    form.reset();

    const scriptStateBeforeMessage = content;
    console.log('💾 Script state before message:', scriptStateBeforeMessage.substring(0, 50));

    console.log('Calling append...');
    try {
      await append({
        role: "user",
        content: message,
      });
      console.log('Append completed successfully');

    } catch (error) {
      console.error('Append failed:', error);
    }
  };

  useEffect(() => {
    async function loadChatHistory() {
      const { data: chatMessages } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('script_id', script.id)
        .order('created_at', { ascending: true });

      if (chatMessages && chatMessages.length > 0) {
        const formattedMessages = chatMessages.map(msg => ({
          id: msg.id,
          role: msg.role as 'user' | 'assistant' | 'system',
          content: msg.content,
        }));
        setMessages(formattedMessages);

        const newStateMap = new Map<string, string>();
        newStateMap.set('initial', initialScript.content);

        formattedMessages.forEach(msg => {
          if (msg.role === 'assistant') {
            newStateMap.set(msg.id, initialScript.content);
          }
        });

        setMessageScriptStates(newStateMap);
      }
    }
    loadChatHistory();
  }, [script.id, setMessages, supabase, initialScript.content]);

  useEffect(() => {
    const saveUserMessages = async () => {
      const userMessages = messages.filter(m => m.role === 'user');

      if (userMessages.length === 0) return;

      const { data: existingMessages } = await supabase
        .from('chat_messages')
        .select('id')
        .eq('script_id', script.id)
        .eq('role', 'user');

      const existingIds = new Set(existingMessages?.map(m => m.id) || []);

      for (const msg of userMessages) {
        if (!existingIds.has(msg.id)) {
          console.log('💾 Saving user message to database:', msg.id);
          const { error } = await supabase.from('chat_messages').insert({
            id: msg.id,
            script_id: script.id,
            role: 'user',
            content: msg.content,
            metadata: { script_content_before: content },
          });

          if (error) {
            console.error('Error saving user message:', error);
            console.error('Error details:', JSON.stringify(error, null, 2));
            console.error('Error message:', error.message);
            console.error('Error code:', error.code);
          }
        }
      }
    };

    saveUserMessages();
  }, [messages, script.id, content, supabase]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyIndex, contentHistory]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (content !== script.content) {
        await handleSave();
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [content]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("scripts")
        .update({ content, updated_at: new Date().toISOString() })
        .eq("id", script.id);

      if (error) throw error;

      setScript({ ...script, content });
    } catch (error) {
      console.error("Error saving script:", error);
      toast({
        title: "Error",
        description: "Failed to save script",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${script.title}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFinalize = async () => {
    if (script.finalized) {
      toast({
        title: "Already Finalized",
        description: "This script has already been finalized",
      });
      return;
    }

    setFinalizing(true);
    try {
      const response = await fetch('/api/finalize-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptId: script.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to finalize script');
      }

      setScript({ ...script, finalized: true, quality_scores: data.quality_scores });

      toast({
        title: "Script Finalized! 🎉",
        description: `Quality: ${data.quality_scores.overall}/10 • ${data.pending_memories} new memories to review`,
      });

      setTimeout(() => {
        router.push('/dashboard/memory');
      }, 2000);

    } catch (error: any) {
      console.error('Finalize error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to finalize script",
        variant: "destructive",
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setContent(contentHistory[newIndex]);
      toast({
        title: "Undone",
        description: "Reverted to previous version",
      });
    }
  };

  const handleRedo = () => {
    if (historyIndex < contentHistory.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setContent(contentHistory[newIndex]);
      toast({
        title: "Redone",
        description: "Moved forward to next version",
      });
    }
  };

  const handleTextSelection = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const target = e.target as HTMLTextAreaElement;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const text = target.value.substring(start, end);

    if (text.length > 0) {
      setSelectedText(text);
      setSelectionStart(start);
      setSelectionEnd(end);
      setShowInlineChat(true);
    } else {
      setShowInlineChat(false);
    }
  };

  const handleInlineEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlinePrompt.trim() || !selectedText) return;

    setInlineLoading(true);
    try {
      const response = await fetch('/api/chat-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scriptId: script.id,
          messages: [
            {
              role: 'user',
              content: `I've selected this text: "${selectedText}"\n\nPlease ${inlinePrompt}\n\nReturn ONLY the modified text, nothing else.`
            }
          ]
        }),
      });

      if (!response.ok) throw new Error('Failed to edit text');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let editedText = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (!line.trim()) continue;
            if (line.startsWith('0:')) {
              try {
                const jsonStr = line.slice(2);
                const parsed = JSON.parse(jsonStr);
                editedText += parsed;
              } catch (e) {
                const text = line.slice(2).replace(/^"(.*)"$/, '$1');
                editedText += text;
              }
            }
          }
        }
      }

      const newContent =
        content.substring(0, selectionStart) +
        editedText +
        content.substring(selectionEnd);

      setContent(newContent);

      const newHistory = contentHistory.slice(0, historyIndex + 1);
      newHistory.push(newContent);
      setContentHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);

      setShowInlineChat(false);
      setInlinePrompt("");
      setSelectedText("");

      toast({
        title: "Text Updated",
        description: "AI has edited the selected text",
      });
    } catch (error) {
      console.error('Inline edit error:', error);
      toast({
        title: "Error",
        description: "Failed to edit text",
        variant: "destructive",
      });
    } finally {
      setInlineLoading(false);
    }
  };

  const handleRevertToMessage = async (messageId: string) => {
    console.log('🔄 Starting revert for message:', messageId);

    const messageIndex = messages.findIndex(m => m.id === messageId);
    if (messageIndex === -1) {
      console.log('❌ Message not found');
      return;
    }


    let scriptStateToRevert = initialScript.content;

    const { data: chatMessages } = await supabase
      .from('chat_messages')
      .select('*')
      .eq('script_id', script.id)
      .order('created_at', { ascending: true });


    if (chatMessages) {
      const dbMessage = chatMessages.find(m => m.id === messageId);

      if (dbMessage?.metadata && typeof dbMessage.metadata === 'object') {
        const metadata = dbMessage.metadata as any;
        if (metadata.script_content_before) {
          scriptStateToRevert = metadata.script_content_before;
        } else {
          console.log('⚠️ No script_content_before in metadata, using initial script');
        }
      } else {
        console.log('⚠️ No metadata found, using initial script');
      }
    }

    const messagesToDelete = messages.slice(messageIndex);

    try {
      const messageIdsToDelete = messagesToDelete
        .map(m => m.id)
        .filter(id => id && !id.startsWith('user-'));

      if (messageIdsToDelete.length > 0) {
        const { error: deleteError } = await supabase
          .from('chat_messages')
          .delete()
          .in('id', messageIdsToDelete);

        if (deleteError) {
          console.error('Error deleting messages:', deleteError);
        }
      }

      const { error: updateError } = await supabase
        .from('scripts')
        .update({ content: scriptStateToRevert })
        .eq('id', script.id);

      if (updateError) {
        console.error('Error updating script:', updateError);
        toast({
          title: "Error",
          description: "Failed to save reverted state",
          variant: "destructive",
        });
        return;
      }


      setContent(scriptStateToRevert);

      const newMessages = messages.slice(0, messageIndex);
      setMessages(newMessages);


      toast({
        title: "Reverted",
        description: "Script and chat restored to previous state",
      });

    } catch (error) {
      console.error('Revert error:', error);
      toast({
        title: "Error",
        description: "Failed to revert",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      <div className="h-14 border-b flex items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>
          <div className="h-6 w-px bg-border" />
          <h1 className="text-lg font-semibold">{script.title}</h1>
          <div className="h-6 w-px bg-border" />
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleUndo}
              disabled={historyIndex === 0}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRedo}
              disabled={historyIndex === contentHistory.length - 1}
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-4 w-4" />
            </Button>
            <span className="text-xs text-muted-foreground ml-2">
              {historyIndex + 1}/{contentHistory.length}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {saving ? "Saving..." : "Saved"}
          </span>
          {script.finalized && (
            <span className="text-xs text-green-600 font-medium flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Finalized
            </span>
          )}
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTeleprompterOpen(true)}
            disabled={!content.trim()}
          >
            <Presentation className="mr-2 h-4 w-4" />
            Teleprompter
          </Button>
          <Button
            variant={script.finalized ? "secondary" : "default"}
            size="sm"
            onClick={handleFinalize}
            disabled={finalizing || script.finalized}
          >
            {finalizing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {script.finalized ? "Finalized" : "Finalize Script"}
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-[380px] border-r bg-card flex flex-col">

          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {messages.length === 0 ? (
              <div className="text-center py-12">
                <Sparkles className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground mb-1">
                  Ask AI to help improve your script
                </p>
                <p className="text-xs text-muted-foreground">
                  Try: "Make the intro more engaging"
                </p>
              </div>
            ) : (
              messages.map((message, index) => (
                <div key={message.id} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-muted-foreground font-medium">
                      {message.role === "user" ? "You" : "AI"}
                    </div>
                    {message.role === "user" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMessageToRevert(message.id);
                          setRevertDialogOpen(true);
                        }}
                        className="h-6 px-2 text-xs"
                        title="Revert to before this message"
                      >
                        <Undo2 className="h-3 w-3 mr-1" />
                        Revert
                      </Button>
                    )}
                  </div>
                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {message.content}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground font-medium">AI</div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span className="text-sm">Thinking...</span>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 border-t bg-muted/30">
            <form onSubmit={handleChatSubmit}>
              <div className="[&_.bg-white]:bg-input [&_.border]:border-border [&_.text-gray-900]:text-foreground [&_button[type='submit']]:bg-primary [&_button[type='submit']]:text-primary-foreground [&_button[type='submit']:hover]:bg-primary/90 [&_button[type='button']]:text-muted-foreground [&_button[type='button']:hover]:bg-accent">
                <PromptBox
                  name="message"
                  disabled={isLoading}
                />
              </div>
            </form>
          </div>
        </div>

        <div className="flex-1 flex flex-col relative">
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto px-8 py-12">
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onSelect={handleTextSelection}
                placeholder="Start writing your script..."
                className="w-full min-h-[calc(100vh-200px)] resize-none bg-transparent border-0 focus-visible:ring-0 text-base leading-relaxed p-0"
              />
            </div>
          </div>

          {showInlineChat && (
            <div className="absolute bottom-8 right-8 w-96 bg-card border rounded-lg shadow-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <div className="text-sm font-medium mb-1">Edit Selected Text</div>
                  <div className="text-xs text-muted-foreground bg-muted p-2 rounded max-h-20 overflow-y-auto">
                    "{selectedText.substring(0, 100)}{selectedText.length > 100 ? '...' : ''}"
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowInlineChat(false);
                    setInlinePrompt("");
                    setSelectedText("");
                  }}
                  className="h-6 w-6 p-0"
                >
                  ✕
                </Button>
              </div>

              <form onSubmit={handleInlineEdit} className="space-y-2">
                <Textarea
                  value={inlinePrompt}
                  onChange={(e) => setInlinePrompt(e.target.value)}
                  placeholder="What would you like to change? (e.g., 'make it more concise', 'add humor', 'fix grammar')"
                  className="min-h-[60px] text-sm"
                  disabled={inlineLoading}
                  autoFocus
                />
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={inlineLoading || !inlinePrompt.trim()}
                    className="flex-1"
                  >
                    {inlineLoading ? (
                      <>
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        Editing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-2 h-3 w-3" />
                        Apply Edit
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={revertDialogOpen} onOpenChange={setRevertDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Revert to Previous Version?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will restore the script to how it was before this message and delete this message and all messages after it. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (messageToRevert) {
                  handleRevertToMessage(messageToRevert);
                }
                setRevertDialogOpen(false);
                setMessageToRevert(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Revert
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TeleprompterModal
        open={teleprompterOpen}
        onOpenChange={setTeleprompterOpen}
        content={content}
      />
    </div>
  );
}
