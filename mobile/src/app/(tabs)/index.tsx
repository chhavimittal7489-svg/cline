import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar, AVATAR_COLORS, Button, Card, H2, Muted, Screen } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { useActiveSession } from "@/lib/session";
import { secure } from "@/lib/storage";
import { colors, serif } from "@/theme";

export default function Home() {
  const [me, setMe] = useState<Me | null>(null);
  const [setup, setSetup] = useState(true);
  const active = useActiveSession();

  useFocusEffect(useCallback(() => {
    void (async () => {
      const token = await secure.get("token");
      const pin = await secure.get("pin");
      setSetup(!!token && !!pin);
      if (token) setMe(await api.get<Me>("/me").catch(() => null));
    })();
  }, []));

  return (
    <Screen>
      <View style={styles.top}>
        <Text style={styles.brand}>☾ SafeWalk</Text>
        <Pressable onPress={() => router.push("/settings")} style={styles.gear}><Text style={{ fontSize: 18 }}>⚙</Text></Pressable>
      </View>
      <Text style={styles.hero}>Go where life takes you.</Text>
      <Text style={styles.heroSub}>Choose who stays with you.</Text>

      {!setup ? (
        <Card style={{ backgroundColor: colors.lilacSoft }}>
          <H2>Let's set you up</H2>
          <Muted>Add the server address, your name, your PINs and your circle.</Muted>
          <Button label="Open settings" onPress={() => router.push("/settings")} style={{ marginTop: 10 }} />
        </Card>
      ) : null}

      {active ? (
        <Pressable onPress={() => router.push(active.kind === "suspicion" ? "/uneasy" : active.kind === "walk" ? "/walk" : "/sos")}>
          <Card style={{ backgroundColor: colors.dark }}>
            <Text style={{ color: "#fff", fontSize: 17, fontWeight: "700" }}>
              {active.kind === "walk" ? "Walk in progress" : active.kind === "suspicion" ? "Listening for your words" : "Your circle has been alerted"}
            </Text>
            <Text style={{ color: "#ddd", marginTop: 4 }}>Tap to open</Text>
          </Card>
        </Pressable>
      ) : null}

      <Pressable onPress={() => router.push("/settings")}>
        <Card>
          <H2>Your circle ›</H2>
          <Muted>People you trust, always close.</Muted>
          <View style={{ flexDirection: "row", gap: 14, marginTop: 12 }}>
            {(me?.contacts ?? []).slice(0, 4).map((c, i) => <Avatar key={c.id} name={c.name} color={AVATAR_COLORS[i % 5]} />)}
            <View style={[styles.add]}><Text style={{ fontSize: 22, color: colors.inkSoft }}>+</Text></View>
          </View>
        </Card>
      </Pressable>

      <Card style={{ backgroundColor: colors.dark }}>
        <Text style={[styles.cardTitle, { color: "#fff" }]}>A little company?</Text>
        <Text style={{ color: "#e8dcef", marginVertical: 8 }}>Plan a walk with people you trust or join others heading the same way.</Text>
        <Button label="Find a walking buddy →" variant="lilac" onPress={() => router.push("/buddy")} />
      </Card>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable style={{ flex: 1 }} onPress={() => router.push("/uneasy")}>
          <Card><Text style={styles.small}>🎙  I feel uneasy</Text><Muted>Listen for help words</Muted></Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => router.push("/zones")}>
          <Card><Text style={styles.small}>📍  Private zones</Text><Muted>Your safe areas</Muted></Card>
        </Pressable>
      </View>
      <Pressable onPress={() => router.push("/help")}>
        <Card><Text style={styles.small}>📖  Help, when you need it ›</Text><Muted>Helplines, nearby police and hospitals, medical help.</Muted></Card>
      </Pressable>
      <Button label="Start a walk" onPress={() => router.push("/walk")} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  brand: { fontFamily: serif, fontSize: 22, color: colors.ink },
  gear: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  hero: { fontFamily: serif, fontSize: 36, lineHeight: 42, fontWeight: "700", color: colors.ink },
  heroSub: { color: colors.inkSoft, fontSize: 15, marginBottom: 16, marginTop: 4 },
  add: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontFamily: serif, fontSize: 24, fontWeight: "700" },
  small: { fontSize: 15, fontWeight: "700", color: colors.ink, marginBottom: 4 },
});
