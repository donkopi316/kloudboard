"use client";

import { useEditor, EditorContent, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import { ResizableImage } from "@/lib/tiptap/resizable-image";
import { ImageToolbar } from "@/components/drive/resizable-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import FontFamily from "@tiptap/extension-font-family";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { FontSizeExtension } from "@/lib/tiptap/font-size";
import { LineHeightExtension } from "@/lib/tiptap/line-height";
import { Comment } from "@/lib/tiptap/comment";
import { CommentBubble } from "@/components/drive/comment-bubble";
import { CommentCard, CommentCardRef } from "@/components/drive/comment-card";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Code,
  Undo,
  Redo,
  Link as LinkIcon,
  Image as ImageIcon,
  Highlighter,
  Minus,
  Plus,
  ChevronDown,
  Table as TableIcon,
  Type,
  Printer,
  RemoveFormatting,
  ListCollapse,
  Loader2,
} from "lucide-react";

interface DocumentEditorProps {
  initialContent?: any;
  onSave?: (content: any) => Promise<void>;
  onSaveStatusChange?: (
    status: "idle" | "pending" | "saving" | "saved" | "error",
  ) => void;
  documentId?: string;
  currentUserId?: string;
}

const FONT_FAMILIES = [
  { name: "Arial", value: "Arial" },
  { name: "Times New Roman", value: "Times New Roman" },
  { name: "Georgia", value: "Georgia" },
  { name: "Courier New", value: "Courier New" },
  { name: "Verdana", value: "Verdana" },
  { name: "Trebuchet MS", value: "Trebuchet MS" },
  { name: "Comic Sans MS", value: "Comic Sans MS" },
  { name: "Impact", value: "Impact" },
];

const LINE_HEIGHTS = [
  { label: "Single", value: "1" },
  { label: "1.15", value: "1.15" },
  { label: "1.5", value: "1.5" },
  { label: "Double", value: "2" },
];

const COLORS = [
  "#000000",
  "#434343",
  "#666666",
  "#999999",
  "#b7b7b7",
  "#cccccc",
  "#d9d9d9",
  "#efefef",
  "#f3f3f3",
  "#ffffff",
  "#980000",
  "#ff0000",
  "#ff9900",
  "#ffff00",
  "#00ff00",
  "#00ffff",
  "#4a86e8",
  "#0000ff",
  "#9900ff",
  "#ff00ff",
  "#e6b8af",
  "#f4cccc",
  "#fce5cd",
  "#fff2cc",
  "#d9ead3",
  "#d0e0e3",
  "#c9daf8",
  "#cfe2f3",
  "#d9d2e9",
  "#ead1dc",
  "#dd7e6b",
  "#ea9999",
  "#f9cb9c",
  "#ffe599",
  "#b6d7a8",
  "#a2c4c9",
  "#a4c2f4",
  "#9fc5e8",
  "#b4a7d6",
  "#d5a6bd",
  "#cc4125",
  "#e06666",
  "#f6b26b",
  "#ffd966",
  "#93c47d",
  "#76a5af",
  "#6d9eeb",
  "#6fa8dc",
  "#8e7cc3",
  "#c27ba0",
  "#a61c00",
  "#cc0000",
  "#e69138",
  "#f1c232",
  "#6aa84f",
  "#45818e",
  "#3c78d8",
  "#3d85c6",
  "#674ea7",
  "#a64d79",
  "#85200c",
  "#990000",
  "#b45f06",
  "#bf9000",
  "#38761d",
  "#134f5c",
  "#1155cc",
  "#0b5394",
  "#351c75",
  "#741b47",
  "#5b0f00",
  "#660000",
  "#783f04",
  "#7f6000",
  "#274e13",
  "#0c343d",
  "#1c4587",
  "#073763",
  "#20124d",
  "#4c1130",
];

export function DocumentEditor({
  initialContent,
  onSave,
  onSaveStatusChange,
  documentId,
  currentUserId,
}: DocumentEditorProps) {
  const [fontSize, setFontSize] = useState(16);
  const [inputFontSize, setInputFontSize] = useState("16");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [selectedImageElement, setSelectedImageElement] =
    useState<HTMLImageElement | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasUnsavedChanges = useRef(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const commentCardRef = useRef<CommentCardRef>(null);
  const { toast } = useToast();

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        HTMLAttributes: { class: "text-blue-600 underline cursor-pointer" },
      }),
      ResizableImage.configure({
        HTMLAttributes: { class: "max-w-full rounded-lg" },
        allowBase64: true,
      }),
      Placeholder.configure({ placeholder: "Start typing..." }),
      TextStyle,
      Color,
      FontFamily,
      FontSizeExtension,
      LineHeightExtension.configure({
        types: ["heading", "paragraph"],
        defaultLineHeight: "1.5",
      }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Comment,
    ],
    content: initialContent || {
      type: "doc",
      content: [{ type: "paragraph" }],
    },
    autofocus: true,
    editorProps: {
      attributes: {
        class: "focus:outline-none min-h-[1000px] px-[72px] py-[72px]",
      },
    },
    onUpdate: ({ editor }) => {
      hasUnsavedChanges.current = true;
      onSaveStatusChange?.("pending");

      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(async () => {
        onSaveStatusChange?.("saving");
        try {
          await onSave?.(editor.getJSON());
          hasUnsavedChanges.current = false;
          onSaveStatusChange?.("saved");
        } catch {
          onSaveStatusChange?.("error");
        }
      }, 800);
    },
    onSelectionUpdate: ({ editor }) => {
      const attrs = editor.getAttributes("textStyle");
      if (attrs.fontSize) {
        const size = parseInt(attrs.fontSize.replace("px", ""));
        if (!isNaN(size)) {
          setFontSize(size);
          setInputFontSize(size.toString());
        }
      }
    },
  });

  const uploadImage = useCallback(
    async (file: File): Promise<string | null> => {
      if (!file.type.startsWith("image/")) {
        toast({
          title: "Invalid file type",
          description: "Please select an image file",
          variant: "destructive",
        });
        return null;
      }

      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Image must be less than 10MB",
          variant: "destructive",
        });
        return null;
      }

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents/images", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Upload failed");
      }

      const { url } = await response.json();
      return url;
    },
    [toast],
  );

  useEffect(() => {
    if (!editor) return;

    const handlePaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          event.preventDefault();
          const file = item.getAsFile();
          if (!file) continue;

          setIsUploadingImage(true);
          try {
            const url = await uploadImage(file);
            if (url) {
              editor.chain().focus().setImage({ src: url, width: 400 }).run();
              toast({
                title: "Image pasted",
                description: "Image added to document",
              });
            }
          } catch (error) {
            console.error("Paste image error:", error);
            toast({
              title: "Paste failed",
              description: "Could not paste image.",
              variant: "destructive",
            });
          } finally {
            setIsUploadingImage(false);
          }
          break;
        }
      }
    };

    const editorElement = editor.view.dom;
    editorElement.addEventListener("paste", handlePaste);

    return () => {
      editorElement.removeEventListener("paste", handlePaste);
    };
  }, [editor, uploadImage, toast]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges.current) {
        e.preventDefault();
        e.returnValue =
          "You have unsaved changes. Are you sure you want to leave?";
        return e.returnValue;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const updateFontSize = useCallback(
    (newSize: number) => {
      if (!editor) return;
      const clampedSize = Math.max(8, Math.min(96, newSize));
      setFontSize(clampedSize);
      setInputFontSize(clampedSize.toString());
      editor.chain().focus().setFontSize(`${clampedSize}px`).run();
    },
    [editor],
  );

  const setLink = useCallback(() => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("URL", previousUrl);
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  const handleImageUpload = useCallback(
    async (file: File) => {
      if (!editor) return;

      setIsUploadingImage(true);
      try {
        const url = await uploadImage(file);
        if (url) {
          editor.chain().focus().setImage({ src: url, width: 400 }).run();
          toast({
            title: "Image uploaded",
            description: "Image added to document",
          });
        }
      } catch (error) {
        console.error("Image upload error:", error);
        toast({
          title: "Upload failed",
          description:
            error instanceof Error ? error.message : "Could not upload image.",
          variant: "destructive",
        });
      } finally {
        setIsUploadingImage(false);
      }
    },
    [editor, uploadImage, toast],
  );

  const triggerImageUpload = useCallback(() => {
    imageInputRef.current?.click();
  }, []);

  const insertTable = useCallback(() => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run();
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === "IMG") {
        setSelectedImageElement(target as HTMLImageElement);
      }
    };

    editor.view.dom.addEventListener("click", handleClick);
    return () => editor.view.dom.removeEventListener("click", handleClick);
  }, [editor]);

  if (!editor) return null;

  const currentFontFamily =
    editor.getAttributes("textStyle").fontFamily || "Arial";
  const currentHeading = editor.isActive("heading", { level: 1 })
    ? "Heading 1"
    : editor.isActive("heading", { level: 2 })
      ? "Heading 2"
      : editor.isActive("heading", { level: 3 })
        ? "Heading 3"
        : "Normal";

  const ToolbarButton = ({
    onClick,
    isActive = false,
    disabled = false,
    children,
    title,
  }: {
    onClick: () => void;
    isActive?: boolean;
    disabled?: boolean;
    children: React.ReactNode;
    title?: string;
  }) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "h-7 min-w-7 px-1.5 flex items-center justify-center rounded-md hover:bg-gray-900/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors",
        isActive && "bg-gray-900/[0.08] text-gray-900",
      )}
    >
      {children}
    </button>
  );

  return (
    <div className="flex flex-col h-full">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImageUpload(e.target.files[0]);
          }
        }}
      />
      {/* Toolbar wrapper for correct JSX structure */}
      <div className="flex flex-wrap items-center gap-0.5 px-3 py-1 border-b border-[#E4E7EB] bg-white/80 backdrop-blur-sm">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 w-28 flex items-center justify-between rounded-md hover:bg-gray-900/[0.06] px-2 text-[13px] text-gray-700"
            >
              <span
                className="truncate"
                style={{ fontFamily: currentFontFamily }}
              >
                {currentFontFamily}
              </span>
              <ChevronDown className="size-3 shrink-0 ml-1 text-gray-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-40">
            {FONT_FAMILIES.map((font) => (
              <DropdownMenuItem
                key={font.value}
                onSelect={() =>
                  editor.chain().focus().setFontFamily(font.value).run()
                }
                style={{ fontFamily: font.value }}
                className={cn(
                  currentFontFamily === font.value && "bg-gray-100",
                )}
              >
                {font.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 min-w-[5.5rem] flex items-center justify-between rounded-md hover:bg-gray-900/[0.06] px-2 text-[13px] text-gray-700"
            >
              <span className="truncate">{currentHeading}</span>
              <ChevronDown className="size-3 shrink-0 ml-1 text-gray-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => editor.chain().focus().setParagraph().run()}
            >
              Normal
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().toggleHeading({ level: 1 }).run()
              }
              className="text-2xl font-bold"
            >
              Heading 1
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              }
              className="text-xl font-bold"
            >
              Heading 2
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().toggleHeading({ level: 3 }).run()
              }
              className="text-lg font-bold"
            >
              Heading 3
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <div
          className="flex items-center h-7 rounded-md border border-gray-200/80 overflow-hidden"
          onMouseDown={(e) =>
            e.target === e.currentTarget && e.preventDefault()
          }
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => updateFontSize(fontSize - 1)}
            title="Decrease font size"
            className="h-full px-1 flex items-center justify-center hover:bg-gray-900/[0.06] transition-colors"
          >
            <Minus className="size-3 text-gray-500" />
          </button>
          <input
            type="text"
            value={inputFontSize}
            onChange={(e) => setInputFontSize(e.target.value)}
            onBlur={() => {
              updateFontSize(parseInt(inputFontSize) || 16);
              editor.commands.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                updateFontSize(parseInt(inputFontSize) || 16);
                editor.commands.focus();
              }
            }}
            className="h-full w-8 text-[13px] text-center border-x border-gray-200/80 bg-transparent focus:outline-none text-gray-700"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => updateFontSize(fontSize + 1)}
            title="Increase font size"
            className="h-full px-1 flex items-center justify-center hover:bg-gray-900/[0.06] transition-colors"
          >
            <Plus className="size-3 text-gray-500" />
          </button>
        </div>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().toggleBold().run()}
          isActive={!!editor && editor.isActive("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().toggleItalic().run()}
          isActive={!!editor && editor.isActive("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleUnderline().run()
          }
          isActive={!!editor && editor.isActive("underline")}
          title="Underline (Ctrl+U)"
        >
          <UnderlineIcon className="size-4" />
        </ToolbarButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 min-w-7 flex flex-col items-center justify-center rounded-md hover:bg-gray-900/[0.06] px-1 gap-0.5"
            >
              <Type className="size-3.5" />
              <div
                className="h-0.5 w-3.5 rounded-full"
                style={{
                  backgroundColor:
                    editor.getAttributes("textStyle").color || "#000",
                }}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="p-2 w-auto">
            <div className="grid grid-cols-10 gap-1">
              {COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().setColor(color).run();
                  }}
                  className="h-5 w-5 rounded-md border border-black/[0.06] hover:scale-110 hover:shadow-sm transition-all cursor-pointer"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 min-w-7 flex items-center justify-center rounded-md hover:bg-gray-900/[0.06] px-1"
            >
              <Highlighter className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="p-2 w-auto">
            <div className="grid grid-cols-10 gap-1">
              {COLORS.slice(0, 20).map((color) => (
                <button
                  type="button"
                  key={color}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().toggleHighlight({ color }).run();
                  }}
                  className="h-5 w-5 rounded-md border border-black/[0.06] hover:scale-110 hover:shadow-sm transition-all cursor-pointer"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <ToolbarButton
          onClick={setLink}
          isActive={!!editor && editor.isActive("link")}
          title="Insert link (Ctrl+K)"
        >
          <LinkIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={triggerImageUpload}
          disabled={isUploadingImage}
          title="Insert image"
        >
          {isUploadingImage ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ImageIcon className="size-4" />
          )}
        </ToolbarButton>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 min-w-7 flex items-center justify-center rounded-md hover:bg-gray-900/[0.06] px-1"
            >
              <AlignLeft className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => editor.chain().focus().setTextAlign("left").run()}
            >
              <AlignLeft className="size-4 mr-2" /> Left
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().setTextAlign("center").run()
              }
            >
              <AlignCenter className="size-4 mr-2" /> Center
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().setTextAlign("right").run()
              }
            >
              <AlignRight className="size-4 mr-2" /> Right
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                editor.chain().focus().setTextAlign("justify").run()
              }
            >
              <AlignJustify className="size-4 mr-2" /> Justify
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="h-7 min-w-7 flex items-center justify-center rounded-md hover:bg-gray-900/[0.06] px-1"
              title="Line spacing"
            >
              <ListCollapse className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {LINE_HEIGHTS.map((lh) => (
              <DropdownMenuItem
                key={lh.value}
                onSelect={() =>
                  editor.chain().focus().setLineHeight(lh.value).run()
                }
              >
                {lh.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleBulletList().run()
          }
          isActive={!!editor && editor.isActive("bulletList")}
          title="Bullet list"
        >
          <List className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleOrderedList().run()
          }
          isActive={!!editor && editor.isActive("orderedList")}
          title="Numbered list"
        >
          <ListOrdered className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleTaskList().run()
          }
          isActive={!!editor && editor.isActive("taskList")}
          title="Checklist"
        >
          <ListTodo className="size-4" />
        </ToolbarButton>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <ToolbarButton onClick={insertTable} title="Insert table">
          <TableIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleBlockquote().run()
          }
          isActive={!!editor && editor.isActive("blockquote")}
          title="Quote"
        >
          <Quote className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleCodeBlock().run()
          }
          isActive={!!editor && editor.isActive("codeBlock")}
          title="Code block"
        >
          <Code className="size-4" />
        </ToolbarButton>
        <Separator orientation="vertical" className="h-4 bg-gray-200/80 mx-1" />
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().unsetAllMarks().run()}
          title="Clear formatting"
        >
          <RemoveFormatting className="size-4" />
        </ToolbarButton>
      </div>
      <div
        ref={editorContainerRef}
        className="flex-1 overflow-auto bg-[#f7f8fa] px-4 py-10 print:p-0 print:bg-white relative"
      >
        <div className="max-w-204 mx-auto bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.03),0_2px_8px_rgba(0,0,0,0.04)] rounded-lg min-h-264 print:shadow-none print:border-0 relative overflow-visible">
          <EditorContent editor={editor} />
          {documentId && currentUserId && (
            <CommentBubble
              editor={editor as any}
              documentId={documentId as string}
              currentUserId={currentUserId as string}
              onCommentCreated={(comment, element) => {
                commentCardRef.current?.showComment(comment, element);
              }}
            />
          )}
          {documentId && currentUserId && (
            <CommentCard
              ref={commentCardRef}
              editor={editor as any}
              documentId={documentId as string}
              currentUserId={currentUserId as string}
            />
          )}
        </div>
      </div>
      <BubbleMenu
        editor={editor}
        tippyOptions={{ duration: 100 }}
        className="bg-white shadow-lg shadow-black/[0.08] rounded-xl border border-gray-200/60 px-1.5 py-1 flex items-center gap-0.5"
        shouldShow={({ editor }) => {
          if (editor.isActive("image")) return false;
          const { from, to } = editor.state.selection;
          return from !== to;
        }}
      >
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().toggleBold().run()}
          isActive={!!editor && editor.isActive("bold")}
        >
          {" "}
          <Bold className="size-4" />{" "}
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().toggleItalic().run()}
          isActive={!!editor && editor.isActive("italic")}
        >
          {" "}
          <Italic className="size-4" />{" "}
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor && editor.chain().focus().toggleUnderline().run()
          }
          isActive={!!editor && editor.isActive("underline")}
        >
          {" "}
          <UnderlineIcon className="size-4" />{" "}
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor && editor.chain().focus().toggleStrike().run()}
          isActive={!!editor && editor.isActive("strike")}
        >
          {" "}
          <Strikethrough className="size-4" />{" "}
        </ToolbarButton>
        <Separator orientation="vertical" className="h-5 mx-0.5" />
        <ToolbarButton
          onClick={setLink}
          isActive={!!editor && editor.isActive("link")}
        >
          {" "}
          <LinkIcon className="size-4" />{" "}
        </ToolbarButton>
      </BubbleMenu>
      <style jsx global>{`
        .ProseMirror {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 15px;
          line-height: 1.65;
          color: #1a1a1a;
          -webkit-font-smoothing: antialiased;
        }
        .ProseMirror p.is-editor-empty:first-child::before {
          color: #c9cfd6;
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
        }
        .ProseMirror:focus {
          outline: none;
        }
        .ProseMirror h1 {
          font-size: 1.875em;
          font-weight: 700;
          margin: 1em 0 0.4em;
          letter-spacing: -0.025em;
          color: #111;
        }
        .ProseMirror h2 {
          font-size: 1.375em;
          font-weight: 600;
          margin: 0.9em 0 0.35em;
          letter-spacing: -0.02em;
          color: #111;
        }
        .ProseMirror h3 {
          font-size: 1.125em;
          font-weight: 600;
          margin: 0.8em 0 0.3em;
          color: #222;
        }
        .ProseMirror h4 {
          font-size: 1em;
          font-weight: 600;
          margin: 0.75em 0 0.25em;
          color: #333;
        }
        .ProseMirror h5 {
          font-size: 0.875em;
          font-weight: 600;
          margin: 0.7em 0 0.2em;
          color: #444;
        }
        .ProseMirror h6 {
          font-size: 0.8em;
          font-weight: 600;
          margin: 0.65em 0 0.2em;
          color: #555;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .ProseMirror p {
          margin: 0.4em 0;
        }
        .ProseMirror ul,
        .ProseMirror ol {
          padding-left: 1.5em;
          margin: 0.5em 0;
        }
        .ProseMirror ul[data-type="taskList"] {
          list-style: none;
          padding-left: 0;
        }
        .ProseMirror ul[data-type="taskList"] li {
          display: flex;
          align-items: flex-start;
          gap: 0.5em;
        }
        .ProseMirror ul[data-type="taskList"] li > label {
          flex-shrink: 0;
          user-select: none;
        }
        .ProseMirror
          ul[data-type="taskList"]
          li
          > label
          input[type="checkbox"] {
          width: 1em;
          height: 1em;
          margin-top: 0.25em;
          cursor: pointer;
          accent-color: #2563eb;
          border-radius: 3px;
        }
        .ProseMirror
          ul[data-type="taskList"]
          li[data-checked="true"]
          > div
          > p {
          text-decoration: line-through;
          color: #9ca3af;
        }
        .ProseMirror blockquote {
          border-left: 2px solid #e0e0e0;
          padding-left: 1.2em;
          margin: 0.75em 0;
          color: #555;
        }
        .ProseMirror pre {
          background: #f8f8f8;
          color: #333;
          padding: 1em 1.2em;
          border-radius: 8px;
          border: 1px solid #e8e8e8;
          font-family: "SF Mono", "Fira Code", "Consolas", monospace;
          font-size: 0.85em;
          overflow-x: auto;
        }
        .ProseMirror code {
          background: #f0f1f3;
          padding: 0.15em 0.4em;
          border-radius: 4px;
          font-family: "SF Mono", "Fira Code", "Consolas", monospace;
          font-size: 0.85em;
          color: #d63384;
        }
        .ProseMirror pre code {
          background: none;
          padding: 0;
          color: inherit;
        }
        .ProseMirror table {
          border-collapse: collapse;
          margin: 1em 0;
          width: 100%;
          border-radius: 6px;
          overflow: hidden;
        }
        .ProseMirror th,
        .ProseMirror td {
          border: 1px solid #e5e7eb;
          padding: 10px 14px;
          text-align: left;
          min-width: 100px;
          font-size: 0.95em;
        }
        .ProseMirror th {
          background: #f8f9fa;
          font-weight: 500;
          color: #555;
          font-size: 0.85em;
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }
        .ProseMirror img {
          max-width: 100%;
          height: auto;
          border-radius: 8px;
          cursor: pointer;
          transition: box-shadow 0.15s ease;
        }
        .ProseMirror img:hover {
          box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.3);
        }
        .ProseMirror img[data-align="left"] {
          margin-right: auto;
          display: block;
        }
        .ProseMirror img[data-align="center"] {
          margin-left: auto;
          margin-right: auto;
          display: block;
        }
        .ProseMirror img[data-align="right"] {
          margin-left: auto;
          display: block;
        }
        .ProseMirror a {
          color: #2563eb;
          text-decoration: none;
          border-bottom: 1px solid rgba(37, 99, 235, 0.3);
          cursor: pointer;
          transition: border-color 0.15s;
        }
        .ProseMirror a:hover {
          color: #1d4ed8;
          border-bottom-color: #1d4ed8;
        }
        .ProseMirror hr {
          border: none;
          border-top: 1px solid #e5e7eb;
          margin: 1.5em 0;
        }
        .ProseMirror .comment-highlight {
          background-color: #fef3c7;
          border-bottom: 2px solid #f59e0b;
          cursor: pointer;
          padding: 1px 0;
        }
        .ProseMirror .comment-highlight:hover {
          background-color: #fde68a;
        }
        .comment-flash {
          animation: comment-flash 1.5s ease-out;
        }
        @keyframes comment-flash {
          0%,
          50% {
            background-color: #fbbf24;
          }
          100% {
            background-color: #fef3c7;
          }
        }
        @media print {
          .ProseMirror {
            padding: 0;
          }
          .ProseMirror .comment-highlight {
            background: none;
            border: none;
          }
        }
      `}</style>

      {selectedImageElement && editor && selectedImageElement && (
        <ImageToolbar
          editor={editor as any}
          imageElement={selectedImageElement as HTMLImageElement}
          onClose={() => setSelectedImageElement(null)}
        />
      )}
    </div>
  );
}
