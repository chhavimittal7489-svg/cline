import { useEffect, useRef, useState } from "react";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";

// On-device speech recognition listening for the user's keywords (BRIEF F2). Restarts itself
// when Android ends a recognition session. Runs ONLY before a trigger; on a hit it stops, so
// the microphone is free for the panic recorder.
export const DEFAULT_KEYWORDS = ["help", "bachao", "बचाओ"];

export interface Snippet { text: string; at: number }

export function useKeywordListener(enabled: boolean, keywords: string[], onHit: (word: string, snippets: Snippet[]) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState<string | null>(null);
  const snippets = useRef<Snippet[]>([]);
  const fired = useRef(false);
  const want = useRef(enabled);
  want.current = enabled;
  const lang = useRef<"hi-IN" | "en-IN">("hi-IN");

  const start = async () => {
    try {
      ExpoSpeechRecognitionModule.start({
        lang: lang.current,
        interimResults: true,
        continuous: true,
        maxAlternatives: 3,
        contextualStrings: keywords,
        androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 10000 },
      });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    fired.current = false;
    if (!enabled) {
      ExpoSpeechRecognitionModule.abort();
      return;
    }
    void (async () => {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) return setError("Microphone permission is needed");
      void start();
    })();
    return () => ExpoSpeechRecognitionModule.abort();
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("end", () => {
    setListening(false);
    if (want.current && !fired.current) setTimeout(() => want.current && !fired.current && void start(), 300);
  });
  useSpeechRecognitionEvent("error", (e) => {
    // "language-not-supported": fall back to English. no-speech/network: just restart on "end".
    if (e.error === "language-not-supported" && lang.current === "hi-IN") lang.current = "en-IN";
    else if (e.error !== "no-speech" && e.error !== "aborted") setError(`${e.error}: ${e.message}`);
  });
  useSpeechRecognitionEvent("result", (e) => {
    const texts = e.results.map((r) => r.transcript.toLowerCase());
    setHeard(texts[0] ?? "");
    if (e.isFinal && texts[0]) snippets.current = [{ text: texts[0], at: Date.now() }, ...snippets.current].slice(0, 10);
    const word = keywords.find((k) => texts.some((t) => new RegExp(`(^|\\s)${k.toLowerCase()}(\\s|$|[.!?,])`).test(t) || t.includes(k.toLowerCase())));
    if (word && !fired.current) {
      fired.current = true;
      ExpoSpeechRecognitionModule.abort();
      const recent = texts[0] && !e.isFinal ? [{ text: texts[0], at: Date.now() }, ...snippets.current] : snippets.current;
      onHit(word, recent.slice(0, 10));
    }
  });

  return { listening, heard, error };
}
