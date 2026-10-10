import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Field, H2, Muted, Pill, Screen, Title } from "@/components/ui";
import { DEFAULT_KEYWORDS, useKeywordListener } from "@/features/suspicion/listener";
import { api } from "@/lib/api";
import { ensureLocationPermission } from "@/lib/location";
import { endSession, setActive, startSession, triggerPanic, useActiveSession } from "@/lib/session";
import { KEYS, getJson, setJson } from "@/lib/storage";
import { colors } from "@/theme";

// "I feel uneasy": suspicion mode. Listens for keywords for 30 min, then turns itself off.
export default function Uneasy() {
  const active = useActiveSession();
  const on = active?.kind === "suspicion" ? active : null;
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const keywords = [...DEFAULT_KEYWORDS, ...(custom.trim() ? [custom.trim().toLowerCase()] : [])];

  useEffect(() => void getJson<string>(KEYS.keywords, "").then(setCustom), []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Auto-off on the phone too (the server ends it at the same time).
  useEffect(() => {
    if (on?.expiresAt && now > on.expiresAt) void setActive(null);
  }, [now, on]);

  const { listening, heard, error } = useKeywordListener(!!on, keywords, async (word, snippets) => {
    try {
      await triggerPanic({ word, snippets });
    } catch {
      await triggerPanic().catch(() => undefined);
    }
    router.replace("/sos");
  });

  const start = async () => {
    setBusy(true);
    try {
      await setJson(KEYS.keywords, custom.trim());
      await ensureLocationPermission();
      await startSession("suspicion", {});
    } catch (e) {
      Alert.alert("Could not start", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const extend = async () => {
    if (!on) return;
    const r = await api.post<{ expiresAt: number }>(`/sessions/${on.sessionId}/extend`, { minutes: 30 }).catch(() => null);
    if (r) await setActive({ ...on, expiresAt: r.expiresAt });
  };

  const left = on?.expiresAt ? Math.max(0, Math.round((on.expiresAt - now) / 60000)) : 0;

  return (
    <Screen>
      <Pressable onPress={() => router.back()}><Muted>‹ Back</Muted></Pressable>
      <Title sub="If you say one of your words, your circle is alerted and recording starts.">I feel uneasy</Title>
      {on ? (
        <>
          <Card>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Pill text={listening ? "● Listening" : "Starting microphone…"} color={listening ? "#D4F1E4" : colors.pinkSoft} />
              <Pill text={`Turns off in ${left} min`} />
            </View>
            <Text style={{ marginTop: 12, color: colors.ink }}>Words: {keywords.join(", ")}</Text>
            <Muted style={{ marginTop: 6 }}>Heard: {heard || "…"}</Muted>
            {error ? <Muted style={{ color: colors.sosDark, marginTop: 6 }}>{error}</Muted> : null}
          </Card>
          <Button label="Stay on 30 more minutes" variant="light" onPress={extend} />
          <View style={{ height: 10 }} />
          <Button label="I'm OK now — turn off" onPress={() => void endSession("cancel")} />
        </>
      ) : (
        <>
          <Card>
            <H2>Your words</H2>
            <Muted>"help" and "bachao" always work. Add one more word only you would say.</Muted>
            <Field value={custom} onChangeText={setCustom} placeholder="Custom word, e.g. pineapple" autoCapitalize="none" style={{ marginTop: 10 }} />
            <Muted>Listening runs on this phone. Nothing is recorded until a word is heard. Turns off after 30 minutes.</Muted>
          </Card>
          <Button label="Start listening" onPress={start} busy={busy} />
        </>
      )}
    </Screen>
  );
}
