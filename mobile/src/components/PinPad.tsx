import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";

// 4-digit PIN entry. Calls onDone with the digits; the caller decides PIN vs duress PIN.
export function PinPad({ onDone, title = "Enter your PIN" }: { onDone: (pin: string) => void; title?: string }) {
  const [pin, setPin] = useState("");
  const press = (d: string) => {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        setPin("");
        onDone(next);
      }, 120);
    }
  };
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <View style={{ alignItems: "center" }}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.dot, i < pin.length && { backgroundColor: colors.ink }]} />
        ))}
      </View>
      <View style={styles.grid}>
        {keys.map((k, i) => (
          <Pressable
            key={i}
            disabled={!k}
            onPress={() => (k === "⌫" ? setPin(pin.slice(0, -1)) : press(k))}
            style={({ pressed }) => [styles.key, !k && { backgroundColor: "transparent" }, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.keyText}>{k}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, color: colors.ink, fontWeight: "600", marginBottom: 14 },
  dots: { flexDirection: "row", gap: 14, marginBottom: 18 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.ink },
  grid: { width: 270, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  key: { width: 78, height: 62, borderRadius: 31, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  keyText: { fontSize: 24, color: colors.ink, fontWeight: "600" },
});
