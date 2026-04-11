"use client";

import React, { useState, useRef, useCallback, KeyboardEvent, useEffect, ChangeEvent } from "react";
import dynamic from "next/dynamic";
import { SuggestionMode, Categories, EmojiStyle } from "emoji-picker-react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import type { ChannelPermissionKey } from "@/lib/permissions/chat-channel-permissions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Send,
  Paperclip,
  Smile,
  AtSign,
  Bold,
  Italic,
  Code,
  List,
  X,
  Image as ImageIcon,
  Mic,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { parseMarkdown } from "@/lib/chat/markdown-parser";
import { GifPicker, GifResult } from "@/components/chat/gif-picker";
import { VoiceRecorderWidget } from "@/components/ui/voice-recorder-widget";
import { apiFetch } from "@/lib/api-client";

const EmojiPickerBase = dynamic(
  () => import("emoji-picker-react"),
  { ssr: false, loading: () => <div className="w-[320px] h-[400px] flex items-center justify-center">Loading...</div> }
);

const EMOJI_PICKER_CATEGORIES = [
  { category: Categories.SUGGESTED, name: "Frequently Used" },
  { category: Categories.SMILEYS_PEOPLE, name: "Smileys & People" },
  { category: Categories.ANIMALS_NATURE, name: "Animals & Nature" },
  { category: Categories.FOOD_DRINK, name: "Food & Drink" },
  { category: Categories.TRAVEL_PLACES, name: "Travel & Places" },
  { category: Categories.ACTIVITIES, name: "Activities" },
  { category: Categories.OBJECTS, name: "Objects" },
  { category: Categories.SYMBOLS, name: "Symbols" },
  { category: Categories.FLAGS, name: "Flags" },
];

const EMOJI_PICKER_STYLE = {
  "--epr-emoji-size": "26px",
  "--epr-emoji-padding": "4px",
  "--epr-category-navigation-button-size": "28px",
  "--epr-header-padding": "10px 12px",
  "--epr-category-label-height": "34px",
  "--epr-search-input-height": "38px",
} as React.CSSProperties;

function ChatEmojiPicker({ onEmojiClick }: { onEmojiClick: (emoji: string) => void }) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let cleanup: (() => void) | undefined;

    const setup = () => {
      const nav = wrapper.querySelector(".epr-category-nav");
      if (!nav || nav.querySelector(".epr-search-tab-btn")) return;

      const btn = document.createElement("button");
      btn.className = "epr-search-tab-btn";
      btn.type = "button";
      btn.setAttribute("aria-label", "Search emoji");
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

      btn.addEventListener("click", () => {
        const isOpen = wrapper.classList.toggle("emoji-search-open");
        btn.classList.toggle("active", isOpen);
        if (isOpen) {
          nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));
          setTimeout(() => {
            const input = wrapper.querySelector<HTMLInputElement>(".epr-search-container input");
            if (input) input.focus();
          }, 60);
        }
      });

      nav.insertBefore(btn, nav.firstChild);

      // Start with search tab active by default
      wrapper.classList.add("emoji-search-open");
      btn.classList.add("active");
      nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));

      const catBtns = nav.querySelectorAll(".epr-cat-btn");
      const closeSearch = () => {
        wrapper.classList.remove("emoji-search-open");
        btn.classList.remove("active");
      };
      catBtns.forEach((b) => b.addEventListener("click", closeSearch));

      cleanup = () => {
        catBtns.forEach((b) => b.removeEventListener("click", closeSearch));
      };
    };

    const timer = setTimeout(setup, 80);
    return () => {
      clearTimeout(timer);
      cleanup?.();
    };
  }, []);

  return (
    <div ref={wrapperRef}>
      <EmojiPickerBase
        onEmojiClick={(emojiData) => onEmojiClick(emojiData.emoji)}
        width={380}
        height={420}
        searchPlaceHolder="Search all emoji"
        previewConfig={{ showPreview: false }}
        emojiStyle={EmojiStyle.NATIVE}
        skinTonesDisabled={true}
        suggestedEmojisMode={SuggestionMode.RECENT}
        autoFocusSearch={false}
        categories={EMOJI_PICKER_CATEGORIES}
        style={EMOJI_PICKER_STYLE}
      />
    </div>
  );
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string | null;
}

interface MessageComposerProps {
  onSendMessage: (content: string) => void;
  /**
   * Optional handler for sending a GIF message. When provided, the composer
   * will show a GIF picker button that calls this with normalized metadata.
   */
  onSendGif?: (gif: {
    url: string;
    width?: number;
    height?: number;
    previewUrl?: string;
    provider?: 'giphy' | string;
    id?: string;
    title?: string | null;
  }) => void;
  /** Handler for sending a voice message. Receives the audio blob and duration. */
  onSendVoice?: (blob: Blob, duration: number) => Promise<void> | void;
  onTyping?: () => void;
  sending: boolean;
  channel: ChatChannelWithMembers;
  teamMembers?: TeamMember[];
  projectId: string;
  userId: string;
  channelCan?: (key: ChannelPermissionKey) => boolean;
}

export function MessageComposer({
  onSendMessage,
  onSendGif,
  onSendVoice,
  onTyping,
  sending,
  channel,
  teamMembers = [],
  projectId,
  userId,
  channelCan = () => true,
}: MessageComposerProps) {
  const [message, setMessage] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [mentionPosition, setMentionPosition] = useState<{ top: number; left: number } | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const MAX_FILES = 10;
  const { toast } = useToast();

  const channelName = channel.type === 'dm'
    ? 'this conversation'
    : `#${channel.name}`;

  const canSend = channelCan('chat_send_messages');
  const canAttach = channelCan('chat_send_attachments');

  // Treat any non-whitespace character (including emoji) as valid content
  const hasTypedContent = (value: string) =>
    value.replace(/\s|\u200B/g, "") !== "";

  const handleSend = async () => {
    const hasMessage = hasTypedContent(message);
    const hasFiles = pendingFiles.length > 0;

    if (!hasMessage && !hasFiles) return;
    // Allow sending multiple messages quickly; only block while files are uploading.
    if (uploading) return;

    if (hasFiles) {
      setUploading(true);
      try {
        for (const file of pendingFiles) {
          const formData = new FormData();
          formData.append("file", file);

          const response = await apiFetch(
            `/api/projects/${projectId}/chat/channels/${channel.id}/attachments`,
            {
              method: "POST",
              body: formData,
            }
          );

          if (!response.ok) {
            let message = `Failed to upload ${file.name}`;
            try {
              const error = await response.json();
              if (error?.error || error?.message) {
                message = error.error || error.message;
              }
            } catch {
              // ignore JSON parse errors
            }
            throw new Error(message);
          }
        }

        clearPendingFiles();

        toast({
          title: "Files uploaded",
          description: `${pendingFiles.length} file(s) shared`,
        });
      } catch (error) {
        console.error("Upload error:", error);
        toast({
          title: "Upload failed",
          description: error instanceof Error ? error.message : "Failed to upload files",
          variant: "destructive",
        });
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    if (hasMessage) {
      onSendMessage(message);
      setMessage("");

      // Ensure any inline pickers/popovers are closed after sending
      setEmojiPickerOpen(false);
      setMentionOpen(false);
      setMentionStartIndex(null);
      setMentionPosition(null);
      setGifPickerOpen(false);

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        // After sending, always put focus back on the textarea so
        // subsequent Enter presses cannot activate toolbar buttons.
        textareaRef.current.focus();
      }
    }
  };

  const clearPendingFiles = () => {
    filePreviews.forEach(url => URL.revokeObjectURL(url));
    setPendingFiles([]);
    setFilePreviews([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
    setFilePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const updateMentionPosition = useCallback(() => {
    if (!textareaRef.current || mentionStartIndex === null) return;

    const textarea = textareaRef.current;
    const selectionEnd = textarea.selectionEnd;

    // Create a mirror div to approximate caret position inside the textarea.
    const rect = textarea.getBoundingClientRect();
    const mirror = document.createElement("div");
    const style = window.getComputedStyle(textarea);

    mirror.style.position = "absolute";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.wordWrap = "break-word";
    mirror.style.visibility = "hidden";
    mirror.style.border = style.border;
    mirror.style.padding = style.padding;
    mirror.style.fontFamily = style.fontFamily;
    mirror.style.fontSize = style.fontSize;
    mirror.style.lineHeight = style.lineHeight;
    mirror.style.letterSpacing = style.letterSpacing;
    mirror.style.width = `${textarea.clientWidth}px`;

    const text = textarea.value;
    const before = text.substring(0, selectionEnd);
    const after = text.substring(selectionEnd) || ".";
    mirror.textContent = before;

    const span = document.createElement("span");
    span.textContent = after;
    mirror.appendChild(span);

    document.body.appendChild(mirror);
    const spanRect = span.getBoundingClientRect();
    document.body.removeChild(mirror);

    const top = spanRect.top - rect.top + textarea.scrollTop + 20;
    const left = spanRect.left - rect.left + 4;

    setMentionPosition({ top, left });
  }, [mentionStartIndex]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const hasActiveMention = mentionOpen && filteredMembers.length > 0;

    if (hasActiveMention) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (filteredMembers.length > 0) {
          const delta = e.key === "ArrowDown" ? 1 : -1;
          const next =
            (activeMentionIndex + delta + filteredMembers.length) %
            filteredMembers.length;
          setActiveMentionIndex(next);

          // Ensure the newly active item is visible in the scrollable list.
          const el = document.getElementById(`mention-item-${next}`);
          if (el) {
            el.scrollIntoView({ block: "nearest" });
          }
        }
        return;
      }

      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        const index = Math.min(
          Math.max(activeMentionIndex, 0),
          Math.max(filteredMembers.length - 1, 0),
        );
        const member = filteredMembers[index];
        if (member) {
          handleMentionSelect(member);
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMentionOpen(false);
        setMentionStartIndex(null);
        return;
      }
    }

    if (e.key === "Enter") {
      if (e.shiftKey) {
        return;
      }

      const cursorPos = textareaRef.current?.selectionStart || 0;
      const textBeforeCursor = message.substring(0, cursorPos);
      const lines = textBeforeCursor.split('\n');
      const currentLine = lines[lines.length - 1];

      const isInListMode = /^-\s/.test(currentLine);

      if (isInListMode) {
        e.preventDefault();
        e.stopPropagation();

        if (currentLine.trim() === '-') {
          const newText = message.substring(0, cursorPos - currentLine.length) +
            message.substring(cursorPos);
          setMessage(newText);
        } else {
          const afterText = message.substring(cursorPos);
          const newText = textBeforeCursor + '\n- ' + afterText;
          setMessage(newText);

          setTimeout(() => {
            if (textareaRef.current) {
              const newPos = cursorPos + 3;
              textareaRef.current.setSelectionRange(newPos, newPos);
            }
          }, 0);
        }
      } else {
        e.preventDefault();
        e.stopPropagation();
        handleSend();
      }
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    setMessage(value);

    if (onTyping && value.length > 0) {
      onTyping();
    }

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }

    const textBeforeCursor = value.substring(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1);
      const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
      if ((charBeforeAt === " " || charBeforeAt === "\n" || lastAtIndex === 0) && !textAfterAt.includes(" ")) {
        setMentionOpen(true);
        setMentionStartIndex(lastAtIndex);
        setMentionSearch(textAfterAt.toLowerCase());
        setActiveMentionIndex(0);
        setTimeout(updateMentionPosition, 0);
      } else {
        setMentionOpen(false);
        setMentionStartIndex(null);
        setMentionPosition(null);
      }
    } else {
      setMentionOpen(false);
      setMentionStartIndex(null);
      setMentionPosition(null);
    }
  };

  const handleEmojiSelect = (emojiData: { emoji: string }) => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const beforeText = message.substring(0, start);
    const afterText = message.substring(end);

    const newText = `${beforeText}${emojiData.emoji}${afterText}`;
    setMessage(newText);
    setEmojiPickerOpen(false);

    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = start + emojiData.emoji.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const handleMentionSelect = (member: TeamMember) => {
    if (mentionStartIndex === null || !textareaRef.current) return;

    const displayName = member.full_name || member.email?.split("@")[0] || "user";
    const beforeMention = message.substring(0, mentionStartIndex);
    const cursorPos = textareaRef.current.selectionStart;
    const afterMention = message.substring(cursorPos);

    const newText = `${beforeMention}@${displayName} ${afterMention}`;
    setMessage(newText);
    setMentionOpen(false);
    setMentionStartIndex(null);
    setMentionPosition(null);

    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = beforeMention.length + displayName.length + 2;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const handleAtButtonClick = () => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const beforeText = message.substring(0, start);
    const afterText = message.substring(start);

    const newText = `${beforeText}@${afterText}`;
    setMessage(newText);
    setMentionStartIndex(start);
    setMentionSearch("");
    setMentionOpen(true);
    setActiveMentionIndex(0);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(start + 1, start + 1);
        updateMentionPosition();
      }
    }, 0);
  };

  const handleFileAttach = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const totalFiles = pendingFiles.length + files.length;
    if (totalFiles > MAX_FILES) {
      toast({
        title: "Too many files",
        description: `Maximum ${MAX_FILES} files allowed at once`,
        variant: "destructive",
      });
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    const validFiles: File[] = [];
    const newPreviews: string[] = [];

    for (const file of files) {
      if (file.size > maxSize) {
        toast({
          title: "File too large",
          description: `${file.name} exceeds 10MB limit`,
          variant: "destructive",
        });
        continue;
      }
      validFiles.push(file);

      if (file.type.startsWith("image/")) {
        newPreviews.push(URL.createObjectURL(file));
      } else {
        newPreviews.push("");
      }
    }

    if (validFiles.length > 0) {
      setPendingFiles(prev => [...prev, ...validFiles]);
      setFilePreviews(prev => [...prev, ...newPreviews]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length === 0) return;

    e.preventDefault();

    if (!canAttach) return;

    const totalFiles = pendingFiles.length + imageFiles.length;
    if (totalFiles > MAX_FILES) {
      toast({
        title: "Too many files",
        description: `Maximum ${MAX_FILES} files allowed at once`,
        variant: "destructive",
      });
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    const validFiles: File[] = [];
    const newPreviews: string[] = [];

    for (const file of imageFiles) {
      if (file.size > maxSize) {
        toast({
          title: "File too large",
          description: `${file.name} exceeds 10MB limit`,
          variant: "destructive",
        });
        continue;
      }
      validFiles.push(file);
      newPreviews.push(URL.createObjectURL(file));
    }

    if (validFiles.length > 0) {
      setPendingFiles(prev => [...prev, ...validFiles]);
      setFilePreviews(prev => [...prev, ...newPreviews]);
    }
  }, [pendingFiles, canAttach, toast]);

  const handleGifSelect = (gif: GifResult) => {
    if (!onSendGif) return;
    onSendGif({
      url: gif.url,
      width: gif.width,
      height: gif.height,
      previewUrl: gif.previewUrl,
      provider: gif.provider ?? "giphy",
      id: gif.id,
      title: gif.title,
    });
    setGifPickerOpen(false);

    // After sending a GIF, always move focus back to the textarea so
    // subsequent Enter presses affect the message input rather than
    // re-triggering the GIF button/popover.
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const filteredMembers = teamMembers.filter(member => {
    if (member.user_id === userId) return false;

    const name = member.full_name?.toLowerCase() || "";
    const email = member.email?.toLowerCase() || "";
    return name.includes(mentionSearch) || email.includes(mentionSearch);
  });

  const insertFormatting = (prefix: string, suffix: string = "") => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const selectedText = message.substring(start, end);
    const beforeText = message.substring(0, start);
    const afterText = message.substring(end);

    const newText = `${beforeText}${prefix}${selectedText}${suffix}${afterText}`;
    setMessage(newText);

    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = start + prefix.length + selectedText.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  if (!canSend) {
    return (
      <div className="px-4 pb-4 pt-2">
        <div className="rounded-xl border border-[#E4E7EB] bg-gray-50 px-4 py-3 text-center">
          <p className="text-[13px] text-gray-400">
            You don&apos;t have permission to send messages in this channel
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pb-4 pt-2">
      <div className={cn(
        "rounded-xl border border-[#E4E7EB] bg-white shadow-sm overflow-visible transition-shadow",
        isFocused && "ring-2 ring-primary/20 border-primary"
      )}>
        <div className="relative">
          {isVoiceRecording ? (
            <div className="px-3.5 py-3">
              <VoiceRecorderWidget
                uploading={voiceUploading}
                onRecordingComplete={async (blob, duration) => {
                  if (!onSendVoice) return;
                  setVoiceUploading(true);
                  try {
                    await onSendVoice(blob, duration);
                  } finally {
                    setVoiceUploading(false);
                    setIsVoiceRecording(false);
                  }
                }}
                onCancel={() => setIsVoiceRecording(false)}
              />
            </div>
          ) : (
            <Textarea
              ref={textareaRef}
              value={message}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder={`Message ${channelName}`}
              aria-autocomplete="list"
              aria-expanded={mentionOpen}
              aria-controls={mentionOpen ? "mention-listbox" : undefined}
              className="border-0 focus-visible:ring-0 bg-transparent px-3.5 py-3 min-h-[60px] max-h-[160px] resize-none shadow-none"
            />
          )}

          {mentionOpen && (
            <div
              id="mention-listbox-wrapper"
              className="absolute inset-x-2 bottom-full mb-2 z-20 max-h-72 rounded-lg border border-[#D1D5DB] bg-[#F3F4F6] text-gray-900 shadow-xl"
            >
              <Command>
                <CommandInput
                  placeholder="Search team members..."
                  value={mentionSearch}
                  onValueChange={setMentionSearch}
                  className="h-9 border-b border-[#D1D5DB] bg-transparent text-sm placeholder:text-muted-foreground"
                />
                <CommandList
                  id="mention-listbox"
                  role="listbox"
                  aria-label="Mention suggestions"
                  className="max-h-72 overflow-y-auto bg-transparent text-gray-900"
                >
                  <CommandEmpty className="text-sm text-gray-500 px-3 py-2">
                    No members found.
                  </CommandEmpty>
                  <CommandGroup
                    heading="Team Members"
                    className="text-xs font-medium text-gray-500 px-3 py-1"
                  >
                    {filteredMembers.map((member, index) => (
                      <CommandItem
                        key={member.user_id}
                        id={`mention-item-${index}`}
                        value={member.full_name || member.email || member.user_id}
                        onSelect={() => handleMentionSelect(member)}
                        className={cn(
                          "cursor-pointer px-3 py-1.5 text-sm flex items-center justify-between text-gray-900 bg-transparent",
                          index === activeMentionIndex &&
                          "bg-[#DBEAFE] border border-[#3B82F6] rounded-md"
                        )}
                        role="option"
                        aria-selected={index === activeMentionIndex}
                      >
                        <div className="flex items-center gap-2">
                          <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-medium">
                            {(member.full_name?.[0] || member.email?.[0] || "?").toUpperCase()}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">
                              {member.full_name || member.email?.split("@")[0]}
                            </span>
                            {member.full_name && member.email && (
                              <span className="text-xs text-muted-foreground">
                                {member.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </div>
          )}
        </div>

        {/* Pending file previews */}
        {pendingFiles.length > 0 && (
          <div className="px-3.5 pb-2 flex gap-2 flex-wrap">
            {pendingFiles.map((file, idx) => (
              <div key={idx} className="relative group/file">
                {filePreviews[idx] ? (
                  <img src={filePreviews[idx]} alt={file.name} className="h-16 w-16 object-cover rounded-lg border border-[#E4E7EB]" />
                ) : (
                  <div className="h-16 w-16 rounded-lg border border-[#E4E7EB] bg-gray-50 flex items-center justify-center">
                    <Paperclip className="h-4 w-4 text-gray-400" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-gray-800 text-white flex items-center justify-center opacity-0 group-hover/file:opacity-100 transition-opacity"
                >
                  <X className="h-3 w-3" />
                </button>
                <span className="text-[10px] text-gray-500 truncate block max-w-[64px] mt-0.5">{file.name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Rich text preview */}
        {message.trim() && /(\*\*.+?\*\*|\*.+?\*|`.+?`|^[-*]\s)/m.test(message) && (
          <div className="px-3 py-2 border-t border-[#E4E7EB] bg-gray-50/50">
            <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1">Preview</p>
            <div className="text-[14px] leading-[1.46] text-gray-700">
              {parseMarkdown(message, projectId)}
            </div>
          </div>
        )}

        {/* Toolbar footer (hidden when voice recording) */}
        <div className={cn(
          "flex items-center justify-between px-2 py-1.5 border-t border-[#E4E7EB] bg-gray-50/50",
          isVoiceRecording && "hidden",
        )}>
          <div className="flex items-center gap-0.5">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => insertFormatting("**", "**")}
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Bold</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => insertFormatting("*", "*")}
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Italic</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => insertFormatting("`", "`")}
                  >
                    <Code className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Code</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => {
                      if (!textareaRef.current) return;
                      const cursorPos = textareaRef.current.selectionStart;
                      const beforeText = message.substring(0, cursorPos);
                      const afterText = message.substring(cursorPos);

                      const needsNewline = cursorPos > 0 && beforeText[cursorPos - 1] !== '\n';
                      const prefix = needsNewline ? '\n- ' : '- ';

                      const newText = beforeText + prefix + afterText;
                      setMessage(newText);

                      setTimeout(() => {
                        if (textareaRef.current) {
                          const newPos = cursorPos + prefix.length;
                          textareaRef.current.focus();
                          textareaRef.current.setSelectionRange(newPos, newPos);
                        }
                      }, 0);
                    }}
                  >
                    <List className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>List</TooltipContent>
              </Tooltip>

              <div className="w-px h-4 bg-border mx-1" />

              <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        // When the emoji button is focused and Enter is pressed:
                        // - If there is sendable content, send the message.
                        // - Otherwise, prevent Radix from toggling the popover again.
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.stopPropagation();
                            if (hasTypedContent(message) || pendingFiles.length > 0) {
                              handleSend();
                            }
                          }
                        }}
                        onKeyUp={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.stopPropagation();
                          }
                        }}
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Emoji</TooltipContent>
                </Tooltip>
                <PopoverContent className="w-full p-0 border-0" align="start" sideOffset={8}>
                  <ChatEmojiPicker onEmojiClick={(emoji) => handleEmojiSelect({ emoji } as any)} />
                </PopoverContent>
              </Popover>

              {onSendGif && (
                <Popover
                  open={gifPickerOpen}
                  onOpenChange={(open) => {
                    setGifPickerOpen(open);
                    // When the GIF picker closes (via selection, Esc, or click
                    // outside), ensure focus is returned to the textarea so
                    // Enter cannot re-activate the GIF trigger button.
                    if (!open && textareaRef.current) {
                      textareaRef.current.focus();
                    }
                  }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Insert GIF"
                          // Match the emoji/mention buttons: when the GIF
                          // button is focused and Enter is pressed, either
                          // send the message (if there is content) or simply
                          // prevent Radix from toggling the popover again.
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              e.stopPropagation();
                              if (hasTypedContent(message) || pendingFiles.length > 0) {
                                handleSend();
                              }
                            }
                          }}
                          onKeyUp={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              e.stopPropagation();
                            }
                          }}
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                        </Button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent>GIF</TooltipContent>
                  </Tooltip>
                  <PopoverContent
                    className="w-full p-0 border-0"
                    align="start"
                    sideOffset={8}
                  >
                    <GifPicker
                      projectId={projectId}
                      onSelect={handleGifSelect}
                    />
                  </PopoverContent>
                </Popover>
              )}

              <Popover open={mentionOpen} onOpenChange={setMentionOpen}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={handleAtButtonClick}
                      aria-label="Mention someone"
                      aria-haspopup="listbox"
                      aria-expanded={mentionOpen}
                      // Same as emoji: if there's content, Enter should send;
                      // otherwise, don't let Radix toggle the popover again.
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          if (hasTypedContent(message) || pendingFiles.length > 0) {
                            handleSend();
                          }
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                    >
                      <AtSign className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Mention</TooltipContent>
                </Tooltip>
              </Popover>

              {canAttach && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={handleFileAttach}
                      disabled={uploading}
                    >
                      {uploading ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      ) : (
                        <Paperclip className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Attach file</TooltipContent>
                </Tooltip>
              )}

              {onSendVoice && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => setIsVoiceRecording(true)}
                      aria-label="Record voice note"
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Voice note</TooltipContent>
                </Tooltip>
              )}

              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileChange}
                accept="image/*"
              />
            </TooltipProvider>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-gray-400 hidden sm:inline">
              <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd> send
            </span>
            <Button
              onClick={handleSend}
              disabled={(!hasTypedContent(message) && pendingFiles.length === 0) || uploading}
              size="sm"
              className="h-7 px-3"
            >
              {uploading ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}