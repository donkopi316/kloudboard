"use client";

import { useState, useRef, KeyboardEvent, useEffect, ChangeEvent } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { getChatBackendBase } from "@/lib/chat-api";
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
  X,
  File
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

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileTypeLabel(file: File): string {
  const ext = file.name.split(".").pop()?.toUpperCase() || "";
  if (ext) return ext;
  const mime = file.type.split("/")[0];
  if (mime === "image") return "Image";
  return "File";
}

function truncateFileName(name: string, maxLen: number = 28): string {
  if (name.length <= maxLen) return name;
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
  const base = name.slice(0, name.length - ext.length);
  const keep = maxLen - ext.length - 3;
  return keep > 0 ? `${base.slice(0, keep)}...${ext}` : name.slice(0, maxLen - 3) + "...";
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
}

/** Minimal shape of a message returned by the attachments API (createMessageForProject) */
export type UploadedMessagePayload = {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  attachments?: string[];
  created_at: string;
  updated_at?: string;
  is_edited?: boolean;
  is_deleted?: boolean;
  parent_id?: string | null;
};

interface MessageComposerProps {
  onSendMessage: (content: string) => void;
  onTyping?: () => void;
  /** Called when file uploads succeed; receives created messages so the room can add them to the list */
  onFilesUploaded?: (messages: UploadedMessagePayload[]) => void;
  sending: boolean;
  channel: ChatChannelWithMembers;
  teamMembers?: TeamMember[];
  projectId: string;
  userId: string;
}

export function MessageComposer({
  onSendMessage,
  onTyping,
  onFilesUploaded,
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
  const supabase = createClient();

  const handleSend = async (e?: React.MouseEvent | React.FormEvent) => {
    // Prevent any form submission or default behavior
    if (e) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopImmediatePropagation?.();
    }

    const hasMessage = message.trim();
    const hasFiles = pendingFiles.length > 0;

    if (!hasMessage && !hasFiles) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (sending || uploading) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    if (hasFiles) {
      setUploading(true);
      const fileCount = pendingFiles.length;
      try {
        const session = await supabase.auth.getSession();
        const accessToken = session.data.session?.access_token;
        if (!accessToken) {
          toast({
            title: "Upload failed",
            description: "You must be signed in to upload files.",
            variant: "destructive",
          });
          setUploading(false);
          return;
        }

        const base = getChatBackendBase();
        const attachmentsUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/attachments`;
        const createdMessages: UploadedMessagePayload[] = [];

        for (const file of pendingFiles) {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch(attachmentsUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            body: formData,
          });

          if (!response.ok) {
            const text = await response.text();
            let errorMessage = `Failed to upload ${file.name}`;
            try {
              const err = JSON.parse(text);
              errorMessage = err.error || err.message || errorMessage;
            } catch {
              if (text) errorMessage = text;
            }
            throw new Error(errorMessage);
          }

          const result = await response.json();
          const raw = result?.data ?? result;
          const created = raw?.data ?? raw;
          if (created && typeof created.id === "string") {
            const msg: UploadedMessagePayload = {
              id: created.id,
              channel_id: created.channel_id ?? channel?.id,
              user_id: created.user_id ?? userId,
              content: created.content ?? "",
              created_at: created.created_at,
              updated_at: created.updated_at,
              is_edited: created.is_edited,
              is_deleted: created.is_deleted,
              parent_id: created.parent_id ?? null,
              attachments: Array.isArray(created.attachments)
                ? created.attachments
                : typeof created.attachments === "string"
                  ? (() => {
                    try {
                      const parsed = JSON.parse(created.attachments);
                      return Array.isArray(parsed) ? parsed : [];
                    } catch {
                      return [];
                    }
                  })()
                  : [],
            };
            createdMessages.push(msg);
          }
        }

        clearPendingFiles();

        if (createdMessages.length > 0 && onFilesUploaded) {
          onFilesUploaded(createdMessages);
        }

        toast({
          title: "Files uploaded",
          description: `${fileCount} file(s) shared`,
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
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 0);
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
        e.stopPropagation();
        handleSend(e);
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

  const insertCodeBlock = () => {
    if (!textareaRef.current) return;
    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const hasSelection = start !== end;
    if (hasSelection) {
      insertFormatting("`", "`");
      return;
    }
    // No selection: insert `` at cursor (1 press = ``, 2 = ````, 3 = ``````)
    const beforeText = message.substring(0, start);
    const afterText = message.substring(end);
    const pair = "``";
    const newText = `${beforeText}${pair}${afterText}`;
    setMessage(newText);
    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = start + 1; // between the two backticks
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const channelName = channel.type === 'dm'
    ? 'this conversation'
    : `#${channel.name}`;

  return (
    <div className={cn(
      "border-t border-[#e2e5e9] bg-card/30 backdrop-blur-sm p-4 transition-all",
      isFocused && "bg-card/80"
    )}>
      <div className="flex items-center gap-1 mb-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => insertFormatting("**", "**")}
              >
                <Bold className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Bold</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => insertFormatting("*", "*")}
              >
                <Italic className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Italic</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={insertCodeBlock}
              >
                <Code className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Code</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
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
                <List className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">List (Enter for new item, Enter on empty to exit)</TooltipContent>
          </Tooltip>

          <div className="w-px h-6 bg-border mx-1" />

          <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                  >
                    <Smile className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Emoji</TooltipContent>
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
                    className="h-8 w-8"
                    onClick={handleAtButtonClick}
                  >
                    <AtSign className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Mention</TooltipContent>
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
                className="h-8 w-8"
                onClick={handleFileAttach}
                disabled={uploading}
              >
                {uploading ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#f2f2f2] text-[#1a1a1a] font-bold">Attach file</TooltipContent>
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

      <div className="flex flex-col gap-2 w-full">
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pendingFiles.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#e2e5e9] bg-muted/30 px-2 py-1.5 pr-1 min-w-0 max-w-[280px]"
              >
                <div className="flex-shrink-0 w-9 h-9 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                  {filePreviews[index] ? (
                    <img
                      src={filePreviews[index]}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <File className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex flex-col min-w-0 flex-1 py-0.5">
                  <span className="text-sm font-medium text-foreground truncate">
                    {truncateFileName(file.name)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {getFileTypeLabel(file)} {formatFileSize(file.size)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 flex-shrink-0 rounded-full hover:bg-muted"
                  onClick={() => removeFile(index)}
                  aria-label="Remove file"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            value={message}
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder={`Message ${channelName}`}
            className="min-h-[80px] max-h-[200px] resize-none flex-1 bg-background/50 border border-[#e2e5e9] focus-visible:ring-1 focus-visible:ring-primary/20"
          />
          <Button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSend(e);
            }}
            disabled={(!message.trim() && pendingFiles.length === 0) || sending || uploading}
            size="icon"
            className="h-10 w-10 flex-shrink-0"
          >
            {uploading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Helper Text */}
      <div className="mt-2 text-xs text-muted-foreground">
        <span className="font-medium">Enter</span> to send, <span className="font-medium">Shift + Enter</span> for new line
        {uploading && <span className="ml-2 text-primary">Uploading file...</span>}
      </div>
    </div>
  );
}