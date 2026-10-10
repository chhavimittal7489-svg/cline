import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

// Secrets (server token, PINs) in SecureStore; everything else in AsyncStorage.
const SECURE = { token: "sw_token", pin: "sw_pin", duressPin: "sw_duress_pin" } as const;

export const secure = {
  get: (k: keyof typeof SECURE) => SecureStore.getItemAsync(SECURE[k]),
  set: (k: keyof typeof SECURE, v: string) => SecureStore.setItemAsync(SECURE[k], v),
  del: (k: keyof typeof SECURE) => SecureStore.deleteItemAsync(SECURE[k]),
};

export async function getJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const setJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export const KEYS = {
  serverUrl: "sw_server_url",
  profile: "sw_profile",
  zones: "sw_zones",
  activeSession: "sw_active_session",
  helplines: "sw_helplines_cache",
  keywords: "sw_custom_keyword",
};
