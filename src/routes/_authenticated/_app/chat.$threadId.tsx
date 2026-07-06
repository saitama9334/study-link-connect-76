import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Bot, User as UserIcon, Send, StopCircle, RefreshCw, Sparkles, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { getThreadMessages, deleteLastAssistant } from "@/lib/chat.functions";
import { MarkdownMessage } from "@/components/chat/MarkdownMessage";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/_app/chat/$threadId")({
  component: ChatThread,
});

const SUGGESTIONS = [
  "Explain the Pythagorean theorem with a real-world example",
  "Quiz me on 5 questions about cellular respiration",
  "Summarize the causes of World War I in bullet points",
  "Help me build a study plan for finals in 2 weeks",
];


function ChatThread() {
  const { threadId } = Route.useParams();
  const qc = useQueryClient();
  const search = useSearch({ from: "/_authenticated/_app/chat" }) as {
    source?: string;
    title?: string;
  };
  const sourceId = search.source;
  const sourceTitle = search.title;

  const { data: initial, isLoading } = useQuery({
    queryKey: ["chat-messages", threadId],
    queryFn: () => getThreadMessages({ data: { threadId } }),
  });

  const initialMessages = useMemo<UIMessage[]>(
    () =>
      (initial ?? []).map((m) => ({
        id: m.id,
        role: m.role,
        parts: m.parts as UIMessage["parts"],
      })),
    [initial],
  );

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: { threadId, sourceId: sourceId ?? null },
        headers: async () => {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token ?? "";
          return { Authorization: `Bearer ${token}` };
        },
      }),
    [threadId, sourceId],
  );

  const { messages, sendMessage, status, stop, regenerate, error, setMessages } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (e) => toast.error(e.message || "Chat failed"),
    onFinish: () => {
      qc.invalidateQueries({ queryKey: ["chat-threads"] });
    },
  });

  // Re-hydrate when initial messages arrive
  useEffect(() => {
    if (initialMessages.length && messages.length === 0) {
      setMessages(initialMessages);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMessages]);

  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Prefill composer once when a source is attached to a fresh chat
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current) return;
    if (!isLoading && messages.length === 0 && sourceTitle && input === "") {
      setInput(`Using "${sourceTitle}" as my source, give me a concise overview and the 5 most important concepts I should know.`);
      prefilled.current = true;
    }
  }, [isLoading, messages.length, sourceTitle, input]);

  const busy = status === "submitted" || status === "streaming";

  function submit(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    sendMessage({ text: value });
    setInput("");
  }

  async function handleRegenerate() {
    await deleteLastAssistant({ data: { threadId } });
    regenerate();
  }

  const empty = !isLoading && messages.length === 0;


  return (
    <div className="flex h-full flex-1 flex-col bg-gradient-to-b from-background to-muted/30">
      <div className="flex items-center gap-2 border-b border-border bg-card/60 px-4 py-3 backdrop-blur">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
          <Bot className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-secondary">StudyLink AI</p>
          <p className="text-xs text-muted-foreground">
            {sourceTitle ? (
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3 w-3" /> Chatting about <span className="font-medium text-secondary">{sourceTitle}</span>
              </span>
            ) : (
              "Your personal study coach"
            )}
          </p>
        </div>

        {messages.some((m) => m.role === "assistant") && (
          <Button size="sm" variant="ghost" onClick={handleRegenerate} disabled={busy}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Regenerate
          </Button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
          {empty && (
            <div className="animate-fade-in-up flex flex-col items-center gap-4 py-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <Sparkles className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-secondary">How can I help you study today?</h3>
                <p className="text-sm text-muted-foreground">Try one of these to get started</p>
              </div>
              <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="press-scale rounded-xl border border-border bg-card p-3 text-left text-sm text-muted-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-foreground hover:shadow-sm"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}

          {status === "submitted" && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Bot className="h-4 w-4" />
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {error.message}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-border bg-card/60 p-3 backdrop-blur">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
          className="mx-auto flex max-w-3xl items-end gap-2"
        >
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(input);
              }
            }}
            placeholder="Ask anything about your studies…"
            rows={1}
            className="min-h-[44px] max-h-40 resize-none"
          />
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => stop()}>
              <StopCircle className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="submit" disabled={!input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          )}
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[10px] text-muted-foreground">
          AI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";
  const text = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("");

  if (isUser) {
    return (
      <div className="animate-fade-in-up flex flex-row-reverse gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <UserIcon className="h-4 w-4" />
        </div>
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-sm">
          <p className="whitespace-pre-wrap">{text}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="animate-fade-in-up flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Bot className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 pt-1 text-sm text-foreground">
        <MarkdownMessage text={text} />
      </div>
    </div>
  );
}
