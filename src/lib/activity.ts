import { supabase } from "@/integrations/supabase/client";

export type ActivityType =
  | "upload_pdf"
  | "save_link"
  | "tag_item"
  | "share_folder"
  | "share_item"
  | "update_share"
  | "unshare"
  | "create_folder"
  | "delete_item"
  | "post_note"
  | "session.logged"
  | "goal.created"
  | "goal.completed";

export async function logActivity(
  type: ActivityType,
  opts: {
    itemId?: string | null;
    folderId?: string | null;
    recipientId?: string | null;
    metadata?: Record<string, unknown>;
  } = {},
) {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await (supabase.from("activity_events") as unknown as {
      insert: (row: Record<string, unknown>) => Promise<unknown>;
    }).insert({
      user_id: data.user.id,
      type,
      item_id: opts.itemId ?? null,
      folder_id: opts.folderId ?? null,
      recipient_id: opts.recipientId ?? null,
      metadata: opts.metadata ?? {},
    });
  } catch {
    // best-effort; activity logging shouldn't break flows
  }
}

/** Broadcast all recipients of a folder/item share batch. */
export async function logShareToRecipients(
  type: "share_folder" | "share_item" | "update_share" | "unshare",
  recipients: string[],
  opts: { itemId?: string | null; folderId?: string | null; metadata?: Record<string, unknown> },
) {
  await Promise.all(recipients.map((r) => logActivity(type, { ...opts, recipientId: r })));
}
