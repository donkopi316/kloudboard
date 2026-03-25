"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Smile } from "lucide-react";
import { uploadBoardImage } from "@/lib/supabase/upload-board-image";
import { EmojiStyle, Categories } from "emoji-picker-react";

const EmojiPickerBase = dynamic(() => import("emoji-picker-react"), { ssr: false });

interface CreateBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: (boardId: string) => void;
}

export function CreateBoardModal({
  open,
  onOpenChange,
  projectId,
  onSuccess,
}: CreateBoardModalProps) {
  const supabase = createClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [color, setColor] = useState("#4F46E5");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const { toast } = useToast();

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const accessToken = session?.access_token;
    if (!accessToken) return {};

    return { Authorization: `Bearer ${accessToken}` };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Board name is required",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';

      const res = await fetch(`${baseUrl}/projects/${projectId}/boards`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          color: color || undefined,
          image_url: imageUrl || undefined,
          emoji: emoji || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        toast({
          title: "Success",
          description: "Board created",
        });
        setName("");
        setDescription("");
        setColor("#4F46E5");
        setImageUrl(null);
        setEmoji(null);
        onOpenChange(false);
        onSuccess(data.board?.id || data.id);
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to create board",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create board",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setName("");
      setDescription("");
      setColor("#4F46E5");
      setImageUrl(null);
      setEmoji(null);
    }
    onOpenChange(newOpen);
  };

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const { url } = await uploadBoardImage(file);
      setImageUrl(url);
      toast({
        title: "Image uploaded",
        description: "Your board cover image has been uploaded.",
      });
    } catch (error: any) {
      console.error("Failed to upload board image:", error);
      toast({
        title: "Image upload failed",
        description: error?.message || "There was a problem uploading the image.",
        variant: "destructive",
      });
      setImageUrl(null);
    } finally {
      setUploadingImage(false);
      // Reset the input so user can select the same file again if needed
      event.target.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>New Board</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="boardName" className="text-sm font-medium">
              Board Name
            </Label>
            <Input
              id="boardName"
              placeholder="e.g., Sprint 1, Marketing, Q1 Projects"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              autoFocus
              className="bg-input h-10"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="boardDescription" className="text-sm font-medium">
              Description
              <span className="text-gray-400 font-normal ml-1">(optional)</span>
            </Label>
            <Textarea
              id="boardDescription"
              placeholder="What is this board for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={loading}
              className="bg-input min-h-[80px] resize-none"
            />
          </div>

          {/* Visual settings */}
          <div className="space-y-3">
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Board emoji <span className="text-gray-400 font-normal ml-1">(optional)</span>
              </Label>
              <div className="flex items-center gap-2">
                <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loading}
                      className="h-9 w-9 p-0 shrink-0"
                    >
                      {emoji ? (
                        <span className="text-lg leading-none">{emoji}</span>
                      ) : (
                        <Smile className="h-4 w-4 text-gray-400" />
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-auto p-0 border-0 shadow-lg overscroll-contain"
                    align="start"
                    onWheelCapture={(e) => e.stopPropagation()}
                  >
                    <EmojiPickerBase
                      onEmojiClick={(data) => {
                        setEmoji(data.emoji);
                        setEmojiOpen(false);
                      }}
                      width={320}
                      height={360}
                      searchPlaceHolder="Search emoji"
                      previewConfig={{ showPreview: false }}
                      emojiStyle={EmojiStyle.NATIVE}
                      skinTonesDisabled
                      categories={[
                        { category: Categories.SUGGESTED, name: "Frequently Used" },
                        { category: Categories.SMILEYS_PEOPLE, name: "Smileys" },
                        { category: Categories.OBJECTS, name: "Objects" },
                        { category: Categories.SYMBOLS, name: "Symbols" },
                      ]}
                    />
                  </PopoverContent>
                </Popover>
                {emoji && (
                  <button
                    type="button"
                    onClick={() => setEmoji(null)}
                    className="text-xs text-gray-500 hover:text-gray-700 underline"
                    disabled={loading}
                  >
                    Clear
                  </button>
                )}
                <span className="text-xs text-gray-500">
                  Shown in the board list and selector.
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">Board color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  disabled={loading}
                  className="h-8 w-8 rounded-md border border-gray-200 bg-transparent cursor-pointer"
                  aria-label="Board color"
                />
                <span className="text-xs text-gray-500">
                  Used for accents and activity tags.
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="boardImage" className="text-sm font-medium">
                Cover image <span className="text-gray-400 font-normal ml-1">(optional)</span>
              </Label>
              <div className="space-y-2">
                <input
                  id="boardImage"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageChange}
                  disabled={loading || uploadingImage}
                  className="block w-full text-xs text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-gray-900 file:text-white hover:file:bg-gray-800 file:cursor-pointer"
                />
                {imageUrl && (
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-16 rounded-md overflow-hidden bg-gray-100 border border-gray-200">
                      <img
                        src={imageUrl}
                        alt="Board cover preview"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      className="text-xs text-gray-500 hover:text-gray-700 underline"
                      disabled={loading}
                    >
                      Remove image
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || uploadingImage || !name.trim()}
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              {(loading || uploadingImage) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {uploadingImage ? "Uploading..." : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
