import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { readingViewInputSchema } from "@/lib/readingView.server";
import { runReadingEnhancement } from "@/lib/readingView.run.server";

export const enhanceTextForReading = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => readingViewInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    return await runReadingEnhancement(context.supabase, data.itemId, data.style);
  });
