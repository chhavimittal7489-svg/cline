import { config } from "../config.js";

// Safety rule 3: places and phone numbers come only from Google Places. Nothing is filled in.
export interface Place {
  placeId: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat: number;
  lng: number;
  distanceMeters: number;
  mapsUrl: string;
}

export type PlaceType = "police" | "hospital";

interface GooglePlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  types?: string[];
}

// Google returns unrelated shops for "police" sometimes, so keep only real matches.
const MATCH: Record<PlaceType, (p: GooglePlace) => boolean> = {
  police: (p) => p.primaryType === "police" || /police|thana/i.test(p.displayName?.text ?? ""),
  hospital: (p) => p.primaryType === "hospital" || (p.types ?? []).includes("hospital"),
};

function distance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(a)));
}

export async function findNearby(type: PlaceType, lat: number, lng: number, limit = 3): Promise<Place[]> {
  if (!config.googleMapsApiKey) throw new Error("GOOGLE_MAPS_API_KEY is not set");
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": config.googleMapsApiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.location,places.primaryType,places.types",
    },
    body: JSON.stringify({
      includedTypes: [type],
      maxResultCount: 20,
      rankPreference: "DISTANCE",
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 8000 } },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google Places HTTP ${res.status}`);
  const body = (await res.json()) as { places?: GooglePlace[] };
  return (body.places ?? [])
    .filter((p) => p.location && MATCH[type](p))
    .map((p) => ({
      placeId: p.id,
      name: p.displayName?.text ?? "Unnamed",
      address: p.formattedAddress ?? null,
      phone: p.nationalPhoneNumber ?? null,
      lat: p.location!.latitude,
      lng: p.location!.longitude,
      distanceMeters: distance(lat, lng, p.location!.latitude, p.location!.longitude),
      mapsUrl: `https://www.google.com/maps/place/?q=place_id:${p.id}`,
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}
