"use client";

import { useState, useRef, KeyboardEvent, useEffect, ChangeEvent } from "react";
import dynamic from "next/dynamic";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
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
  X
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

const EmojiPicker = dynamic(
  () => import("emoji-picker-react"),
  { ssr: false, loading: () => <div className="w-[320px] h-[400px] flex items-center justify-center">Loading...</div> }
);

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
}

interface MessageComposerProps {
  onSendMessage: (content: string) => void;
  onTyping?: () => void;
  sending: boolean;
  channel: ChatChannelWithMembers;
  teamMembers?: TeamMember[];
  projectId: string;
  userId: string;
}

export function MessageComposer({
  onSendMessage,
  onTyping,
  sending,
  channel,
  teamMembers = [],
  projectId,
  userId,
}: MessageComposerProps) {
  const [message, setMessage] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const MAX_FILES = 10;
  const { toast } = useToast();

  const handleSend = async () => {
    const hasMessage = message.trim();
    const hasFiles = pendingFiles.length > 0;

    if (!hasMessage && !hasFiles) return;
    if (sending || uploading) return;

    if (hasFiles) {
      setUploading(true);
      try {
        for (const file of pendingFiles) {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch(
            `/api/projects/${projectId}/chat/channels/${channel.id}/attachments`,
            {
              method: "POST",
              body: formData,
            }
          );

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || `Failed to upload ${file.name}`);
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

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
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

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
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
      } else {
        setMentionOpen(false);
        setMentionStartIndex(null);
      }
    } else {
      setMentionOpen(false);
      setMentionStartIndex(null);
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

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(start + 1, start + 1);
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

  const channelName = channel.type === 'dm'
    ? 'this conversation'
    : `#${channel.name}`;

  return (
    <div className="px-4 pb-4 pt-2">
      <div className={cn(
        "rounded-xl border border-[#E4E7EB] bg-white shadow-sm overflow-hidden transition-shadow",
        isFocused && "ring-2 ring-primary/20 border-primary"
      )}>
        <Textarea
          ref={textareaRef}
          value={message}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={`Message ${channelName}`}
          className="border-0 focus-visible:ring-0 bg-transparent px-3.5 py-3 min-h-[60px] max-h-[160px] resize-none shadow-none"
          disabled={sending}
        />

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

        {/* Toolbar footer */}
        <div className="flex items-center justify-between px-2 py-1.5 border-t border-[#E4E7EB] bg-gray-50/50">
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
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Emoji</TooltipContent>
                </Tooltip>
                <PopoverContent className="w-full p-0 border-0" align="start" sideOffset={8}>
                  <EmojiPicker
                    onEmojiClick={handleEmojiSelect}
                    width={320}
                    height={400}
                    searchPlaceHolder="Search emoji..."
                    previewConfig={{ showPreview: false }}
                  />
                </PopoverContent>
              </Popover>

              <Popover open={mentionOpen} onOpenChange={setMentionOpen}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={handleAtButtonClick}
                      >
                        <AtSign className="h-3.5 w-3.5" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Mention</TooltipContent>
                </Tooltip>
                <PopoverContent className="w-64 p-0" align="start" sideOffset={8}>
                  <Command>
                    <CommandInput placeholder="Search team members..." value={mentionSearch} onValueChange={setMentionSearch} />
                    <CommandList>
                      <CommandEmpty>No members found.</CommandEmpty>
                      <CommandGroup heading="Team Members">
                        {filteredMembers.map((member) => (
                          <CommandItem
                            key={member.user_id}
                            value={member.full_name || member.email || member.user_id}
                            onSelect={() => handleMentionSelect(member)}
                            className="cursor-pointer"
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
                </PopoverContent>
              </Popover>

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
              disabled={(!message.trim() && pendingFiles.length === 0) || sending || uploading}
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