import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Sparkles, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listChatThreads, createChatThread } from "@/lib/chat.functions";

export const Route = createFileRoute("/_authenticated/_app/chat/")({
  component: ChatIndex,
});

function ChatIndex() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const search = useSearch({ from: "/_authenticated/_app/chat" }) as {
    source?: string;
    title?: string;
    fresh?: number;
  };
  const hasSource = !!search.source;

  const { data: threads, isLoading } = useQuery({
    queryKey: ["chat-threads"],
    queryFn: () => listChatThreads(),
  });

  const createMut = useMutation({
    mutationFn: () => createChatThread(),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ["chat-threads"] });
      navigate({
        to: "/chat/$threadId",
        params: { threadId: t.id },
        search: hasSource ? { source: search.source, title: search.title } : undefined,
        replace: true,
      });
    },
  });

  // Auto-create a new thread when a PDF source was passed in
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    if (hasSource) {
      bootstrapped.current = true;
      createMut.mutate();
      return;
    }
    if (!isLoading && threads && threads.length > 0) {
      bootstrapped.current = true;
      navigate({
        to: "/chat/$threadId",
        params: { threadId: threads[0].id },
        replace: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, threads, hasSource]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
        <Bot className="h-7 w-7 text-primary" />
      </div>
      <div>
        <h2 className="text-2xl font-semibold text-secondary">StudyLink AI</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Ask questions, get explanations, quiz yourself, or brainstorm with your personal study coach.
        </p>
        {hasSource && (
          <div className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
            <FileText className="h-3 w-3" /> Loading {search.title ?? "your document"}…
          </div>
        )}
      </div>
      <Button onClick={() => createMut.mutate()} disabled={createMut.isPending}>
        <Sparkles className="mr-2 h-4 w-4" /> Start a new chat
      </Button>
    </div>
  );
}
