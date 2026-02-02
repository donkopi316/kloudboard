"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";

interface ParsedTransaction {
  name: string;
  amount: number;
  date: string;
  category?: string;
  payment_source?: string;
  notes?: string;
  reference_link?: string;
  is_recurring: boolean;
  recurring_interval?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  client_name?: string;
  assigned_to?: string;
}

interface AITransactionInputProps {
  type: 'income' | 'expense';
  onParsed: (data: ParsedTransaction) => void;
  existingPaymentSources?: string[];
  currentData?: Partial<ParsedTransaction>;
  isEditing?: boolean;
}

export function AITransactionInput({ type, onParsed, existingPaymentSources, currentData, isEditing }: AITransactionInputProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleParse = async () => {
    if (!input.trim()) return;

    setLoading(true);
    try {
      const response = await apiFetch('/api/parse-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input,
          type,
          existingPaymentSources,
          currentData,
          isEditing
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to parse transaction');
      }

      const { data } = await response.json();
      onParsed(data);
      setInput("");

      toast({
        title: "✨ AI filled the form",
        description: "Review the details and submit when ready.",
      });
    } catch (error) {
      console.error('Error parsing transaction:', error);
      toast({
        title: "Error",
        description: "Failed to parse your input. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleParse();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          placeholder={
            isEditing
              ? 'Update specific fields... (e.g., "change date to Oct 3rd 2025")'
              : type === 'income'
                ? 'Describe your income...'
                : 'Describe your expense...'
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          className="flex-1 rounded-[5px] shadow-none"
        />
        <Button
          onClick={handleParse}
          disabled={loading || !input.trim()}
          size="icon"
          className="shrink-0 !rounded-[5px] bg-[#8dadf2] text-white hover:bg-[#7a9de8] active:bg-[#6b8dde] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          ) : (
            <Sparkles className="h-4 w-4 text-white" />
          )}
        </Button>
      </div>
    </div>
  );
}
