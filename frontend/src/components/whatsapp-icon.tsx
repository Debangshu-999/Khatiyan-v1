import { Image } from "react-native";
import type { LucideIcon, LucideProps } from "lucide-react-native";

const WHATSAPP_LOGO = require("../../assets/brand/whatsapp.png");

/**
 * The real WhatsApp mark (user, 2026-11-15), downloaded, never drawn. Takes the
 * icon props a button passes and keeps only the size: a brand mark keeps its colours.
 */
function WhatsAppMark({ size = 18 }: LucideProps) {
  const side = typeof size === "number" ? size : Number(size) || 18;
  return (
    <Image
      accessibilityIgnoresInvertColors
      accessible={false}
      resizeMode="contain"
      source={WHATSAPP_LOGO}
      style={{ height: side + 2, width: side + 2 }}
    />
  );
}

/** Typed as a lucide icon so every button that takes one takes this. */
export const WhatsAppIcon = WhatsAppMark as unknown as LucideIcon;
