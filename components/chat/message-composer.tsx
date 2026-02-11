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
import { apiFetch, getAuthHeaders } from "@/lib/api-client";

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
  can?: (permission: string) => boolean;
}

export function MessageComposer({
  onSendMessage,
  onTyping,
  sending,
  channel,
  teamMembers = [],
  projectId,
  userId,
  can = () => true,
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
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const MAX_FILES = 10;
  const { toast } = useToast();

  const handleSend = async () => {
    const hasMessage = message.trim();
    const hasFiles = pendingFiles.length > 0;

    if (!hasMessage && !hasFiles) return;
    if (uploading) return;

    if (hasFiles) {
      setUploading(true);
      try {
        const authHeaders = await getAuthHeaders();
        for (const file of pendingFiles) {
          const formData = new FormData();
          formData.append("file", file);

          // Upload via Next.js API route (server uploads to B2; browser never touches B2)
          const response = await fetch(
            `/api/projects/${projectId}/chat/channels/${channel.id}/attachments`,
            {
              method: "POST",
              body: formData,
              headers: authHeaders,
            }
          );

          if (!response.ok) {
            let errorMessage = `Failed to upload ${file.name}`;
            const contentType = response.headers.get("Content-Type") ?? "";
            try {
              if (contentType.includes("application/json")) {
                const error = await response.json();
                errorMessage = error.error || errorMessage;
              } else {
                const text = await response.text();
                if (response.status === 403) {
                  errorMessage =
                    "Upload was rejected (403). File uploads may be blocked by your deployment—check CloudFront/WAF allows POST and multipart uploads.";
                } else if (text && !text.startsWith("<")) {
                  errorMessage = text.slice(0, 200);
                } else {
                  errorMessage = `Upload failed (${response.status}). ${errorMessage}`;
                }
              }
            } catch {
              if (response.status === 403) {
                errorMessage =
                  "Upload was rejected (403). File uploads may be blocked by your deployment—check CloudFront/WAF allows POST and multipart uploads.";
              } else {
                errorMessage = `Upload failed (${response.status}). ${errorMessage}`;
              }
            }
            throw new Error(errorMessage);
          }
        }

        clearPendingFiles();

        toast({
          title: "Files uploaded",
          description: `${pendingFiles.length} file(s) shared`,
        });

        setTimeout(() => textareaRef.current?.focus(), 0);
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

      // Refocus the textarea so the user can type the next message without clicking
      setTimeout(() => textareaRef.current?.focus(), 0);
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
    // Ctrl+Enter (or Cmd+Enter on Mac): always send, including in list mode
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
      return;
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
    const newCursorPos = start + prefix.length + selectedText.length;
    pendingSelectionRef.current = { start: newCursorPos, end: newCursorPos };
    setMessage(newText);
  };

  const handleBoldClick = () => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;

    // If there's a selection, use standard wrap behavior
    if (start !== end) {
      insertFormatting("**", "**");
      return;
    }

    const beforeCursor = message.substring(0, start);
    const afterCursor = message.substring(start);

    // Check if cursor is inside or adjacent to exactly "****" (4 asterisks)
    const beforeAsterisks = beforeCursor.match(/(\*+)$/)?.[1] ?? "";
    const afterAsterisks = afterCursor.match(/^(\*+)/)?.[1] ?? "";

    if (beforeAsterisks.length + afterAsterisks.length === 4) {
      // Toggle off: remove the ****
      const newMessage =
        beforeCursor.slice(0, -beforeAsterisks.length) +
        afterCursor.slice(afterAsterisks.length);
      const newCursorPos = start - beforeAsterisks.length;
      setMessage(newMessage);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 0);
    } else {
      // Toggle on: insert **** with cursor in the middle
      insertFormatting("**", "**");
    }
  };

  const handleItalicClick = () => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;

    // If there's a selection, use standard wrap behavior
    if (start !== end) {
      insertFormatting("*", "*");
      return;
    }

    const beforeCursor = message.substring(0, start);
    const afterCursor = message.substring(start);

    // Check if cursor is inside or adjacent to exactly "**" (2 asterisks for italic)
    const beforeAsterisks = beforeCursor.match(/(\*+)$/)?.[1] ?? "";
    const afterAsterisks = afterCursor.match(/^(\*+)/)?.[1] ?? "";

    if (beforeAsterisks.length + afterAsterisks.length === 2) {
      // Toggle off: remove the **
      const newMessage =
        beforeCursor.slice(0, -beforeAsterisks.length) +
        afterCursor.slice(afterAsterisks.length);
      const newCursorPos = start - beforeAsterisks.length;
      setMessage(newMessage);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 0);
    } else {
      // Toggle on: insert ** with cursor in the middle
      insertFormatting("*", "*");
    }
  };

  const handleCodeClick = () => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;

    // If there's a selection, wrap in backticks (inline code)
    if (start !== end) {
      insertFormatting("`", "`");
      return;
    }

    const beforeCursor = message.substring(0, start);
    const afterCursor = message.substring(start);

    // Toggle off: remove "``" when cursor is inside or adjacent to it
    if (beforeCursor.endsWith("`") && afterCursor.startsWith("`")) {
      const newMessage = beforeCursor.slice(0, -1) + afterCursor.slice(1);
      const newCursorPos = start - 1;
      setMessage(newMessage);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 0);
      return;
    }
    if (beforeCursor.endsWith("``")) {
      const newMessage = beforeCursor.slice(0, -2) + afterCursor;
      setMessage(newMessage);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(start - 2, start - 2);
        }
      }, 0);
      return;
    }
    if (afterCursor.startsWith("``")) {
      const newMessage = beforeCursor + afterCursor.slice(2);
      setMessage(newMessage);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(start, start);
        }
      }, 0);
      return;
    }

    // Toggle on: insert "``" with cursor between the two backticks
    const newText = `${beforeCursor}\`\`${afterCursor}`;
    const newCursorPos = start + 1;
    pendingSelectionRef.current = { start: newCursorPos, end: newCursorPos };
    setMessage(newText);
  };

  useEffect(() => {
    if (pendingSelectionRef.current && textareaRef.current) {
      const { start, end } = pendingSelectionRef.current;
      pendingSelectionRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(start, end);
    }
  }, [message]);

  const channelName = channel.type === 'dm'
    ? 'this conversation'
    : `#${channel.name}`;

  const canSendMessages = can("chat_send_messages");
  const canSendAttachments = can("chat_send_attachments");

  if (!canSendMessages) {
    return (
      <div className="bg-card/30 backdrop-blur-sm p-4">
        <div className="text-center text-muted-foreground text-sm py-2">
          You don't have permission to send messages in this channel.
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "bg-card/30 backdrop-blur-sm p-4 transition-all",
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleBoldClick}
              >
                <Bold className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Bold</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleItalicClick}
              >
                <Italic className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Italic</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleCodeClick}
              >
                <Code className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Code</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onMouseDown={(e) => e.preventDefault()}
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
            <TooltipContent>List (Enter for new item, Enter on empty to exit)</TooltipContent>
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
                    className="h-8 w-8"
                    onClick={handleAtButtonClick}
                  >
                    <AtSign className="h-4 w-4" />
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

          {canSendAttachments && (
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
              <TooltipContent>Attach file</TooltipContent>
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

      {/* Attached file previews */}
      {pendingFiles.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2 p-2 rounded-md bg-muted/50 border border-border/50">
          {pendingFiles.map((file, index) => (
            <div
              key={`${file.name}-${index}`}
              className="relative flex items-center gap-2 rounded-md border border-border bg-background overflow-hidden group"
            >
              {filePreviews[index] ? (
                <img
                  src={filePreviews[index]}
                  alt={file.name}
                  className="h-14 w-14 object-cover shrink-0"
                />
              ) : (
                <div className="h-14 w-14 shrink-0 flex items-center justify-center bg-muted text-muted-foreground">
                  <Paperclip className="h-5 w-5" />
                </div>
              )}
              <span className="text-sm truncate max-w-[120px] px-1" title={file.name}>
                {file.name}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 hover:bg-destructive hover:text-destructive-foreground"
                onClick={() => removeFile(index)}
                disabled={uploading}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Textarea
          ref={textareaRef}
          value={message}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={`Message ${channelName}`}
          className="min-h-[80px] max-h-[200px] resize-none bg-background/50 focus-visible:ring-1 focus-visible:ring-primary/20"
        />
        <Button
          onClick={handleSend}
          disabled={(!message.trim() && pendingFiles.length === 0) || uploading}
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

      {/* Helper Text */}
      <div className="mt-2 text-xs text-muted-foreground">
        <span className="font-medium">Enter</span> to send, <span className="font-medium">Shift + Enter</span> for new line, <span className="font-medium">Ctrl + Enter</span> to send from list
        {uploading && <span className="ml-2 text-primary">Uploading file...</span>}
        {sending && !uploading && <span className="ml-2 text-muted-foreground">Sending...</span>}
      </div>
    </div>
  );
}