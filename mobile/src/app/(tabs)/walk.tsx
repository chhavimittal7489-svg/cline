import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { PinPad } from "@/components/PinPad";
import { Timeline } from "@/components/Timeline";
import { Button, Card, Field, H2, Muted, Pill, Screen, Title } from "@/components/ui";
import { currentFix, ensureLocationPermission } from "@/lib/location";
import { endSession, setActive, startSession, useActiveSession } from "@/lib/session";
import { secure } from "@/lib/storage";
import { colors, serif } from "@/theme";

const TIMERS = [2, 10, 20, 30];

function useCountdown(endsAt: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!endsAt) return null;
  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

export default function Walk() {
  const active = useActiveSession();
  const walk = active?.kind === "walk" ? active : null;
  const [dest, setDest] = useState("");
  const [minutes, setMinutes] = useState(2);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [zone, setZone] = useState<string | undefined>();
  const left = useCountdown(walk?.timerEndsAt ?? null);

  useEffect(() => {
    if (!walk) return;
    const t = setInterval(async () => setZone((await currentFix()).zoneName), 15000);
    void currentFix().then((f) => setZone(f.zoneName));
    return () => clearInterval(t);
  }, [walk]);

  const start = async () => {
    if (!(await secure.get("pin"))) return router.push("/settings");
    setBusy(true);
    try {
      await ensureLocationPermission();
      await startSession("walk", { destination: dest.trim(), timerMinutes: minutes });
      setCancelled(false);
    } catch (e) {
      Alert.alert("Could not start", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Rule 7: the duress PIN shows exactly the same screen as the real PIN.
  const onPin = async (entered: string) => {
    const pin = await secure.get("pin");
    const duress = await secure.get("duressPin");
    if (entered !== pin && entered !== duress) {
      Alert.alert("Wrong PIN", "Try again.");
      return;
    }
    setAsking(false);
    setCancelled(true);
    void endSession(entered === duress ? "duress" : "cancel");
  };

  const onEnded = useCallback(() => void setActive(null), []);

  if (cancelled && !walk) {
    return (
      <Screen>
        <Title sub="You're all set.">Walk cancelled</Title>
        <Card><Text style={{ fontSize: 16, color: colors.ink }}>Your walk has ended. Your circle won't be alerted.</Text></Card>
        <Button label="Back to home" onPress={() => { setCancelled(false); router.navigate("/"); }} />
      </Screen>
    );
  }

  if (walk) {
    return (
      <Screen>
        <Title sub={walk.destination ? `To ${walk.destination}` : "Your circle is with you"}>Walk your way.</Title>
        <Card style={{ alignItems: "center" }}>
          <Muted>Check in before the timer ends</Muted>
          <Text style={{ fontFamily: serif, fontSize: 64, color: left === "0:00" ? colors.sos : colors.ink, fontWeight: "700" }}>
            {left ?? "--:--"}
          </Text>
          {left === "0:00" ? <Text style={{ color: colors.sosDark }}>Time is up: your circle has been alerted</Text> : null}
          <View style={{ marginTop: 8 }}>
            {zone ? <Pill text={`In safe zone: ${zone} · tracking paused`} /> : <Pill text="Sharing location every 15 s" color={colors.pinkSoft} />}
          </View>
        </Card>
        {asking ? (
          <Card><PinPad onDone={onPin} title="Enter your PIN to end the walk" /></Card>
        ) : (
          <Button label="I'm safe — end walk" onPress={() => setAsking(true)} />
        )}
        <View style={{ height: 14 }} />
        <Timeline sessionId={walk.sessionId} onEnded={onEnded} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title sub="Pick a timer. If you don't check in, your circle is told where you are.">Start a walk</Title>
      <Card>
        <Field label="Where are you going?" value={dest} onChangeText={setDest} placeholder="Hostel 7" />
        <H2>Timer</H2>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {TIMERS.map((m) => (
            <Pressable key={m} onPress={() => setMinutes(m)}
              style={{ flex: 1, padding: 12, borderRadius: 14, alignItems: "center", backgroundColor: m === minutes ? colors.dark : "#fff" }}>
              <Text style={{ color: m === minutes ? "#fff" : colors.ink, fontWeight: "700" }}>{m} min</Text>
            </Pressable>
          ))}
        </View>
      </Card>
      <Button label="Start walk" onPress={start} busy={busy} />
    </Screen>
  );
}
