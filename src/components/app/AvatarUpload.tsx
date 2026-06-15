import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, Upload, Trash2 } from "lucide-react";
import { toast } from "sonner";

export function AvatarUpload({
  userId,
  name,
  size = 96,
  onChanged,
}: {
  userId: string;
  name?: string | null;
  size?: number;
  onChanged?: (url: string | null) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
      if (data?.avatar_url) setUrl(await resolveSignedUrl(data.avatar_url));
    })();
  }, [userId]);

  async function resolveSignedUrl(path: string) {
    if (path.startsWith("http")) return path;
    const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60 * 24 * 7);
    return data?.signedUrl ?? null;
  }

  async function onPick(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image");
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5 MB");
    setBusy(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${userId}/${Date.now()}.${ext}`;
      const up = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
      if (up.error) throw up.error;
      const { error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId);
      if (error) throw error;
      const signed = await resolveSignedUrl(path);
      setUrl(signed);
      onChanged?.(signed);
      toast.success("Profile picture updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
      setUrl(null);
      onChanged?.(null);
    } finally {
      setBusy(false);
    }
  }

  const initials = (name ?? "?").trim().slice(0, 2).toUpperCase();

  return (
    <div className="flex items-center gap-4">
      <Avatar style={{ height: size, width: size }} className="ring-4 ring-primary/10">
        {url && <AvatarImage src={url} alt="Avatar" />}
        <AvatarFallback className="bg-[image:var(--gradient-hero)] text-lg font-semibold text-primary-foreground">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex flex-col gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-2 h-3.5 w-3.5" />}
          {url ? "Change photo" : "Upload photo"}
        </Button>
        {url && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={remove} className="text-muted-foreground hover:text-destructive">
            <Trash2 className="mr-2 h-3.5 w-3.5" /> Remove
          </Button>
        )}
      </div>
    </div>
  );
}
