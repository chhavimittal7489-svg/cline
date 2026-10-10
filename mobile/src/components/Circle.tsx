import { useState } from "react";
import { Alert, Pressable, Share, Text, View } from "react-native";
import { api, type Contact, type Me } from "@/lib/api";
import { colors } from "@/theme";
import { Button, Card, Field, H2, Muted, Pill } from "./ui";

// Emergency contacts. Each must open their Telegram link once (Telegram rule).
export function Circle({ me, onChange }: { me: Me; onChange: () => void }) {
  const [name, setName] = useState("");

  const share = (c: Contact) => {
    if (!c.linkUrl) return;
    void Share.share({
      message: `Hi ${c.name}, please be my SafeWalk emergency contact. Open this link and press Start in Telegram, so you get my alerts: ${c.linkUrl}`,
    });
  };

  const add = async (tier: "inner" | "wider") => {
    if (!name.trim()) return;
    try {
      const c = await api.post<Contact>("/contacts", { name: name.trim(), tier });
      setName("");
      onChange();
      share(c);
    } catch (e) {
      Alert.alert("Could not add", (e as Error).message);
    }
  };

  const remove = async (c: Contact) => {
    await api.del(`/contacts/${c.id}`).catch(() => undefined);
    onChange();
  };

  return (
    <Card>
      <H2>Your circle</H2>
      <Muted>Inner circle gets your live link and is asked in this order. Wider circle gets your location only.</Muted>
      {me.contacts.map((c) => (
        <View key={c.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, color: colors.ink }}>{c.position}. {c.name}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
              <Pill text={c.tier === "inner" ? "Inner" : "Wider"} />
              <Pill text={c.linked ? "Telegram linked" : "Not linked yet"} color={c.linked ? "#D4F1E4" : colors.pinkSoft} />
            </View>
          </View>
          {!c.linked ? (
            <Pressable onPress={() => share(c)}><Text style={{ color: colors.lilac, marginRight: 14 }}>Share link</Text></Pressable>
          ) : null}
          <Pressable onPress={() => remove(c)}><Text style={{ color: colors.sosDark }}>Remove</Text></Pressable>
        </View>
      ))}
      <View style={{ marginTop: 12 }}>
        <Field value={name} onChangeText={setName} placeholder="Name, e.g. Mum" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="+ Inner" onPress={() => add("inner")} style={{ flex: 1 }} />
          <Button label="+ Wider" variant="light" onPress={() => add("wider")} style={{ flex: 1 }} />
        </View>
      </View>
      <Button label="Refresh linked status" variant="light" onPress={onChange} style={{ marginTop: 10 }} />
    </Card>
  );
}
