import { getJson, KEYS, setJson } from "./storage";

// Safe zones live ONLY on this phone (safety rule 5). The server only ever gets a boolean.
export interface Zone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius: number; // metres, 50-500
}

export const loadZones = () => getJson<Zone[]>(KEYS.zones, []);
export const saveZones = (zones: Zone[]) => setJson(KEYS.zones, zones);

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export function zoneAt(zones: Zone[], lat: number, lng: number): Zone | undefined {
  return zones.find((z) => distanceMeters(lat, lng, z.lat, z.lng) <= z.radius);
}
