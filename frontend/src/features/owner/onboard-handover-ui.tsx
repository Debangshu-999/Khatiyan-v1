import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Check, CircleCheck, CircleHelp, ClipboardCheck, Clock3, Eye, Flag, KeyRound, Minus, Plus, Trash2, type LucideProps } from "lucide-react-native";
import type { ComponentType } from "react";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { CommonWashroomArt, KeysArt, MoveOutChecklistArt, RoomItemsArt, WashroomArt } from "@/components/control-art";
import { useConditionTone } from "@/features/tenancy/item-condition";
import { ITEM_CONDITIONS, type ItemCondition } from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The onboarding wizard's move-in and move-out step, redrawn (user, 2026-11-21):
 * a progress card on the app's gradient, the keys as a stepper, each item its own
 * card with a state, the condition as three coloured choices, and the move-out
 * list as a card of its own at the foot.
 */

const GRADIENT = ["#3D6BEA", "#5A5CE6", "#7A52DC"] as const;

/** How far the move-in record has got: ready items out of all, as words and a bar. */
export function HandoverHero({ onHelp, ready, total }: { onHelp: () => void; ready: number; total: number }) {
  const { fonts } = useTheme();
  const share = total > 0 ? ready / total : 0;
  const done = total > 0 && ready === total;
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <LinearGradient colors={GRADIENT} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ gap: spacing.md, padding: spacing.lg }}>
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          start={{ x: 0.5, y: 0 }}
          style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
        />
        <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.18)", borderRadius: 14, height: 46, justifyContent: "center", width: 46 }}>
            <ClipboardCheck color="#FFFFFF" size={23} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 19 }}>Move in & move out</Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.85)", fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17 }}>
              Record the room as you hand it over, and what is checked when they leave.
            </Text>
          </View>
          <AnimatedPressable accessibilityLabel="How the move-in checklist works" accessibilityRole="button" hitSlop={8} onPress={onHelp}>
            <CircleHelp color="#FFFFFF" size={21} strokeWidth={2.2} />
          </AnimatedPressable>
        </View>
        <View style={{ gap: 6 }}>
          <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 13 }}>
              {done ? "Every item recorded" : `${ready} of ${total} item${total === 1 ? "" : "s"} ready`}
            </Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.85)", fontFamily: fonts.sansBold, fontSize: 12 }}>{Math.round(share * 100)}%</Text>
          </View>
          <View style={{ backgroundColor: "rgba(255, 255, 255, 0.25)", borderRadius: 999, height: 7, overflow: "hidden" }}>
            <View style={{ backgroundColor: done ? "#7CF0B8" : "#FFFFFF", borderRadius: 999, height: 7, width: `${Math.round(share * 100)}%` }} />
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

/** The keys handed over, counted with a stepper: one at least, twenty at most. */
export function KeysHandedOverField({ onChange, value }: { onChange: (value: string) => void; value: string }) {
  const { colors, fonts } = useTheme();
  const count = Number(value) || 0;
  const step = (next: number) => onChange(String(Math.max(1, Math.min(20, next))));
  const button = (disabled: boolean, Icon: typeof Plus, onPress: () => void, label: string) => (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, height: 24, justifyContent: "center", opacity: disabled ? 0.4 : 1, width: 24 }}
      tapLockMs={0}
    >
      <Icon color={colors.ink} size={13} strokeWidth={2.7} />
    </AnimatedPressable>
  );
  return (
    <Card>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        {/* A drawing of its own, no tinted ground (user, 2026-11-21). */}
        <KeysArt size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15.5 }}>Keys handed over</Text>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>At least one key</Text>
        </View>
        {/* A small pill (user, 2026-11-21): never under one key. */}
        <View style={{ alignItems: "center", borderColor: colors.borderStrong, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 4, padding: 2 }}>
          {button(count <= 1, Minus, () => step(count - 1), "One key fewer")}
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14, minWidth: 20, textAlign: "center" }}>{Math.max(1, count)}</Text>
          {button(count >= 20, Plus, () => step(count + 1), "One key more")}
        </View>
      </View>
    </Card>
  );
}

export type ChecklistSectionKind = "washroom" | "room" | "amenity" | "common";

const SECTION_LOOK: Record<ChecklistSectionKind, { Art: (props: { size: number }) => ReactNode; tint: string }> = {
  amenity: { Art: RoomItemsArt, tint: "#7C3AED" },
  common: { Art: CommonWashroomArt, tint: "#64748B" },
  room: { Art: RoomItemsArt, tint: "#2F6CD9" },
  washroom: { Art: WashroomArt, tint: "#0D9488" },
};

/**
 * A section's head as a pill of its own (user, 2026-11-21): the section's mark in its
 * colour, its name with a coloured tail, how it stands, and Add.
 */
export function ChecklistSectionHead({ kind, onAdd, summary, tail, title }: {
  kind: ChecklistSectionKind;
  onAdd?: () => void;
  summary: string;
  tail: string;
  title: string;
}) {
  const { colors, fonts } = useTheme();
  const look = SECTION_LOOK[kind];
  return (
    <View
      style={{
        alignItems: "center",
        // Filled in the section's own tint (user, 2026-11-21); the mark and Add sit on white.
        backgroundColor: `${look.tint}14`,
        borderColor: `${look.tint}55`,
        borderRadius: 999,
        borderWidth: 1.5,
        flexDirection: "row",
        gap: spacing.sm,
        marginTop: spacing.xs,
        paddingLeft: 6,
        paddingRight: spacing.sm,
        paddingVertical: 6,
      }}
    >
      <View style={{ alignItems: "center", height: 40, justifyContent: "center", width: 40 }}>
        <look.Art size={36} />
      </View>
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15.5 }}>
          {title}<Text style={{ color: look.tint }}> {tail}</Text>
        </Text>
        <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>{summary}</Text>
      </View>
      {onAdd ? <AddPill label={`Add to ${title} ${tail}`} onPress={onAdd} /> : null}
    </View>
  );
}

/** An empty section as a proper card: its mark, what is missing, and Add. */
export function ChecklistSectionEmpty({ kind, onAdd, place }: { kind: ChecklistSectionKind; onAdd?: () => void; place: string }) {
  const { colors, fonts } = useTheme();
  const look = SECTION_LOOK[kind];
  return (
    <Card>
      <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm }}>
        <look.Art size={56} />
        <View style={{ alignItems: "center", gap: 2 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15 }}>Nothing in the {place} yet</Text>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5, textAlign: "center" }}>
            Add anything in it worth recording at move-in.
          </Text>
        </View>
        {onAdd ? <AddPill label={`Add to the ${place}`} onPress={onAdd} /> : null}
      </View>
    </Card>
  );
}

function AddPill({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={{ alignItems: "center", backgroundColor: colors.surface, borderColor: colors.primary, borderRadius: 999, borderWidth: 1.5, flexDirection: "row", gap: 4, paddingHorizontal: spacing.md, paddingVertical: 6 }}
    >
      <Plus color={colors.primary} size={14} strokeWidth={2.6} />
      <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 13 }}>Add</Text>
    </AnimatedPressable>
  );
}

/**
 * One item of the move-in record as its own card: its mark, its name and where it
 * stands (ready, or what it still needs), the bin when it may go, then its fields.
 */
export function ChecklistItemCard({ children, custom, icon, missing, name, onRemove }: {
  children: ReactNode;
  custom?: boolean;
  icon: ReactNode;
  /** What it still needs, or null when it is ready. */
  missing: string | null;
  name: string;
  onRemove?: () => void;
}) {
  const { colors, fonts } = useTheme();
  // Compact (user, 2026-11-21): tighter padding and gaps, and the state at the right
  // of the name, not under it.
  return (
    <Card style={{ gap: spacing.sm, padding: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderRadius: 10, height: 34, justifyContent: "center", width: 34 }}>
            {icon}
          </View>
          <Text numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.display, fontSize: 15, minWidth: 0 }}>
            {name}
            {custom ? <Text style={{ color: colors.kicker, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>  Added</Text> : null}
          </Text>
          {missing ? (
            <View style={{ backgroundColor: colors.warningSoft, borderRadius: 999, flexShrink: 1, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text numberOfLines={1} style={{ color: colors.warningText, fontFamily: fonts.sansBold, fontSize: 10.5 }}>{missing}</Text>
            </View>
          ) : (
            <View style={{ alignItems: "center", backgroundColor: colors.jadeSoft, borderRadius: 999, flexDirection: "row", gap: 3, paddingHorizontal: 8, paddingVertical: 2 }}>
              <CircleCheck color={colors.jade} size={11} strokeWidth={2.6} />
              <Text style={{ color: colors.jade, fontFamily: fonts.sansBold, fontSize: 10.5 }}>Ready</Text>
            </View>
          )}
          {onRemove ? (
            <AnimatedPressable
              accessibilityLabel={`Remove ${name}`}
              accessibilityRole="button"
              hitSlop={10}
              onPress={onRemove}
              style={{ alignItems: "center", backgroundColor: colors.dangerSoft, borderRadius: 999, height: 28, justifyContent: "center", width: 28 }}
            >
              <Trash2 color={colors.danger} size={14} strokeWidth={2.3} />
            </AnimatedPressable>
          ) : null}
        </View>
        {children}
      </View>
    </Card>
  );
}

/** The condition as three choices side by side, each in its own colour once chosen. */
export function ConditionChoices({ onChange, value }: { onChange: (condition: ItemCondition) => void; value: ItemCondition | null }) {
  const { colors, fonts, type } = useTheme();
  const tone = useConditionTone();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[type.label, { color: colors.muted }]}>
        Condition<Text style={{ color: colors.danger }}> *</Text>
      </Text>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {ITEM_CONDITIONS.map((entry) => {
          const chosen = entry.value === value;
          const ink = tone(entry.value);
          return (
            <AnimatedPressable
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen }}
              key={entry.value}
              onPress={() => onChange(entry.value)}
              style={{
                alignItems: "center",
                backgroundColor: chosen ? ink.fill : colors.surface,
                borderColor: chosen ? ink.ink : colors.borderStrong,
                borderCurve: "continuous",
                borderRadius: 12,
                borderWidth: chosen ? 1.5 : 1,
                flex: 1,
                justifyContent: "center",
                minHeight: 36,
              }}
              tapLockMs={0}
            >
              <Text style={{ color: chosen ? ink.ink : colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 13 }}>{entry.label}</Text>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
}

/** What is checked before the deposit is settled, as a card of its own with a row each. */
export function MoveOutChecklistCard({ items, onAdd, onRemove }: {
  items: string[];
  onAdd: () => void;
  onRemove: (entry: string) => void;
}) {
  const { colors, fonts } = useTheme();
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <MoveOutChecklistArt size={40} />
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>
              Move-out<Text style={{ color: colors.accent }}> checklist</Text>
            </Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>
              {items.length} item{items.length === 1 ? "" : "s"} to be verified before the tenant leaves the property
            </Text>
          </View>
          <AddPill label="Add to the move-out checklist" onPress={onAdd} />
        </View>
        {items.length === 0 ? (
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>Nothing to check at move-out. Use Add for anything.</Text>
        ) : (
          <View style={{ borderColor: colors.border, borderCurve: "continuous", borderRadius: 14, borderWidth: 1, overflow: "hidden" }}>
            {items.map((entry, at) => (
              <View
                key={entry}
                style={{ alignItems: "center", borderTopColor: colors.border, borderTopWidth: at === 0 ? 0 : 1, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 12 }}
              >
                {/* Numbered points, not circles (user, 2026-11-21). */}
                <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 13.5, minWidth: 18 }}>{at + 1}.</Text>
                <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansMedium, fontSize: 14 }}>{entry}</Text>
                <AnimatedPressable accessibilityLabel={`Remove ${entry}`} accessibilityRole="button" hitSlop={10} onPress={() => onRemove(entry)}>
                  <Trash2 color={colors.danger} size={16} strokeWidth={2.2} />
                </AnimatedPressable>
              </View>
            ))}
          </View>
        )}
      </View>
    </Card>
  );
}

/** The review's head on the app's gradient: what this page is, and the stay in chips. */
export function ReviewHero({ chips, subtitle }: { chips: string[]; subtitle: string }) {
  const { fonts } = useTheme();
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <LinearGradient colors={GRADIENT} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ gap: spacing.md, padding: spacing.lg }}>
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          start={{ x: 0.5, y: 0 }}
          style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
        />
        <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.18)", borderRadius: 14, height: 46, justifyContent: "center", width: 46 }}>
            <ClipboardCheck color="#FFFFFF" size={23} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 19 }}>Review before creating</Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.85)", fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17 }}>{subtitle}</Text>
          </View>
        </View>
        {chips.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {chips.map((chip) => (
              <View key={chip} style={{ backgroundColor: "rgba(255, 255, 255, 0.18)", borderColor: "rgba(255, 255, 255, 0.3)", borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12 }}>{chip}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/** A step's head on the app's gradient: its mark, title, a line, and ⓘ when it has one. */
export function StepHero({ action, icon, onHelp, subtitle, title }: {
  /** A filled white button across the foot of the card (user, 2026-11-21: Preview agreement). */
  action?: { disabled?: boolean; icon?: ComponentType<LucideProps>; label: string; onPress: () => void };
  icon: ReactNode;
  onHelp?: () => void;
  subtitle: string;
  title: string;
}) {
  const { fonts } = useTheme();
  const ActionIcon = action?.icon ?? Eye;
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <LinearGradient colors={GRADIENT} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ padding: spacing.lg }}>
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          start={{ x: 0.5, y: 0 }}
          style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
        />
        <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.18)", borderRadius: 14, height: 46, justifyContent: "center", width: 46 }}>
            {icon}
          </View>
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 19 }}>{title}</Text>
            <Text style={{ color: "rgba(255, 255, 255, 0.85)", fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17 }}>{subtitle}</Text>
          </View>
          {onHelp ? (
            <AnimatedPressable accessibilityLabel={`How ${title.toLowerCase()} works`} accessibilityRole="button" hitSlop={8} onPress={onHelp}>
              <CircleHelp color="#FFFFFF" size={21} strokeWidth={2.2} />
            </AnimatedPressable>
          ) : null}
        </View>
        {action ? (
          <AnimatedPressable
            accessibilityLabel={action.label}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(action.disabled) }}
            disabled={action.disabled}
            onPress={action.onPress}
            style={{
              alignItems: "center",
              backgroundColor: "#FFFFFF",
              borderRadius: 12,
              flexDirection: "row",
              gap: spacing.xs,
              justifyContent: "center",
              marginTop: spacing.md,
              minHeight: 44,
              opacity: action.disabled ? 0.6 : 1,
            }}
          >
            <ActionIcon color="#4A55D9" size={17} strokeWidth={2.4} />
            <Text style={{ color: "#4A55D9", fontFamily: fonts.sansBold, fontSize: 14 }}>{action.label}</Text>
          </AnimatedPressable>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/**
 * The onboarding's last page, redrawn (user, 2026-11-21): a tick on the app's
 * gradient, what was made, its reference to quote, and the stay in chips.
 */
export function DoneHero({ chips, reference, subtitle, title }: {
  chips: string[];
  reference: string;
  subtitle: string;
  title: string;
}) {
  const { fonts } = useTheme();
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <LinearGradient
        colors={GRADIENT}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.xl }}
      >
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          start={{ x: 0.5, y: 0 }}
          style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
        />
        {/* Two soft rings round a white disc, so the tick lands like a stamp. */}
        <View style={{ alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.12)", borderRadius: 999, height: 96, justifyContent: "center", width: 96 }}>
          <View style={{ alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.2)", borderRadius: 999, height: 78, justifyContent: "center", width: 78 }}>
            <View style={{ alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 999, height: 60, justifyContent: "center", width: 60 }}>
              <Check color="#1F9D63" size={32} strokeWidth={3} />
            </View>
          </View>
        </View>
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.3, textAlign: "center" }}>{title}</Text>
          <Text style={{ color: "rgba(255, 255, 255, 0.88)", fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, textAlign: "center" }}>{subtitle}</Text>
        </View>
        <View style={{ alignItems: "center", backgroundColor: "rgba(15, 23, 42, 0.22)", borderRadius: 12, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 8 }}>
          <Text style={{ color: "rgba(255, 255, 255, 0.75)", fontFamily: fonts.sansSemiBold, fontSize: 11.5, letterSpacing: 0.6 }}>REFERENCE</Text>
          <Text selectable style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 15, letterSpacing: 0.4 }}>{reference}</Text>
        </View>
        {chips.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
            {chips.map((chip) => (
              <View key={chip} style={{ backgroundColor: "rgba(255, 255, 255, 0.18)", borderColor: "rgba(255, 255, 255, 0.3)", borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12 }}>{chip}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}

export type NextStep = { note?: string; state: "done" | "now" | "later"; title: string };

/** What happens after onboarding, as a timeline: done, waiting on someone, still to come. */
export function NextStepsCard({ steps }: { steps: NextStep[] }) {
  const { colors, fonts } = useTheme();
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>
          What happens<Text style={{ color: colors.accent }}> next</Text>
        </Text>
        <View>
          {steps.map((entry, at) => {
            const last = at === steps.length - 1;
            const tone = entry.state === "done" ? colors.successText : entry.state === "now" ? colors.warningText : colors.kicker;
            return (
              <View key={entry.title} style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ alignItems: "center", width: 28 }}>
                  {/* Outlined marks, no fills (the app's icon rule). */}
                  <View style={{ alignItems: "center", backgroundColor: colors.surface, borderColor: tone, borderRadius: 999, borderWidth: 2, height: 28, justifyContent: "center", width: 28 }}>
                    {entry.state === "done" ? (
                      <Check color={tone} size={15} strokeWidth={3} />
                    ) : entry.state === "now" ? (
                      <Clock3 color={tone} size={15} strokeWidth={2.6} />
                    ) : (
                      <Text style={{ color: tone, fontFamily: fonts.sansBold, fontSize: 12.5 }}>{at + 1}</Text>
                    )}
                  </View>
                  {last ? null : (
                    <View style={{ backgroundColor: entry.state === "done" ? colors.successText : colors.border, flex: 1, marginVertical: 3, minHeight: 14, width: 2 }} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 2, minWidth: 0, paddingBottom: last ? 0 : spacing.md, paddingTop: 4 }}>
                  <Text style={{ color: entry.state === "later" ? colors.muted : colors.ink, fontFamily: fonts.sansSemiBold, fontSize: 14 }}>{entry.title}</Text>
                  {entry.note ? (
                    <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17 }}>{entry.note}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}
