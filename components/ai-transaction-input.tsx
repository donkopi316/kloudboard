"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export interface ParsedTransaction {
  name: string;
  amount: number;
  date: string;
  category?: string;
  payment_source?: string;
  notes?: string;
  reference_link?: string;
  is_recurring: boolean;
  recurring_interval?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /**
   * When the transaction is recurring, this is the next payment date
   * computed on the server (e.g. one interval after `date`).
   */
  recurring_start_date?: string;
  client_name?: string;
  assigned_to?: string;
}

interface AITransactionInputProps {
  type: 'income' | 'expense';
  onParsed: (data: ParsedTransaction) => void;
  existingPaymentSources?: string[];
  existingCategories?: string[];
  teamMembers?: { id: string; name?: string }[];
  currentData?: Partial<ParsedTransaction>;
  isEditing?: boolean;
}

export function AITransactionInput({ type, onParsed, existingPaymentSources, existingCategories, teamMembers, currentData, isEditing }: AITransactionInputProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleParse = async () => {
    if (!input.trim()) return;

    setLoading(true);
    try {
      const response = await fetch('/api/parse-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input,
          type,
          existingCategories,
          existingPaymentSources,
          teamMembers,
          currentData,
          isEditing,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to parse transaction');
      }

      const { data } = await response.json();
      onParsed(data);
      setInput("");

      toast({
        title: "AI filled the form",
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
    <div className="flex gap-2">
      <Input
        placeholder={
          isEditing
            ? 'Update specific fields... (e.g., "change date to Oct 3rd 2025")'
            : type === 'income'
              ? 'e.g., "2000 from Acme Corp for website project"'
              : 'e.g., "500 for Adobe subscription monthly"'
        }
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={loading}
        className="flex-1"
      />
      <Button
        onClick={handleParse}
        disabled={loading || !input.trim()}
        size="icon"
        className="shrink-0 bg-gray-900 text-white hover:bg-gray-800 disabled:bg-gray-200 disabled:text-gray-400"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}
