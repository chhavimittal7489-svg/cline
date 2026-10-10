import { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { PinPad } from "@/components/PinPad";
import { Timeline } from "@/components/Timeline";
import { Button, Card, Muted, Pill, Screen, Title } from "@/components/ui";
import { usePanicRecorder } from "@/features/panic/recorder";
import { endSession, setActive, triggerPanic, useActiveSession } from "@/lib/session";
import { secure } from "@/lib/storage";
import { colors } from "@/theme";

// SOS: one press alerts the circle instantly and starts recording. Works inside safe zones too.
export default function Sos() {
  const active = useActiveSession();
  const panic = active?.kind === "panic" ? active : null;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const rec = usePanicRecorder(panic?.sessionId ?? null);

  const press = async () => {
    setBusy(true);
    try {
      await triggerPanic();
      setDone(false);
    } catch (e) {
      Alert.alert("Could not reach the server", `${(e as Error).message}. Call 112 now.`);
    } finally {
      setBusy(false);
    }
  };

  const onPin = async (entered: string) => {
    const pin = await secure.get("pin");
    const duress = await secure.get("duressPin");
    if (entered !== pin && entered !== duress) return Alert.alert("Wrong PIN", "Try again.");
    setAsking(false);
    setDone(true);
    void endSession(entered === duress ? "duress" : "cancel");
  };

  const onEnded = useCallback(() => void setActive(null), []);

  if (done && !panic) {
    return (
      <Screen>
        <Title sub="You're all set.">Alert cancelled</Title>
        <Card><Text style={{ fontSize: 16, color: colors.ink }}>Recording stopped. Your circle has been told you are OK.</Text></Card>
        <Button label="Back to home" onPress={() => { setDone(false); router.navigate("/"); }} />
      </Screen>
    );
  }

  if (panic) {
    return (
      <Screen>
        <Title sub="Your circle has your live location.">Help is on the way</Title>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={styles.rec} />
            <Text style={{ fontWeight: "700", color: colors.ink }}>Recording · {rec.uploaded} clips shared</Text>
          </View>
          {rec.queued ? <Muted>{rec.queued} clips waiting for signal</Muted> : null}
          {rec.error ? <Muted style={{ color: colors.sosDark }}>{rec.error}</Muted> : null}
          <View style={{ marginTop: 8 }}><Pill text="Location every 5 s" color={colors.pinkSoft} /></View>
        </Card>
        <Timeline sessionId={panic.sessionId} onEnded={onEnded} />
        {asking ? (
          <Card><PinPad onDone={onPin} title="Enter your PIN to stop" /></Card>
        ) : (
          <Button label="I'm safe — stop" variant="light" onPress={() => setAsking(true)} />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <Title sub="Press and your circle is alerted instantly with your live location. Audio is recorded and shared with them.">SOS</Title>
      <View style={{ alignItems: "center", marginVertical: 24 }}>
        <Pressable onPress={press} disabled={busy} style={({ pressed }) => [styles.big, pressed && { transform: [{ scale: 0.97 }] }]}>
          <Text style={styles.bigText}>{busy ? "Sending…" : "SOS"}</Text>
          <Text style={{ color: "#fff", opacity: 0.9 }}>Tap to alert</Text>
        </Pressable>
      </View>
      <Muted style={{ textAlign: "center" }}>Works everywhere, including inside your safe zones.</Muted>
      <Button label="Medical emergency →" variant="light" onPress={() => router.navigate("/help")} style={{ marginTop: 20 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  big: {
    width: 220, height: 220, borderRadius: 110, backgroundColor: colors.sos, alignItems: "center", justifyContent: "center",
    borderWidth: 12, borderColor: "#FFD1D8",
  },
  bigText: { color: "#fff", fontSize: 54, fontWeight: "900" },
  rec: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sos },
});
