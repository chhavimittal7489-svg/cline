import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/lib/heartbeat"; // registers the background location task at startup

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="zones" />
        <Stack.Screen name="uneasy" />
        <Stack.Screen name="buddy" />
        <Stack.Screen name="medical-card" />
      </Stack>
    </SafeAreaProvider>
  );
}
