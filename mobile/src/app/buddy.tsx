import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { AVATAR_COLORS, Avatar, Button, Card, Field, H2, Muted, Pill, Screen, Title } from "@/components/ui";
import { buddyApi, clock, type BuddyMe, type Departure, type Match, type Mine } from "@/features/buddy/api";
import { Verify } from "@/features/buddy/Verify";
import { colors } from "@/theme";

// Walk together: radar of people planning a walk + departures list (design 2 "Walk together").
export default function Buddy() {
  const [me, setMe] = useState<BuddyMe | null>(null);
  const [deps, setDeps] = useState<Departure[]>([]);
  const [mine, setMine] = useState<Mine[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [from, setFrom] = useState("Library");
  const [to, setTo] = useState("Hostel 7");
  const [inMin, setInMin] = useState("15");

  const load = useCallback(async () => {
    try {
      const m = await buddyApi.me();
      setMe(m);
      if (!m.verified) return;
      const [l, ms] = await Promise.all([buddyApi.list(), buddyApi.matches()]);
      setDeps(l.requests);
      setMine(l.mine);
      setMatches(ms.matches);
    } catch (e) {
      Alert.alert("Walking buddy", (e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]));

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert("Walking buddy", (e as Error).message);
    }
  };

  const create = () => act(() => buddyApi.create(from.trim(), to.trim(), Date.now() + (Number(inMin) || 0) * 60_000));
  const pending = matches.filter((m) => m.role === "owner" && m.status === "pending");

  return (
    <Screen>
      <Pressable onPress={() => router.back()}><Muted>‹ Back</Muted></Pressable>
      <Title sub="Find verified students heading the same way.">Walk your way. Together.</Title>
      {me && !me.verified ? <Verify onDone={load} /> : null}
      {me?.verified ? (
        <>
          <View style={styles.radar}>
            <View style={[styles.ring, { width: 220, height: 220 }]} />
            <View style={[styles.ring, { width: 140, height: 140 }]} />
            <View style={styles.centre}><Text style={{ fontSize: 22 }}>👥</Text></View>
            {deps.slice(0, 5).map((d, i) => {
              const a = (i / Math.max(1, Math.min(5, deps.length))) * 2 * Math.PI - Math.PI / 2;
              return (
                <View key={d.id} style={{ position: "absolute", left: 125 + 100 * Math.cos(a) - 26, top: 125 + 100 * Math.sin(a) - 26 }}>
                  <Avatar name={d.name} color={AVATAR_COLORS[i % 5]} />
                </View>
              );
            })}
          </View>
          <Muted style={{ textAlign: "center", marginBottom: 12 }}>{deps.length} people planning a walk</Muted>

          {pending.map((m) => (
            <Card key={m.id} style={{ backgroundColor: colors.lilacSoft }}>
              <Text style={{ fontWeight: "700", color: colors.ink }}>{m.otherName} wants to walk with you</Text>
              <Muted>{m.from} → {m.to} · {clock(m.leavesAt)}</Muted>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                <Button label="Accept" style={{ flex: 1 }} onPress={() => act(() => buddyApi.accept(m.id))} />
                <Button label="Decline" variant="light" style={{ flex: 1 }} onPress={() => act(() => buddyApi.decline(m.id))} />
              </View>
            </Card>
          ))}
          {matches.filter((m) => m.status === "accepted").map((m) => (
            <Card key={m.id}><Pill text="Matched" color="#D4F1E4" /><Text style={{ marginTop: 6, color: colors.ink }}>
              Walking with {m.otherName}: {m.from} → {m.to} at {clock(m.leavesAt)}. Both circles were told.</Text></Card>
          ))}

          <H2>Departures</H2>
          {deps.map((d) => {
            const joined = matches.find((m) => m.requestId === d.id && m.role === "joiner");
            return (
              <Card key={d.id}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{d.from} → {d.to}</Text>
                <Muted>Leaves {clock(d.leavesAt)} · {d.name}{d.sameRoute ? " · same route as you" : ""}</Muted>
                <Button label={joined ? (joined.status === "pending" ? "Requested" : joined.status) : "Request to join"}
                  disabled={!!joined} onPress={() => act(() => buddyApi.join(d.id))} style={{ marginTop: 10 }} />
              </Card>
            );
          })}
          {deps.length === 0 ? <Muted style={{ marginBottom: 12 }}>Nobody else is planning a walk right now.</Muted> : null}

          <Card>
            <H2>Create a walk</H2>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Field label="From" value={from} onChangeText={setFrom} /></View>
              <View style={{ flex: 1 }}><Field label="To" value={to} onChangeText={setTo} /></View>
            </View>
            <Field label="Leaving in (minutes)" value={inMin} onChangeText={setInMin} keyboardType="number-pad" />
            <Button label="+ Create a walk" onPress={create} />
            {mine.map((m) => <Muted key={m.id} style={{ marginTop: 6 }}>Your walk: {m.from} → {m.to} at {clock(m.leavesAt)} ({m.status})</Muted>)}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  radar: { width: 250, height: 250, alignSelf: "center", alignItems: "center", justifyContent: "center", marginVertical: 8 },
  ring: { position: "absolute", borderRadius: 999, borderWidth: 1, borderColor: "#D9C8EC", borderStyle: "dashed" },
  centre: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});
