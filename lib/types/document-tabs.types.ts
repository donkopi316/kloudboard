// Document Tabs — Google Docs-style sub-documents within one document

export interface DocumentTab {
  id: string;
  name: string;
  content: any; // TipTap JSON { type: "doc", content: [...] }
  children: DocumentTab[];
  collapsed?: boolean;
}

export interface TabbedDocumentContent {
  version: 2;
  tabs: DocumentTab[];
  activeTabId: string;
}

export interface HeadingEntry {
  level: number; // 1-3
  text: string;
  id?: string;
}

// --- Utility functions ---

export function createTab(name: string, content?: any): DocumentTab {
  return {
    id: crypto.randomUUID(),
    name,
    content: content ?? { type: "doc", content: [{ type: "paragraph" }] },
    children: [],
  };
}

/**
 * Migrate legacy document_content (raw TipTap JSON) to tabbed format.
 * If already version 2, returns as-is.
 */
export function migrateToTabbedFormat(raw: any): TabbedDocumentContent {
  if (raw && raw.version === 2 && Array.isArray(raw.tabs)) {
    return raw as TabbedDocumentContent;
  }

  const tab = createTab("Tab 1", raw || { type: "doc", content: [{ type: "paragraph" }] });
  return {
    version: 2,
    tabs: [tab],
    activeTabId: tab.id,
  };
}

/** DFS find a tab by ID across the entire tree */
export function findTab(tabs: DocumentTab[], id: string): DocumentTab | null {
  for (const tab of tabs) {
    if (tab.id === id) return tab;
    const found = findTab(tab.children, id);
    if (found) return found;
  }
  return null;
}

/** Find the sibling array that contains the tab with the given ID */
export function findParentArray(
  tabs: DocumentTab[],
  id: string,
): DocumentTab[] | null {
  for (const tab of tabs) {
    if (tab.id === id) return tabs;
    const found = findParentArray(tab.children, id);
    if (found) return found;
  }
  return null;
}

/** Count all tabs recursively */
export function countTabs(tabs: DocumentTab[]): number {
  let count = 0;
  for (const tab of tabs) {
    count += 1 + countTabs(tab.children);
  }
  return count;
}

/** Immutable update of a single tab's content */
export function updateTabContent(
  tabs: DocumentTab[],
  tabId: string,
  content: any,
): DocumentTab[] {
  return tabs.map((tab) => {
    if (tab.id === tabId) {
      return { ...tab, content };
    }
    if (tab.children.length > 0) {
      return { ...tab, children: updateTabContent(tab.children, tabId, content) };
    }
    return tab;
  });
}

/** Remove a tab from the tree, returns new tabs array */
export function removeTab(tabs: DocumentTab[], id: string): DocumentTab[] {
  return tabs
    .filter((tab) => tab.id !== id)
    .map((tab) => ({
      ...tab,
      children: removeTab(tab.children, id),
    }));
}

/** Deep clone a tab and all its children with new IDs */
export function duplicateTab(tab: DocumentTab): DocumentTab {
  return {
    ...tab,
    id: crypto.randomUUID(),
    name: `${tab.name} (copy)`,
    content: JSON.parse(JSON.stringify(tab.content)),
    children: tab.children.map(duplicateTab),
  };
}

const B2_DOCUMENT_IMAGES_BUCKET = "kloudboard-document-images";

/**
 * Rewrite B2 direct image URLs to the backend serve URL so img tags work (B2 bucket is private).
 * Call with document content and documentId when loading content for the editor.
 */
export function rewriteDocumentImageUrls(content: any, documentId: string): any {
  if (!content || !documentId) return content;

  if (content.type === "image" && content.attrs?.src) {
    const src = content.attrs.src as string;
    if (
      src.includes("backblazeb2.com") &&
      src.includes(`${B2_DOCUMENT_IMAGES_BUCKET}/`)
    ) {
      const keyMatch = src.split(`${B2_DOCUMENT_IMAGES_BUCKET}/`)[1];
      if (keyMatch) {
        const key = decodeURIComponent(keyMatch.split("?")[0]);
        return {
          ...content,
          attrs: {
            ...content.attrs,
            src: `/api/documents/images/serve?documentId=${encodeURIComponent(documentId)}&key=${encodeURIComponent(key)}`,
          },
        };
      }
    }
  }

  if (Array.isArray(content.content)) {
    return {
      ...content,
      content: content.content.map((node: any) =>
        rewriteDocumentImageUrls(node, documentId),
      ),
    };
  }

  return content;
}

/** Extract H1/H2/H3 headings from TipTap JSON for a TOC */
export function extractHeadings(content: any): HeadingEntry[] {
  const headings: HeadingEntry[] = [];
  if (!content || !content.content) return headings;

  for (const node of content.content) {
    if (node.type === "heading" && node.attrs?.level <= 3) {
      const text = (node.content || [])
        .map((c: any) => c.text || "")
        .join("");
      if (text.trim()) {
        headings.push({ level: node.attrs.level, text: text.trim() });
      }
    }
  }

  return headings;
}
