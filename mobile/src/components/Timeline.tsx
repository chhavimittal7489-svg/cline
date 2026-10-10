import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { api, type SessionStatus } from "@/lib/api";
import { colors } from "@/theme";
import { Card, H2, Muted } from "./ui";

const ICON = { alert: "🔔", agent: "🤖", ack: "✅", info: "ℹ️" } as const;
const time = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

// "Stay with me": polls GET /sessions/:id/status every 5 s and shows what has happened.
export function Timeline({ sessionId, onEnded }: { sessionId: string; onEnded?: () => void }) {
  const [st, setSt] = useState<SessionStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const s = await api.get<SessionStatus>(`/sessions/${sessionId}/status`);
        if (!alive) return;
        setSt(s);
        if (s.status === "ended") onEnded?.();
      } catch { /* offline: keep last state */ }
    };
    void load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sessionId, onEnded]);

  return (
    <Card>
      <H2>Stay with me</H2>
      {!st || st.timeline.length === 0 ? (
        <Muted>Your circle is watching. Nothing has been sent yet.</Muted>
      ) : (
        st.timeline.slice().reverse().map((i, n) => (
          <View key={n} style={{ flexDirection: "row", paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.line }}>
            <Text style={{ width: 26 }}>{ICON[i.kind]}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink, fontSize: 14 }}>{i.text}</Text>
              <Muted>{time(i.at)}</Muted>
            </View>
          </View>
        ))
      )}
      {st && st.chunksReceived > 0 ? <Muted style={{ marginTop: 8 }}>{st.chunksReceived} audio clips shared with your circle</Muted> : null}
    </Card>
  );
}
