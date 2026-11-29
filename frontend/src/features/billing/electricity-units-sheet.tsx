import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Gauge } from "lucide-react-native";

import { TenantPersonArt } from "@/components/control-art";
import { SheetShell } from "@/components/sheet-shell";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/features/forms/server-error";
import { ActionButton, FormInput } from "@/features/owner/owner-ui";
import { MultiImageField } from "@/features/uploads/multi-image-field";
import { cardName } from "@/lib/person-name";
import {
  usePreviewElectricityMutation,
  useSaveElectricityDraftMutation,
  type ElectricityPreview,
  type ElectricityRoom,
} from "@/store/services/electricity-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Points in an electricity sheet: a bullet dot, not the modal arrow (user,
 * 2026-11-22), and the words in a column of their own, so a point that wraps
 * carries on under its first line, not under the dot.
 */
export function SheetPoints({ points }: { points: string[] }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {points.map((point) => (
        <View key={point} style={{ flexDirection: "row", gap: spacing.xs }}>
          <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12.5, lineHeight: 18 }}>•</Text>
          <Text style={{ color: colors.inkSoft, flex: 1, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 18 }}>{point}</Text>
        </View>
      ))}
    </View>
  );
}

/** What the units sheet needs to know about a room. */
export type UnitsRoom = Pick<ElectricityRoom, "draft" | "lastIssued" | "periodStart" | "roomId" | "roomNumber">;


/**
 * A room's units (user, 2026-11-22): units and the rate, optional meter photos,
 * and the split by days stayed worked out as they type. Saved as a draft that goes
 * live 24 hours later. Until then it can be edited or discarded.
 */
export function UnitsSheet({ exitTenancyId, onClose, propertyId, room }: {
  /** Drafting from End tenancy for this leaver: allowed inside the 28 days. */
  exitTenancyId?: string;
  onClose: () => void;
  propertyId: string;
  room: UnitsRoom;
}) {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const draft = room.draft;
  const lastRate = room.draft?.ratePaise ?? room.lastIssued?.ratePaise ?? null;
  const [units, setUnits] = useState(draft ? trimUnits(draft.units) : "");
  const [rate, setRate] = useState(lastRate != null ? rupees(lastRate) : "");
  const [photos, setPhotos] = useState<string[]>(draft?.photoUrls ?? []);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ElectricityPreview | null>(null);
  const [runPreview] = usePreviewElectricityMutation();
  const [save, saveState] = useSaveElectricityDraftMutation();

  const unitsValue = Number(units);
  const rateValue = Math.round(Number(rate) * 100);
  const valid = units.trim() !== "" && unitsValue > 0 && rate.trim() !== "" && rateValue > 0;

  useEffect(() => {
    if (!valid) {
      setPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      runPreview({ exitTenancyId, propertyId, ratePaise: rateValue, roomId: room.roomId, units: unitsValue })
        .unwrap()
        .then(setPreview)
        .catch(() => setPreview(null));
    }, 350);
    return () => clearTimeout(timer);
  }, [exitTenancyId, propertyId, rateValue, room.roomId, runPreview, unitsValue, valid]);

  async function submit() {
    if (!valid) {
      setError("Enter the units used and the rate per unit.");
      return;
    }
    setError(null);
    try {
      await save({ payload: { exitTenancyId: exitTenancyId ?? null, photoUrls: photos, ratePaise: rateValue, roomId: room.roomId, units: unitsValue }, propertyId }).unwrap();
      toast.success(draft ? `Room ${room.roomNumber} draft updated` : `Room ${room.roomNumber} drafted. Bills go out in 24 hours.`);
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  const periodStart = draft?.periodStart ?? room.periodStart;
  return (
    <SheetShell
      belowTitle={periodStart ? (
        // Close under the title, with a colon (user, 2026-11-23).
        <Text style={[type.caption, { color: colors.muted, marginTop: -spacing.sm }]}>{`Period: ${shortDate(periodStart)} to ${draft ? shortDate(draft.periodEnd) : "today"}`}</Text>
      ) : undefined}
      footer={<ActionButton disabled={saveState.isLoading} label={saveState.isLoading ? "Saving…" : draft ? "Save changes" : "Save draft"} onPress={() => void submit()} variant="gradient" />}
      onClose={onClose}
      size="content"
      title={`Room ${room.roomNumber} units`}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <FormInput keyboardType="decimal-pad" label="Units used" onChangeText={setUnits} placeholder="Enter units" value={units} />
        </View>
        <View style={{ flex: 1 }}>
          <FormInput keyboardType="decimal-pad" label="Rate per unit" onChangeText={setRate} placeholder="Enter rate" prefix="₹" value={rate} />
        </View>
      </View>
      <MultiImageField fieldLabel label={`Meter photos (${photos.length} of 3)`} max={3} onChange={setPhotos} target="METER_PHOTO" urls={photos} />

      <SplitPreview preview={preview} ratePaise={rateValue} units={unitsValue} />

      {error ? <Text style={[type.caption, { color: colors.danger }]}>{error}</Text> : null}
    </SheetShell>
  );
}

/**
 * The room's total and each tenant's share, as the units and rate are typed (user, 2026-11-23):
 * a grey header with the total and its sum, then a row per tenant with their drawing, the days
 * they stayed and a bar of their part, the amount at the right. Shown in days, not nights.
 */
function SplitPreview({ preview, ratePaise, units }: { preview: ElectricityPreview | null; ratePaise: number; units: number }) {
  const { colors, fonts } = useTheme();
  if (!preview) return null;
  const allDays = preview.shares.reduce((sum, share) => sum + share.nights, 0);
  return (
    <View style={{ borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, overflow: "hidden" }}>
      <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>Room total</Text>
          <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
            <Gauge color={colors.kicker} size={13} strokeWidth={2.2} />
            <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{`${units} units × ${money(ratePaise)}`}</Text>
          </View>
        </View>
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 22 }}>{money(preview.totalPaise)}</Text>
      </View>
      {preview.shares.length === 0 ? (
        <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, padding: spacing.md }}>Nobody stayed in this room in the period, so there is nothing to bill.</Text>
      ) : preview.shares.map((share, index) => (
        <View key={share.tenancyId} style={{ alignItems: "center", borderTopColor: colors.border, borderTopWidth: index === 0 ? 0 : 1, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 10 }}>
          <TenantPersonArt size={30} />
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>{cardName(share.tenantName)}</Text>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
              <View style={{ backgroundColor: colors.surfaceSunken, borderRadius: 999, flex: 1, height: 5, maxWidth: 90, overflow: "hidden" }}>
                <View style={{ backgroundColor: colors.primary, borderRadius: 999, height: 5, width: `${allDays ? Math.round((share.nights / allDays) * 100) : 0}%` }} />
              </View>
              <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{`${share.nights} of ${allDays} ${allDays === 1 ? "day" : "days"}`}</Text>
            </View>
          </View>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{money(share.amountPaise)}</Text>
        </View>
      ))}
    </View>
  );
}

export function shortDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

/** Rupees with paise when there are any: a share is rarely a round figure. */
export function money(paise: number) {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: paise % 100 === 0 ? 0 : 2, minimumFractionDigits: paise % 100 === 0 ? 0 : 2, style: "currency" }).format(paise / 100);
}

export function rupees(paise: number) {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function trimUnits(units: number) {
  return String(Number(units));
}

