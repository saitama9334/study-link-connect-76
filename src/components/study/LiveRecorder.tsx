import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Mic, Square, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Props = {
  disabled?: boolean;
  onRecorded: (blob: Blob, mimeType: string, durationSeconds: number) => Promise<void> | void;
};

export function LiveRecorder({ disabled, onRecorded }: Props) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => stopStream(), []);

  function stopStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const mr = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      mr.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mime });
        const dur = Math.round((Date.now() - startedAtRef.current) / 1000);
        stopStream();
        setElapsed(0);
        if (blob.size < 2048) {
          toast.error("Recording was too short — please try again.");
          return;
        }
        setProcessing(true);
        try {
          await onRecorded(blob, mime, dur);
        } finally {
          setProcessing(false);
        }
      };
      mediaRef.current = mr;
      startedAtRef.current = Date.now();
      mr.start();
      setRecording(true);
      timerRef.current = window.setInterval(
        () => setElapsed(Math.round((Date.now() - startedAtRef.current) / 1000)),
        500,
      );
    } catch (e: any) {
      toast.error(e?.message ?? "Microphone access denied.");
    }
  }

  function stop() {
    setRecording(false);
    mediaRef.current?.stop();
    mediaRef.current = null;
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  if (processing) {
    return (
      <Button variant="secondary" disabled className="gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Transcribing…
      </Button>
    );
  }
  return recording ? (
    <Button onClick={stop} variant="destructive" className="gap-2">
      <Square className="h-4 w-4" /> Stop ({mm}:{ss})
    </Button>
  ) : (
    <Button onClick={start} disabled={disabled} variant="outline" className="gap-2">
      <Mic className="h-4 w-4" /> Record lecture
    </Button>
  );
}
