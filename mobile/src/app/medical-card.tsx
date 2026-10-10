import { useEffect, useState } from "react";
import { Alert, Pressable } from "react-native";
import { router } from "expo-router";
import { Button, Card, Field, Muted, Screen, Title } from "@/components/ui";
import { api, type MedicalCard, type Me } from "@/lib/api";

const FIELDS: [keyof MedicalCard, string, string][] = [
  ["bloodGroup", "Blood group", "B+"],
  ["allergies", "Allergies", "Penicillin"],
  ["conditions", "Conditions", "Asthma"],
  ["medications", "Medications", "Inhaler"],
  ["emergencyNotes", "Notes for helpers", "Inhaler in left bag pocket"],
  ["homeAddress", "Home / hostel address", "Hostel 7, IIT Guwahati"],
];

// Sent to the inner circle only during a medical emergency, and shown on the live page.
export default function MedicalCardScreen() {
  const [card, setCard] = useState<MedicalCard>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => void api.get<Me>("/me").then((m) => setCard(m.medicalCard ?? {})).catch(() => undefined), []);

  const save = async () => {
    setBusy(true);
    try {
      await api.patch("/me", { medicalCard: card });
      router.back();
    } catch (e) {
      Alert.alert("Could not save", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()}><Muted>‹ Back</Muted></Pressable>
      <Title sub="Only shared with your inner circle during a medical emergency.">Medical card</Title>
      <Card>
        {FIELDS.map(([key, label, ph]) => (
          <Field key={key} label={label} placeholder={ph} value={card[key] ?? ""} onChangeText={(v) => setCard({ ...card, [key]: v })} />
        ))}
      </Card>
      <Button label="Save" onPress={save} busy={busy} />
    </Screen>
  );
}
