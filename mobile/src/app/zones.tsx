import Slider from "@react-native-community/slider";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker, type LatLng } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Field, Muted } from "@/components/ui";
import { currentFix } from "@/lib/location";
import { loadZones, saveZones, type Zone } from "@/lib/zones";
import { colors, serif, shadow } from "@/theme";

// Private zones: circles drawn on the map, stored ONLY on this phone (rule 5).
export default function Zones() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [centre, setCentre] = useState<LatLng | null>(null);
  const [radius, setRadius] = useState(150);
  const [name, setName] = useState("Hostel");
  const map = useRef<MapView>(null);

  useEffect(() => {
    void loadZones().then(setZones);
    void currentFix().then((f) => {
      if (f.lat == null) return;
      const c = { latitude: f.lat, longitude: f.lng! };
      setCentre(c);
      map.current?.animateToRegion({ ...c, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 500);
    });
  }, []);

  const save = async () => {
    if (!centre) return Alert.alert("Tap the map", "Tap the map to place your zone.");
    const next = [...zones, { id: String(Date.now()), name: name.trim() || "Safe zone", lat: centre.latitude, lng: centre.longitude, radius: Math.round(radius) }];
    setZones(next);
    await saveZones(next);
    Alert.alert("Saved on this phone", `${name} is a safe zone. Its location is never sent to the server.`);
  };

  const remove = async (id: string) => {
    const next = zones.filter((z) => z.id !== id);
    setZones(next);
    await saveZones(next);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <MapView ref={map} style={StyleSheet.absoluteFill} showsUserLocation
        initialRegion={{ latitude: 26.1878, longitude: 91.6916, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        onPress={(e) => setCentre(e.nativeEvent.coordinate)}>
        {zones.map((z) => (
          <Circle key={z.id} center={{ latitude: z.lat, longitude: z.lng }} radius={z.radius}
            fillColor="rgba(139,92,246,0.18)" strokeColor="rgba(139,92,246,0.7)" strokeWidth={2} />
        ))}
        {centre ? (
          <>
            <Circle center={centre} radius={radius} fillColor="rgba(139,92,246,0.28)" strokeColor={colors.lilac} strokeWidth={2} />
            <Marker coordinate={centre} pinColor="violet" />
          </>
        ) : null}
      </MapView>
      <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16 }}>
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={{ color: colors.ink }}>‹ Back</Text></Pressable>
      </SafeAreaView>
      <View style={styles.sheet}>
        <Text style={styles.h}>Your space stays yours.</Text>
        <Muted>Tap the map to place a zone. Inside it: no tracking, no dead man's switch, no listening. SOS still works.</Muted>
        <Field value={name} onChangeText={setName} placeholder="Name, e.g. Hostel" style={{ marginTop: 10 }} />
        <Text style={{ color: colors.ink }}>Radius: {Math.round(radius)} m</Text>
        <Slider minimumValue={50} maximumValue={500} step={10} value={radius} onValueChange={setRadius}
          minimumTrackTintColor={colors.lilac} thumbTintColor={colors.lilac} />
        <Button label="Save zone" variant="lilac" onPress={save} />
        {zones.map((z) => (
          <View key={z.id} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
            <Text style={{ color: colors.ink }}>{z.name} · {z.radius} m</Text>
            <Text style={{ color: colors.sosDark }} onPress={() => remove(z.id)}>Remove</Text>
          </View>
        ))}
        <Muted style={{ marginTop: 6 }}>Boundary checked on this device only.</Muted>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, marginTop: 8, ...shadow },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 34, ...shadow },
  h: { fontFamily: serif, fontSize: 24, fontWeight: "700", color: colors.ink, marginBottom: 4 },
});
