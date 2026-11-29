import { useState } from "react";
import { IdentityCardArt } from "@/components/id-card-art";
import { Text, View } from "react-native";
import { CircleCheck, CreditCard, Fingerprint, Info, Minus, Plus, ReceiptText, type LucideProps } from "lucide-react-native";
import type { ComponentType } from "react";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { HowItWorksSheet } from "@/components/how-it-works-sheet";
import { formatMoneyPaise } from "@/features/owner/owner-ui";
import { DottedRule } from "@/features/owner/onboard-room-step";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * A check the tenant performs on themselves, ordered by the owner.
 *
 * <p>The owner never handles the tenant's Aadhaar number or their OTP. They
 * choose which checks a tenancy needs and how many attempts to grant, and the
 * tenant does the checking from their own phone. Aadhaar has no attempts: it is
 * checked offline for free, so the tenant tries until they pass (2026-11-28).
 */
export type VerificationServiceKey = "AADHAAR" | "PAN";

export type VerificationService = {
  available: boolean;
  description: string;
  icon: ComponentType<LucideProps>;
  key: VerificationServiceKey;
  label: string;
  /** False for Aadhaar: no limit on tries, so no attempts to choose (2026-11-28). */
  limitedTries: boolean;
  /** Dummy until the provider quotes us. */
  pricePaise: number;
  /** One word, for a row that has a figure beside it. */
  shortLabel: string;
};

export const VERIFICATION_SERVICES: VerificationService[] = [
  {
    // The Aadhaar App check (2026-09-27). The OTP check it replaced is no
    // longer offered, and grants that carry its code show as "Identity check".
    available: true,
    // The offline QR check since 2026-11-28, not the Aadhaar App.
    // Worded by the user, 2026-11-29.
    description: "Offline verification using e-Aadhaar document downloaded from the UIDAI website",
    icon: IdentityCardArt as unknown as VerificationService["icon"],
    key: "AADHAAR",
    label: "Aadhaar verification",
    limitedTries: false,
    // Checked offline from the tenant's own e-Aadhaar or card QR: free (user, 2026-11-28).
    pricePaise: 0,
    shortLabel: "Aadhaar",
  },
  {
    // Not offered, and it must stay that way until the server has a
    // ServiceCode for it. Sending a code the enum does not carry does not fail
    // as a validation error — Jackson cannot read the enum, so the WHOLE body
    // becomes unreadable and the owner is told their request was malformed
    // with nothing naming the field.
    available: false,
    description: "PAN checked against the tax record",
    icon: CreditCard,
    key: "PAN",
    label: "PAN verification",
    limitedTries: true,
    pricePaise: 1_000,
    shortLabel: "PAN",
  },
];

/** How many attempts one service may be granted. */
export const MIN_ATTEMPTS = 1;
export const MAX_ATTEMPTS = 5;

/** Chosen services, each with the attempts granted (1 for a check without a limit). */
export type VerificationOrder = Partial<Record<VerificationServiceKey, number>>;

/** Per attempt for a paid check, once for one without a limit on tries. */
export function orderTotalPaise(order: VerificationOrder) {
  return VERIFICATION_SERVICES.reduce(
    (total, service) =>
      total + (order[service.key] ? (service.limitedTries ? (order[service.key] ?? 0) : 1) * service.pricePaise : 0),
    0,
  );
}

export function orderedServices(order: VerificationOrder) {
  return VERIFICATION_SERVICES.filter((service) => (order[service.key] ?? 0) > 0);
}

/**
 * The catalogue: pick what this tenancy needs.
 *
 * <p>Several may be chosen, not one, because a tenancy can need more than one
 * check and they are independent of each other. A chosen row is filled rather
 * than ticked — the row itself is the state, so it stays announced as a
 * checkbox to a screen reader while the eye reads a block of colour.
 */
export function VerificationServicePicker({
  onToggle,
  order,
}: {
  onToggle: (key: VerificationServiceKey) => void;
  order: VerificationOrder;
}) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ gap: spacing.sm }}>
      {/* Only checks that can run: PAN is out until it has a free route (user, 2026-11-29). */}
      {VERIFICATION_SERVICES.filter((service) => service.available).map((service) => {
        const picked = (order[service.key] ?? 0) > 0;
        return (
          <AnimatedPressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: picked, disabled: !service.available }}
            disabled={!service.available}
            key={service.key}
            onPress={() => onToggle(service.key)}
            style={{
              alignItems: "center",
              // Chosen rows are filled rather than ticked. With only two of
              // them the fill is read at a glance, where a checkbox asks the
              // eye to find a 22px mark on each row and compare.
              backgroundColor: picked ? colors.primarySoft : "transparent",
              borderColor: picked ? "transparent" : colors.border,
              borderCurve: "continuous",
              borderRadius: radii.card,
              borderWidth: 1,
              flexDirection: "row",
              gap: spacing.sm,
              opacity: service.available ? 1 : 0.5,
              padding: spacing.md,
            }}
          >
            <View
              style={{
                alignItems: "center",
                // White once the row is filled, so the glyph keeps a ground of
                // its own instead of dissolving into the tint.
                backgroundColor: picked ? colors.surface : colors.neutralSoft,
                borderCurve: "continuous",
                borderRadius: radii.card,
                height: 36,
                justifyContent: "center",
                width: 36,
              }}
            >
              <service.icon color={colors.ink} size={18} strokeWidth={2} />
            </View>

            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15 }}>
                {service.label}
              </Text>
              <Text style={[type.description, { color: colors.muted }]}>
                {service.available ? service.description : "Coming soon."}
              </Text>
            </View>

            {/* The price sits where a price sits: right-aligned against its own
                row, rather than trailing the description in a sentence. */}
            {/* No price on a free check (user, 2026-11-28). */}
            {service.available && service.pricePaise > 0 ? (
              <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
                {formatMoneyPaise(service.pricePaise)}
              </Text>
            ) : null}
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

/**
 * What has been ordered, with the attempts and what it will hold.
 *
 * <p>Reads as a basket on purpose: several lines, a quantity on each, and one
 * total at the bottom. The total is a CEILING rather than a charge — nothing is
 * set aside when checks are ordered, and an attempt the tenant never uses is
 * never paid for. Aadhaar has no quantity: no limit on tries (2026-11-28).
 */
export function VerificationOrderSummary({
  onAttemptsChange,
  order,
}: {
  onAttemptsChange: (key: VerificationServiceKey, attempts: number) => void;
  order: VerificationOrder;
}) {
  const { colors, fonts, type } = useTheme();
  const [ruleOpen, setRuleOpen] = useState(false);
  const chosen = orderedServices(order);

  if (chosen.length === 0) {
    return null;
  }

  const total = orderTotalPaise(order);
  return (
    // A basket of its own (user, 2026-11-21): no "Added items" seam and no column of
    // per-line totals. Each check a tinted row with its own mark, the attempts in a
    // stepper (none for Aadhaar), and one ceiling at the foot with what it means.
    <Card style={{ gap: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        {/* The bare mark, no fill round it (user, 2026-11-28). */}
        <ReceiptText color="#2F6CD9" size={22} strokeWidth={2.2} />
        {/* The count right beside the title, not pushed to the edge (user, 2026-11-28). */}
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Checks ordered</Text>
        <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderRadius: 999, minWidth: 24, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12 }}>{chosen.length}</Text>
        </View>
      </View>

      {chosen.map((service) => {
        const attempts = order[service.key] ?? 1;
        const Icon = service.icon;
        return (
          <View
            key={service.key}
            style={{
              alignItems: "center",
              backgroundColor: colors.surfaceSunken,
              borderCurve: "continuous",
              borderRadius: 14,
              flexDirection: "row",
              gap: spacing.sm,
              padding: spacing.sm,
              paddingLeft: spacing.sm,
            }}
          >
            <View style={{ alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, height: 40, justifyContent: "center", width: 40 }}>
              <Icon color="#7C3AED" size={20} strokeWidth={2.1} />
            </View>
            <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
                {service.label}
              </Text>
              {/* A free check without a limit on tries: "Free of cost" and no count
                  beside it (user, 2026-11-28). */}
              {service.limitedTries ? (
                <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>
                  {formatMoneyPaise(service.pricePaise)}/attempt
                </Text>
              ) : (
                <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>Free of cost</Text>
              )}
            </View>
            {service.limitedTries ? (
              <AttemptStepper attempts={attempts} onChange={(next) => onAttemptsChange(service.key, next)} />
            ) : null}
          </View>
        );
      })}

      {/* The ceiling, and what it means, at the foot. */}
      <DottedRule />
      <View style={{ gap: 6 }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: 2 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>Most this can cost</Text>
            <AnimatedPressable
              accessibilityLabel="How service charges work"
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => setRuleOpen(true)}
              style={{ alignItems: "center", height: 22, justifyContent: "center", width: 22 }}
              tapLockMs={0}
            >
              <CircleHelp color={colors.kicker} size={15} strokeWidth={2.4} />
            </AnimatedPressable>
          </View>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>{formatMoneyPaise(total)}</Text>
        </View>
        <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
          <CircleCheck color={colors.jade} size={13} strokeWidth={2.5} />
          <Text style={{ color: colors.jade, fontFamily: fonts.sansBold, fontSize: 11.5 }}>Charged only for attempts used</Text>
        </View>
      </View>

        {ruleOpen ? (
          <HowItWorksSheet
            eyebrow="Service charges"
            onClose={() => setRuleOpen(false)}
            steps={[
              {
                body: "Nothing leaves your Service balance when you order checks. The total shown is the most this can come to.",
                title: "Nothing is taken up front",
              },
              {
                body: "Your balance is charged when the tenant actually runs a check, one attempt at a time.",
                title: "You pay per attempt used",
              },
              {
                body: "If the tenant passes on the first try, the attempts they did not use are never charged at all.",
                title: "Unused attempts cost nothing",
              },
              {
                body: "If every attempt fails, the tenant can ask you for more. Those are charged the same way. Aadhaar has no limit on tries.",
                title: "If the checks do not pass",
              },
            ]}
            title="How service charges work"
          />
        ) : null}
    </Card>
  );
}
import { CircleHelp } from "lucide-react-native";

/** How many attempts this tenant gets before they have to ask for more. */
function AttemptStepper({
  attempts,
  onChange,
}: {
  attempts: number;
  onChange: (next: number) => void;
}) {
  const { colors, fonts } = useTheme();

  function StepButton({ disabled, icon: Icon, onPress }: { disabled: boolean; icon: ComponentType<LucideProps>; onPress: () => void }) {
    return (
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={6}
        onPress={disabled ? undefined : onPress}
        style={{
          alignItems: "center",
          backgroundColor: colors.neutralSoft,
          borderRadius: 999,
          height: 26,
          justifyContent: "center",
          opacity: disabled ? 0.4 : 1,
          width: 26,
        }}
        tapLockMs={0}
      >
        <Icon color={colors.ink} size={14} strokeWidth={2.6} />
      </AnimatedPressable>
    );
  }

  return (
    // A bordered pill: minus, "1 attempt", plus (user, 2026-11-21).
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.borderStrong,
        borderRadius: 999,
        borderWidth: 1,
        flexDirection: "row",
        gap: 4,
        padding: 3,
      }}
    >
      <StepButton
        disabled={attempts <= MIN_ATTEMPTS}
        icon={Minus}
        onPress={() => onChange(attempts - 1)}
      />
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12.5, minWidth: 62, textAlign: "center" }}>
        {attempts} {attempts === 1 ? "attempt" : "attempts"}
      </Text>
      <StepButton
        disabled={attempts >= MAX_ATTEMPTS}
        icon={Plus}
        onPress={() => onChange(attempts + 1)}
      />
    </View>
  );
}
