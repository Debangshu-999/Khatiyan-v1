import { useState } from "react";
import { Text, View } from "react-native";
import { CalendarDays, ChevronDown, ChevronUp } from "lucide-react-native";

import { CalendarPicker } from "@/components/calendar-picker";
import { AnimatedPressable } from "@/components/animated-pressable";
import { FieldError } from "@/components/field-error";
import { SheetShell } from "@/components/sheet-shell";
import { customRangeErrors, formatDateRange, istToday, PRESET_LABELS, PRESET_ORDER, presetSubtitle, type PeriodPreset } from "@/features/analytics/period";
import { ActionButton } from "@/features/owner/owner-ui";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

type Picked = { preset: PeriodPreset; from?: string; to?: string };

function isoOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function RangeDateField({ label, max, min, onChange, value }: { label: string; max: string; min: string | null; onChange: (iso: string) => void; value: string | null }) {
  const { colors, fonts } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.xxs }}>
      <Text style={{ color: colors.muted, fontFamily: fonts.sans, fontSize: 12 }}>{label}</Text>
      <AnimatedPressable
        accessibilityLabel={`${label}, ${value ?? "not picked"}`}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{ alignItems: "center", borderColor: colors.borderStrong, borderRadius: radii.lg, borderWidth: 1, flexDirection: "row", gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.sm }}
      >
        <CalendarDays color={colors.muted} size={15} strokeWidth={2} />
        <Text style={{ color: value ? colors.ink : colors.muted, fontFamily: fonts.sans, fontSize: 13 }}>{value ? formatDateRange(value, value) : "Pick a date"}</Text>
      </AnimatedPressable>
      {open ? (
        <CalendarPicker
          initialMonth={max.slice(0, 7)}
          maximum={max}
          minimum={min ?? undefined}
          onClose={() => setOpen(false)}
          onPick={onChange}
          value={value}
        />
      ) : null}
    </View>
  );
}

/** Select a Period (user, 2026-11-22): the seven periods as cards, each with its real dates, and a custom range that opens in its card. */
export function PeriodPickerSheet({ current, dataSince, onApply, onClose }: { current: Picked; dataSince: string | null; onApply: (picked: Picked) => void; onClose: () => void }) {
  const { colors, fonts } = useTheme();
  const today = istToday();
  const [customOpen, setCustomOpen] = useState(current.preset === "CUSTOM");
  const [from, setFrom] = useState<string | null>(current.from ?? null);
  const [to, setTo] = useState<string | null>(current.to ?? null);
  const [submitted, setSubmitted] = useState(false);
  const errors = customRangeErrors(from, to, today, dataSince);

  function applyCustom() {
    setSubmitted(true);
    if (errors.from || errors.to || !from || !to) return;
    onApply({ from, preset: "CUSTOM", to });
  }

  return (
    <SheetShell dismissOnDrag onClose={onClose} title="Select a Period">
      {/* Each period a card of its own (user, 2026-11-22): a radio, the name, its dates beneath. */}
      <View style={{ gap: spacing.sm }}>
        {PRESET_ORDER.filter((preset) => preset !== "CUSTOM").map((preset) => (
          <PeriodOption
            detail={presetSubtitle(preset, today, dataSince)}
            key={preset}
            label={PRESET_LABELS[preset]}
            onPress={() => onApply({ preset })}
            selected={current.preset === preset}
          />
        ))}
        <PeriodOption
          detail={presetSubtitle("CUSTOM", today, dataSince)}
          expanded={customOpen}
          label={PRESET_LABELS.CUSTOM}
          onPress={() => setCustomOpen((open) => !open)}
          selected={current.preset === "CUSTOM"}
        >
          {customOpen ? (
            <View style={{ borderTopColor: colors.border, borderTopWidth: 1, gap: spacing.sm, paddingTop: spacing.sm }}>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <RangeDateField label="From" max={today} min={dataSince} onChange={setFrom} value={from} />
                  {submitted ? <FieldError message={errors.from} /> : null}
                </View>
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <RangeDateField label="To" max={today} min={dataSince} onChange={setTo} value={to} />
                  {submitted ? <FieldError message={errors.to} /> : null}
                </View>
              </View>
              <View style={{ flexDirection: "row" }}>
                <ActionButton disabled={submitted && Boolean(errors.from || errors.to)} label="Apply range" onPress={applyCustom} variant="gradient" />
              </View>
            </View>
          ) : null}
        </PeriodOption>
      </View>
    </SheetShell>
  );
}

/**
 * One period: a card with a radio at the left, the name in bold and its real
 * dates beneath. The chosen one has a blue edge and a filled radio, never a
 * coloured fill. The custom range carries its date fields inside the card.
 */
function PeriodOption({ children, detail, expanded, label, onPress, selected }: {
  children?: React.ReactNode;
  detail: string;
  /** Only the custom range opens: a chevron in place of nothing. */
  expanded?: boolean;
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  const { colors, fonts } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: selected ? colors.primary : colors.border,
        borderCurve: "continuous",
        borderRadius: 14,
        borderWidth: selected ? 1.5 : 1,
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: 12,
      }}
    >
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityState={{ expanded, selected }}
        onPress={onPress}
        style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}
      >
        <View
          style={{
            alignItems: "center",
            borderColor: selected ? colors.primary : colors.borderStrong,
            borderRadius: 999,
            borderWidth: 2,
            height: 20,
            justifyContent: "center",
            width: 20,
          }}
        >
          {selected ? <View style={{ backgroundColor: colors.primary, borderRadius: 999, height: 10, width: 10 }} /> : null}
        </View>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>{label}</Text>
          <FitText numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{detail}</FitText>
        </View>
        {expanded == null ? null : expanded ? <ChevronUp color={colors.muted} size={18} /> : <ChevronDown color={colors.muted} size={18} />}
      </AnimatedPressable>
      {children}
    </View>
  );
}
