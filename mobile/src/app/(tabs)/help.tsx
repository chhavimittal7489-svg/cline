import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Card, H2, Muted, Screen, Title } from "@/components/ui";
import { loadHelplines, medicalFastDial } from "@/features/help/medical";
import { api, type Helplines, type Place } from "@/lib/api";
import { currentFix, reverseGeocode } from "@/lib/location";
import { setActive } from "@/lib/session";
import { colors, serif } from "@/theme";

export default function Help() {
  const [lines, setLines] = useState<Helplines | null>(null);
  const [places, setPlaces] = useState<Record<"police" | "hospital", Place[] | null>>({ police: null, hospital: null });
  const [placesErr, setPlacesErr] = useState<string | null>(null);
  const [medical, setMedical] = useState<{ address?: string; number: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const fix = await currentFix();
      const geo = await reverseGeocode(fix.lat, fix.lng);
      setLines(await loadHelplines(geo.state ?? "Assam"));
      if (fix.lat == null) return setPlacesErr("Location needed for nearby help");
      for (const type of ["police", "hospital"] as const) {
        try {
          const r = await api.get<{ places: Place[] }>(`/places/nearby?type=${type}&lat=${fix.lat}&lng=${fix.lng}&limit=3`);
          setPlaces((p) => ({ ...p, [type]: r.places }));
        } catch (e) {
          setPlacesErr((e as Error).message);
        }
      }
    })();
  }, []);

  const fastDial = async () => {
    setBusy(true);
    try {
      setMedical(await medicalFastDial());
    } catch (e) {
      Alert.alert("Medical", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (medical) {
    return (
      <Screen>
        <Title sub={`Your phone is calling ${medical.number}. Your circle has your location.`}>Medical help</Title>
        <Card>
          <Muted>Read this address to the operator:</Muted>
          <Text style={{ fontFamily: serif, fontSize: 30, lineHeight: 38, color: colors.ink, fontWeight: "700", marginTop: 8 }}>
            {medical.address ?? "Getting your address…"}
          </Text>
        </Card>
        <Button label={`Call ${medical.number} again`} variant="sos" onPress={() => Linking.openURL(`tel:${medical.number}`)} />
        <View style={{ height: 10 }} />
        <Button label="Done" variant="light" onPress={() => { setMedical(null); void setActive(null); }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title sub="Verified numbers and real places near you.">Help, when you need it</Title>
      <Pressable onPress={fastDial} disabled={busy}>
        <Card style={{ backgroundColor: colors.sos }}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800" }}>{busy ? "Calling…" : "🚑  Medical emergency"}</Text>
          <Text style={{ color: "#fff", marginTop: 4 }}>
            One tap: calls {lines?.ambulance?.number ?? "108/112"} and sends your location to your circle.
          </Text>
        </Card>
      </Pressable>

      <Card>
        <H2>Helplines</H2>
        {(lines?.helplines ?? []).map((h) => (
          <Pressable key={h.number + h.coverage} onPress={() => Linking.openURL(`tel:${h.number}`)}
            style={{ paddingVertical: 9, borderBottomWidth: 1, borderColor: colors.line }}>
            <Text style={{ fontSize: 17, color: colors.ink }}><Text style={{ fontWeight: "800" }}>{h.number}</Text>  {h.purpose}</Text>
            <Muted>{h.coverage} · Source: {h.sourceUrl.replace(/^https?:\/\//, "").split("/")[0]}</Muted>
          </Pressable>
        ))}
        {!lines ? <Muted>Loading…</Muted> : null}
      </Card>

      {(["police", "hospital"] as const).map((type) => (
        <Card key={type}>
          <H2>{type === "police" ? "Nearest police" : "Nearest hospitals"}</H2>
          {places[type]?.map((p) => (
            <View key={p.placeId} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
              <Text style={{ fontSize: 15, color: colors.ink, fontWeight: "600" }}>{p.name} · {(p.distanceMeters / 1000).toFixed(1)} km</Text>
              {p.address ? <Muted>{p.address}</Muted> : null}
              <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
                {p.phone ? <Text style={{ color: colors.lilac }} onPress={() => Linking.openURL(`tel:${p.phone!.replace(/\s/g, "")}`)}>Call {p.phone}</Text> : null}
                <Text style={{ color: colors.lilac }} onPress={() => Linking.openURL(p.mapsUrl)}>Directions</Text>
              </View>
            </View>
          ))}
          {places[type]?.length === 0 ? <Muted>None found nearby.</Muted> : null}
          {!places[type] ? <Muted>{placesErr ?? "Looking…"}</Muted> : null}
          <Muted style={{ marginTop: 6 }}>Source: Google Maps</Muted>
        </Card>
      ))}
      <Button label="My medical card" variant="light" onPress={() => router.push("/medical-card")} />
    </Screen>
  );
}
