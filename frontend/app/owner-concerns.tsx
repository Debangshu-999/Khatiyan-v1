import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
// The six count tiles as coloured vector icons (user, 2026-11-14).
import { EscalatedConcernArt, InProgressConcernArt, InReviewConcernArt, OpenConcernArt, ReopenedConcernArt, ResolvedConcernArt } from "@/components/control-art";
import { SheetCloseButton } from "@/components/help-modal-header";
import { ModalTitleRule } from "@/components/modal-title-rule";
import { useQuickActionIntent } from "@/features/quick-actions/quick-action-intent";
import { ModalTitle } from "@/components/modal-title";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useFocusEffect } from "expo-router";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Activity, ChevronRight, Clock3, Eye, Image as ImageIcon, Lock, UserRound, X } from "lucide-react-native";
import { AnimatedPressable } from "@/components/animated-pressable";
import { cardShadow } from "@/theme/shadows";

import { Image, type ImageSourcePropType } from "react-native";

import { PropertyIcon } from "@/components/property-icon";
import { FilledPersonTabIcon, FilledPropertyTabIcon, OutlinePersonTabIcon, OutlinePropertyTabIcon } from "@/components/filled-tab-icons";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { MetricTile } from "@/components/metric-tile";
import { PaginationBar } from "@/components/pagination-bar";
import { ListEnd } from "@/components/list-end";
import { FilteredSearch } from "@/components/filtered-queue";
import { SearchField } from "@/components/search-field";
import { filterByConcernCode } from "@/features/concerns/concern-search";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { Section } from "@/components/section";
import { TabSwitcher } from "@/components/tab-switcher";
import { OwnerConcernMetricsSkeleton, OwnerConcernQueueSkeleton } from "@/components/skeletons/owner";
import { ConcernMetaRow } from "@/features/concerns/concern-meta-row";
import { EscalationBanner } from "@/features/concerns/escalation-banner";
import { ConcernHistoryArt, ConcernMonitorArt } from "@/features/concerns/concern-route-art";
import { escalationRank, sortEscalatedFirst } from "@/lib/concern-escalation";
import { ActionButton, IconButton, humanizeToken, ViewOnlyChip } from "@/features/owner/owner-ui";
import { useAppSelector } from "@/store/hooks";
import {
  type ConcernSummary,
  useListPropertyAvailableConcernsQuery,
  useListPropertyConcernHistoryQuery,
  useListPropertyEscalatedConcernsQuery,
  useListUndertakenConcernsQuery,
} from "@/store/services/concern-api";
import { useListMyPropertiesQuery, type OwnerProperty } from "@/store/services/property-api";
import { useToast } from "@/components/toast";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

/** A little more room between a concern empty state's picture and its words (user, 2026-11-14). */
const CONCERN_EMPTY_GAP = spacing.lg + spacing.xs;

type PropertyTab = "all" | "available" | "escalated";
type MyTab = "all" | "review" | "progress" | "reopened" | "resolved" | "history";
type QueueTab = "property" | "mine";

/** How many more cards each scroll near the bottom adds (infinite scroll, user, 2026-11-27). */
const CONCERNS_PER_PAGE = 8;

function myTabHeadingText(tab: MyTab) {
  if (tab === "all") return "All my concerns";
  if (tab === "review") return "Concerns under review";
  if (tab === "progress") return "Concerns in progress";
  if (tab === "reopened") return "Reopened concerns";
  if (tab === "resolved") return "Resolved concerns";
  return "Closed by me";
}

const CONCERN_EMPTY_ILLUSTRATION = require("../assets/empty-states/concern-empty_state.png");

export default function OwnerConcernsScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const currentUserId = useAppSelector((state) => state.auth.user?.id) ?? null;
  const activeAccount = useAppSelector((state) => state.account.activeAccount);
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const propertiesQuery = useListMyPropertiesQuery();
  const properties = propertiesQuery.data ?? [];
  const selectedProperty = resolveSelectedProperty(properties, selectedPropertyId);
  const [propertyTab, setPropertyTab] = useState<PropertyTab>("all");
  const [myTab, setMyTab] = useState<MyTab>("all");
  const [queueTab, setQueueTab] = useState<QueueTab>("property");
  const [propertyHistoryOpen, setPropertyHistoryOpen] = useState(false);
  const [propertyHistoryPage, setPropertyHistoryPage] = useState(0);
  const returnToHistoryProperty = useRef<string | null>(null);

  useFocusEffect(useCallback(() => {
    const returningProperty = returnToHistoryProperty.current;
    if (returningProperty) {
      returnToHistoryProperty.current = null;
      if (returningProperty === selectedProperty?.id) {
        setPropertyHistoryOpen(true);
      }
    }
  }, [selectedProperty?.id]));

  useEffect(() => {
    setPropertyHistoryPage(0);
  }, [selectedProperty?.id]);

  const availableQuery = useListPropertyAvailableConcernsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  const escalatedQuery = useListPropertyEscalatedConcernsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  // Feeds the "Resolved" and "History" sub-tabs and the weekly metric, so fetch
  // a large page to keep those derivations complete.
  const historyQuery = useListPropertyConcernHistoryQuery(
    { page: 0, propertyId: selectedProperty?.id ?? "", size: 200 },
    { skip: !selectedProperty },
  );
  // "My concerns" is a working queue — you only get items in it by taking a
  // concern up, which is a MANAGE action. For a view-only manager it can never
  // be anything but empty, so the call is skipped rather than fetched to render
  // an emptiness that looks like a bug.
  const { canManage } = usePropertyPermissions(selectedProperty?.id);
  const canWorkConcerns = canManage("CONCERNS");
  useQuickActionIntent({
    "take-concern": () => { setQueueTab("property"); setPropertyTab("all"); },
    "assign-concern": () => { setQueueTab("property"); setPropertyTab("all"); },
    "start-concern": () => { setQueueTab("mine"); setMyTab("review"); },
    "update-concern": () => { setQueueTab("mine"); setMyTab("all"); },
    "resolve-concern": () => { setQueueTab("mine"); setMyTab("progress"); },
  }, Boolean(selectedProperty && canWorkConcerns));
  const undertakenQuery = useListUndertakenConcernsQuery(undefined, {
    skip: !selectedProperty || !canWorkConcerns,
  });

  const propertyAvailableRaw = useMemo(
    () => (availableQuery.data ?? []).filter((concern) => !concern.reopened && concern.escalationLevel === "NONE"),
    [availableQuery.data],
  );
  const propertyEscalatedRaw = useMemo(() => {
    return (escalatedQuery.data ?? []).filter((concern) => !concern.assignedToUserId && !concern.reopened);
  }, [escalatedQuery.data]);

  const propertyAvailable = useMemo(() => sortLatest(propertyAvailableRaw), [propertyAvailableRaw]);
  const propertyEscalated = useMemo(() => sortByEscalation(propertyEscalatedRaw), [propertyEscalatedRaw]);
  // "All" leads with what needs the owner: escalated first, then available.
  const propertyAll = useMemo(() => [...propertyEscalated, ...propertyAvailable], [propertyAvailable, propertyEscalated]);

  const myConcerns = useMemo(() => {
    return (undertakenQuery.data ?? []).filter((concern) => concern.propertyId === selectedProperty?.id);
  }, [selectedProperty?.id, undertakenQuery.data]);

  const myReopened = useMemo(() => myConcerns.filter((concern) => concern.reopened), [myConcerns]);
  const myInReview = useMemo(() => myConcerns.filter((concern) => concern.status === "UNDER_REVIEW" && !concern.reopened), [myConcerns]);
  const myInProgress = useMemo(() => myConcerns.filter((concern) => concern.status === "IN_PROGRESS" && !concern.reopened), [myConcerns]);
  // Concerns I resolved. The server lists them under property history, but a
  // RESOLVED concern is still live: the tenant can reopen it until its window
  // lapses. So it has its own "Resolved" filter and counts towards "All"; only
  // once it is CLOSED does it move to "History" (user, 2026-09-30).
  const myResolvedByMe = useMemo(() => {
    return (historyQuery.data?.items ?? []).filter(
      (concern) => Boolean(currentUserId) && concern.resolvedByUserId === currentUserId && concern.propertyId === selectedProperty?.id,
    );
  }, [currentUserId, historyQuery.data, selectedProperty?.id]);
  const myResolved = useMemo(() => myResolvedByMe.filter((concern) => concern.status === "RESOLVED"), [myResolvedByMe]);
  const myHistoryRaw = useMemo(() => myResolvedByMe.filter((concern) => concern.status === "CLOSED"), [myResolvedByMe]);
  const myActive = useMemo(
    () => [...myReopened, ...myInReview, ...myInProgress, ...myResolved],
    [myInProgress, myInReview, myReopened, myResolved],
  );

  const [concernSearch, setConcernSearch] = useState("");
  const propertyConcerns = filterByConcernCode(
    propertyTab === "all" ? propertyAll : propertyTab === "available" ? propertyAvailable : propertyEscalated,
    concernSearch,
  );
  const availableLoading = availableQuery.isFetching && !availableQuery.data;
  const escalatedLoading = escalatedQuery.isFetching && !escalatedQuery.data;
  const propertyLoading = propertyTab === "all"
    ? availableLoading || escalatedLoading
    : propertyTab === "available" ? availableLoading : escalatedLoading;
  const myRawConcerns =
    myTab === "all" ? myActive
      : myTab === "review" ? myInReview
      : myTab === "progress" ? myInProgress
      : myTab === "reopened" ? myReopened
      : myTab === "resolved" ? myResolved
      : myHistoryRaw;
  // Escalated on top, highest level first, then the latest (user, 2026-11-27).
  const myVisibleConcerns = filterByConcernCode(sortEscalatedFirst(sortLatest(myRawConcerns)), concernSearch);
  const undertakenLoading = undertakenQuery.isFetching && !undertakenQuery.data;
  const historyLoading = historyQuery.isFetching && !historyQuery.data;
  const myLoading = myTab === "all"
    ? undertakenLoading || historyLoading
    : myTab === "resolved" || myTab === "history" ? historyLoading : undertakenLoading;
  const overviewLoading =
    (availableQuery.isFetching && !availableQuery.data) ||
    (escalatedQuery.isFetching && !escalatedQuery.data) ||
    (historyQuery.isFetching && !historyQuery.data) ||
    (canWorkConcerns && undertakenQuery.isFetching && !undertakenQuery.data);

  // Both queue endpoints return the whole list, so the paging is client-side.
  // A busy property accumulates open concerns faster than anyone works through
  // them, and an unbounded stack is what made this screen scroll forever.
  // Infinite scroll in both tabs since 2026-11-27, not a pager: the list shows
  // the first few and grows as the reader nears the bottom.
  const [propertyShown, setPropertyShown] = useState(CONCERNS_PER_PAGE);
  const [myShown, setMyShown] = useState(CONCERNS_PER_PAGE);

  // A new tab or search starts from the top again.
  useEffect(() => setPropertyShown(CONCERNS_PER_PAGE), [propertyTab, concernSearch]);
  useEffect(() => setMyShown(CONCERNS_PER_PAGE), [myTab, concernSearch]);

  const propertyVisible = propertyConcerns.slice(0, propertyShown);
  const myVisible = myVisibleConcerns.slice(0, myShown);
  const { height: windowHeight } = useWindowDimensions();
  function showMore() {
    if (queueTab === "property") {
      if (propertyShown < propertyConcerns.length) setPropertyShown((shown) => shown + CONCERNS_PER_PAGE);
    } else if (myShown < myVisibleConcerns.length) {
      setMyShown((shown) => shown + CONCERNS_PER_PAGE);
    }
  }
  const resolvedThisWeek = useMemo(() => {
    const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return (historyQuery.data?.items ?? []).filter((concern) => concern.status === "RESOLVED" && new Date(concern.resolvedAt ?? concern.updatedAt).getTime() >= weekStart).length;
  }, [historyQuery.data]);

  function openConcern(concern: ConcernSummary, mode: "property" | "taken" | "history") {
    router.push({
      pathname: "/owner-concern-detail",
      params: { concernId: concern.id, mode, propertyId: concern.propertyId },
    });
  }

  const loadFailed = loadFailure(propertiesQuery, availableQuery, escalatedQuery, undertakenQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView
      onContentSizeChange={(_width, height) => {
        // A list shorter than the screen cannot be scrolled, so it grows itself.
        if (height < windowHeight) showMore();
      }}
      onScroll={({ nativeEvent }) => {
        const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
        if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 480) showMore();
      }}
      safeAreaEdges={["top", "bottom"]}
      scrollEventThrottle={120}
      surface={colors.surface}
    >
      <ScreenHeader
        badge={!canWorkConcerns ? <ViewOnlyChip /> : null}
        title="Concern"
        italicTail="queues."
        subtitle={selectedProperty ? `Concern workspace for ${selectedProperty.name}.` : "Select a property on Home first."}
      />

      {!selectedProperty && !propertiesQuery.isFetching ? (
        <EmptyState artworkTextGap={CONCERN_EMPTY_GAP} icon={PropertyIcon} title="No property selected" description="Concerns are scoped to the active owner property." />
      ) : null}

      {selectedProperty ? (
        <>
          <View style={{ gap: spacing.md }}>
            {/* Six tiles, two to a row, each headed by its own glyph. Three
                across squeezed a two-word label and a count into a third of the
                screen; two across gives every tile the same width and lets the
                number lead.

                No card around them. A Card holding six cards put a surface
                inside a surface, and the tiles already carry their own border
                and lift. */}
            {overviewLoading ? <OwnerConcernMetricsSkeleton /> : <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <MetricTile icon={OpenConcernArt} iconPlacement="side" iconTone="ink" label="Open" value={String(propertyAvailableRaw.length)} hint="Unassigned" tone={propertyAvailableRaw.length > 0 ? "primary" : "default"} />
                <MetricTile icon={InReviewConcernArt} iconPlacement="side" iconTone="ink" label="In review" value={String(myInReview.length)} hint="Assigned to me" tone={myInReview.length > 0 ? "primary" : "default"} />
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <MetricTile icon={InProgressConcernArt} iconPlacement="side" iconTone="ink" label="In progress" value={String(myInProgress.length)} hint="Being handled" />
                <MetricTile icon={EscalatedConcernArt} iconPlacement="side" iconTone="ink" label="Escalated" value={String(propertyEscalatedRaw.length)} hint="Needs owner" tone={propertyEscalatedRaw.length > 0 ? "danger" : "default"} />
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <MetricTile icon={ResolvedConcernArt} iconPlacement="side" iconTone="ink" label="Resolved" value={String(resolvedThisWeek)} hint="This week" />
                <MetricTile icon={ReopenedConcernArt} iconPlacement="side" iconTone="ink" label="Reopened" value={String(myReopened.length)} hint="Opened again" tone={myReopened.length > 0 ? "primary" : "default"} />
              </View>
            </View>}
          </View>

          {/* Monitor and history side by side (user, 2026-11-14), history a screen of its own. */}
          {activeAccount === "owner" ? (
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <ConcernRouteTile
                art={<ConcernMonitorArt size={48} />}
                line="Active progress"
                onPress={() => router.push({ pathname: "/owner-concern-monitor", params: { propertyId: selectedProperty.id } })}
                title="Concern monitor"
              />
              <ConcernRouteTile
                art={<ConcernHistoryArt size={48} />}
                line={historyQuery.data ? `${historyQuery.data.totalElements} past concerns` : "Past concerns"}
                onPress={() => router.push({ pathname: "/owner-concern-history", params: { propertyId: selectedProperty.id } })}
                title="Concern history"
              />
            </View>
          ) : null}

          <View style={{ gap: spacing.md }}>
            <ConcernQueueTabs onChange={setQueueTab} tab={queueTab} />
            {queueTab === "property" ? (
              <FilteredSearch
                onChange={setPropertyTab}
                purpose="Concerns"
                search={<SearchField autoCapitalize="characters" onChangeText={setConcernSearch} placeholder="Search by concern ID" value={concernSearch} />}
                options={[
                  { count: availableQuery.data && escalatedQuery.data ? propertyAll.length : undefined, label: "All", value: "all" },
                  { count: availableQuery.data ? propertyAvailableRaw.length : undefined, label: "Available", value: "available" },
                  { count: escalatedQuery.data ? propertyEscalatedRaw.length : undefined, danger: true, label: "Escalated", value: "escalated" },
                ]}
                value={propertyTab}
              >
                <ConcernCountPill count={propertyLoading ? undefined : propertyConcerns.length} />
                <QueueWindow loading={propertyLoading}>
                  {propertyConcerns.length > 0 ? (
                    propertyVisible.map((concern) => (
                      <ConcernCard actionLabel="Review" concern={concern} key={concern.id} onPress={() => openConcern(concern, "property")} />
                    ))
                  ) : (
                    <EmptyState artworkTextGap={CONCERN_EMPTY_GAP} artwork={CONCERN_EMPTY_ILLUSTRATION} title="No property concerns" description="Available and escalated tenant concerns will appear here." />
                  )}
                  {propertyConcerns.length > propertyShown ? (
                    <OwnerConcernQueueSkeleton rows={1} />
                  ) : propertyConcerns.length > 0 ? (
                    <ListEnd message={`${propertyConcerns.length} ${propertyConcerns.length === 1 ? "concern" : "concerns"}`} />
                  ) : null}
                </QueueWindow>
              </FilteredSearch>
            ) : !canWorkConcerns ? (
              // The tab still opens — hiding it would read as a bug. What it
              // shows is why it is empty, since a view-only manager can never
              // take a concern up and so can never have a personal queue.
              <EmptyState artworkTextGap={CONCERN_EMPTY_GAP}
                icon={Lock}

                title="You cannot take up concerns"
                description="Your access to concerns is view-only, so nothing can be assigned to you here. Ask the property owner if you need to work on them."
              />
            ) : (
              <FilteredSearch
                onChange={setMyTab}
                purpose="Concerns"
                search={<SearchField autoCapitalize="characters" onChangeText={setConcernSearch} placeholder="Search by concern ID" value={concernSearch} />}
                options={[
                  { count: undertakenQuery.data && historyQuery.data ? myActive.length : undefined, label: "All", value: "all" },
                  { count: undertakenQuery.data ? myInReview.length : undefined, label: "In review", value: "review" },
                  { count: undertakenQuery.data ? myInProgress.length : undefined, label: "In progress", value: "progress" },
                  { count: undertakenQuery.data ? myReopened.length : undefined, label: "Reopened", value: "reopened" },
                  { count: historyQuery.data ? myResolved.length : undefined, label: "Resolved", value: "resolved" },
                  { count: historyQuery.data ? myHistoryRaw.length : undefined, label: "History", value: "history" },
                ]}
                value={myTab}
              >
                <ConcernCountPill count={myLoading ? undefined : myVisibleConcerns.length} />
                <QueueWindow loading={myLoading}>
                  {myVisibleConcerns.length > 0 ? (
                    myVisible.map((concern) => (
                      <ConcernCard
                        actionLabel="View"
                        concern={concern}
                        key={concern.id}
                        onPress={() => openConcern(concern, concern.status === "RESOLVED" || concern.status === "CLOSED" ? "history" : "taken")}
                      />
                    ))
                  ) : (
                    <EmptyState artworkTextGap={CONCERN_EMPTY_GAP} artwork={CONCERN_EMPTY_ILLUSTRATION} title="No concerns in this queue" description="Concerns you take up will appear here." />
                  )}
                  {myVisibleConcerns.length > myShown ? (
                    <OwnerConcernQueueSkeleton rows={1} />
                  ) : myVisibleConcerns.length > 0 ? (
                    <ListEnd message={`${myVisibleConcerns.length} ${myVisibleConcerns.length === 1 ? "concern" : "concerns"}`} />
                  ) : null}
                </QueueWindow>
              </FilteredSearch>
            )}
          </View>

        </>
      ) : null}

    </ScreenScrollView>
  );
}

function ConcernQueueTabs({ onChange, tab }: { onChange: (tab: QueueTab) => void; tab: QueueTab }) {
  return (
    <TabSwitcher
      active={tab}
      onChange={onChange}
      options={[
        { icon: OutlinePropertyTabIcon, label: "Property", selectedIcon: FilledPropertyTabIcon, value: "property" },
        { icon: OutlinePersonTabIcon, label: "My concerns", selectedIcon: FilledPersonTabIcon, value: "mine" },
      ]}
    />
  );
}

/** A half-width way into the monitor or the history (user, 2026-11-14): drawing, name, one line, arrow. Colour vector art since 2026-11-27. */
function ConcernRouteTile({ art, line, onPress, title }: { art: React.ReactNode; line: string; onPress: () => void; title: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel={`${title}, ${line}`}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flex: 1,
        gap: spacing.sm,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" }}>
        {art}
        <ChevronRight color={colors.muted} size={18} strokeWidth={2.3} />
      </View>
      <View style={{ gap: 2 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15.5 }}>{title}</Text>
        <Text numberOfLines={1} style={[type.caption, { color: colors.muted }]}>{line}</Text>
      </View>
    </AnimatedPressable>
  );
}

/** "12 concerns", a grey pill under the search row, as on Billing (user, 2026-11-14). */
function ConcernCountPill({ count }: { count: number | undefined }) {
  const { colors, fonts } = useTheme();
  if (count == null) return null;
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: colors.surfaceSunken, borderRadius: 999, marginBottom: -4, marginTop: -6, paddingHorizontal: spacing.sm, paddingVertical: 3 }}>
      <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 11 }}>{`${count} concern${count === 1 ? "" : "s"}`}</Text>
    </View>
  );
}

/**
 * The queue body. A plain stack now — it used to be a bordered, max-height
 * ScrollView, which put a scrolling page inside a scrolling page and made the
 * cards read as contents of a box rather than as the list itself.
 */
function QueueWindow({ children, loading }: { children: React.ReactNode; loading: boolean }) {
  return <View style={{ gap: spacing.md }}>{loading ? <OwnerConcernQueueSkeleton /> : children}</View>;
}

/**
 * One of the two ways of looking back at concerns.
 *
 * <p>Written once and used twice. The monitor and the history were two copies
 * of the same layout inside one card, which is how they drifted into slightly
 * different type sizes and button variants.
 */
function ConcernRouteCard({
  artwork,
  buttonIcon,
  buttonLabel,
  description,
  eyebrow,
  onPress,
  title,
}: {
  artwork: ImageSourcePropType;
  buttonIcon: typeof Activity;
  buttonLabel: string;
  description: string;
  eyebrow: string;
  onPress: () => void;
  title: string;
}) {
  const { colors, type } = useTheme();

  return (
    <Card>
      {/* Artwork beside the words, not above them. Above, it pushed the title
          into the middle of the card and left the eyebrow floating at the top
          on its own. */}
      {/* The description under its title, beside the artwork (user, 2026-11-07). Under
          the artwork it sat a long way from the title it explains. */}
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[type.display, { color: colors.ink, fontSize: 20, lineHeight: 25 }]}>{title}</Text>
          <Text style={[type.description, { color: colors.muted }]}>{description}</Text>
        </View>
        <Image
          accessibilityIgnoresInvertColors
          resizeMode="contain"
          source={artwork}
          style={{ height: 76, width: 76 }}
        />
      </View>

      <ActionButton icon={buttonIcon} label={buttonLabel} onPress={onPress} variant="secondary" />
    </Card>
  );
}

/** One concern, as the queues show it. Also Home's Concerns today screen (2026-10-18). */
export function ConcernCard({ actionLabel, concern, onPress }: { actionLabel: string; concern: ConcernSummary; onPress: () => void }) {
  const viewing = actionLabel.startsWith("View");
  const { colors, fonts, type } = useTheme();
  const completed = !concern.reopened && (concern.status === "RESOLVED" || concern.status === "CLOSED");
  const inProgress = !concern.reopened && concern.status === "IN_PROGRESS";
  const statusLabel = concern.reopened ? "Reopened" : inProgress ? "In progress" : concern.status === "UNDER_REVIEW" ? "In review" : humanizeToken(concern.status);
  const statusColor = concern.reopened ? colors.danger : completed ? colors.jade : inProgress ? colors.warningText : colors.primary;
  const statusFill = concern.reopened ? colors.dangerSoft : completed ? colors.successSoft : inProgress ? colors.warningSoft : colors.primarySoft;
  const statusIcon = concern.reopened ? "restore" : completed ? "check" : inProgress ? "progress-wrench" : "clipboard-search";
  return (
    // An escalated card opens with a full-width band, flush with its top edge
    // (user, 2026-11-27), so the card keeps its padding on the content only.
    // Compact (user, 2026-11-27): md padding, a smaller title and button.
    <Card style={{ gap: 0, overflow: "hidden", padding: 0 }}>
      <EscalationBanner concern={concern} inset={spacing.md} />
      <View style={{ gap: spacing.sm, padding: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={[type.eyebrow, { color: colors.kicker, flex: 1 }]}>
            {concern.referenceCode}
          </Text>
          <View style={{ alignItems: "center", flexDirection: "row", gap: 4, backgroundColor: statusFill, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 }}>
            <View style={{ alignItems: "center", justifyContent: "center", backgroundColor: statusColor, borderRadius: 999, height: 14, width: 14 }}>
              <MaterialCommunityIcons name={statusIcon} color="#FFFFFF" size={10} />
            </View>
            <Text style={{ color: statusColor, fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 15 }}>{statusLabel}</Text>
          </View>
        </View>
        <FitText style={[type.display, { color: colors.ink, fontSize: 18, lineHeight: 23 }]} numberOfLines={1}>{concern.title}</FitText>
        <ConcernMetaRow concern={concern} />
        <ActionButton compact icon={viewing ? Eye : Clock3} label={actionLabel} onPress={onPress} variant={viewing ? "gradient" : "primary"} />
      </View>
    </Card>
  );
}

function HistoryModal({
  onClose,
  onOpen,
  propertyId,
  page,
  onPageChange,
}: {
  onClose: () => void;
  onOpen: (concern: ConcernSummary) => void;
  propertyId: string;
  page: number;
  onPageChange: (page: number) => void;
}) {
  const { colors, fonts, type } = useTheme();
  const insets = useSafeAreaInsets();
  const query = useListPropertyConcernHistoryQuery({ page, propertyId, size: 20 });
  const pageData = query.data;
  const sorted = useMemo(() => sortLatest(pageData?.items ?? []), [pageData]);
  return (
    <BottomSheetModal navigationBarTranslucent onRequestClose={onClose} statusBarTranslucent visible>
      {(dismiss) => <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <SheetCloseButton onClose={() => dismiss()} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            borderWidth: 1,
            gap: spacing.md,
            maxHeight: "100%",
            padding: spacing.lg,
            // The modal now draws under the navigation bar, so the sheet has to
            // clear it itself — every other sheet gets this from SheetShell.
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <ModalTitle style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 23, }}>Resolved concerns</ModalTitle>
            </View>
          </View>
          <ModalTitleRule />
          {query.isFetching && !pageData ? (
            <OwnerConcernQueueSkeleton />
          ) : (
            <ScrollView contentContainerStyle={{ gap: spacing.md, opacity: query.isFetching ? 0.6 : 1 }} showsVerticalScrollIndicator={false}>
              {sorted.length > 0 ? sorted.map((concern) => <ConcernCard actionLabel="View" concern={concern} key={concern.id} onPress={() => dismiss(() => onOpen(concern))} />) : null}
              {sorted.length === 0 ? <EmptyState artworkTextGap={CONCERN_EMPTY_GAP} artwork={CONCERN_EMPTY_ILLUSTRATION} title="No history yet" description="Resolved and closed concerns will appear here." /> : null}
            </ScrollView>
          )}
          {pageData && pageData.totalElements > 0 ? (
            <PaginationBar
              hasNext={pageData.hasNext}
              hasPrevious={pageData.hasPrevious}
              onNext={() => onPageChange(page + 1)}
              onPrevious={() => onPageChange(Math.max(0, page - 1))}
              page={pageData.page}
              totalElements={pageData.totalElements}
              totalPages={pageData.totalPages}
            />
          ) : null}
        </View>
      </View>}
    </BottomSheetModal>
  );
}

function sortByEscalation(concerns: ConcernSummary[]) {
  return [...concerns].sort((left, right) => {
    const escalationDelta = escalationRank(right.escalationLevel) - escalationRank(left.escalationLevel);
    if (escalationDelta !== 0) return escalationDelta;
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });
}

function sortLatest(concerns: ConcernSummary[]) {
  return [...concerns].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime());
}

function resolveSelectedProperty(properties: OwnerProperty[], selectedPropertyId: string | null) {
  return selectedPropertyId ? properties.find((property) => property.id === selectedPropertyId) ?? null : properties.length === 1 ? properties[0] : null;
}
