"use client";

import { useEditor, EditorContent, BubbleMenu, Extension } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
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
import { stripAiWidgetNodes } from "@/lib/tiptap/ai-widget";
import { LineHeightExtension } from "@/lib/tiptap/line-height";
import { Comment } from "@/lib/tiptap/comment";
import { EmojiReaction } from "@/lib/tiptap/emoji-reaction";
import { SelectionPreview } from "@/lib/tiptap/selection-preview";
import { CommentBubble } from "@/components/drive/comment-bubble";
import { CommentCard, CommentCardRef } from "@/components/drive/comment-card";
import { EditorSideActions } from "@/components/drive/editor-side-actions";
import { EmojiReactionIndicators } from "@/components/drive/emoji-reaction-indicators";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { getSafeSession } from "@/lib/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
  Rows3,
  Columns3,
  Trash2,
  ArrowDownToLine,
  ArrowRightToLine,
  Sparkles,
} from "lucide-react";

interface DocumentEditorProps {
  initialContent?: any;
  onSave?: (content: any) => Promise<void>;
  onSaveStatusChange?: (
    status: "idle" | "pending" | "saving" | "saved" | "error",
  ) => void;
  documentId?: string;
  currentUserId?: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  teamMembers?: Array<{ id: string; user_id: string; email?: string; full_name?: string; avatar_url?: string | null }>;
  leftPanel?: React.ReactNode;
  rightPanel?: React.ReactNode;
  rightPanelOpen?: boolean;
  readOnly?: boolean;
  onEditorReady?: (editor: import("@tiptap/react").Editor) => void;
  onAiPanelTrigger?: (ctx: { text: string; from: number; to: number }) => void;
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

const CodeBlockDoubleEnterExit = Extension.create({
  name: "codeBlockDoubleEnterExit",
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        const { $from, empty } = selection;
        if (!empty || $from.parent.type.name !== "codeBlock") {
          return false;
        }
        const isAtEnd = $from.parentOffset === $from.parent.nodeSize - 2;
        const endsWithNewline = $from.parent.textContent.endsWith("\n");
        if (!isAtEnd || !endsWithNewline) {
          return false;
        }
        return editor
          .chain()
          .command(({ tr }) => {
            tr.delete($from.pos - 1, $from.pos);
            return true;
          })
          .exitCode()
          .run();
      },
    };
  },
});

function TableBubbleToolbar({
  editor,
  ToolbarButton,
}: {
  editor: ReturnType<typeof useEditor>;
  ToolbarButton: React.ComponentType<{
    onClick: () => void;
    isActive?: boolean;
    disabled?: boolean;
    children: React.ReactNode;
    title?: string;
  }>;
}) {
  if (!editor) return null;

  let rowIndex = 0;
  let colIndex = 0;
  if (editor.isActive("table")) {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (node.type.name === "tableRow") {
        const table = $from.node(depth - 1);
        for (let i = 0; i < table.childCount; i++) {
          if (table.child(i) === node) { rowIndex = i + 1; break; }
        }
      }
      if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
        const row = $from.node(depth - 1);
        for (let i = 0; i < row.childCount; i++) {
          if (row.child(i) === node) { colIndex = i + 1; break; }
        }
      }
    }
  }

  return (
    <BubbleMenu
      editor={editor}
      tippyOptions={{
        duration: 100,
        placement: "top",
        offset: [0, 8],
      }}
      className="bg-white shadow-lg shadow-black/[0.08] rounded-xl border border-gray-200/60 px-1.5 py-1 flex items-center gap-0.5"
      shouldShow={({ editor }) => editor.isActive("table")}
    >
      <ToolbarButton
        onClick={() => editor.chain().focus().addColumnAfter().run()}
        title="Add column"
      >
        <ArrowRightToLine className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().addRowAfter().run()}
        title="Add row"
      >
        <ArrowDownToLine className="size-4" />
      </ToolbarButton>
      <Separator orientation="vertical" className="h-5 mx-0.5" />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().deleteColumn().run()}
        title={`Delete column ${colIndex}`}
        className="h-7 flex items-center gap-1 px-1.5 rounded-full hover:bg-red-50 text-red-500 transition-colors"
      >
        <Columns3 className="size-4" />
        <span className="text-[11px] font-medium">{colIndex}</span>
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().deleteRow().run()}
        title={`Delete row ${rowIndex}`}
        className="h-7 flex items-center gap-1 px-1.5 rounded-full hover:bg-red-50 text-red-500 transition-colors"
      >
        <Rows3 className="size-4" />
        <span className="text-[11px] font-medium">{rowIndex}</span>
      </button>
      <ToolbarButton
        onClick={() => editor.chain().focus().deleteTable().run()}
        title="Delete table"
      >
        <Trash2 className="size-4 text-red-500" />
      </ToolbarButton>
    </BubbleMenu>
  );
}

export function DocumentEditor({
  initialContent,
  onSave,
  onSaveStatusChange,
  documentId,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  teamMembers,
  leftPanel,
  rightPanel,
  rightPanelOpen = false,
  readOnly = false,
  onEditorReady,
  onAiPanelTrigger,
}: DocumentEditorProps) {
  const [fontSize, setFontSize] = useState(16);
  const [inputFontSize, setInputFontSize] = useState("16");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [selectedImageElement, setSelectedImageElement] =
    useState<HTMLImageElement | null>(null);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const linkInputRef = useRef<HTMLInputElement>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasUnsavedChanges = useRef(false);
  const onSaveRef = useRef(onSave);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const commentCardRef = useRef<CommentCardRef>(null);
  const { toast } = useToast();

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        codeBlock: { exitOnTripleEnter: false },
      }),
      CodeBlockDoubleEnterExit,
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
      EmojiReaction,
      SelectionPreview,
    ],
    content: initialContent || {
      type: "doc",
      content: [{ type: "paragraph" }],
    },
    autofocus: true,
    editorProps: {
      attributes: {
        class: "focus:outline-none min-h-[1000px] px-[96px] py-[72px]",
      },
      handleDOMEvents: {
        dblclick: (view, event) => {
          const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!pos) return false;

          const $pos = view.state.doc.resolve(pos.pos);
          const parent = $pos.parent;
          if (!parent.isTextblock) return false;

          const text = parent.textContent;
          const offset = $pos.parentOffset;

          // Find sentence boundaries using . ! ? followed by space or end
          const sentenceBreak = /[.!?]\s/g;
          const breaks: number[] = [0];
          let m;
          while ((m = sentenceBreak.exec(text)) !== null) {
            breaks.push(m.index + m[0].length);
          }
          breaks.push(text.length);

          let sentenceStart = 0;
          let sentenceEnd = text.length;
          for (let i = 0; i < breaks.length - 1; i++) {
            if (offset >= breaks[i] && offset <= breaks[i + 1]) {
              sentenceStart = breaks[i];
              sentenceEnd = breaks[i + 1];
              break;
            }
          }

          // Trim leading/trailing whitespace from selection
          while (sentenceStart < sentenceEnd && text[sentenceStart] === " ") sentenceStart++;
          while (sentenceEnd > sentenceStart && text[sentenceEnd - 1] === " ") sentenceEnd--;

          const blockStart = $pos.start($pos.depth);
          const from = blockStart + sentenceStart;
          const to = blockStart + sentenceEnd;

          event.preventDefault();
          const tr = view.state.tr.setSelection(
            TextSelection.create(view.state.doc, from, to)
          );
          view.dispatch(tr);
          return true;
        },
      },
    },
    onUpdate: ({ editor }) => {
      hasUnsavedChanges.current = true;
      onSaveStatusChange?.("pending");

      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(async () => {
        onSaveStatusChange?.("saving");
        try {
          await onSave?.(stripAiWidgetNodes(editor.getJSON()));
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

  // Notify parent when editor is ready
  useEffect(() => {
    if (editor) onEditorReady?.(editor);
  }, [editor, onEditorReady]);

  // Listen for AI panel trigger from side actions
  useEffect(() => {
    if (!editor) return;
    const handler = (e: Event) => {
      const { text, from, to } = (e as CustomEvent).detail;
      onAiPanelTrigger?.({ text, from, to });
    };
    editor.view.dom.addEventListener("trigger-ai-panel", handler);
    return () => editor.view.dom.removeEventListener("trigger-ai-panel", handler);
  }, [editor, onAiPanelTrigger]);

  // Keep onSave ref current for unmount flush
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  // Save on unmount (tab switching) — flush any pending changes
  useEffect(() => {
    return () => {
      if (hasUnsavedChanges.current && editor) {
        onSaveRef.current?.(stripAiWidgetNodes(editor.getJSON()));
      }
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

      if (!documentId) {
        toast({
          title: "Save document first",
          description: "Please save the document before adding images.",
          variant: "destructive",
        });
        return null;
      }

      const session = await getSafeSession();
      if (!session?.access_token) {
        toast({
          title: "Not signed in",
          description: "Please sign in to upload images.",
          variant: "destructive",
        });
        return null;
      }

      const formData = new FormData();
      formData.append("file", file);

      const urlWithQuery = `/api/documents/images?documentId=${encodeURIComponent(documentId)}`;
      const response = await fetch(urlWithQuery, {
        method: "POST",
        body: formData,
        credentials: "include",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Upload failed");
      }

      const { url } = await response.json();
      return url;
    },
    [toast, documentId],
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
    const previousUrl = editor.getAttributes("link").href || "";
    setLinkUrl(previousUrl);
    setLinkModalOpen(true);
  }, [editor]);

  const applyLink = useCallback(() => {
    if (!editor) return;
    const url = linkUrl.trim();
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinkModalOpen(false);
    setLinkUrl("");
  }, [editor, linkUrl]);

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
    // Prevent nesting tables
    if (editor.isActive("table")) return;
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
        "h-7 min-w-7 px-1 flex items-center justify-center rounded-full hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors",
        isActive && "bg-[#d3e3fd] text-gray-900",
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
      {!readOnly && (
      <div className="bg-[#f8f9fa] px-2 md:px-3 py-1.5 overflow-x-auto scrollbar-hide max-md:fixed max-md:bottom-0 max-md:inset-x-0 max-md:z-40 max-md:border-t max-md:border-[#E4E7EB] max-md:shadow-[0_-2px_8px_rgba(0,0,0,0.04)] max-md:pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <div className="bg-white rounded-full px-2.5 py-0.5 flex items-center gap-0.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-black/[0.06] min-w-max md:min-w-0 md:flex-wrap">
          <ToolbarButton
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Undo (Ctrl+Z)"
          >
            <Undo className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Redo (Ctrl+Y)"
          >
            <Redo className="size-4" />
          </ToolbarButton>
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                className="h-7 w-24 flex items-center justify-between rounded-full hover:bg-gray-100 px-2 text-[12px] text-gray-700"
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                className="h-7 min-w-[4.5rem] flex items-center justify-between rounded-full hover:bg-gray-100 px-2 text-[12px] text-gray-700"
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <div
            className="flex items-center h-7 rounded-full border border-black/[0.06] overflow-hidden"
            onMouseDown={(e) =>
              e.target === e.currentTarget && e.preventDefault()
            }
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateFontSize(fontSize - 1)}
              title="Decrease font size"
              className="h-full px-1 flex items-center justify-center hover:bg-gray-100 transition-colors"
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
              className="h-full w-7 text-[12px] text-center border-x border-black/[0.06] bg-transparent focus:outline-none text-gray-700"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateFontSize(fontSize + 1)}
              title="Increase font size"
              className="h-full px-1 flex items-center justify-center hover:bg-gray-100 transition-colors"
            >
              <Plus className="size-3 text-gray-500" />
            </button>
          </div>
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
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
                className="h-7 min-w-7 flex flex-col items-center justify-center rounded-full hover:bg-gray-100 px-1 gap-0.5"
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
                className="h-7 min-w-7 flex items-center justify-center rounded-full hover:bg-gray-100 px-1"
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                className="h-7 min-w-7 flex items-center justify-center rounded-full hover:bg-gray-100 px-1"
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
                className="h-7 min-w-7 flex items-center justify-center rounded-full hover:bg-gray-100 px-1"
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <ToolbarButton
            onClick={insertTable}
            disabled={!!editor && editor.isActive("table")}
            title="Insert table"
          >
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
          <Separator orientation="vertical" className="h-4 bg-gray-300/40 mx-1" />
          <ToolbarButton
            onClick={() => editor && editor.chain().focus().unsetAllMarks().clearNodes().run()}
            title="Clear formatting"
          >
            <RemoveFormatting className="size-4" />
          </ToolbarButton>
        </div>
      </div>
      )}
      <div
        ref={editorContainerRef}
        className="flex-1 overflow-auto bg-[#f8f9fa] print:p-0 print:bg-white relative max-md:pb-[calc(3.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex min-h-full">
          {/* Left panel (document tabs) — sticky in left gutter, hidden on mobile */}
          {leftPanel && (
            <div className="hidden md:block sticky top-0 self-start shrink-0 pt-4 pl-2 print:hidden">
              {leftPanel}
            </div>
          )}
          <div className={cn("flex-1 py-6 md:py-12 px-3 md:px-4 transition-all duration-300 ease-in-out", leftPanel ? "md:px-4" : "md:px-6")}>
            <div className="max-w-204 mx-auto bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.04),0_1px_4px_rgba(0,0,0,0.06),0_4px_16px_rgba(0,0,0,0.04)] rounded-lg min-h-264 print:shadow-none print:border-0 relative overflow-visible">
              <EditorContent editor={editor} />
              {documentId && currentUserId && (
                <CommentBubble
                  editor={editor as any}
                  documentId={documentId as string}
                  currentUserId={currentUserId as string}
                  currentUserName={currentUserName}
                  currentUserAvatar={currentUserAvatar}
                  teamMembers={teamMembers}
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
              {/* Side actions (AI, Comment, Emoji) — floating right of page, hidden on mobile */}
              <div className="hidden md:block">
                {editor && <EditorSideActions editor={editor} />}
              </div>
              {/* Emoji reaction indicators — floating right of page */}
              {editor && !rightPanelOpen && <EmojiReactionIndicators editor={editor} />}
            </div>
          </div>
          {/* Right panel (comments) — animated column on desktop, overlay on mobile */}
          <div
            className={cn(
              "shrink-0 transition-all duration-300 ease-in-out overflow-hidden print:hidden",
              "hidden md:block",
              rightPanelOpen ? "w-[360px] opacity-100" : "w-0 opacity-0"
            )}
          >
            <div className="w-[360px] sticky top-0 self-start pt-12 flex justify-center">
              <div className="w-[320px]">
                {rightPanel}
              </div>
            </div>
          </div>
          {/* Mobile comments panel — fixed overlay */}
          {rightPanelOpen && (
            <div className="md:hidden fixed inset-0 z-40 bg-white print:hidden">
              <div className="h-full overflow-auto pt-2 px-3">
                {rightPanel}
              </div>
            </div>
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
        <Separator orientation="vertical" className="h-5 mx-0.5" />
        <ToolbarButton
          onClick={() => {
            const { from, to } = editor.state.selection;
            const text = from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
            onAiPanelTrigger?.({ text, from, to });
          }}
          title="AI writing assistant"
        >
          <Sparkles className="size-4" />
        </ToolbarButton>
      </BubbleMenu>

      {/* Table floating toolbar */}
      <TableBubbleToolbar editor={editor} ToolbarButton={ToolbarButton} />

      {/* Link URL modal */}
      <Dialog open={linkModalOpen} onOpenChange={(open) => {
        if (!open) {
          setLinkModalOpen(false);
          setLinkUrl("");
          editor?.chain().focus().run();
        }
      }}>
        <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Insert link</DialogTitle>
          <DialogDescription className="sr-only">Enter a URL for the link</DialogDescription>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-base font-semibold text-gray-900 mb-3">Insert link</h2>
            <Input
              ref={linkInputRef}
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
              }}
              placeholder="https://example.com"
              className="h-10 text-sm border-[#E4E7EB]"
              autoFocus
            />
          </div>
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
            {linkUrl.trim() && editor?.getAttributes("link").href ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={() => {
                  editor?.chain().focus().extendMarkRange("link").unsetLink().run();
                  setLinkModalOpen(false);
                  setLinkUrl("");
                }}
              >
                Remove link
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => {
                setLinkModalOpen(false);
                setLinkUrl("");
                editor?.chain().focus().run();
              }}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-gray-900 text-white hover:bg-gray-800"
                onClick={applyLink}
              >
                Apply
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        .ProseMirror {
          font-family: Arial, sans-serif;
          font-size: 16px;
          line-height: 1.5;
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
          font-size: 2em;
          font-weight: 700;
          margin: 0.67em 0;
          letter-spacing: -0.025em;
          color: #000;
        }
        .ProseMirror h2 {
          font-size: 1.5em;
          font-weight: 700;
          margin: 0.83em 0;
          letter-spacing: -0.02em;
          color: #000;
        }
        .ProseMirror h3 {
          font-size: 1.17em;
          font-weight: 700;
          margin: 1em 0;
          color: #434343;
        }
        .ProseMirror h4 {
          font-size: 1em;
          font-weight: 700;
          margin: 1.33em 0;
          color: #666;
        }
        .ProseMirror h5 {
          font-size: 0.83em;
          font-weight: 700;
          margin: 1.67em 0;
          color: #666;
        }
        .ProseMirror h6 {
          font-size: 0.67em;
          font-weight: 700;
          margin: 2.33em 0;
          color: #666;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .ProseMirror p {
          margin: 0 0 0.25em;
        }
        .ProseMirror ul,
        .ProseMirror ol {
          padding-left: 1.5em;
          margin: 0.5em 0;
        }
        .ProseMirror ul:not([data-type="taskList"]) {
          list-style-type: disc;
        }
        .ProseMirror ol {
          list-style-type: decimal;
        }
        .ProseMirror ul:not([data-type="taskList"]) li,
        .ProseMirror ol li {
          margin: 0.15em 0;
        }
        .ProseMirror ul:not([data-type="taskList"]) li::marker {
          color: #374151;
        }
        .ProseMirror ol li::marker {
          color: #374151;
        }
        .ProseMirror ul[data-type="taskList"] {
          list-style: none;
          padding-left: 0;
          margin: 0.5em 0;
        }
        .ProseMirror ul[data-type="taskList"] li {
          display: flex;
          align-items: flex-start;
          gap: 0.5em;
          margin: 0.25em 0;
        }
        .ProseMirror ul[data-type="taskList"] li > label {
          flex-shrink: 0;
          user-select: none;
          margin-top: 0.15em;
        }
        .ProseMirror
          ul[data-type="taskList"]
          li
          > label
          input[type="checkbox"] {
          width: 1.1em;
          height: 1.1em;
          cursor: pointer;
          accent-color: #2563eb;
          border-radius: 3px;
          appearance: auto;
        }
        .ProseMirror ul[data-type="taskList"] li > div {
          flex: 1;
          min-width: 0;
          caret-color: auto;
        }
        .ProseMirror ul[data-type="taskList"] li > div > p {
          margin: 0;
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
        /* Table wrapper for resizable tables */
        .ProseMirror .tableWrapper {
          overflow-x: auto;
          margin: 1em 0;
        }
        .ProseMirror table {
          border-collapse: collapse;
          table-layout: fixed;
          width: 100%;
          overflow: hidden;
          border-radius: 6px;
        }
        .ProseMirror th,
        .ProseMirror td {
          border: 1px solid #e5e7eb;
          padding: 10px 14px;
          text-align: left;
          min-width: 80px;
          font-size: 0.95em;
          vertical-align: top;
          box-sizing: border-box;
          position: relative;
        }
        .ProseMirror th {
          background: #f8f9fa;
          font-weight: 500;
          color: #555;
          font-size: 0.85em;
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }
        .ProseMirror .selectedCell:after {
          z-index: 2;
          position: absolute;
          content: "";
          left: 0;
          right: 0;
          top: 0;
          bottom: 0;
          background: rgba(59, 130, 246, 0.08);
          pointer-events: none;
        }
        .ProseMirror .column-resize-handle {
          position: absolute;
          right: -2px;
          top: 0;
          bottom: -2px;
          width: 4px;
          background-color: #adf;
          pointer-events: none;
        }
        .ProseMirror.resize-cursor {
          cursor: col-resize;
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
        .ProseMirror .comment-highlight,
        .ProseMirror .reaction-highlight {
          background-color: #fef3c7;
          border-bottom: 2px solid #f59e0b;
          cursor: pointer;
          padding: 1px 0;
        }
        .ProseMirror .selection-preview {
          background-color: #fef3c7;
          border-bottom: 2px solid #f59e0b;
          padding: 1px 0;
        }
        .ProseMirror .comment-highlight:hover,
        .ProseMirror .reaction-highlight:hover {
          background-color: #fde68a;
        }
        .ProseMirror .highlight-active {
          background-color: #fde68a !important;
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
          .ProseMirror .comment-highlight,
          .ProseMirror .reaction-highlight {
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
