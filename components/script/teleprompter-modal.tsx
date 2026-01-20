"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";

interface TeleprompterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: string;
}

export function TeleprompterModal({ open, onOpenChange, content }: TeleprompterModalProps) {
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (content) {
      const normalized = content.replace(/\n{2,}/g, '\n');
      
      const sentenceArray = normalized
        .split(/([.!?]+\s+|\n)/)
        .reduce((acc: string[], curr, i, arr) => {
          if (i % 2 === 0 && curr.trim()) {
            const separator = arr[i + 1] || '';
            const sentence = curr + (separator.match(/[.!?]/) ? separator : '');
            acc.push(sentence.trim());
          }
          return acc;
        }, [])
        .filter(s => s.length > 0);
      
      setSentences(sentenceArray);
      setCurrentIndex(0);
    }
  }, [content]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrevious();
      } else if (e.key === "Escape") {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, currentIndex, sentences.length]);

  const handleNext = () => {
    if (currentIndex < sentences.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const progress = sentences.length > 0 ? ((currentIndex + 1) / sentences.length) * 100 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl h-[85vh] p-0 gap-0 bg-black border-gray-800">
        <VisuallyHidden>
          <DialogTitle>Script Teleprompter</DialogTitle>
        </VisuallyHidden>
        
        <div className="p-3 border-b border-gray-800 bg-black/50 backdrop-blur">
          <div className="text-sm text-gray-400 text-center">
            {currentIndex + 1} / {sentences.length}
          </div>
        </div>

        <div className="px-4">
          <Progress value={progress} className="h-0.5 bg-gray-800" />
        </div>

        <div className="flex-1 flex items-center justify-center p-8 bg-black">
          {sentences.length > 0 ? (
            <div className="text-center max-w-5xl w-full px-12">
              <p className="text-5xl md:text-6xl lg:text-7xl font-semibold leading-tight text-white">
                {sentences[currentIndex]}
              </p>
            </div>
          ) : (
            <div className="text-center text-gray-400">
              <p>No content to display</p>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-800 bg-black/50 backdrop-blur">
          <div className="flex items-center justify-center gap-4">
            <Button
              variant="ghost"
              size="lg"
              onClick={handlePrevious}
              disabled={currentIndex === 0}
              className="text-white hover:bg-white/10 h-14 px-8"
            >
              <ChevronLeft className="h-6 w-6 mr-2" />
              Previous
            </Button>
            
            <Button
              variant="default"
              size="lg"
              onClick={handleNext}
              disabled={currentIndex >= sentences.length - 1}
              className="h-14 px-8"
            >
              Next
              <ChevronRight className="h-6 w-6 ml-2" />
            </Button>
          </div>
          
          <div className="text-center mt-3 text-xs text-gray-500">
            Use ← → arrow keys or Space to navigate
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
