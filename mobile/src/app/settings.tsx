import Slider from "@react-native-community/slider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Circle } from "@/components/Circle";
import { Button, Card, Field, H2, Muted, Screen, Title } from "@/components/ui";
import { api, serverUrl, type Me } from "@/lib/api";
import { ensureLocationPermission } from "@/lib/location";
import { KEYS, secure } from "@/lib/storage";
import { colors } from "@/theme";

export default function Settings() {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [duress, setDuress] = useState("");
  const [me, setMe] = useState<Me | null>(null);
  const [wait, setWait] = useState(5);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const m = await api.get<Me>("/me");
      setMe(m);
      setName(m.name);
      setWait(Math.round(m.escalationWaitSeconds / 60));
    } catch { /* not registered yet */ }
  };

  useEffect(() => {
    void (async () => {
      setUrl(await serverUrl());
      setPin((await secure.get("pin")) ?? "");
      setDuress((await secure.get("duressPin")) ?? "");
      if (await secure.get("token")) await refresh();
    })();
  }, []);

  const save = async () => {
    if (!/^\d{4}$/.test(pin) || !/^\d{4}$/.test(duress) || pin === duress) {
      Alert.alert("PINs", "Choose two different 4-digit PINs: your PIN and an emergency (duress) PIN.");
      return;
    }
    setBusy(true);
    try {
      await AsyncStorage.setItem(KEYS.serverUrl, url.trim().replace(/\/+$/, ""));
      await secure.set("pin", pin);
      await secure.set("duressPin", duress);
      const body = { name: name.trim() || "Me", escalationWaitSeconds: wait * 60 };
      let token = await secure.get("token");
      if (token) {
        // A token from another server (new database) is rejected: register again.
        await api.patch("/me", body).catch(async () => {
          await secure.del("token");
          token = null;
        });
      }
      if (!token) {
        const r = await api.post<{ token: string }>("/users", body);
        await secure.set("token", r.token);
      }
      await ensureLocationPermission();
      await refresh();
      Alert.alert("Saved", "You're set up. Add your circle below.");
    } catch (e) {
      Alert.alert("Could not save", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()}><Muted>‹ Back</Muted></Pressable>
      <Title sub="Your PINs never leave this phone.">Settings</Title>
      <Card>
        <H2>You</H2>
        <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false}
          placeholder="https://xyz.trycloudflare.com" />
        <Field label="Your name" value={name} onChangeText={setName} placeholder="Priya" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="PIN (ends a walk)" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={4} secureTextEntry />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Duress PIN" value={duress} onChangeText={setDuress} keyboardType="number-pad" maxLength={4} secureTextEntry />
          </View>
        </View>
        <Muted>The duress PIN looks exactly like a normal cancel, but silently alerts your circle.</Muted>
        <Text style={{ marginTop: 14, color: colors.ink }}>If nobody responds, ask the next person after {wait} min</Text>
        <Slider minimumValue={1} maximumValue={15} step={1} value={wait} onValueChange={setWait}
          minimumTrackTintColor={colors.lilac} thumbTintColor={colors.lilac} />
        <Button label="Save" onPress={save} busy={busy} style={{ marginTop: 8 }} />
      </Card>
      {me ? <Circle me={me} onChange={refresh} /> : null}
      <Button label="Medical card" variant="light" onPress={() => router.push("/medical-card")} />
    </Screen>
  );
}
