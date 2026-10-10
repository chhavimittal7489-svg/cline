import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, serif, shadow } from "@/theme";

// Soft two-tone background used by every screen.
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBottom }}>
      <View style={styles.bgTop} />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        {scroll ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        ) : (
          <View style={[styles.content, { flex: 1 }]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={styles.h2}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

type Variant = "dark" | "lilac" | "sos" | "light";
export function Button({ label, onPress, variant = "dark", busy, disabled, style }: {
  label: string; onPress: () => void; variant?: Variant; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = { dark: colors.dark, lilac: colors.lilac, sos: colors.sos, light: colors.cardSolid }[variant];
  const fg = variant === "light" ? colors.ink : "#fff";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [styles.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[styles.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  return (
    <View style={{ marginBottom: 10 }}>
      {props.label ? <Text style={styles.label}>{props.label}</Text> : null}
      <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function Pill({ text, color = colors.lilacSoft, fg = colors.ink }: { text: string; color?: string; fg?: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: color }]}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

export function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <View style={[styles.avatar, { backgroundColor: color }]}>
      <Text style={{ fontSize: 20, color: colors.ink }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export const AVATAR_COLORS = [colors.pink, colors.lilacSoft, colors.peach, "#D4F1E4", "#FFE7A8"];

const styles = StyleSheet.create({
  bgTop: { position: "absolute", top: 0, left: 0, right: 0, height: "55%", backgroundColor: colors.bgTop },
  content: { padding: 18, paddingBottom: 120 },
  title: { fontFamily: serif, fontSize: 34, lineHeight: 40, color: colors.ink, fontWeight: "700" },
  sub: { color: colors.inkSoft, fontSize: 15, marginTop: 6 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, marginBottom: 14, ...shadow },
  h2: { fontFamily: serif, fontSize: 20, color: colors.ink, fontWeight: "700", marginBottom: 6 },
  muted: { color: colors.inkSoft, fontSize: 13 },
  btn: { borderRadius: radius.pill, paddingVertical: 15, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  btnText: { fontSize: 16, fontWeight: "700" },
  label: { color: colors.inkSoft, fontSize: 13, marginBottom: 4 },
  input: {
    backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14,
    paddingVertical: 12, fontSize: 16, color: colors.ink,
  },
  pill: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
});
