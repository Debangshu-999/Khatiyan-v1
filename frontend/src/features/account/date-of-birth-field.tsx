import { useState, type ComponentType, type ReactNode } from "react";
import { Text, View } from "react-native";
import { CalendarDays, X, type LucideProps } from "lucide-react-native";

import { CalendarPicker } from "@/components/calendar-picker";
import { istToday } from "@/features/analytics/period";
import { AnimatedPressable } from "@/components/animated-pressable";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** The oldest birth date the picker will offer. */
const EARLIEST = "1920-01-01";

/**
 * Date of birth, as a picker rather than a typed string.
 *
 * <p>Typing it meant an owner had to guess the format, and "17/04/1995" against
 * an ISO field is a silent failure — the value simply never parses and the deed
 * prints no age. A picker cannot produce an unparseable date.
 *
 * <p>The value on the wire stays `YYYY-MM-DD`, which is what the API takes.
 * The field shows it the way a person reads a date.
 *
 * <p>`maximumDate` is today: a birth date in the future is not a mistake worth
 * validating for afterwards when the control can simply refuse to offer it.
 */
export function DateOfBirthField({
  disabled,
  icon: Icon,
  label = "Date of birth",
  labelAccessory,
  required = false,
  onChange,
  value,
}: {
  disabled?: boolean;
  /** A glyph on the label line, so the field below still spans full width. */
  icon?: ComponentType<LucideProps>;
  label?: string;
  /** The red asterisk a mandatory field's label carries. */
  required?: boolean;
  /** Beside the label, e.g. a "Verified" pill on a locked field. */
  labelAccessory?: ReactNode;
  /** ISO `YYYY-MM-DD`, or empty to clear. */
  onChange: (value: string) => void;
  value: string;
}) {
  const { colors, fonts, type } = useTheme();
  const [open, setOpen] = useState(false);

  const parsed = value ? new Date(`${value}T00:00:00`) : null;
  const valid = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;

  return (
    <View style={{ gap: 6 }}>
      {/* `muted`, matching FormInput's label at rest. This was `inkSoft`, two
          shades darker, so a form mixing this field with a FormInput showed two
          different label colours down one column. */}
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
        {Icon ? <Icon color={colors.muted} size={15} strokeWidth={2.2} /> : null}
        <Text style={[type.label, { color: colors.muted }]}>{label}{required ? <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: colors.danger }}>{" *"}</Text> : null}</Text>
        {labelAccessory}
      </View>

      {/* The clear sits inside the field's edge (user, 2026-11-08), laid over it as a sibling: a
          button nested in the field would also open the picker it sits on. */}
      <View style={{ justifyContent: "center" }}>
        <AnimatedPressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => setOpen(true)}
          style={{
            alignItems: "center",
            backgroundColor: disabled ? colors.surfaceSunken : colors.surface,
            borderColor: colors.border,
            borderCurve: "continuous",
            borderRadius: 10,
            borderWidth: 1,
            flex: 1,
            flexDirection: "row",
            gap: spacing.sm,
            minHeight: 46,
            paddingLeft: spacing.md,
            // Room for the clear button over the right end.
            paddingRight: valid && !disabled ? spacing.md + 28 : spacing.md,
          }}
        >
          <CalendarDays color={colors.muted} size={17} strokeWidth={2} />
          <Text
            style={{
              color: disabled ? colors.muted : valid ? colors.ink : colors.muted,
              flex: 1,
              fontFamily: valid ? fonts.sansMedium : fonts.sans,
              fontSize: 14,
            }}
          >
            {valid
              ? valid.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
              : "Select"}
          </Text>
        </AnimatedPressable>

        {valid && !disabled ? (
          <AnimatedPressable
            accessibilityLabel="Clear date of birth"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => onChange("")}
            style={{
              alignItems: "center",
              backgroundColor: colors.surfaceSunken,
              borderRadius: 999,
              height: 26,
              justifyContent: "center",
              position: "absolute",
              right: spacing.sm + 2,
              width: 26,
            }}
          >
            <X color={colors.inkSoft} size={14} strokeWidth={2.6} />
          </AnimatedPressable>
        ) : null}
      </View>

      {open ? (
        <CalendarPicker
          // Nobody opening this was born this month, so it starts somewhere near.
          initialMonth="2000-01"
          maximum={istToday()}
          minimum={EARLIEST}
          onClose={() => setOpen(false)}
          onPick={onChange}
          value={valid ? value : null}
        />
      ) : null}
    </View>
  );
}
