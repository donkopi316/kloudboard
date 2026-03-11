import { Mark, mergeAttributes } from "@tiptap/core";

export interface EmojiReactionOptions {
  HTMLAttributes: Record<string, unknown>;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    emojiReaction: {
      setEmojiReaction: (reactionId: string, emoji: string) => ReturnType;
      unsetEmojiReaction: (reactionId: string) => ReturnType;
    };
  }
}

export const EmojiReaction = Mark.create<EmojiReactionOptions>({
  name: "emojiReaction",

  excludes: "",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      reactionId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-reaction-id"),
        renderHTML: (attributes) => {
          if (!attributes.reactionId) return {};
          return { "data-reaction-id": attributes.reactionId };
        },
      },
      emoji: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-reaction-emoji"),
        renderHTML: (attributes) => {
          if (!attributes.emoji) return {};
          return { "data-reaction-emoji": attributes.emoji };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-reaction-id]",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        class: "reaction-highlight",
      }),
      0,
    ];
  },

  addCommands() {
    return {
      setEmojiReaction:
        (reactionId: string, emoji: string) =>
        ({ commands }) => {
          return commands.setMark(this.name, { reactionId, emoji });
        },
      unsetEmojiReaction:
        (reactionId: string) =>
        ({ tr, dispatch }) => {
          if (!dispatch) return true;

          const { doc } = tr;
          doc.descendants((node, pos) => {
            node.marks.forEach((mark) => {
              if (
                mark.type.name === "emojiReaction" &&
                mark.attrs.reactionId === reactionId
              ) {
                tr.removeMark(pos, pos + node.nodeSize, mark);
              }
            });
          });

          return true;
        },
    };
  },
});
