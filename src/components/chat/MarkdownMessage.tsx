import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

export function MarkdownMessage({ text }: { text: string }) {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none prose-pre:my-2 prose-p:my-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const value = String(children).replace(/\n$/, "");
            const isBlock = className?.startsWith("language-") || value.includes("\n");
            if (isBlock) {
              return (
                <SyntaxHighlighter
                  language={match?.[1] ?? "text"}
                  style={oneDark}
                  PreTag="div"
                  customStyle={{ borderRadius: 8, fontSize: 12.5, margin: 0 }}
                >
                  {value}
                </SyntaxHighlighter>
              );
            }
            return (
              <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
