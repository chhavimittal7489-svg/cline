import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, shadow } from "@/theme";

const TABS: Record<string, { label: string; icon: string }> = {
  index: { label: "Home", icon: "⌂" },
  walk: { label: "Walk", icon: "🚶" },
  sos: { label: "SOS", icon: "SOS" },
  help: { label: "Help", icon: "♡" },
  rise: { label: "Rise", icon: "✧" },
};

// Artemis tab bar: Home / Walk / big coral SOS in the centre / Help / Rise.
function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const go = () => navigation.navigate(route.name);
        if (route.name === "sos") {
          return (
            <Pressable key={route.key} onPress={go} style={styles.sosWrap}>
              <View style={styles.sos}><Text style={styles.sosText}>SOS</Text></View>
            </Pressable>
          );
        }
        return (
          <Pressable key={route.key} onPress={go} style={styles.tab}>
            <Text style={[styles.icon, focused && { color: colors.lilac }]}>{tab.icon}</Text>
            <Text style={[styles.label, focused && { color: colors.lilac, fontWeight: "700" }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="walk" />
      <Tabs.Screen name="sos" />
      <Tabs.Screen name="help" />
      <Tabs.Screen name="rise" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row", alignItems: "flex-end", backgroundColor: "#fff", paddingTop: 8,
    borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow,
  },
  tab: { flex: 1, alignItems: "center", paddingBottom: 2 },
  icon: { fontSize: 20, color: colors.inkSoft },
  label: { fontSize: 11, color: colors.inkSoft, marginTop: 2 },
  sosWrap: { flex: 1, alignItems: "center" },
  sos: {
    width: 66, height: 66, borderRadius: 33, backgroundColor: colors.sos, alignItems: "center", justifyContent: "center",
    marginTop: -30, borderWidth: 5, borderColor: "#fff", ...shadow,
  },
  sosText: { color: "#fff", fontWeight: "800", fontSize: 17 },
});
