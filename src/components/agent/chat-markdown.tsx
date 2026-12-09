import Link from "next/link";
import { Fragment, type ReactNode } from "react";

/** Internal links only: «[text](/path)». A path must start with a single «/», so no external or protocol-relative URL is ever rendered as a link. */
const internalLink = /^\[([^\]\n]+)\]\((\/(?!\/)[^)\s]*)\)$/;

/** Inline **bold**, `code` and internal links. Builds React nodes (never HTML strings), so model output cannot inject markup. */
function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(\/[^)\s]*\))/g).filter(Boolean).map((part, index) => {
    const link = internalLink.exec(part);
    if (link) return <Link className="font-medium text-primary underline underline-offset-4 hover:no-underline" href={link[2] ?? "/"} key={`${key}-${index}`}>{link[1]}</Link>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={`${key}-${index}`}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" key={`${key}-${index}`}>{part.slice(1, -1)}</code>;
    return <Fragment key={`${key}-${index}`}>{part}</Fragment>;
  });
}

const bullet = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** Minimal Markdown for chat answers: paragraphs, bullet or numbered lists, headings as bold lines, bold and code. */
export function ChatMarkdown({ text }: { readonly text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="space-y-3 break-words leading-relaxed">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n");
        if (lines.every((line) => bullet.test(line))) {
          const ordered = /^\s*\d/.test(lines[0] ?? "");
          const items = lines.map((line, i) => <li key={i}>{inline(line.replace(bullet, ""), `${blockIndex}-${i}`)}</li>);
          return ordered ? <ol className="list-decimal space-y-1 pl-5" key={blockIndex}>{items}</ol> : <ul className="list-disc space-y-1 pl-5" key={blockIndex}>{items}</ul>;
        }
        return (
          <p key={blockIndex}>
            {lines.map((line, i) => {
              const heading = /^#{1,6}\s+/.test(line);
              const content = inline(line.replace(/^#{1,6}\s+/, ""), `${blockIndex}-${i}`);
              return <Fragment key={i}>{i > 0 ? <br /> : null}{heading ? <strong>{content}</strong> : content}</Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}
