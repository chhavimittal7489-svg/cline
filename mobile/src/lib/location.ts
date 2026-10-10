import * as Battery from "expo-battery";
import * as Location from "expo-location";
import { loadZones, zoneAt } from "./zones";

export interface Fix {
  lat?: number;
  lng?: number;
  accuracy?: number;
  battery?: number;
  inSafeZone: boolean;
  zoneName?: string;
}

export async function ensureLocationPermission(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  return fg.status === "granted";
}

async function batteryPercent(): Promise<number | undefined> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    return level >= 0 ? Math.round(level * 100) : undefined;
  } catch {
    return undefined;
  }
}

// Current position + battery + whether we are inside a local safe zone.
// Never throws: an emergency request must still go out without a location.
export async function currentFix(): Promise<Fix> {
  const battery = await batteryPercent();
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted") return { battery, inSafeZone: false };
    const pos = (await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((r) => setTimeout(() => r(null), 8000)),
    ])) ?? (await Location.getLastKnownPositionAsync());
    if (!pos) return { battery, inSafeZone: false };
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const zone = zoneAt(await loadZones(), lat, lng);
    return { lat, lng, accuracy: accuracy ?? undefined, battery, inSafeZone: !!zone, zoneName: zone?.name };
  } catch {
    return { battery, inSafeZone: false };
  }
}

// Address + state for the medical alert (Android geocoder, may be empty offline).
export async function reverseGeocode(lat?: number, lng?: number): Promise<{ address?: string; state?: string }> {
  if (lat == null || lng == null) return {};
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (!a) return {};
    const address = [a.name, a.street, a.district, a.city].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(", ");
    return { address: address || a.formattedAddress || undefined, state: a.region ?? undefined };
  } catch {
    return {};
  }
}
