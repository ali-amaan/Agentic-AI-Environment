import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";

interface MarkdownRendererProps {
  content: string;
  className?: string;
  compact?: boolean; // For use in smaller contexts like AgentWorkThread
}

export const MarkdownRenderer = ({ content, className = "", compact = false }: MarkdownRendererProps) => {
  // Compact mode uses smaller, more consistent sizing
  const components: Components = compact ? {
    // Compact Headings - all use consistent small sizing
    h1: ({ children }) => (
      <p className="text-[11px] font-semibold text-slate-200 mt-2 mb-1 first:mt-0">
        {children}
      </p>
    ),
    h2: ({ children }) => (
      <p className="text-[11px] font-semibold text-slate-200 mt-2 mb-1 first:mt-0">
        {children}
      </p>
    ),
    h3: ({ children }) => (
      <p className="text-[11px] font-medium text-slate-300 mt-1.5 mb-0.5 first:mt-0">
        {children}
      </p>
    ),
    h4: ({ children }) => (
      <p className="text-[11px] font-medium text-slate-300 mt-1 mb-0.5 first:mt-0">
        {children}
      </p>
    ),

    // Compact Paragraphs
    p: ({ children }) => (
      <p className="text-[11px] text-slate-400 leading-relaxed mb-1 last:mb-0">
        {children}
      </p>
    ),

    // Compact Strong/Bold
    strong: ({ children }) => (
      <strong className="font-medium text-slate-300">{children}</strong>
    ),

    // Compact Emphasis/Italic
    em: ({ children }) => (
      <em className="italic text-slate-400">{children}</em>
    ),

    // Compact Links
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-emerald-400 hover:text-emerald-300 underline decoration-emerald-500/40 hover:decoration-emerald-400/60 transition-colors text-[11px]"
      >
        {children}
      </a>
    ),

    // Compact Unordered lists
    ul: ({ children }) => (
      <ul className="space-y-0.5 my-1 first:mt-0 last:mb-0 [&_ul]:mt-0.5 [&_ul]:ml-3 [&_ul]:my-0">
        {children}
      </ul>
    ),

    // Compact Ordered lists
    ol: ({ children }) => (
      <ol className="space-y-0.5 my-1 first:mt-0 last:mb-0 [&_ol]:mt-0.5 [&_ol]:ml-3 [&_ol]:my-0 list-decimal list-inside">
        {children}
      </ol>
    ),

    // Compact List items
    li: ({ children }) => (
      <li className="text-[11px] text-slate-400 leading-relaxed relative flex items-start gap-1.5">
        <span className="mt-[5px] flex-shrink-0 w-1 h-1 rounded-full bg-slate-500"></span>
        <span className="flex-1 [&>ul]:mt-0.5 [&>ol]:mt-0.5">{children}</span>
      </li>
    ),

    // Compact Code (inline)
    code: ({ children, className: codeClassName }) => {
      const isCodeBlock = codeClassName?.includes("language-");
      if (isCodeBlock) {
        return (
          <code className={`${codeClassName} block overflow-x-auto text-[10px]`}>
            {children}
          </code>
        );
      }
      return (
        <code className="px-1 py-0.5 rounded bg-slate-700/50 text-emerald-400 text-[10px] font-mono">
          {children}
        </code>
      );
    },

    // Compact Code blocks (pre)
    pre: ({ children }) => (
      <pre className="my-1.5 p-2 rounded bg-slate-900/60 border border-slate-700/30 overflow-x-auto text-[10px]">
        {children}
      </pre>
    ),

    // Compact Blockquotes
    blockquote: ({ children }) => (
      <blockquote className="border-l border-slate-600/50 pl-2 my-1 text-[11px] text-slate-400 italic">
        {children}
      </blockquote>
    ),

    // Compact Horizontal rule
    hr: () => (
      <hr className="my-2 border-slate-700/30" />
    ),

    // Compact Tables
    table: ({ children }) => (
      <div className="my-1.5 overflow-x-auto rounded border border-slate-700/30">
        <table className="w-full text-[10px]">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-slate-800/30 border-b border-slate-700/30">
        {children}
      </thead>
    ),
    tbody: ({ children }) => (
      <tbody className="divide-y divide-slate-700/20">
        {children}
      </tbody>
    ),
    tr: ({ children }) => (
      <tr className="hover:bg-slate-800/20 transition-colors">
        {children}
      </tr>
    ),
    th: ({ children }) => (
      <th className="px-2 py-1 text-left text-[9px] font-medium text-slate-400 uppercase tracking-wider">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="px-2 py-1 text-slate-300">
        {children}
      </td>
    ),

    // Compact Images
    img: ({ src, alt }) => (
      <img
        src={src}
        alt={alt || ""}
        className="max-w-full rounded border border-slate-700/30 my-1"
      />
    ),
  } : {
    // Normal Headings
    h1: ({ children }) => (
      <h1 className="text-lg font-bold text-slate-100 mt-4 mb-2 first:mt-0 border-b border-slate-700/50 pb-1">
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2 className="text-base font-bold text-slate-100 mt-4 mb-2 first:mt-0">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 className="text-sm font-bold text-slate-200 mt-3 mb-1.5 first:mt-0">
        {children}
      </h3>
    ),
    h4: ({ children }) => (
      <h4 className="text-sm font-semibold text-slate-200 mt-2 mb-1 first:mt-0">
        {children}
      </h4>
    ),

    // Paragraphs
    p: ({ children }) => (
      <p className="text-slate-300 leading-relaxed mb-2 last:mb-0">
        {children}
      </p>
    ),

    // Strong/Bold
    strong: ({ children }) => (
      <strong className="font-semibold text-slate-100">{children}</strong>
    ),

    // Emphasis/Italic
    em: ({ children }) => (
      <em className="italic text-slate-300">{children}</em>
    ),

    // Links
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-emerald-400 hover:text-emerald-300 underline decoration-emerald-500/40 hover:decoration-emerald-400/60 transition-colors inline-flex items-center gap-0.5"
      >
        {children}
        <svg className="w-3 h-3 inline-block opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
        </svg>
      </a>
    ),

    // Unordered lists
    ul: ({ children }) => (
      <ul className="space-y-1.5 text-sm text-slate-300 my-2 first:mt-0 last:mb-0 [&_ul]:mt-1.5 [&_ul]:ml-4 [&_ul]:my-0">
        {children}
      </ul>
    ),

    // Ordered lists
    ol: ({ children }) => (
      <ol className="space-y-1.5 text-sm text-slate-300 my-2 first:mt-0 last:mb-0 list-decimal list-inside [&_ol]:mt-1.5 [&_ol]:ml-4 [&_ol]:my-0">
        {children}
      </ol>
    ),

    // List items
    li: ({ children }) => (
      <li className="text-sm text-slate-200 leading-relaxed relative flex items-start gap-2">
        <span className="mt-1.5 flex-shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500/60"></span>
        <span className="flex-1 [&>ul]:mt-1.5 [&>ol]:mt-1.5">{children}</span>
      </li>
    ),

    // Code (inline)
    code: ({ children, className: codeClassName }) => {
      // Check if it's a code block (has language class) vs inline code
      const isCodeBlock = codeClassName?.includes("language-");
      
      if (isCodeBlock) {
        return (
          <code className={`${codeClassName} block overflow-x-auto`}>
            {children}
          </code>
        );
      }
      
      return (
        <code className="px-1.5 py-0.5 rounded bg-slate-700/70 text-emerald-300 text-xs font-mono">
          {children}
        </code>
      );
    },

    // Code blocks (pre)
    pre: ({ children }) => (
      <pre className="my-3 p-3 rounded-lg bg-slate-900/80 border border-slate-700/50 overflow-x-auto text-xs">
        {children}
      </pre>
    ),

    // Blockquotes
    blockquote: ({ children }) => (
      <blockquote className="border-l-2 border-emerald-500/50 pl-3 my-2 text-slate-300 italic">
        {children}
      </blockquote>
    ),

    // Horizontal rule
    hr: () => (
      <hr className="my-4 border-slate-700/50" />
    ),

    // Tables
    table: ({ children }) => (
      <div className="my-3 overflow-x-auto rounded-lg border border-slate-700/50">
        <table className="w-full text-sm">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-slate-800/50 border-b border-slate-700/50">
        {children}
      </thead>
    ),
    tbody: ({ children }) => (
      <tbody className="divide-y divide-slate-700/30">
        {children}
      </tbody>
    ),
    tr: ({ children }) => (
      <tr className="hover:bg-slate-800/30 transition-colors">
        {children}
      </tr>
    ),
    th: ({ children }) => (
      <th className="px-3 py-2 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="px-3 py-2 text-slate-200">
        {children}
      </td>
    ),

    // Images
    img: ({ src, alt }) => (
      <img
        src={src}
        alt={alt || ""}
        className="max-w-full rounded-lg border border-slate-700/50 my-2"
      />
    ),
  };

  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

