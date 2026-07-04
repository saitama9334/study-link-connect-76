import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

const SYSTEM_PROMPT =
  "You are StudyLink Assistant — a friendly, precise study coach for students. " +
  "Explain step-by-step, use short examples, and format answers in Markdown. " +
  "When showing code, always use fenced code blocks with a language tag.";

type ChatBody = { messages: UIMessage[]; threadId: string; sourceId?: string | null };

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) return new Response("Unauthorized", { status: 401 });

        const url = process.env.SUPABASE_URL!;
        const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
        const lovableKey = process.env.LOVABLE_API_KEY;
        if (!lovableKey) return new Response("AI is not configured", { status: 500 });

        const supabase = createClient<Database>(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userData, error: userErr } = await supabase.auth.getUser(token);
        if (userErr || !userData.user) return new Response("Unauthorized", { status: 401 });
        const userId = userData.user.id;

        const body = (await request.json()) as ChatBody;
        const { messages, threadId, sourceId } = body;
        if (!threadId || !Array.isArray(messages)) {
          return new Response("Bad request", { status: 400 });
        }

        // Verify thread ownership
        const { data: thread, error: threadErr } = await supabase
          .from("chat_threads")
          .select("id, title")
          .eq("id", threadId)
          .eq("user_id", userId)
          .maybeSingle();
        if (threadErr || !thread) return new Response("Thread not found", { status: 404 });

        // Optional: load source context (works for any library item type)
        let systemPrompt = SYSTEM_PROMPT;
        if (sourceId) {
          const { data: item } = await supabase
            .from("library_items")
            .select("title, type, pdf_text")
            .eq("id", sourceId)
            .maybeSingle();
          if (item?.pdf_text && item.pdf_text.length > 50) {
            const excerpt = item.pdf_text.slice(0, 60_000);
            systemPrompt +=
              `\n\nThe student has attached a ${item.type} source titled "${item.title}". ` +
              `Ground every answer in this source's content and quote short passages when useful. ` +
              `If the answer isn't in the source, say so and answer from general knowledge.` +
              `\n\n<source type="${item.type}" title="${item.title}">\n${excerpt}\n</source>`;
          }
        }

        // Persist the latest user message (last message with role=user)
        const lastUser = [...messages].reverse().find((m) => m.role === "user");
        if (lastUser) {
          await supabase.from("chat_messages").insert({
            thread_id: threadId,
            user_id: userId,
            role: "user",
            parts: lastUser.parts as never,
          });
          // Auto-title thread from first user turn
          if (!thread.title || thread.title === "New chat") {
            const text = lastUser.parts
              .map((p) => (p.type === "text" ? p.text : ""))
              .join(" ")
              .trim()
              .slice(0, 60);
            if (text) {
              await supabase.from("chat_threads").update({ title: text }).eq("id", threadId);
            }
          }
        }

        const gateway = createLovableAiGatewayProvider(lovableKey);
        const model = gateway("google/gemini-3-flash-preview");

        const result = streamText({
          model,
          system: systemPrompt,
          messages: await convertToModelMessages(messages),
        });



        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onFinish: async ({ responseMessage }) => {
            try {
              await supabase.from("chat_messages").insert({
                thread_id: threadId,
                user_id: userId,
                role: "assistant",
                parts: responseMessage.parts as never,
              });
              await supabase
                .from("chat_threads")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", threadId);
            } catch (e) {
              console.error("[chat] persist assistant failed", e);
            }
          },
        });
      },
    },
  },
});
