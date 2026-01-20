"use client";

import { FileText } from "lucide-react";

interface SharedDocumentViewerProps {
  documentName: string;
  content: any;
  updatedAt: string;
}

export function SharedDocumentViewer({ documentName, content, updatedAt }: SharedDocumentViewerProps) {
  const renderContent = (node: any): string => {
    if (!node) return "";
    
    if (typeof node === "string") return node;
    
    if (node.type === "doc") {
      return node.content?.map(renderContent).join("") || "";
    }
    
    if (node.type === "text") {
      let text = node.text || "";
      if (node.marks) {
        node.marks.forEach((mark: any) => {
          switch (mark.type) {
            case "bold":
              text = `<strong>${text}</strong>`;
              break;
            case "italic":
              text = `<em>${text}</em>`;
              break;
            case "underline":
              text = `<u>${text}</u>`;
              break;
            case "strike":
              text = `<s>${text}</s>`;
              break;
            case "link":
              text = `<a href="${mark.attrs?.href}" class="text-blue-600 underline" target="_blank" rel="noopener">${text}</a>`;
              break;
            case "textStyle":
              const styles = [];
              if (mark.attrs?.fontSize) styles.push(`font-size: ${mark.attrs.fontSize}`);
              if (mark.attrs?.color) styles.push(`color: ${mark.attrs.color}`);
              if (mark.attrs?.fontFamily) styles.push(`font-family: ${mark.attrs.fontFamily}`);
              if (styles.length) text = `<span style="${styles.join("; ")}">${text}</span>`;
              break;
          }
        });
      }
      return text;
    }
    
    const children = node.content?.map(renderContent).join("") || "";
    
    switch (node.type) {
      case "paragraph":
        const pStyle = node.attrs?.textAlign ? `text-align: ${node.attrs.textAlign}` : "";
        return `<p style="${pStyle}">${children}</p>`;
      case "heading":
        const level = node.attrs?.level || 1;
        return `<h${level}>${children}</h${level}>`;
      case "bulletList":
        return `<ul>${children}</ul>`;
      case "orderedList":
        return `<ol>${children}</ol>`;
      case "listItem":
        return `<li>${children}</li>`;
      case "taskList":
        return `<ul class="task-list">${children}</ul>`;
      case "taskItem":
        const checked = node.attrs?.checked ? "checked" : "";
        return `<li class="task-item ${checked}">${children}</li>`;
      case "blockquote":
        return `<blockquote>${children}</blockquote>`;
      case "codeBlock":
        return `<pre><code>${children}</code></pre>`;
      case "image":
        const imgStyle = node.attrs?.width ? `width: ${node.attrs.width}px` : "";
        return `<img src="${node.attrs?.src}" alt="${node.attrs?.alt || ""}" style="${imgStyle}" />`;
      case "table":
        return `<table>${children}</table>`;
      case "tableRow":
        return `<tr>${children}</tr>`;
      case "tableHeader":
        return `<th>${children}</th>`;
      case "tableCell":
        return `<td>${children}</td>`;
      case "horizontalRule":
        return `<hr />`;
      default:
        return children;
    }
  };

  const htmlContent = renderContent(content);
  const formattedDate = new Date(updatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen bg-[#f8f9fa]">
      <header className="bg-white border-b px-4 py-3 flex items-center gap-3">
        <div className="h-10 w-10 flex items-center justify-center">
          <svg viewBox="0 0 48 48" className="h-8 w-8">
            <path fill="#2196F3" d="M37,45H11c-1.657,0-3-1.343-3-3V6c0-1.657,1.343-3,3-3h19l10,10v29C40,43.657,38.657,45,37,45z"/>
            <path fill="#BBDEFB" d="M40,13H30V3L40,13z"/>
            <path fill="#1565C0" d="M30,13l10,10V13H30z"/>
            <path fill="#E3F2FD" d="M15,23h18v2H15V23z M15,27h18v2H15V27z M15,31h18v2H15V31z M15,35h10v2H15V35z"/>
          </svg>
        </div>
        <div>
          <h1 className="text-lg font-medium">{documentName}</h1>
          <p className="text-xs text-muted-foreground">Last updated {formattedDate}</p>
        </div>
      </header>

      <div className="max-w-[816px] mx-auto my-8 bg-white shadow-[0_0_4px_rgba(0,0,0,0.1)] border border-[#C7C7C7] min-h-[1056px]">
        <div 
          className="prose prose-sm max-w-none px-[72px] py-[72px]"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />
      </div>

      <style jsx global>{`
        .prose h1 { font-size: 2em; font-weight: bold; margin: 0.67em 0; }
        .prose h2 { font-size: 1.5em; font-weight: bold; margin: 0.75em 0; }
        .prose h3 { font-size: 1.17em; font-weight: bold; margin: 0.83em 0; }
        .prose p { margin: 0.5em 0; line-height: 1.6; }
        .prose ul, .prose ol { padding-left: 1.5em; margin: 0.5em 0; }
        .prose blockquote { border-left: 3px solid #d1d5db; padding-left: 1em; margin: 0.5em 0; color: #6b7280; }
        .prose pre { background: #1e1e1e; color: #d4d4d4; padding: 1em; border-radius: 6px; overflow-x: auto; }
        .prose code { background: #f3f4f6; padding: 0.2em 0.4em; border-radius: 3px; font-size: 0.9em; }
        .prose pre code { background: none; padding: 0; }
        .prose table { border-collapse: collapse; margin: 1em 0; width: 100%; }
        .prose th, .prose td { border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; }
        .prose th { background: #f9fafb; font-weight: 600; }
        .prose img { max-width: 100%; height: auto; border-radius: 4px; }
        .prose hr { border: none; border-top: 1px solid #e5e7eb; margin: 1.5em 0; }
        .prose .task-list { list-style: none; padding-left: 0; }
        .prose .task-item { display: flex; align-items: flex-start; gap: 0.5em; }
        .prose .task-item::before { content: "☐"; }
        .prose .task-item.checked::before { content: "☑"; }
        .prose .task-item.checked { text-decoration: line-through; color: #9ca3af; }
      `}</style>
    </div>
  );
}
