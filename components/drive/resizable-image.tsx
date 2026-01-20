"use client";

import { Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { AlignLeft, AlignCenter, AlignRight, Trash2 } from "lucide-react";

const SIZE_PRESETS = {
  S: 200,
  M: 400,
  L: 600,
};

interface ImageToolbarProps {
  editor: Editor;
  imageElement: HTMLImageElement;
  onClose: () => void;
}

export function ImageToolbar({ editor, imageElement, onClose }: ImageToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const attrs = editor.getAttributes("image");
  const currentWidth = attrs.width || imageElement.naturalWidth || 400;
  const currentAlign = attrs.align || "center";

  useEffect(() => {
    const updatePosition = () => {
      const rect = imageElement.getBoundingClientRect();
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const scrollLeft = window.scrollX || document.documentElement.scrollLeft;
      
      setPosition({
        top: rect.top + scrollTop - 44,
        left: rect.left + scrollLeft + rect.width / 2,
      });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [imageElement]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        toolbarRef.current && 
        !toolbarRef.current.contains(target) && 
        target !== imageElement
      ) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [imageElement, onClose]);

  const updateImage = useCallback((attrs: { width?: number; align?: string }) => {
    editor.chain().focus().updateAttributes("image", attrs).run();
  }, [editor]);

  const deleteImage = useCallback(() => {
    editor.chain().focus().deleteSelection().run();
    onClose();
  }, [editor, onClose]);

  return (
    <div
      ref={toolbarRef}
      className="fixed z-50 flex items-center gap-1 bg-white rounded-lg shadow-lg border px-1.5 py-1 -translate-x-1/2"
      style={{ top: position.top, left: position.left }}
    >
      {(Object.keys(SIZE_PRESETS) as Array<keyof typeof SIZE_PRESETS>).map((size) => (
        <button
          key={size}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => updateImage({ width: SIZE_PRESETS[size] })}
          className={cn(
            "w-7 h-7 text-xs font-medium rounded hover:bg-gray-100 transition-colors",
            currentWidth === SIZE_PRESETS[size] && "bg-blue-100 text-blue-700"
          )}
        >
          {size}
        </button>
      ))}
      
      <div className="w-px h-5 bg-gray-200 mx-0.5" />
      
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => updateImage({ align: "left" })}
        className={cn(
          "w-7 h-7 flex items-center justify-center rounded hover:bg-gray-100 transition-colors",
          currentAlign === "left" && "bg-blue-100 text-blue-700"
        )}
        title="Align left"
      >
        <AlignLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => updateImage({ align: "center" })}
        className={cn(
          "w-7 h-7 flex items-center justify-center rounded hover:bg-gray-100 transition-colors",
          currentAlign === "center" && "bg-blue-100 text-blue-700"
        )}
        title="Align center"
      >
        <AlignCenter className="w-4 h-4" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => updateImage({ align: "right" })}
        className={cn(
          "w-7 h-7 flex items-center justify-center rounded hover:bg-gray-100 transition-colors",
          currentAlign === "right" && "bg-blue-100 text-blue-700"
        )}
        title="Align right"
      >
        <AlignRight className="w-4 h-4" />
      </button>
      
      <div className="w-px h-5 bg-gray-200 mx-0.5" />
      
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={deleteImage}
        className="w-7 h-7 flex items-center justify-center rounded hover:bg-red-100 hover:text-red-600 transition-colors"
        title="Delete image"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}
