import Link from "next/link";
import type { ReactNode } from "react";

/*
 * The small Markdown subset administrators write for listing page intros (UC-ADMIN-06):
 * paragraphs, "## " and "### " headings, "- " and "1. " lists, **bold**, *italic* and
 * [links](/path or https://...). Built as React elements, never as HTML, so nothing an
 * author types can run as markup or script.
 */

export type Block =
  | { kind: "h2" | "h3" | "p"; text: string }
  | { kind: "ul" | "ol"; items: string[] };

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of source.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      blocks.push({ kind: "ul", items: lines.map((line) => line.replace(/^[-*]\s+/, "")) });
    } else if (lines.every((line) => /^\d+[.)]\s+/.test(line))) {
      blocks.push({ kind: "ol", items: lines.map((line) => line.replace(/^\d+[.)]\s+/, "")) });
    } else if (lines.length === 1 && /^###\s+/.test(lines[0]!)) {
      blocks.push({ kind: "h3", text: lines[0]!.replace(/^###\s+/, "") });
    } else if (lines.length === 1 && /^##\s+/.test(lines[0]!)) {
      blocks.push({ kind: "h2", text: lines[0]!.replace(/^##\s+/, "") });
    } else {
      // A leading "#" of an unsupported heading level is dropped rather than shown.
      blocks.push({ kind: "p", text: lines.join(" ").replace(/^#+\s+/, "") });
    }
  }
  return blocks;
}

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only site paths and https addresses become links; anything else stays text. */
export function safeHref(href: string): string | null {
  if (/^\/(?!\/)/.test(href)) return href;
  if (/^https:\/\/[^\s]+$/i.test(href)) return href;
  return null;
}

export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(text.slice(last, index));
    const [whole, bold, italic, label, href] = match;
    if (bold) nodes.push(<strong key={index}>{bold}</strong>);
    else if (italic) nodes.push(<em key={index}>{italic}</em>);
    else if (label && href) {
      const safe = safeHref(href);
      if (!safe) nodes.push(label);
      else if (safe.startsWith("/"))
        nodes.push(
          <Link key={index} href={safe} className="text-action-hover underline">
            {label}
          </Link>,
        );
      else
        nodes.push(
          <a key={index} href={safe} rel="nofollow noopener" className="text-action-hover underline">
            {label}
          </a>,
        );
    } else nodes.push(whole);
    last = index + whole.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function LimitedMarkdown({ source, className = "" }: { source: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 leading-relaxed text-text-secondary ${className}`}>
      {parseBlocks(source).map((block, i) => {
        switch (block.kind) {
          case "h2":
            return (
              <h2 key={i} className="mt-2 text-lg font-bold text-text">
                {renderInline(block.text)}
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="mt-1 font-bold text-text">
                {renderInline(block.text)}
              </h3>
            );
          case "ul":
          case "ol": {
            const List = block.kind;
            return (
              <List key={i} className={`flex flex-col gap-1 pl-5 ${block.kind === "ul" ? "list-disc" : "list-decimal"}`}>
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </List>
            );
          }
          default:
            return <p key={i}>{renderInline(block.text)}</p>;
        }
      })}
    </div>
  );
}
