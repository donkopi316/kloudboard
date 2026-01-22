"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/auth-context";

export function SupportBubble() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const { toast } = useToast();
  const supabase = createClient();

  const { user } = useAuth();

  useEffect(() => {
    if (user?.user?.email) {
      setUserEmail(user.user.email);
    }
  }, [user, supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !userEmail) return;

    setSending(true);
    try {
      const res = await fetch("/api/support/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: userEmail,
          message: message.trim(),
        }),
      });

      if (res.ok) {
        toast({
          title: "Message sent",
          description: "We'll get back to you as soon as possible.",
        });
        setMessage("");
        setIsOpen(false);
      } else {
        throw new Error("Failed to send");
      }
    } catch (error) {
      toast({
        title: "Failed to send",
        description: "Please try again or email support@app.kloudboard.com directly.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  if (!userEmail) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {isOpen && (
        <div className="absolute bottom-14 right-0 w-72 bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200">
          <form onSubmit={handleSubmit} className="p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs text-gray-400 space-y-0.5">
                <p>From: {userEmail}</p>
                <p>To: support@app.kloudboard.com</p>
              </div>
              <button type="button" onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-gray-600 self-start">
                <X size={14} />
              </button>
            </div>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="How can we help?"
              className="min-h-[80px] resize-none text-sm border-gray-200 focus:border-gray-300"
              disabled={sending}
            />
            <Button type="submit" size="sm" className="w-full mt-2 h-8" disabled={!message.trim() || sending}>
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Send"}
            </Button>
          </form>
        </div>
      )}

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "h-10 w-10 rounded-full flex items-center justify-center shadow-md transition-all",
          isOpen ? "bg-gray-800 text-white" : "bg-primary text-white hover:bg-primary/90"
        )}
      >
        {isOpen ? <X size={16} /> : <MessageCircle size={16} />}
      </button>
    </div>
  );
}
