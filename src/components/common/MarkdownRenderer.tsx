import { Fragment, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { LessonDiagram } from '../../types/curriculum';
import { LessonDiagramSvg } from './LessonDiagramSvg';

interface MarkdownRendererProps {
  content: string;
  diagrams?: LessonDiagram[];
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
    <div className="my-4 overflow-hidden rounded-xl border border-[#E6E2D8] bg-[#FAF8F4]">
      <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-[#F3F0E9] px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#68655E]">
          {isPython ? 'Python' : 'Code'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#68655E] hover:bg-white hover:text-[#191918]"
          >
            {copied ? <Check className="h-3 w-3 text-[#4A7C59]" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {isPython && (
            <button
              type="button"
              onClick={handleTryInLab}
              className="inline-flex items-center gap-1 rounded-md border border-[#DCD7CD] bg-white px-2.5 py-1 text-[11px] font-medium text-[#191918] hover:bg-[#FAF8F4]"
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

export function MarkdownRenderer({ content, diagrams = [] }: MarkdownRendererProps) {
  const segments = content.split(/(\{\{diagram:[a-z0-9-]+\}\})/gi);

  return (
    <div className="lesson-prose">
      {segments.map((segment, index) => {
        const match = segment.match(/^\{\{diagram:([a-z0-9-]+)\}\}$/i);
        if (match) {
          const diagramId = match[1];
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
    </div>
  );
}
