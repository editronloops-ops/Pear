import React from 'react';

interface MarkdownProseProps {
  text: string;
  variant?: 'chat' | 'story';
  className?: string;
}

function renderInline(line: string, variant: 'chat' | 'story', keyPrefix: string): React.ReactNode[] {
  // Tokenize **bold**, *italic*, `code` safely into React elements (zero raw HTML)
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-[#191815] dark:text-[#F4F2EB]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em
          key={`${keyPrefix}-i-${partIdx++}`}
          className={
            variant === 'chat'
              ? 'italic text-[#5C5950] dark:text-[#A8A496]'
              : 'italic'
          }
        >
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${partIdx++}`}
          className="font-mono text-[0.87em] px-1.5 py-0.5 rounded bg-[#E7E3D8] dark:bg-[#23231E] text-[#191815] dark:text-[#EFECE4]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownProse({ text, variant = 'chat', className = '' }: MarkdownProseProps) {
  if (!text) return null;

  const blocks = text.split(/\n{2,}/);

  return (
    <div
      className={`${
        variant === 'story' ? 'story-prose space-y-5' : 'text-[15px] leading-[1.68] space-y-3'
      } ${className}`}
    >
      {blocks.map((block, bIdx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        if (trimmed === '---' || trimmed === '***') {
          return (
            <hr
              key={`hr-${bIdx}`}
              className="border-0 border-t border-[#DCD7CA] dark:border-[#2C2B25] my-6"
            />
          );
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4
              key={`h3-${bIdx}`}
              className="font-editorial text-base font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] pt-1"
            >
              {renderInline(trimmed.slice(4), variant, `h3-${bIdx}`)}
            </h4>
          );
        }

        if (trimmed.startsWith('## ')) {
          return (
            <h3
              key={`h2-${bIdx}`}
              className="font-editorial text-lg font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] pt-2"
            >
              {renderInline(trimmed.slice(3), variant, `h2-${bIdx}`)}
            </h3>
          );
        }

        if (trimmed.startsWith('# ')) {
          return (
            <h2
              key={`h1-${bIdx}`}
              className="font-editorial text-2xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] pt-2"
            >
              {renderInline(trimmed.slice(2), variant, `h1-${bIdx}`)}
            </h2>
          );
        }

        const lines = block.split('\n');
        const isBulletList = lines.every((l) => /^\s*[-*]\s+/.test(l) || !l.trim());
        if (isBulletList && lines.some((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={`ul-${bIdx}`} className="list-disc pl-5 space-y-1.5">
              {lines
                .filter((l) => l.trim())
                .map((l, lIdx) => (
                  <li key={`li-${bIdx}-${lIdx}`}>
                    {renderInline(l.replace(/^\s*[-*]\s+/, ''), variant, `li-${bIdx}-${lIdx}`)}
                  </li>
                ))}
            </ul>
          );
        }

        return (
          <p key={`p-${bIdx}`} className="whitespace-pre-wrap break-words">
            {lines.map((line, lIdx) => (
              <React.Fragment key={`ln-${bIdx}-${lIdx}`}>
                {renderInline(line, variant, `ln-${bIdx}-${lIdx}`)}
                {lIdx < lines.length - 1 ? '\n' : null}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
