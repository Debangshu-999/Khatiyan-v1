import { CenterDialogContext } from "@/components/modal-kind";
import { ModalTitle } from "@/components/modal-title";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Animated, Easing, Modal, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { AppTextInput } from "@/components/app-text-input";
import { statusTonePalette, type StatusTone } from "@/components/status-icon";
import { ArrowLeft, CircleAlert, CircleCheck, Info, X, type LucideProps } from "lucide-react-native";
type LucideIcon = ComponentType<LucideProps>;

import { AnimatedPressable } from "@/components/animated-pressable";
import { ArrowBullet } from "@/components/arrow-bullet";
import { StatusPill } from "@/components/status-pill";
import { tapHaptic } from "@/lib/haptics";
import { DIALOG_MAX_WIDTH, radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { useIsSkeleton } from "@/components/skeletons";

/**
 * Marks a screen a manager may read but not change.
 *
 * <p>
 * Mutating controls on these screens are greyed and disabled rather than
 * removed. An absent button is indistinguishable from a feature that does not
 * exist, so the manager cannot tell whether they lack access or misremembered
 * the app — the chip plus a dead button says "this is here, it is not yours".
 */
export function ViewOnlyChip({ style }: { style?: ViewStyle }) {
  return <StatusPill label="View only" style={style} tone="neutral" />;
}

// Compact pill that hugs the top of the screen. The negative bottom margin
// cancels most of ScreenScrollView's child gap so the header sits close under
// it instead of leaving a band of dead space.
export function BackButton({ onPress }: { onPress: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel="Back"
      hitSlop={8}
      onPress={onPress}
      style={{
        alignItems: "center",
        alignSelf: "flex-start",
        backgroundColor: colors.surface,
        borderRadius: 999,
        flexDirection: "row",
        gap: spacing.xs,
        height: 30,
        marginBottom: -spacing.sm,
        paddingHorizontal: spacing.sm,
      }}
    >
      <ArrowLeft color={colors.ink} size={15} strokeWidth={2.2} />
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12, }}>
        Back
      </Text>
    </AnimatedPressable>
  );
}

export function IconButton({
  accessibilityLabel,
  bordered,
  disabled,
  filled,
  icon: Icon,
  onPress,
}: {
  accessibilityLabel: string;
  // When true, renders a bordered square that lines up with secondary
  // ActionButtons (same border, radius and 48px height) — used when the
  // icon button sits in an action row alongside them.
  bordered?: boolean;
  // A sunken disc behind the glyph, for an icon button that sits ON a form
  // rather than in a header — a clear button beside a field, a close on a card.
  // Without a ground of its own a bare glyph next to an input reads as part of
  // the input, and there is nothing to aim at.
  filled?: boolean;
  // Greyed and inert, matching ActionButton. Needed since view-only permissions
  // landed: an icon button carrying a destructive action has to be able to say
  // "not yours" without vanishing from a row it shares with live controls.
  disabled?: boolean;
  icon: ComponentType<LucideProps>;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={{
        alignItems: "center",
        backgroundColor: bordered ? colors.surface : filled ? colors.surfaceSunken : "transparent",
        borderColor: bordered ? colors.border : "transparent",
        borderRadius: bordered ? 14 : 18,
        borderWidth: bordered ? 1 : 0,
        flexShrink: 0,
        height: bordered ? 48 : 36,
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
        width: bordered ? 48 : 36,
      }}
    >
      <Icon color={disabled ? colors.muted : colors.ink} size={18} strokeWidth={2.2} />
    </AnimatedPressable>
  );
}

export function ActionButton({
  borderColor,
  compact,
  disabled,
  icon: Icon,
  label,
  oneLine,
  onPress,
  trailingIcon: TrailingIcon,
  variant = "primary",
}: {
  borderColor?: string;
  /** Tightens padding and type so three buttons fit one row without wrapping. */
  compact?: boolean;
  disabled?: boolean;
  icon?: ComponentType<LucideProps>;
  label: string;
  /** For a narrow button in a row: smaller type that shrinks to stay on one line, instead of wrapping. */
  oneLine?: boolean;
  onPress: () => void;
  /** After the label: an arrow on a button that moves to the next step. */
  trailingIcon?: ComponentType<LucideProps>;
  /**
   * "danger" is the outlined red used inline, where a destructive control sits
   * among others and must not shout. "dangerFilled" is for a confirmation
   * dialog, where it is the answer to a question already asked and the weight
   * is the point. "dangerQuiet" has red content on a white surface with a
   * neutral border for quieter inline destructive actions.
   *
   * <p>Every other white button is blue: a blue border and a blue label
   * (user, 2026-10-17: "App wide for buttons that are white and are not
   * delete/remove related buttons use the blue border and color"). That is
   * "secondary", "outline", "primaryQuiet" and "successQuiet" alike, which
   * keep their names so no screen has to change. "neutral" is the grey one
   * they used to be, for a white button that removes or discards something.
   */
  variant?:
    | "primary"
    | "primaryQuiet"
    | "secondary"
    | "danger"
    | "dangerQuiet"
    | "outline"
    | "dangerFilled"
    | "success"
    | "successQuiet"
    | "neutral"
    /** A file picker's button (Device, Gallery, Camera): grey fill, no border, ink label (user, 2026-10-28). */
    | "upload"
    /**
     * The blocked button's shape, live: a pale blue fill, its border and an
     * ink label (user, 2026-10-29: Verification, asked for in pale blue by name).
     */
    | "soft"
    /**
     * Blue into violet with a soft sheen, white label: the tenancy tools' View more
     * button's fill (user, 2026-11-21: Rooms' Add room and Bulk add).
     */
    | "gradient"
    /**
     * The gradient button in dark green, its icon filled (user, 2026-11-22): the
     * booking cards' Chat, beside the purple View booking.
     */
    | "gradientGreen"
    /**
     * Teal into cyan, white label (user, 2026-11-27): the concern screen's Assign,
     * beside the blue Mark in review.
     */
    | "gradientTeal";
}) {
  const { colors, fonts } = useTheme();
  const primary = variant === "primary";
  const dangerFilled = variant === "dangerFilled";
  // Green, for an action that starts something good (choosing a meal plan).
  const success = variant === "success";
  const danger = variant === "danger";
  const dangerQuiet = variant === "dangerQuiet";
  // White with a blue border and a blue label: every white button that does
  // not remove something (user, 2026-10-17).
  const blueOnWhite =
    variant === "secondary" || variant === "outline" || variant === "primaryQuiet" || variant === "successQuiet";
  // The grey white button, kept for one that removes or discards something.
  const neutral = variant === "neutral";
  const upload = variant === "upload";
  const soft = variant === "soft";
  const gradientGreen = variant === "gradientGreen";
  const gradientTeal = variant === "gradientTeal";
  const gradient = variant === "gradient" || gradientGreen || gradientTeal;
  const foreground = disabled
    ? colors.muted
    : dangerFilled || success || gradient
      ? "#FFFFFF"
      : danger || dangerQuiet
        ? colors.danger
        : neutral || upload || soft
          ? colors.ink
          : primary
            ? colors.onPrimary
            : colors.primary;
  // A ghost screen must not carry a live-looking control. Same footprint, so
  // the layout it reserves is exact — only the fill and the label go.
  const isSkeleton = useIsSkeleton();
  const filledGradient = gradient && !disabled && !isSkeleton;
  const backgroundColor = upload
    ? colors.surfaceSunken
    : soft && !disabled
    ? colors.primarySoft
    : disabled || soft
    ? colors.neutralSoft
    : dangerFilled
      ? colors.danger
      : success
        ? colors.jade
      : primary
        ? colors.primary
        : danger || dangerQuiet || neutral || blueOnWhite
          ? colors.surface
          : colors.primarySoft;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        // A little physical confirmation when committing an action; quiet
        // secondary buttons stay silent.
        if (primary || danger || dangerQuiet || dangerFilled || success || gradient) {
          tapHaptic();
        }
        onPress();
      }}
      style={{
        alignItems: "center",
        backgroundColor: isSkeleton ? colors.surfaceSunken : backgroundColor,
        // A disabled button still needs an edge. Its fill sits a shade off the
        // page colour, which is invisible on its own and more so inside a
        // PinnedFooter, where the gradient washes the whole strip — the button
        // read as translucent because nothing marked where it stopped.
        borderColor: isSkeleton || upload || filledGradient
          ? "transparent"
          : borderColor ?? (disabled || soft
          ? colors.borderStrong
          : danger || dangerFilled
            ? colors.danger
            : blueOnWhite
              ? colors.primary
              : neutral || dangerQuiet
                ? colors.borderStrong
                : "transparent"),
        borderCurve: "continuous",
        // radii.md, the card's own corner. At 14 the buttons were rounder than
        // every card they sit inside, which reads as a pill trying to be a
        // button; squaring them up to the surface they live on makes the two
        // look like one system.
        borderRadius: radii.md,
        borderWidth: 1,
        flex: 1,
        flexDirection: "row",
        gap: compact ? spacing.xxs : spacing.xs,
        justifyContent: "center",
        minHeight: compact ? 40 : 48,
        // The gradient is drawn inside the button, so its corners must clip it.
        overflow: filledGradient ? "hidden" : undefined,
        // Disabled is said with colour — pale fill, muted label, visible border —
        // never with opacity. Dropping the whole button to 0.65 let the page
        // scroll through it, and inside a PinnedFooter the button stopped
        // reading as a solid object at all.
        paddingHorizontal: compact ? spacing.xs : spacing.md,
        paddingVertical: compact ? spacing.xs : spacing.sm,
      }}
    >
      {filledGradient ? (
        <>
          <LinearGradient
            colors={gradientGreen ? ["#0B5D43", "#11734F", "#1C8C5E"] : gradientTeal ? ["#0F766E", "#0D8F8C", "#0891B2"] : ["#3D6BEA", "#5A5CE6", "#7A52DC"]}
            end={{ x: 1, y: 0.5 }}
            pointerEvents="none"
            start={{ x: 0, y: 0.5 }}
            style={{ bottom: -1, left: -1, position: "absolute", right: -1, top: -1 }}
          />
          {/* A light sheen across the top half. */}
          <LinearGradient
            colors={["rgba(255, 255, 255, 0.22)", "rgba(255, 255, 255, 0)"]}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            start={{ x: 0.5, y: 0 }}
            style={{ height: "55%", left: 0, position: "absolute", right: 0, top: 0 }}
          />
        </>
      ) : null}
      {/* The icon must not shrink, or it squashes before the label does. */}
      {Icon ? (
        filledGradient ? (
          // In a positioned View: on the web an absolute layer (the gradient) paints over a bare Svg.
          <View style={{ flexShrink: 0, position: "relative" }}>
            {/* Filled in the green one (user, 2026-11-22). */}
            <Icon color={foreground} size={compact ? 14 : 16} strokeWidth={2.4} {...(gradientGreen ? { fill: foreground } : null)} />
          </View>
        ) : (
          <Icon color={foreground} size={compact ? 14 : 16} strokeWidth={2.2} style={{ flexShrink: 0 }} />
        )
      ) : null}
      {/* flexShrink lets a long label ("Send verification link") wrap inside the
          button instead of spilling past its padding. Wrapping, not ellipsis:
          a half-read action is worse than a taller button. */}
      <Text
        adjustsFontSizeToFit={oneLine}
        minimumFontScale={oneLine ? 0.8 : undefined}
        numberOfLines={oneLine ? 1 : undefined}
        style={{
          color: foreground,
          flexShrink: 1,
          fontFamily: fonts.sansBold,
          fontSize: oneLine ? 12 : compact ? 13 : filledGradient ? 14.5 : 14,
          // The View more button's spacing, on the gradient.
          letterSpacing: filledGradient ? 0.2 : undefined,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
      {TrailingIcon ? <TrailingIcon color={foreground} size={compact ? 15 : 17} strokeWidth={2.4} style={{ flexShrink: 0 }} /> : null}
    </AnimatedPressable>
  );
}

/**
 * The red asterisk on a mandatory field's label.
 *
 * <p>Nested inside the label's own Text so it sits on the baseline and wraps
 * with it. Hidden from screen readers: `accessibilityLabel` on the field says
 * "required" in words, and a lone "*" read aloud means nothing.
 */
export function RequiredMark({ required }: { required?: boolean }) {
  const { colors } = useTheme();
  if (!required) {
    return null;
  }
  return (
    <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: colors.danger }}>
      {" *"}
    </Text>
  );
}

export function FormInput({
  autoCapitalize = "sentences",
  borderOnContainer = false,
  error,
  errorColor,
  icon: Icon,
  inputStyle,
  keyboardType,
  label,
  labelAccessory,
  labelStyle,
  maxLength,
  multiline,
  noPaste,
  onChangeText,
  placeholder,
  prefix,
  radius = 14,
  required,
  value,
  disabled,
}: {
  autoCapitalize?: "characters" | "none" | "sentences" | "words";
  /** Keeps a multiline field's outline on its frame, clear of native input clipping. */
  borderOnContainer?: boolean;
  /**
   * Hides the long-press copy and paste menu, for a confirmation field that
   * only means something when typed (2026-09-29). A keyboard's own clipboard
   * suggestion can still paste, so this discourages rather than prevents.
   */
  noPaste?: boolean;
  /**
   * Greys the field and refuses input, for an answer that is not yet
   * answerable — a room number before the room type that numbers it.
   *
   * <p>Shown rather than hidden: a field that appears once something else is
   * chosen makes the form jump and hides how much is left to fill in.
   */
  disabled?: boolean;
  // Inline validation message; tints the field and label red while present.
  error?: string;
  /** Optional high-contrast error ink for a field on a custom dark surface. */
  errorColor?: string;
  /**
   * A glyph on the LABEL line, left of the text.
   *
   * <p>On the label rather than inside the box on purpose: the input then still
   * spans the full width of its column, so a stack of fields shares one left
   * margin instead of each one starting wherever its icon ended.
   */
  icon?: ComponentType<LucideProps>;
  /** Optional visual overrides for this field only; other inputs keep their defaults. */
  inputStyle?: TextStyle;
  keyboardType?: "decimal-pad" | "email-address" | "number-pad" | "phone-pad";
  label: string;
  /** Beside the label, e.g. a "Verified" pill on a locked field. */
  labelAccessory?: ReactNode;
  labelStyle?: TextStyle;
  maxLength?: number;
  multiline?: boolean;
  onChangeText: (value: string) => void;
  placeholder: string;
  // Fixed adornment rendered INSIDE the field before the text (e.g. "₹" for
  // rupee amounts). Single-line fields only.
  prefix?: string;
  /**
   * Corner radius of the box, for a form that wants a crisper edge than the
   * app's default 14.
   *
   * <p>A prop rather than a new default: changing it here would restyle every
   * form in the app, and only the screen that asked for it should move.
   */
  radius?: number;
  /** Marks the label with a red asterisk. The form still does the validating. */
  required?: boolean;
  value: string;
}) {
  const { colors, fonts, type } = useTheme();
  const [focused, setFocused] = useState(false);
  const invalidColor = errorColor ?? colors.danger;
  // Constant border width so focusing never nudges the layout; the colour does
  // the talking — danger wins over focus, focus wins over rest.
  const borderColor = disabled
    ? colors.border
    : error
      ? invalidColor
      : focused
        ? colors.primary
        : colors.borderStrong;
  // A slate grey at rest. Near-black competed with the value inside the box —
  // two dark lines stacked, and no way to tell at a glance which was the
  // question. Focus and error still take it over.
  const labelColor = disabled
    ? colors.kicker
    : error
      ? invalidColor
      : focused
        ? colors.primary
        : colors.muted;

  // Built once and rendered by both branches below, so the prefixed and plain
  // forms of this field cannot drift into two different label treatments.
  const labelRow = (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
      {Icon ? <Icon color={labelColor} size={15} strokeWidth={2.2} /> : null}
      <Text style={[type.label, { color: labelColor }, labelStyle, error ? { color: invalidColor } : null]}>
        {label}
        <RequiredMark required={required} />
      </Text>
      {labelAccessory}
    </View>
  );

  const errorText = error ? (
    <Text accessibilityLiveRegion="polite" style={[type.caption, { color: invalidColor }]}>
      {error}
    </Text>
  ) : null;

  if (prefix && !multiline) {
    // The container owns the border; the prefix sits inside it and the input
    // goes borderless, so the ₹ reads as part of the field.
    return (
      <View style={{ gap: 6 }}>
        {labelRow}
        <View
          style={{
            alignItems: "center",
            backgroundColor: disabled ? colors.surfaceSunken : colors.surface,
            borderColor,
            borderCurve: "continuous",
            borderRadius: radius,
            borderWidth: 1.5,
            flexDirection: "row",
            minHeight: 50,
            paddingLeft: spacing.md,
          }}
        >
          <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 15, }}>
            {prefix}
          </Text>
          <AppTextInput
            contextMenuHidden={noPaste}
            editable={!disabled}
            autoCapitalize={autoCapitalize}
            keyboardType={keyboardType}
            maxLength={maxLength}
            onBlur={() => setFocused(false)}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            placeholder={placeholder}
            placeholderTextColor={colors.kicker}
            style={[{
              color: colors.ink,
              flex: 1,
              fontFamily: fonts.sansMedium,
              fontSize: 15,
              minHeight: 47,
              paddingHorizontal: spacing.xs,
              paddingVertical: 0,
              textAlignVertical: "center",
            }, inputStyle]}
            value={value}
          />
        </View>
        {errorText}
      </View>
    );
  }

  const fieldStyle: TextStyle = {
    backgroundColor: disabled ? colors.surfaceSunken : colors.surface,
    borderColor,
    borderCurve: "continuous",
    borderRadius: radius,
    borderWidth: 1.5,
    color: colors.ink,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    minHeight: multiline ? 104 : 50,
    paddingHorizontal: spacing.md,
    paddingVertical: multiline ? spacing.sm : 0,
    textAlignVertical: multiline ? "top" : "center",
    ...inputStyle,
  };
  const input = <AppTextInput
        contextMenuHidden={noPaste}
        editable={!disabled}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        maxLength={maxLength}
        multiline={multiline}
        numberOfLines={multiline ? 4 : undefined}
        onBlur={() => setFocused(false)}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        placeholder={placeholder}
        placeholderTextColor={colors.kicker}
        underlineColorAndroid={borderOnContainer ? "transparent" : undefined}
        style={[fieldStyle, borderOnContainer ? {
          backgroundColor: "transparent",
          borderWidth: 0,
          minHeight: typeof fieldStyle.minHeight === "number" ? Math.max(0, fieldStyle.minHeight - 2 * (fieldStyle.borderWidth ?? 0)) : fieldStyle.minHeight,
        } : undefined]}
        value={value}
      />;
  return (
    <View style={{ gap: 6 }}>
      {labelRow}
      {borderOnContainer ? <View style={{
        backgroundColor: fieldStyle.backgroundColor,
        borderColor: fieldStyle.borderColor,
        borderCurve: fieldStyle.borderCurve,
        borderRadius: fieldStyle.borderRadius,
        borderWidth: fieldStyle.borderWidth,
        minHeight: fieldStyle.minHeight,
        minWidth: 0,
        overflow: "hidden",
      }}>{input}</View> : input}
      {errorText}
    </View>
  );
}

/**
 * One option in a row of them.
 *
 * <p>`square` swaps the blue pill for a hard-edged black block. It exists for
 * the property forms, where a screen of pills reads as a page of badges rather
 * than of controls; the squared-off ink selection matches the tab switcher and
 * the option-picker rows instead. The pill remains the default everywhere else.
 */
export function ChoiceButton({ active, label, onPress, soft = false, square }: { active: boolean; label: string; onPress: () => void; soft?: boolean; square?: boolean }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        // Square is the segmented look, and it takes the app's selection green
        // rather than a solid ink slab: a row of these sat on a form as the
        // darkest thing present, pulling the eye to a control instead of to
        // what it was answering. Pills keep their solid primary by default;
        // forms can opt into a softer pale-blue selection.
        alignItems: "center",
        backgroundColor: active ? (square ? colors.jadeSoft : soft ? colors.primarySoft : colors.primary) : colors.surface,
        borderColor: active ? (square ? colors.jade : colors.primary) : colors.borderStrong,
        borderRadius: square ? 0 : 999,
        borderWidth: 1,
        justifyContent: "center",
        minHeight: 40,
        paddingHorizontal: spacing.md,
        paddingVertical: 9,
      }}
    >
      <Text style={{ color: active && !square ? (soft ? colors.primaryDeep : colors.onPrimary) : colors.ink, fontFamily: fonts.sansBold, fontSize: 13, }}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/**
 * A standing notice on the screen: a precaution to read while deciding, not
 * something to dismiss.
 *
 * <p>The tone is carried by a borderless tinted surface and a compact icon
 * well. A caller may replace the default status mark when the notice describes
 * a specific mechanism, such as a pending clock or Service balance wallet.
 */
export function NoticeBar({
  action,
  icon: NoticeIcon,
  message,
  messageStyle,
  selectable = true,
  title,
  tone = "success",
}: {
  /** A button under the message, inside the bar (2026-11-11: Serve full notice). */
  action?: ReactNode;
  /** A context-specific mark, such as a clock for a pending state. */
  icon?: LucideIcon;
  /** Text, or text with a nested pressable link. */
  message: ReactNode;
  messageStyle?: TextStyle;
  /** Disable native selection where an explanatory notice must not take a selection highlight. */
  selectable?: boolean;
  title: string;
  /** "info" is the blue one: an explanation rather than a precaution. */
  tone?: "success" | "warning" | "danger" | "info";
}) {
  const { colors, fonts, type } = useTheme();
  // "danger" predates the shared tones; it means the same as error.
  const statusTone: StatusTone = tone === "danger" ? "error" : tone;
  const { fill } = statusTonePalette(statusTone, colors);
  const Icon = NoticeIcon ?? {
    error: CircleAlert,
    info: Info,
    success: CircleCheck,
    warning: CircleAlert,
  }[statusTone];
  const backgroundColor = {
    error: colors.dangerSoft,
    info: colors.primarySoft,
    success: colors.jadeSoft,
    warning: colors.warningSoft,
  }[statusTone];

  return (
    <View
      style={{
        alignItems: "flex-start",
        backgroundColor,
        borderCurve: "continuous",
        borderRadius: radii.card,
        flexDirection: "row",
        gap: spacing.sm,
        padding: spacing.md,
      }}
    >
      <View
        style={{
          alignItems: "center",
          backgroundColor: `${fill}14`,
          borderRadius: 999,
          height: 36,
          justifyContent: "center",
          width: 36,
        }}
      >
        <Icon color={fill} size={20} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, gap: 3, paddingTop: 1 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5, lineHeight: 18 }}>
          {title}
        </Text>
        {/* Keeps its own type, not the app's description style (user, 2026-09-29). */}
        <Text selectable={selectable} style={[type.caption, { color: colors.muted, fontSize: 12.5, lineHeight: 18 }, messageStyle]}>
          {message}
        </Text>
        {action ? <View style={{ flexDirection: "row", paddingTop: spacing.sm }}>{action}</View> : null}
      </View>
    </View>
  );
}

export function ConfirmDialog({
  animatedTransition = true,
  acknowledgeOnly,
  bullets,
  bulletDots = false,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  destructive,
  footnote,
  message,
  onCancel,
  onConfirm,
  overlayColor,
  title,
}: {
  animatedTransition?: boolean;
  /** A darker dim for one dialog, where it asked for one (Log out, user, 2026-11-09). */
  overlayColor?: string;
  /**
   * Renders a single dismiss button instead of Cancel + Confirm.
   *
   * <p>For a dialog that explains rather than asks. Offering "Cancel" against
   * an explanation invites the reader to decline a fact, and leaves them
   * guessing what declining did.
   */
  acknowledgeOnly?: boolean;
  // Consequences worth reading one at a time. A dialog that buries what it is
  // about to do in a paragraph gets dismissed unread, which defeats the point
  // of asking at all.
  bullets?: string[];
  /** Plain dots instead of the arrow points, for a list of things rather than steps (user, 2026-11-28). */
  bulletDots?: boolean;
  /**
   * The way out, when "Cancel" would be ambiguous: a dialog that confirms
   * cancelling something reads "Cancel" and "Cancel visit" side by side.
   */
  cancelLabel?: string;
  confirmLabel?: string;
  destructive?: boolean;
  // A qualifier that is not itself a consequence — typically what is NOT
  // included, which belongs after the list rather than inside it.
  footnote?: string;
  /**
   * Plain text, or text with parts picked out: nest a `<Text>` for an amount
   * or a name (2026-09-29). It is rendered inside one Text, so it wraps as a
   * single paragraph.
   */
  message: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();
  const transition = useRef(new Animated.Value(animatedTransition ? 0 : 1)).current;
  const closing = useRef(false);
  useEffect(() => () => transition.stopAnimation(), [transition]);
  function open() {
    if (animatedTransition) Animated.timing(transition, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }
  function finish(action: () => void) {
    if (!animatedTransition) return action();
    if (closing.current) return;
    closing.current = true;
    Animated.timing(transition, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => { if (finished) action(); });
  }
  return (
    <Modal animationType={animatedTransition ? "none" : "fade"} onShow={open} navigationBarTranslucent onRequestClose={() => finish(onCancel)} statusBarTranslucent transparent visible>
      <CenterDialogContext.Provider value>
      <Animated.View style={{ alignItems: "center", backgroundColor: overlayColor ?? colors.overlay, flex: 1, justifyContent: "center", padding: spacing.lg }}>
        <Animated.View
          style={{
            opacity: transition,
            transform: animatedTransition ? [{ translateY: transition.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: transition.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] : undefined,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.card,
            borderWidth: 1,
            gap: spacing.md,
            maxWidth: DIALOG_MAX_WIDTH,
            padding: spacing.lg,
            width: "100%",
          }}
        >
          <ModalTitle fullWidth style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 21, }}>
            {title}
          </ModalTitle>
          <Text style={[type.modalDescription, { color: colors.muted }]}>
            {message}
          </Text>

          {bullets?.length ? (
            <View style={{ gap: spacing.xs }}>
              {bullets.map((bullet) => (
                <View key={bullet} style={{ flexDirection: "row", gap: spacing.sm }}>
                  {bulletDots ? (
                    <View style={{ height: type.modalDescription.lineHeight, justifyContent: "center" }}>
                      <View style={{ backgroundColor: colors.ink, borderRadius: 3, height: 6, width: 6 }} />
                    </View>
                  ) : (
                    <ArrowBullet lineHeight={type.modalDescription.lineHeight} />
                  )}
                  <Text style={[type.modalDescription, { color: colors.muted, flex: 1 }]}>
                    {bullet}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {footnote ? (
            <Text style={[type.modalDescription, { color: colors.muted }]}>
              {footnote}
            </Text>
          ) : null}

          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {acknowledgeOnly ? null : <ActionButton label={cancelLabel} onPress={() => finish(onCancel)} variant="secondary" />}
            <ActionButton
              label={confirmLabel}
              onPress={() => finish(onConfirm)}
              variant={destructive ? "dangerFilled" : "primary"}
            />
          </View>
        </Animated.View>
      </Animated.View>
      </CenterDialogContext.Provider>
    </Modal>
  );
}

export function humanizeToken(value: string) {
  return value
    .toLowerCase()
    .split("_")
    // Acronyms would otherwise come back title-cased — "PG" as "Pg", "AC" as
    // "Ac" — which reads as a typo in the middle of an otherwise tidy label.
    .map((part) => (ACRONYMS.has(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}

const ACRONYMS = new Set(["ac", "pg"]);

/**
 * A deposit amount as a person would say it.
 *
 * <p>Zero is a real answer — plenty of PGs take none — but "₹0" reads as a
 * missing value or a bug. Saying so in words is the difference between "we ask
 * for nothing" and "we forgot to fill this in".
 */
export function formatDepositPaise(paise: number | null | undefined) {
  if (paise == null || paise <= 0) {
    return "No deposit";
  }
  return formatMoneyPaise(paise);
}

export function formatMoneyPaise(value: number) {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: 0, style: "currency" }).format(value / 100);
}

export function rupeesToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const amount = Math.round(Number(trimmed) * 100);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function paiseToRupees(value: number | null | undefined): string {
  if (value == null) {
    return "";
  }
  return String(Math.round(value / 100));
}

export function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}
