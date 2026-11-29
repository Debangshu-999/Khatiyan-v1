import { useState } from "react";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Text, View } from "react-native";
import { AppSwitch } from "@/components/app-switch";
import { ArrowRight, ChevronRight, CircleHelp, ClipboardList, QrCode, Star } from "lucide-react-native";

import { cardShadow, softShadow } from "@/theme/shadows";
import { AnimatedPressable } from "@/components/animated-pressable";
import { HowItWorksSheet, type HowItWorksStep } from "@/components/how-it-works-sheet";
import { ActionButton } from "@/features/owner/owner-ui";
import { ServingMealCard, mealSkyInk } from "@/features/food/serving-meal-card";
import { MealReviewsArt } from "@/features/owner/home-tool-art";
import { ratingColor } from "@/features/food/meal-rating-tone";
import { useGetMealAttendanceLiveQuery, useGetMealRatingsSummaryQuery } from "@/store/services/food-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const MEAL_ATTENDANCE_STEPS: HowItWorksStep[] = [
  { body: "Tenants show a meal pass and it is scanned at the counter.", title: "Pass" },
  { body: "Meal attendance must be recorded before serving.", title: "Timing" },
  { body: "The meal pass is only shown to tenants subscribed to a meal.", title: "Who" },
];

/**
 * The switch for meal attendance on the Meals overview, with how it works behind a ?
 * beside the title (user, 2026-11-02). Once on, it also leads to the report. A manager
 * who can only view Meals sees the state and the report, not a live switch.
 */
export function MealAttendanceCard({
  busy,
  enabled,
  onToggle,
  readOnly,
}: {
  busy: boolean;
  enabled: boolean;
  onToggle: (next: boolean) => void;
  readOnly: boolean;
}) {
  const router = useRouter();
  const { colors, fonts } = useTheme();
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.xs,
        padding: spacing.md,
        paddingTop: spacing.sm,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <View style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: spacing.xs, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 15 }}>
            Record meal attendance
          </Text>
          <AnimatedPressable accessibilityLabel="How meal attendance works" accessibilityRole="button" hitSlop={10} onPress={() => setHelpOpen(true)}>
            <CircleHelp color={colors.muted} size={16} strokeWidth={2.2} />
          </AnimatedPressable>
        </View>
        <AppSwitch
          accessibilityLabel="Record meal attendance"
          disabled={busy || readOnly}
          onChange={onToggle}
          value={enabled}
        />
      </View>

      {enabled ? (
        // The app's gradient button, full width, a list icon and an arrow (user, 2026-11-22).
        <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
          <ActionButton
            icon={ClipboardList}
            label="See meal attendance"
            onPress={() => router.push("/owner-meal-attendance")}
            trailingIcon={ArrowRight}
            variant="gradient"
          />
        </View>
      ) : null}

      {helpOpen ? (
        <HowItWorksSheet eyebrow="Meal attendance" onClose={() => setHelpOpen(false)} steps={MEAL_ATTENDANCE_STEPS} title="How it works" />
      ) : null}
    </View>
  );
}

/** Into the ratings, from the Meals overview, showing the rating in its colour. Ratings do not need attendance to be on. */
export function MealRatingsLink({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const { colors, fonts } = useTheme();
  const rating = useGetMealRatingsSummaryQuery(propertyId, { skip: !propertyId }).data?.overall.rating ?? null;
  const color = rating == null ? colors.kicker : ratingColor(rating, colors);
  return (
    <AnimatedPressable
      accessibilityLabel={rating == null ? "Meal reviews" : `Meal reviews, ${rating.toFixed(1)} of 5`}
      accessibilityRole="button"
      onPress={() => router.push("/owner-meal-ratings")}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: 12,
        ...cardShadow(colors.shadow),
      }}
    >
      {/* A colour drawing in an outlined square, the rating in its colour with /5, a round chevron (user, 2026-11-22). */}
      <View style={{ alignItems: "center", borderColor: colors.border, borderCurve: "continuous", borderRadius: 12, borderWidth: 1, height: 44, justifyContent: "center", width: 44 }}>
        <MealReviewsArt size={32} />
      </View>
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>Meal reviews</Text>
        <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>Last 30 days</Text>
      </View>
      {rating == null ? (
        <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 12.5 }}>No ratings yet</Text>
      ) : (
        <View style={{ alignItems: "center", flexDirection: "row", gap: 3 }}>
          <Star color={color} fill={color} size={15} />
          <Text style={{ color, fontFamily: fonts.display, fontSize: 21 }}>
            {rating.toFixed(1)}
            <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 12 }}>/5</Text>
          </Text>
        </View>
      )}
      <View style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, height: 30, justifyContent: "center", width: 30 }}>
        <ChevronRight color={colors.ink} size={17} strokeWidth={2.3} />
      </View>
    </AnimatedPressable>
  );
}

/**
 * Home's card while a meal is open for scanning (user, 2026-11-01). Every owner
 * and manager sees it, because anyone can scan: there is no handler. It reads the
 * attendance endpoint, which is open to every manager, and not the meal schedule,
 * which needs the Meals permission. Nothing shows between meals.
 */
export function MealScanHomeCard({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const { fonts } = useTheme();
  const live = useGetMealAttendanceLiveQuery(propertyId, { pollingInterval: 30_000, skip: !propertyId });
  const meal = live.data?.openMeal;
  if (!meal) {
    return null;
  }
  return (
    <ServingMealCard meal={meal}>
        <AnimatedPressable
          accessibilityLabel="Scan meal passes"
          accessibilityRole="button"
          onPress={() => router.push("/owner-meal-scan")}
          style={{
            alignItems: "center",
            backgroundColor: "#FFFFFF",
            borderCurve: "continuous",
            borderRadius: radii.card - 2,
            flexDirection: "row",
            gap: spacing.sm,
            justifyContent: "center",
            minHeight: 44,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          }}
        >
          <QrCode color={mealSkyInk(meal.mealType)} size={18} strokeWidth={2.2} />
          <Text style={{ color: mealSkyInk(meal.mealType), fontFamily: fonts.sansBold, fontSize: 14 }}>Scan meal passes</Text>
          <ChevronRight color={mealSkyInk(meal.mealType)} size={17} strokeWidth={2.2} />
        </AnimatedPressable>
    </ServingMealCard>
  );
}
