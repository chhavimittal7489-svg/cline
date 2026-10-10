import { useEffect, useRef, useState } from "react";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import { api } from "@/lib/api";

// Panic mode: record 10 s chunks and upload each one (multipart, seq). Failed uploads are
// kept on disk and retried in order, so nothing is lost while offline.
interface Pending { seq: number; uri: string; startedAt: number }

export function usePanicRecorder(sessionId: string | null, chunkSeconds = 10) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [uploaded, setUploaded] = useState(0);
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Pending[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    if (!sessionId) return;
    let stop = false;
    const dir = new Directory(Paths.document, "panic-audio");
    if (!dir.exists) dir.create();

    const flush = async () => {
      while (queue.current.length) {
        const c = queue.current[0];
        const form = new FormData();
        form.append("seq", String(c.seq));
        form.append("startedAt", String(c.startedAt));
        form.append("durationMs", String(chunkSeconds * 1000));
        form.append("audio", { uri: c.uri, name: `chunk-${c.seq}.m4a`, type: "audio/mp4" } as unknown as Blob);
        try {
          await api.post(`/sessions/${sessionId}/audio`, form, 30_000);
          queue.current.shift();
          setUploaded((n) => n + 1);
          try { new File(c.uri).delete(); } catch { /* ignore */ }
        } catch {
          break; // offline: retry on the next chunk
        }
      }
      setQueued(queue.current.length);
    };

    const loop = async () => {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) return setError("Microphone permission is needed to record");
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: true, allowsBackgroundRecording: true });
      while (!stop) {
        const startedAt = Date.now();
        try {
          await recorder.prepareToRecordAsync();
          recorder.record();
          await new Promise((r) => setTimeout(r, chunkSeconds * 1000));
          await recorder.stop();
        } catch (e) {
          setError((e as Error).message);
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        if (recorder.uri) {
          // Move out of the cache so a crash or restart can't lose it.
          const src = new File(recorder.uri);
          const dest = new File(dir, `${sessionId}-${seq.current}.m4a`);
          try { src.move(dest); } catch { /* keep original */ }
          queue.current.push({ seq: seq.current++, uri: dest.exists ? dest.uri : recorder.uri, startedAt });
          void flush();
        }
      }
    };
    void loop();
    return () => {
      stop = true;
      void recorder.stop().catch(() => undefined);
    };
  }, [sessionId, chunkSeconds, recorder]);

  return { uploaded, queued, error };
}
