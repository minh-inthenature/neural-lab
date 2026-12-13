import { Fragment, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { LessonDiagram } from '../../types/curriculum';
import { ArchitectureDiagram } from '../learn/ArchitectureDiagram';
import { LessonDiagramSvg } from './LessonDiagramSvg';

export type LessonReadingMode = 'intuition' | 'full';

interface MarkdownRendererProps {
  content: string;
  diagrams?: LessonDiagram[];
  onSelectArchBlock?: (archId: string, blockId: string) => void;
  readingMode?: LessonReadingMode;
}

interface MarkdownSection {
  heading: string | null;
  body: string;
}

function splitTopLevelSections(markdown: string): MarkdownSection[] {
  const lines = markdown.split('\n');
  const sections: MarkdownSection[] = [];
  let currentHeading: string | null = null;
  let currentLines: string[] = [];
  let inCodeFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence && /^##\s+/.test(line)) {
      if (currentLines.length > 0 || currentHeading !== null) {
        sections.push({ heading: currentHeading, body: currentLines.join('\n') });
      }
      currentHeading = line.replace(/^##\s+/, '').trim();
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.length > 0 || currentHeading !== null) {
    sections.push({ heading: currentHeading, body: currentLines.join('\n') });
  }
  return sections;
}

function isDeepResearchSection(heading: string | null, body: string): boolean {
  if (!heading) return false;
  if (/\{\{(arch|diagram):[a-z0-9-]+\}\}/i.test(body)) return false;
  return /math|derivation|pytorch|python|implementation|pitfall|tradeoff|ablation|engineering|update rules|comparison|toolkit|complexity/i.test(
    heading
  );
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function CodeBlock({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const rawCode = extractText(children).replace(/\n$/, '');
  const isPython = className?.includes('language-python') ?? false;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard might be unavailable in restricted contexts
    }
  };

  const handleTryInLab = () => {
    navigate('/lab', { state: { preloadCode: rawCode } });
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          {isPython ? 'Python' : 'Code'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-3 w-3 text-[var(--accent-sage)]" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {isPython && (
            <button
              type="button"
              onClick={handleTryInLab}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Play className="h-3 w-3" />
              Try in Lab
            </button>
          )}
        </div>
      </div>
      <pre className="!my-0 !rounded-none !border-0 !bg-transparent">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
}

function MarkdownSegmentBlock({
  content,
  diagrams,
  onSelectArchBlock,
}: {
  content: string;
  diagrams: LessonDiagram[];
  onSelectArchBlock?: (archId: string, blockId: string) => void;
}) {
  const segments = content.split(/(\{\{(?:diagram|arch):[a-z0-9-]+\}\})/gi);

  return (
    <>
      {segments.map((segment, index) => {
        const diagMatch = segment.match(/^\{\{diagram:([a-z0-9-]+)\}\}$/i);
        if (diagMatch) {
          const diagramId = diagMatch[1];
          const meta = diagrams.find((d) => d.id === diagramId);
          return (
            <LessonDiagramSvg
              key={`diag-${diagramId}-${index}`}
              id={diagramId}
              title={meta?.title}
              caption={meta?.caption}
            />
          );
        }

        const archMatch = segment.match(/^\{\{arch:([a-z0-9-]+)\}\}$/i);
        if (archMatch) {
          const archId = archMatch[1];
          return (
            <ArchitectureDiagram
              key={`arch-${archId}-${index}`}
              architectureId={archId}
              onSelectBlock={onSelectArchBlock}
            />
          );
        }

        if (!segment.trim()) return null;

        return (
          <Fragment key={`md-${index}`}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeKatex, rehypeHighlight]}
              components={{
                pre({ children }) {
                  const child = Array.isArray(children) ? children[0] : children;
                  if (isValidElement<{ className?: string; children?: ReactNode }>(child)) {
                    return (
                      <CodeBlock className={child.props.className}>
                        {child.props.children}
                      </CodeBlock>
                    );
                  }
                  return <pre>{children}</pre>;
                },
              }}
            >
              {segment}
            </ReactMarkdown>
          </Fragment>
        );
      })}
    </>
  );
}

export function MarkdownRenderer({
  content,
  diagrams = [],
  onSelectArchBlock,
  readingMode = 'full',
}: MarkdownRendererProps) {
  if (readingMode === 'intuition') {
    const sections = splitTopLevelSections(content);
    return (
      <div className="lesson-prose">
        {sections.map((section, idx) => {
          if (isDeepResearchSection(section.heading, section.body)) {
            return (
              <details
                key={`sec-${idx}`}
                className="my-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3"
              >
                <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                  Expand Research Depth: {section.heading}
                </summary>
                <div className="mt-2 border-t border-[var(--border-divider)] pt-2">
                  <MarkdownSegmentBlock
                    content={section.body}
                    diagrams={diagrams}
                    onSelectArchBlock={onSelectArchBlock}
                  />
                </div>
              </details>
            );
          }

          return (
            <MarkdownSegmentBlock
              key={`sec-${idx}`}
              content={section.body}
              diagrams={diagrams}
              onSelectArchBlock={onSelectArchBlock}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div className="lesson-prose">
      <MarkdownSegmentBlock
        content={content}
        diagrams={diagrams}
        onSelectArchBlock={onSelectArchBlock}
      />
    </div>
  );
}
