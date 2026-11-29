import { useState } from "react";
import { Linking, Platform } from "react-native";
import { Contact, getPermissionsAsync, requestPermissionsAsync } from "expo-contacts";
import Svg, { G, Path, Rect } from "react-native-svg";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { OptionDialog } from "@/components/option-picker";
import { ConfirmDialog } from "@/features/owner/owner-ui";
import { formatIndianPhone } from "@/features/owner/phone-display";
import { useTheme } from "@/theme/use-theme";
import { settlePick, type PickedNumber } from "./contact-phone";

type Notice = { message: string; settings?: boolean };

/**
 * The contacts button inside a lookup's phone field (user, 2026-11-15, after
 * Blinkit): a tap explains why in our own words first, then Android asks, then
 * the phone's own picker opens. One person is picked, their Indian mobile fills
 * the field, and a contact with several numbers asks which. Only that person's
 * name and number reach the app. Hidden on the web, where there are no contacts.
 */
export function ContactPickButton({ onPicked }: { onPicked: (phone: string, name: string) => void }) {
  const { colors } = useTheme();
  const [explaining, setExplaining] = useState(false);
  const [choosing, setChoosing] = useState<{ name: string; numbers: PickedNumber[] } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  if (Platform.OS === "web") return null;

  const blocked: Notice = {
    message: "Contacts access is off for Khatiyan. Turn it on in Settings, or type the number.",
    settings: true,
  };

  async function openPicker() {
    const contact = await Contact.presentPicker();
    if (!contact) return;
    const [name, phones] = await Promise.all([contact.getFullName(), contact.getPhones()]);
    const pick = settlePick(name ?? "", phones);
    if (pick.kind === "one") onPicked(pick.phone, pick.name);
    else if (pick.kind === "several") setChoosing({ name: pick.name, numbers: pick.numbers });
    else if (pick.kind === "no-number") setNotice({ message: "This contact has no Indian mobile number. Type it instead." });
  }

  async function run(step: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await step();
    } catch {
      setNotice({ message: "Could not open your contacts. Type the number instead." });
    } finally {
      setBusy(false);
    }
  }

  // The tap: straight to the picker once allowed, our explanation before Android's ask.
  function onPress() {
    void run(async () => {
      const permission = await getPermissionsAsync();
      if (permission.granted) await openPicker();
      else if (permission.canAskAgain) setExplaining(true);
      else setNotice(blocked);
    });
  }

  function onAllow() {
    setExplaining(false);
    void run(async () => {
      const permission = await requestPermissionsAsync();
      if (permission.granted) await openPicker();
      else if (!permission.canAskAgain) setNotice(blocked);
      // A plain "Don't allow" with another ask left: the field still takes a typed number.
    });
  }

  return (
    <>
      <AnimatedPressable
        accessibilityHint="Opens your contacts to pick this person's number"
        accessibilityLabel="Pick from contacts"
        accessibilityRole="button"
        disabled={busy}
        hitSlop={8}
        onPress={onPress}
        // Tucked toward the field's right edge (user, 2026-11-15).
        style={{ alignItems: "center", height: 36, justifyContent: "center", marginRight: -8, width: 36 }}
      >
        <PhoneBookIcon color={colors.muted} size={24} />
      </AnimatedPressable>

      {explaining ? (
        <ConfirmDialog
          cancelLabel="Not now"
          confirmLabel="Okay"
          message="Allow Khatiyan to read your contacts so you can pick this person's number. Only the number you pick is used."
          onCancel={() => setExplaining(false)}
          onConfirm={onAllow}
          title="Read contacts"
        />
      ) : null}

      {choosing ? (
        <OptionDialog
          onChoose={(phone) => {
            onPicked(phone, choosing.name);
            setChoosing(null);
          }}
          onClose={() => setChoosing(null)}
          options={choosing.numbers.map((number) => ({ label: `${number.label}  ${formatIndianPhone(number.phone)}`, value: number.phone }))}
          title={choosing.name ? `Which number for ${choosing.name}?` : "Which number?"}
        />
      ) : null}

      {notice ? (
        <AlertModal
          message={notice.message}
          onClose={() => {
            const settings = notice.settings;
            setNotice(null);
            if (settings) void Linking.openSettings();
          }}
          tone="info"
        />
      ) : null}
    </>
  );
}

/**
 * A phone book (user, 2026-11-15, after Blinkit's): a notebook with tabs on its
 * left edge and a handset inside, drawn in outline.
 */
function PhoneBookIcon({ color, size }: { color: string; size: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Rect height={18} rx={2.2} stroke={color} strokeWidth={1.7} width={13.5} x={6} y={3} />
      <Path d="M4 7.5h3.2M4 12h3.2M4 16.5h3.2" stroke={color} strokeLinecap="round" strokeWidth={1.7} />
      <G transform="translate(8.4 7.7) scale(0.36)">
        <Path
          d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
          stroke={color}
          strokeLinejoin="round"
          strokeWidth={4.6}
        />
      </G>
    </Svg>
  );
}
