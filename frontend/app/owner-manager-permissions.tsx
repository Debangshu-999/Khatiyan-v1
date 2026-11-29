import { LoadFailed } from "@/components/load-failed";
import { HowItWorksSheet } from "@/components/how-it-works-sheet";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { AppSwitch } from "@/components/app-switch";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { Check, ChevronDown, ChevronUp, Info, ShieldCheck, X } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { SheetShell } from "@/components/sheet-shell";
import { ArrowBullet } from "@/components/arrow-bullet";
import { ScreenHeader } from "@/components/screen-header";
import { PINNED_FOOTER_CLEARANCE, PinnedFooter } from "@/components/pinned-footer";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { Section } from "@/components/section";
import { OwnerPermissionSkeleton } from "@/components/skeletons/owner";
import { AlertModal } from "@/components/alert-modal";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useToast } from "@/components/toast";
import { ActionButton, IconButton } from "@/features/owner/owner-ui";
import {
  MANAGEABLE_MODULES,
  PENDING_MODULES,
  applyModuleToggle,
  isModuleOn,
  moduleScreens,
  type AccessModule,
  type AccessScreen,
} from "@/features/owner/manager-access-model";
import {
  useGetManagerPermissionsQuery,
  useReplaceManagerPermissionsMutation,
  type ManagerAccessLevel,
  type ManagerResource,
} from "@/store/services/property-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

type Draft = Partial<Record<ManagerResource, ManagerAccessLevel>>;

const SCREEN_LEVELS: { description: string; label: string; level: ManagerAccessLevel }[] = [
  { level: "NONE", label: "Blocked", description: "They see it listed but cannot open it." },
  { level: "VIEW", label: "View only", description: "Can open and read, but not change anything." },
  { level: "MANAGE", label: "View & Manage", description: "Can open, read and act." },
];

// Offered when the module has a single screen — "off" is the toggle's job.
const POSITIVE_LEVELS = SCREEN_LEVELS.filter((option) => option.level !== "NONE");

const LEVEL_LABEL: Record<ManagerAccessLevel, string> = {
  MANAGE: "View & Manage",
  NONE: "Blocked",
  VIEW: "View only",
};

export default function OwnerManagerPermissionsScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const toast = useToast();
  // Permission saves either land or are refused; there is no field to blame.
  const opErrors = useFormErrors<never>();
  const params = useLocalSearchParams<{ managerName?: string; managerUserId?: string; propertyId?: string }>();

  const propertyId = params.propertyId ?? "";
  const managerUserId = params.managerUserId ?? "";
  const managerName = params.managerName?.trim() || "this manager";

  const permissionsQuery = useGetManagerPermissionsQuery(
    { managerUserId, propertyId },
    { skip: !propertyId || !managerUserId },
  );
  const [replacePermissions, saveState] = useReplaceManagerPermissionsMutation();

  // Edits stay local until Save, so a mis-tap is undone by leaving the screen.
  const [draft, setDraft] = useState<Draft>({});
  const [rulesOpen, setRulesOpen] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (permissionsQuery.data) {
      setDraft(permissionsQuery.data.levels);
    }
  }, [permissionsQuery.data]);

  const dirty = useMemo(() => {
    const saved = permissionsQuery.data?.levels;
    if (!saved) {
      return false;
    }
    return MANAGEABLE_MODULES.some((module) =>
      moduleScreens(module).some((screen) => (draft[screen.resource] ?? "NONE") !== saved[screen.resource]),
    );
  }, [draft, permissionsQuery.data]);

  async function save() {
    const saved = permissionsQuery.data?.levels;
    if (!saved) {
      return;
    }

    // The endpoint replaces wholesale, so send the server's full map with the
    // edits layered on. Sending only what this screen shows would revoke every
    // not-yet-manageable resource the moment it becomes editable.
    const levels = { ...saved, ...draft } as Record<ManagerResource, ManagerAccessLevel>;

    try {
      await replacePermissions({ levels, managerUserId, propertyId, version: permissionsQuery.data?.version ?? 0 }).unwrap();
      toast.success(`Permissions updated for ${managerName}.`);
      // Saving is the end of this screen. It used to stay open on top of the
      // access decision that sent us here, so the only way on was the back
      // button, which landed straight back on a question already answered.
      // The toast is global and survives the navigation.
      router.back();
    } catch (error) {
      // Surface what the server said. Swallowing it left "Could not save" as the
      // only signal, which says nothing about whether it was a validation
      // problem, a stale manager row, or the request never landing.
      const message = (error as { data?: { message?: string } })?.data?.message;
      opErrors.failFromServer(message ?? "Could not save permissions. Try again.");
    }
  }

  if (!propertyId || !managerUserId) {
    return (
      <ScreenScrollView safeAreaEdges={["top", "bottom"]} contentContainerStyle={{ paddingBottom: PINNED_FOOTER_CLEARANCE }}>
        <ScreenHeader title="Manager" italicTail="permissions." />
        <EmptyState
          icon={ShieldCheck}

          title="No manager selected"
          description="Open this from a manager in the Staff workspace."
        />
        {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}
      </ScreenScrollView>
    );
  }

  return (
    // The save button is pinned below the scroll area, not appended to it: the
    // module list is long enough that a trailing button is off-screen exactly
    // when the owner has finished making changes.
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView
        safeAreaEdges={["top"]}
        // PINNED_FOOTER_CLEARANCE, not a hand-picked number. This was padding 66,
        // shorter than the footer, so the last module card could never be
        // scrolled out from under it. The footer adds insets.bottom itself, which is why the scroll view
        // does NOT also take a "bottom" safe-area edge: that would pad for the
        // navigation bar twice.
        contentContainerStyle={{ paddingBottom: PINNED_FOOTER_CLEARANCE }}
      >
        <ScreenHeader
          title="Manager"
          italicTail="permissions."
          // Kept short on purpose. The accent rule beside a HeaderNote spans the
          // text's full height, so a subtitle that overflows by a word draws a
          // two-line rule next to what reads as one line. Manager names vary in
          // length, so the fixed part carries no words it can spare.
          subtitle={`What ${managerName} can see and do here.`}
        />

        {permissionsQuery.isLoading ? <OwnerPermissionSkeleton /> : null}

        {permissionsQuery.data ? (
          <>
            <Section

              title="What they can access"
              trailing={
                <AnimatedPressable
                  accessibilityLabel="How manager permissions work"
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={() => setRulesOpen(true)}
                  style={{ alignItems: "center", height: 26, justifyContent: "center", width: 26 }}
                  tapLockMs={0}
                >
        <CircleHelp color={colors.kicker} size={17} strokeWidth={2.4} />
                </AnimatedPressable>
              }
            >
              {MANAGEABLE_MODULES.map((module) => (
                <ModuleCard
                  draft={draft}
                  key={module.key}
                  module={module}
                  onChange={setDraft}
                />
              ))}
            </Section>

            {PENDING_MODULES.length ? (
              <Card tone="sunken">
                <Text style={[type.description, { color: colors.muted }]}>
                  {PENDING_MODULES.map((module) => module.label).join(", ")} become configurable here as each is rolled
                  out. Until then a manager keeps their current access to them.
                </Text>
              </Card>
            ) : null}
          </>
        ) : null}

        {!permissionsQuery.isLoading && permissionsQuery.isError ? (
          <LoadFailed error={permissionsQuery.error} onReload={() => void permissionsQuery.refetch()} />
        ) : null}
      </ScreenScrollView>

      {/* The inset is read explicitly rather than via SafeAreaView, because
          SafeAreaView pads by exactly the inset — which puts the button flush
          against the Android navigation bar. Adding our own gap on top of the
          inset keeps clear space below the button on a device, and still looks
          right on web where the inset is 0. */}
      {permissionsQuery.data ? (
        <PinnedFooter>
          <ActionButton
            disabled={!dirty || saveState.isLoading}
            label={saveState.isLoading ? "Saving…" : dirty ? "Save permissions" : "No changes"}
            onPress={() => void save()}
          />
        </PinnedFooter>
      ) : null}

      {rulesOpen ? <PermissionRulesSheet onClose={() => setRulesOpen(false)} /> : null}
    </View>
  );
}


// The rules an owner needs before they start switching things on. Kept behind an
// icon rather than as a paragraph above the list: it is reference material, read
// once, and it was pushing the actual controls below the fold.
function PermissionRulesSheet({ onClose }: { onClose: () => void }) {
  const { colors, fonts, type } = useTheme();
  // Simplified with the levels in it (user, 2026-11-27): seven points and a line
  // under some sections became six, and each level is said once, here.
  const rules: { body: string; title: string }[] = [
    {
      title: "They start with nothing",
      body: "A new manager has no access. Every module stays off until you switch it on, even after you re-add them.",
    },
    {
      title: "Off hides the module",
      body: "It is not in their workspace or on their Home shortcuts. Switch it on and it appears, then pick a level for each screen in it.",
    },
    {
      title: "Blocked",
      body: "The screen stays listed but will not open, or it opens and says they have no access.",
    },
    {
      title: "View only",
      body: "They can read everything on the screen, and every button that changes something is removed.",
    },
    {
      title: "View & Manage",
      body: "The screen works for them as it does for you.",
    },
    {
      title: "Only you can change this",
      body: "Managers cannot see or edit permissions. Removing a manager clears their access.",
    },
  ];

  // No statusBarTranslucent below. It extends the modal window under the system
  // bars on Android, so the sheet's own padding no longer clears the navigation
  // bar and the button at its foot becomes untappable. The billing rules sheet
  // omits it and sits correctly.
  return <HowItWorksSheet eyebrow="Access" showStepTitles title="How permissions work" steps={rules} onClose={onClose} />;
}

function ModuleCard({
  draft,
  module,
  onChange,
}: {
  draft: Draft;
  module: AccessModule;
  onChange: (updater: (current: Draft) => Draft) => void;
}) {
  const { colors, fonts, type } = useTheme();
  const on = isModuleOn(module, draft);
  // A module with exactly one screen has nothing to decide beyond the level, so
  // it renders flat and drops "Blocked" — the toggle already says that.
  const collapse = moduleScreens(module).length === 1;
  // Collapsed by default. A module carries up to five screens with three options
  // each, so an all-open list buries the modules further down the screen.
  const [expanded, setExpanded] = useState(false);
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
          <AnimatedPressable
            accessibilityLabel={`${module.label} settings`}
            accessibilityRole="button"
            accessibilityState={{ expanded: on && expanded }}
            disabled={!on}
            onPress={() => setExpanded((current) => !current)}
            style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: spacing.sm }}
            tapLockMs={0}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 19, }}>
                {module.label}
              </Text>
              <Text style={[type.description, { color: colors.muted }]}>
                {on ? module.description : "Hidden from their workspace."}
              </Text>
            </View>
            {on ? <Chevron color={colors.kicker} size={18} strokeWidth={2.4} /> : null}
          </AnimatedPressable>
          <AppSwitch
            accessibilityLabel={`${module.label} access`}
            onChange={(next) => {
              onChange((current) => applyModuleToggle(module, next, current));
              // Switching on opens it: the owner has just said they want this
              // module, and the levels are the next decision.
              setExpanded(next);
            }}
            value={on}
          />
        </View>

        {on && !expanded ? <ModuleSummary draft={draft} module={module} /> : null}

        {on && expanded
          ? module.sections.map((section, sectionIndex) => (
              <View key={section.label ?? `section-${sectionIndex}`} style={{ gap: spacing.sm }}>
                {section.label ? (
                  <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                    <Text style={[type.eyebrow, { color: colors.kicker }]}>
                      {section.label}
                    </Text>
                    <View style={{ backgroundColor: colors.border, flex: 1, height: 1 }} />
                  </View>
                ) : null}

                {section.screens.map((screen) => (
                  <View key={screen.resource} style={{ gap: spacing.xs }}>
                    {collapse ? null : <ScreenHeading screen={screen} />}
                    {screen.derivedFrom ? (
                      // Read-only: the grant lives in another module. Showing a
                      // second set of options here would be two controls for one
                      // stored value, and whichever was edited last would look
                      // like it had silently changed the other.
                      //
                      // Stacked rather than a single row: the level and the
                      // pointer are two separate facts, and side by side they
                      // squeezed each other on a phone.
                      <View
                        style={{
                          backgroundColor: colors.surfaceSunken,
                          borderColor: colors.border,
                          borderCurve: "continuous",
                          borderRadius: radii.card,
                          borderWidth: 1,
                          gap: 4,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.sm,
                        }}
                      >
                        <Text
                          style={{
                            color:
                              (draft[screen.resource] ?? "NONE") === "MANAGE"
                                ? colors.primary
                                : (draft[screen.resource] ?? "NONE") === "VIEW"
                                  ? colors.ink
                                  : colors.muted,
                            fontFamily: fonts.sansBold,
                            fontSize: 13.5,
                          }}
                        >
                          {LEVEL_LABEL[draft[screen.resource] ?? "NONE"]}
                        </Text>
                        <Text style={[type.caption, { color: colors.muted }]}>
                          Configure in {screen.derivedFrom}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: spacing.xs }}>
                        {levelsFor(screen, collapse).map((option) => (
                          <LevelOption
                            active={(draft[screen.resource] ?? "NONE") === option.level}
                            description={option.description}
                            key={option.level}
                            label={option.label}
                            onPress={() => onChange((current) => ({ ...current, [screen.resource]: option.level }))}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                ))}

                {/* What Blocked does is said once, in How it works (user, 2026-11-27). */}
              </View>
            ))
          : null}
      </View>
    </Card>
  );
}

/**
 * What a collapsed module is currently set to.
 *
 * <p>
 * The whole point of collapsing is that the owner can still read their choices
 * without opening anything, so this lists every screen and its level rather than
 * a count. Level colour carries the meaning at a glance: muted for blocked,
 * plain for view, primary for manage.
 */
function ModuleSummary({ draft, module }: { draft: Draft; module: AccessModule }) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ gap: 6 }}>
      {moduleScreens(module).map((screen) => {
        const level = draft[screen.resource] ?? "NONE";
        return (
          <View key={screen.resource} style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
            <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, flex: 1 }]}>
              {screen.label}
            </FitText>
            <Text
              style={{
                color: level === "MANAGE" ? colors.primary : level === "VIEW" ? colors.ink : colors.muted,
                fontFamily: fonts.sansBold,
                fontSize: 12,
              }}
            >
              {LEVEL_LABEL[level]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Which levels a screen offers.
 *
 * - A collapsed (single-screen) module drops Blocked, because its toggle is
 *   already the off switch.
 * - A screen with no view-only state offers Blocked or manage only — there is
 *   nothing to read on a form you cannot submit.
 * - A screen marked noBlocked drops Blocked for the same reason a collapsed
 *   module does: the module toggle is already its off switch, and a second one
 *   would let an owner enable a module then shut a screen nobody can work
 *   without.
 */
function levelsFor(screen: AccessScreen, collapse: boolean) {
  // Read-only screens: Blocked or View only (Dashboard, 2026-11-27).
  if (screen.noManage) {
    return SCREEN_LEVELS.filter((option) => option.level !== "MANAGE");
  }
  if (collapse || screen.noBlocked) {
    return POSITIVE_LEVELS;
  }
  if (screen.noViewOnly) {
    return SCREEN_LEVELS.filter((option) => option.level !== "VIEW");
  }
  return SCREEN_LEVELS;
}

/**
 * A screen's name, with its explanation behind an "i".
 *
 * <p>
 * The descriptions are two and three lines each, and there are up to five
 * screens in a module. Printed under every label they pushed the controls off
 * the page and turned a settings form into a document, so an owner scrolled
 * past the reading to reach the three options they came to set.
 *
 * <p>
 * The text itself is unchanged and still one tap away, which is the trade: it
 * is read once when a screen is new to you and never again.
 */
function ScreenHeading({ screen }: { screen: AccessScreen }) {
  const { colors, fonts, type } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
      <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 13.5 }}>
        {screen.label}
      </Text>
      <AnimatedPressable
        accessibilityLabel={`What ${screen.label} covers`}
        accessibilityRole="button"
        hitSlop={10}
        onPress={() => setOpen(true)}
        style={{ alignItems: "center", height: 24, justifyContent: "center", width: 24 }}
        tapLockMs={0}
      >
        <CircleHelp color={colors.kicker} size={16} strokeWidth={2.4} />
      </AnimatedPressable>

      {open ? (
        // A bottom-up sheet named for the item, its cover as the text, no artwork
        // (user, 2026-11-27). The levels are explained once, in How it works.
        <SheetShell onClose={() => setOpen(false)} size="content" title={screen.label}>
          <ScreenCovers screen={screen} />
        </SheetShell>
      ) : null}
    </View>
  );
}

function LevelOption({
  active,
  description,
  label,
  onPress,
}: {
  active: boolean;
  description: string;
  label: string;
  onPress: () => void;
}) {
  const { colors, fonts, type } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      tapLockMs={0}
      style={{
        alignItems: "center",
        backgroundColor: active ? colors.primarySoft : colors.surfaceSunken,
        // The border stays neutral whether or not this option is chosen. The
        // fill and the tick already say which one is selected, and outlining it
        // as well drew a blue box around one option in a stack of three that
        // are all the same control.
        borderColor: colors.border,
        // Square, like the checkbox beside it. These are choices in a form, and
        // a rounded row reads as a card you could open.
        borderRadius: 0,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <View
        style={{
          alignItems: "center",
          backgroundColor: active ? colors.primary : "transparent",
          borderColor: active ? colors.primary : colors.borderStrong,
          borderRadius: 0,
          borderWidth: 1.5,
          height: 20,
          justifyContent: "center",
          width: 20,
        }}
      >
        {active ? <Check color={colors.onPrimary} size={13} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text
          style={{
            color: active ? colors.primary : colors.ink,
            fontFamily: fonts.sansBold,
            fontSize: 13.5,
          }}
        >
          {label}
        </Text>
        <Text style={[type.description, { color: colors.muted }]}>
          {description}
        </Text>
      </View>
    </AnimatedPressable>
  );
}
import { CircleHelp } from "lucide-react-native";
import { HelpModalHeader } from "@/components/help-modal-header";
import { FitText } from "@/components/fit-text";

/**
 * What an item covers, as points rather than one paragraph (user, 2026-11-27):
 * what they can see, then what View & Manage adds, then any note.
 */
function ScreenCovers({ screen }: { screen: AccessScreen }) {
  const { colors, fonts, type } = useTheme();
  const lineHeight = type.modalDescription.lineHeight ?? 20;
  const points = (items: string[]) => (
    <View style={{ gap: spacing.xs }}>
      {items.map((item) => (
        <View key={item} style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm }}>
          <ArrowBullet lineHeight={lineHeight} />
          <Text style={[type.modalDescription, { color: colors.inkSoft, flex: 1 }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
  const heading = { color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 };
  return (
    // No room under the last point (user, 2026-11-27): the sheet's own padding is enough.
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <Text style={heading}>What it covers</Text>
        {points(screen.covers)}
      </View>
      {screen.manage?.length ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={heading}>View &amp; Manage also lets them</Text>
          {points(screen.manage)}
        </View>
      ) : null}
      {screen.note ? <Text style={[type.description, { color: colors.muted }]}>{screen.note}</Text> : null}
    </View>
  );
}
