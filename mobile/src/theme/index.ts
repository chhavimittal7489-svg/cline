import { Platform } from "react-native";

// Artemis layout + soft pink/lilac palette (UI_reference/general app UI/design 1 + 2).
export const colors = {
  bgTop: "#FBE9F3",
  bgBottom: "#EEE6FB",
  card: "rgba(255,255,255,0.86)",
  cardSolid: "#FFFFFF",
  ink: "#2C1838",
  inkSoft: "#6B5378",
  muted: "#9C88A8",
  line: "#EFE3F2",
  lilac: "#8B5CF6",
  lilacSoft: "#E7DEFF",
  pink: "#F6C9DE",
  pinkSoft: "#FCE7F1",
  peach: "#FFD9B8",
  sos: "#FF5A6E",
  sosDark: "#E23F55",
  ok: "#2E9E6B",
  dark: "#24132F",
};

export const serif = Platform.select({ android: "serif", default: "Georgia" });

export const radius = { card: 22, pill: 999 };

export const shadow = {
  shadowColor: "#5B2A6E",
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};
