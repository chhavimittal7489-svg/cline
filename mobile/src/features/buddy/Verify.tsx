import { useState } from "react";
import { Alert } from "react-native";
import { Button, Card, Field, H2, Muted } from "@/components/ui";
import { buddyApi } from "./api";

// Institute email check (code printed in the server log for the pilot).
export function Verify({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, after: () => void) => {
    setBusy(true);
    try {
      await fn();
      after();
    } catch (e) {
      Alert.alert("Walking buddy", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <H2>Verify you're a student</H2>
      <Muted>Only verified @iitg.ac.in students can see or join walks.</Muted>
      <Field value={email} onChangeText={setEmail} placeholder="you@iitg.ac.in" autoCapitalize="none" keyboardType="email-address" style={{ marginTop: 10 }} />
      {sent ? <Field value={code} onChangeText={setCode} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} /> : null}
      {sent ? (
        <Button label="Verify" busy={busy} onPress={() => run(() => buddyApi.verify(email.trim(), code.trim()), onDone)} />
      ) : (
        <Button label="Send code" busy={busy} onPress={() => run(() => buddyApi.startEmail(email.trim()), () => setSent(true))} />
      )}
    </Card>
  );
}
