import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { ChevronDown, Info, Send } from "lucide-react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { AlertModal } from "@/components/alert-modal";
import { PINNED_FOOTER_CLEARANCE, PinnedFooter } from "@/components/pinned-footer";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { AnimatedPressable } from "@/components/animated-pressable";
import { PickerOptionRow } from "@/components/picker-option-row";
import { SheetShell } from "@/components/sheet-shell";
import { errorBody, errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { ActionButton, FormInput, RequiredMark } from "@/features/owner/owner-ui";
import { bugReportAreas } from "@/features/support/bug-report-areas";
import { bugReportContext } from "@/features/support/device-context";
import { PhotoCard } from "@/features/damage/record-damage-sheet";
import { FormCard } from "@/features/tenancy/request-form-cards";
import { UploadRulesInfo } from "@/features/uploads/upload-rules-info";
import { MultiImageField } from "@/features/uploads/multi-image-field";
import { useAppSelector } from "@/store/hooks";
import { tenancyApi } from "@/store/services/tenancy-api";
import {
  BUG_REPORT_MAX_LENGTH,
  BUG_REPORT_MAX_PHOTOS,
  BUG_REPORT_MIN_LENGTH,
  useSubmitBugReportMutation,
} from "@/store/services/support-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

type Field = "area" | "description";

/**
 * Report a problem (ROADMAP P5.5, 2026-11-28): where it is, what happened and
 * up to three photos. The app version and phone model go with it. Once sent,
 * the form gives way to a thank-you state only: no list of past reports, and
 * the reference code stays with us (user, 2026-11-28).
 */
export default function ReportProblemScreen() {
  const { colors, fonts, type } = useTheme();
  const activeAccount = useAppSelector((state) => state.account.activeAccount);
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  // A tenant's property is the one they live in, read from what their tabs already
  // loaded: no fetch here, so nothing on this screen can fail to load.
  const tenantPropertyId = useAppSelector(
    (state) => tenancyApi.endpoints.getMyActiveTenancy.select()(state).data?.tenancy.propertyId ?? null,
  );
  const areas = useMemo(() => bugReportAreas(activeAccount), [activeAccount]);
  const [submitBugReport, submitState] = useSubmitBugReportMutation();
  const form = useFormErrors<Field>();

  const [areaKey, setAreaKey] = useState<string | null>(null);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const sending = submitState.isLoading;
  const selectedArea = areas.find((option) => option.key === areaKey) ?? null;

  function startAgain() {
    setAreaKey(null);
    setDescription("");
    setPhotos([]);
    form.clearAll();
    setSent(false);
  }

  async function send() {
    if (sending) return;
    const area = areas.find((option) => option.key === areaKey) ?? null;
    const typed = description.trim();
    const problems: Partial<Record<Field, string>> = {};
    if (!area) problems.area = "Choose where the problem is.";
    if (typed.length < BUG_REPORT_MIN_LENGTH) problems.description = "Tell us a little more, at least 10 characters.";
    if (!form.validate(problems) || !area) return;

    const propertyId = activeAccount === "tenant"
      ? tenantPropertyId
      : activeAccount
        ? (selectedPropertyId ?? null)
        : null;
    try {
      await submitBugReport({
        accountType: activeAccount ? activeAccount.toUpperCase() : null,
        areaKey: area.key,
        areaLabel: area.label,
        description: typed,
        photoUrls: photos,
        propertyId,
        ...bugReportContext(),
      }).unwrap();
      setSent(true);
    } catch (error) {
      // A refused description belongs under the field, anything else in the modal.
      const fieldErrors = (errorBody(error)?.fieldErrors ?? []) as { field?: string; message?: string }[];
      const onDescription = fieldErrors.find((entry) => entry.field === "description");
      if (onDescription?.message) {
        form.validate({ description: onDescription.message });
        return;
      }
      form.failFromServer(errorMessage(error));
    }
  }

  if (sent) {
    return (
      <View style={{ backgroundColor: colors.background, flex: 1 }}>
        <ScreenScrollView
          bottomPaddingCovered
          contentContainerStyle={{ flexGrow: 1, paddingBottom: PINNED_FOOTER_CLEARANCE }}
          safeAreaEdges={["top"]}
        >
          <ScreenHeader italicTail="problem." title="Report a" />
          {/* The tick and its words in the middle of the screen (user, 2026-11-28). */}
          <View style={{ alignItems: "center", flex: 1, gap: spacing.sm, justifyContent: "center" }}>
            <SentTickArt size={132} />
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 25, marginTop: spacing.sm, textAlign: "center" }}>
              Thanks, we've got it
            </Text>
            <Text style={[type.body, { color: colors.muted, maxWidth: 280, textAlign: "center" }]}>
              We'll look into it.
            </Text>
          </View>
        </ScreenScrollView>
        <PinnedFooter>
          <View style={{ flexDirection: "row" }}>
            {/* The purple gradient fill (user, 2026-11-28). */}
            <ActionButton label="Report another" onPress={startAgain} variant="gradient" />
          </View>
        </PinnedFooter>
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView bottomPaddingCovered contentContainerStyle={{ paddingBottom: PINNED_FOOTER_CLEARANCE }} safeAreaEdges={["top"]}>
        <ScreenHeader
          italicTail="problem."
          subtitle="Tell us what went wrong and where. Photos help."
          title="Report a"
        />

        {/* Where it is and what happened in one card (user, 2026-11-28). The area's list
            opens in a bottom-up sheet, its box drawn as the description's. */}
        <FormCard>
        <View style={{ gap: spacing.xs }}>
          <Text style={[type.label, { color: form.errors.area ? colors.danger : colors.muted }]}>
            Locate the problem
            <RequiredMark required />
          </Text>
          <AnimatedPressable
            accessibilityLabel={`Locate the problem: ${selectedArea ? selectedArea.label : "Select an area"}`}
            accessibilityRole="button"
            onPress={() => setAreaPickerOpen(true)}
            style={{
              alignItems: "center",
              backgroundColor: colors.surface,
              borderColor: form.errors.area ? colors.danger : colors.borderStrong,
              borderCurve: "continuous",
              borderRadius: 14,
              borderWidth: 1.5,
              flexDirection: "row",
              gap: spacing.sm,
              minHeight: 50,
              paddingHorizontal: spacing.md,
            }}
          >
            <Text
              numberOfLines={1}
              style={[type.body, { color: selectedArea ? colors.ink : colors.kicker, flex: 1 }]}
            >
              {selectedArea ? selectedArea.label : "Select an area"}
            </Text>
            <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderRadius: 999, height: 28, justifyContent: "center", width: 28 }}>
              <ChevronDown color={colors.ink} size={16} strokeWidth={2.2} />
            </View>
          </AnimatedPressable>
          {form.errors.area ? <Text style={[type.caption, { color: colors.danger }]}>{form.errors.area}</Text> : null}
        </View>

        <FormInput
          error={form.errors.description}
          label="Describe your issue"
          labelAccessory={
            <Text style={[type.caption, { color: colors.kicker, fontVariant: ["tabular-nums"], marginLeft: "auto" }]}>
              {description.length} / {BUG_REPORT_MAX_LENGTH}
            </Text>
          }
          maxLength={BUG_REPORT_MAX_LENGTH}
          multiline
          onChangeText={(value) => {
            setDescription(value);
            form.clearField("description");
          }}
          placeholder="What you did, what you expected and what happened instead."
          required
          value={description}
        />
        </FormCard>

        {/* Add photos, as on Record damage (user, 2026-11-28): the heading with its ⓘ, the two
            buttons, then the grey card with the photos and their count. */}
        <View style={{ gap: spacing.sm }}>
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 19, lineHeight: 24 }}>
              Add <Text style={{ color: colors.accent }}>photos</Text>
            </Text>
            <UploadRulesInfo max={BUG_REPORT_MAX_PHOTOS} />
          </View>
          <MultiImageField
            hideLabel
            label="Problem photo"
            max={BUG_REPORT_MAX_PHOTOS}
            onChange={setPhotos}
            showList={false}
            target="BUG_REPORT_PHOTO"
            urls={photos}
          />
          <PhotoCard onRemove={(url) => setPhotos(photos.filter((kept) => kept !== url))} urls={photos} />
        </View>

        {areaPickerOpen ? (
          <SheetShell animated onClose={() => setAreaPickerOpen(false)} size="content" title="Locate the problem">
            <View>
              {areas.map((area) => (
                <PickerOptionRow
                  key={area.key}
                  label={area.label}
                  onPress={() => {
                    setAreaKey(area.key);
                    setAreaPickerOpen(false);
                    form.clearField("area");
                  }}
                  selected={area.key === areaKey}
                />
              ))}
            </View>
          </SheetShell>
        ) : null}

        {form.serverError ? <AlertModal message={form.serverError} onClose={form.dismissServerError} /> : null}
      </ScreenScrollView>

      <PinnedFooter>
        {/* The ⓘ line sits above Send, in the footer (user, 2026-11-28). */}
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs, justifyContent: "center", marginBottom: spacing.sm }}>
          <Info color={colors.muted} size={15} strokeWidth={2.2} />
          <Text style={[type.caption, { color: colors.muted }]}>Your app version and phone model are sent with it.</Text>
        </View>
        <View style={{ flexDirection: "row" }}>
          <ActionButton
            disabled={sending || form.blocked}
            icon={Send}
            label={sending ? "Sending…" : "Send report"}
            onPress={() => void send()}
          />
        </View>
      </PinnedFooter>
    </View>
  );
}

/**
 * Sent (user, 2026-11-28): a green disc with a white tick, in two soft halo rings,
 * with a few bright dots round it for the moment.
 */
function SentTickArt({ size }: { size: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg height={size} viewBox="0 0 132 132" width={size}>
        <Defs>
          <LinearGradient id="sentTick" x1="0" x2="1" y1="0" y2="1">
            <Stop offset="0" stopColor="#34D399" />
            <Stop offset="1" stopColor="#047857" />
          </LinearGradient>
        </Defs>
        <Circle cx={66} cy={66} fill="#ECFDF5" r={60} />
        <Circle cx={66} cy={66} fill="#D1FAE5" r={47} />
        <Circle cx={66} cy={66} fill="url(#sentTick)" r={35} />
        <Path d="M50 67l11 11 22-24" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={7} />
        <Circle cx={18} cy={30} fill="#F59E0B" r={4} />
        <Circle cx={116} cy={24} fill="#7A52DC" r={3.5} />
        <Circle cx={122} cy={88} fill="#3D6BEA" r={3} />
        <Circle cx={12} cy={96} fill="#34D399" r={3} />
        <Path d="M104 112l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#F59E0B" />
        <Path d="M30 6l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6Z" fill="#7A52DC" />
      </Svg>
    </View>
  );
}
