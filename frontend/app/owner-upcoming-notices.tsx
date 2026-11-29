import { PriorityChip } from "@/features/notice/notice-ui";
import { SheetCloseButton } from "@/components/help-modal-header";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { ModalTitleRule } from "@/components/modal-title-rule";
import { ModalTitle } from "@/components/modal-title";
import { useState } from "react";
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { ArrowRight, Clock, Edit3, Info, Megaphone, Repeat2, X } from "lucide-react-native";

import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { CountTabPills } from "@/components/filter-bubbles";
import { InfoModal } from "@/components/info-modal";
import { InfoPoints } from "@/components/charts/chart-card";
import { OwnerNoticeListSkeleton } from "@/components/skeletons/owner";
import { AlertModal } from "@/components/alert-modal";
import { FieldError } from "@/components/field-error";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useToast } from "@/components/toast";
import { useKeyboardRoom, useRevealInputScroll } from "@/components/use-keyboard-inset";
import {
  ActionButton,
  FormInput,
  IconButton,
  NoticeBar,
  ViewOnlyChip,
  humanizeToken,
} from "@/features/owner/owner-ui";
import { NoticeCardBody } from "@/features/notice/notice-card-body";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import { useAppSelector } from "@/store/hooks";
import {
  type NoticePriority,
  type NoticeSummary,
  useDelayNoticeMutation,
  useListUpcomingNoticesQuery,
  useUpdateNoticeMutation,
} from "@/store/services/notice-api";
import { useListMyPropertiesQuery, type OwnerProperty } from "@/store/services/property-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const NOTICE_EMPTY_ILLUSTRATION = require("../assets/empty-states/No-Notice_512x512.png");

type UpcomingFilter = "all" | "normal" | "recurring";

const PRIORITIES: NoticePriority[] = ["NORMAL", "IMPORTANT", "URGENT", "EMERGENCY"];

/**
 * The three-hour window before a notice reaches tenants.
 *
 * <p>Recurring notices materialise one row per day, so editing an occurrence
 * here changes that day alone — tomorrow regenerates from the template. That is
 * what makes "attach today's menu to the lunch notice" possible without the
 * attachment sticking around all week.
 *
 * <p>Deleting is deliberately absent: this screen is for catching a notice
 * before it lands, not for managing the notice list. Deletion stays in Notices.
 */
export default function OwnerUpcomingNoticesScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const toast = useToast();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const propertiesQuery = useListMyPropertiesQuery();
  const properties = propertiesQuery.data ?? [];
  const selectedProperty = resolveSelectedProperty(properties, selectedPropertyId);

  const { canManage: canManageResource } = usePropertyPermissions(selectedProperty?.id);
  const canManageNotices = canManageResource("NOTICES");

  const [filter, setFilter] = useState<UpcomingFilter>("all");
  const [delaying, setDelaying] = useState<NoticeSummary | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const upcomingQuery = useListUpcomingNoticesQuery(selectedProperty?.id ?? "", {
    skip: !selectedProperty,
    // The window is time-relative, so a stale list ages into being wrong.
    pollingInterval: 60_000,
    refetchOnMountOrArgChange: true,
  });

  const upcoming = upcomingQuery.data ?? [];
  const notices = upcoming.filter((notice) => {
    if (filter === "normal") {
      return notice.recurringNoticeId === null;
    }
    if (filter === "recurring") {
      return notice.recurringNoticeId !== null;
    }
    return true;
  });

  const loadFailed = loadFailure(propertiesQuery, upcomingQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView safeAreaEdges={["top", "bottom"]}>
      <ScreenHeader
        badge={!canManageNotices ? <ViewOnlyChip /> : null}
        italicTail="soon."
        subtitle={
          selectedProperty
            ? `Notices reaching ${selectedProperty.name} within the next three hours.`
            : "Select a property from Home first."
        }
        title="Going live"
        trailing={
          <Pressable
            accessibilityLabel="What does this screen show?"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setInfoOpen(true)}
            style={{ alignItems: "center", height: 30, justifyContent: "center", width: 30 }}
          >
        <CircleHelp color={colors.kicker} size={18} strokeWidth={2.2} />
          </Pressable>
        }
      />

      {!selectedProperty && !propertiesQuery.isFetching ? (
        <EmptyState
          description="Upcoming notices are scoped to the active owner property."

          icon={Megaphone}
          title="No property selected"
        />
      ) : null}

      {selectedProperty ? (
        <>
          {/* No heading. It read "3 notices", which was the count of whatever
              filter happened to be selected — so the number moved when a tab
              was tapped and said nothing about the other two. The tabs carry
              their own counts now, which is the whole picture on one line. */}
          <View style={{ gap: spacing.md }}>
            <CountTabPills
              onChange={setFilter}
              options={[
                { count: upcoming.length, label: "All", value: "all" as const },
                { count: upcoming.filter((notice) => notice.recurringNoticeId === null).length, label: "Scheduled", value: "normal" as const },
                { count: upcoming.filter((notice) => notice.recurringNoticeId !== null).length, label: "Recurring", value: "recurring" as const },
              ]}
              value={filter}
            />
            {upcomingQuery.isLoading ? (
              <OwnerNoticeListSkeleton />
            ) : notices.length > 0 ? (
              notices.map((notice) => (
                <UpcomingNoticeCard
                  canManage={canManageNotices}
                  key={notice.id}
                  notice={notice}
                  onDelay={() => setDelaying(notice)}
                  onEdit={() => router.push(`/owner-notice-detail?noticeId=${notice.id}&edit=1`)}
                  onOpen={() => router.push(`/owner-notice-detail?noticeId=${notice.id}`)}
                />
              ))
            ) : (
              <EmptyState
                artwork={NOTICE_EMPTY_ILLUSTRATION}
                description={
                  filter === "recurring"
                    ? "No recurring notice is due in the next three hours."
                    : filter === "normal"
                      ? "No scheduled notice is due in the next three hours."
                      : "Nothing upcoming. Notices appear here before tenants see them."
                }
                title="All clear"
              />
            )}
          </View>
        </>
      ) : null}

      {delaying ? (
        <DelaySheet
          notice={delaying}
          onClose={() => setDelaying(null)}
          onDelayed={() => {
            setDelaying(null);
            toast.show("Notice postponed.", "success");
          }}
        />
      ) : null}

      {infoOpen ? <UpcomingInfoModal onClose={() => setInfoOpen(false)} /> : null}
    </ScreenScrollView>
  );
}


function UpcomingInfoModal({ onClose }: { onClose: () => void }) {
  const { colors, type } = useTheme();

  return (
    // The analytics info style, each term a sub-heading (P3.12.b, 2026-11-27).
    <InfoModal bottomUp onClose={onClose} title="Upcoming notices">
      <InfoPoints
        points={[
          "What shows: every notice publishing in the next three hours, one-off notices you scheduled ahead and today's run of each recurring notice.",
          "Edit: change a notice's wording before tenants see it.",
          "Delay: push its go-live time back.",
          "Recurring notices: each day gets a fresh copy, so edits and delays here apply to today only.",
          "Delete: done from the Notices screen.",
        ]}
      />
    </InfoModal>
  );
}


function UpcomingNoticeCard({
  canManage,
  notice,
  onDelay,
  onEdit,
  onOpen,
}: {
  canManage: boolean;
  notice: NoticeSummary;
  onDelay: () => void;
  onEdit: () => void;
  onOpen: () => void;
}) {
  const { colors, type } = useTheme();
  const isRecurring = notice.recurringNoticeId !== null;
  const kind = (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderRadius: 999,
        flexDirection: "row",
        gap: 4,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
      }}
    >
      {isRecurring ? <Repeat2 color={colors.kicker} size={13} /> : <Clock color={colors.kicker} size={13} />}
      <Text style={[type.caption, { color: colors.kicker, fontWeight: "700" }]}>
        {isRecurring ? "RECURRING" : "SCHEDULED"}
      </Text>
    </View>
  );

  return (
    <Card>
      <View style={{ gap: spacing.sm }}>
        {/* A normal notice has no chip, so its title takes the top row (user, 2026-10-31). */}
        {notice.priority === "NORMAL" ? null : (
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" }}>
            <PriorityChip priority={notice.priority} />
            {kind}
          </View>
        )}

        {/* Tapping the notice itself opens its detail screen. */}
        <NoticeCardBody attachmentCount={notice.attachments.length} body={notice.body} onPress={onOpen} title={notice.title} titleTrailing={notice.priority === "NORMAL" ? kind : undefined} />

        <Text style={[type.caption, { color: colors.kicker }]}>
          Goes live {countdownLabel(notice.visibleFrom)} · {formatTimeOfDay(notice.visibleFrom)}
          {notice.visibleUntil ? ` to ${formatTimeOfDay(notice.visibleUntil)}` : ""}
        </Text>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <ActionButton disabled={!canManage} icon={Edit3} label="Edit" onPress={onEdit} variant="secondary" />
          <ActionButton disabled={!canManage} icon={Clock} label="Delay" onPress={onDelay} variant="secondary" />
        </View>
      </View>
    </Card>
  );
}

/**
 * Postpones the go-live time. The window slides whole, so a notice keeps the
 * duration it was written for rather than being silently shortened.
 */
function DelaySheet({
  notice,
  onClose,
  onDelayed,
}: {
  notice: NoticeSummary;
  onClose: () => void;
  onDelayed: () => void;
}) {
  const { colors, fonts, type } = useTheme();
  const { room: keyboardRoom } = useKeyboardRoom();
  // The list scrolls to the focused input with the keyboard up (user, 2026-11-08).
  const revealInput = useRevealInputScroll();
  const [picked, setPicked] = useState<Date>(new Date(notice.visibleFrom));
  const [pickerOpen, setPickerOpen] = useState(false);
  // "time" is the only thing on this sheet, so a bad choice is a field error
  // shown against the picker; a refused save is a server error and gets a modal.
  const form = useFormErrors<"time">();
  const [delayNotice, delayState] = useDelayNoticeMutation();

  const originalStart = new Date(notice.visibleFrom);
  const durationMs = notice.visibleUntil ? new Date(notice.visibleUntil).getTime() - originalStart.getTime() : null;
  const newEnd = durationMs === null ? null : new Date(picked.getTime() + durationMs);

  function onPick(event: DateTimePickerEvent, selected?: Date) {
    setPickerOpen(false);
    if (event.type === "dismissed" || !selected) {
      return;
    }

    // The picker only offers a time, so keep the notice's own date.
    const next = new Date(originalStart);
    next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    setPicked(next);
    form.clearField("time");
  }

  async function submit() {
    // To the minute, as the field shows it: a picked time can differ from the original only in its seconds.
    const sameTime = Math.floor(picked.getTime() / 60_000) === Math.floor(originalStart.getTime() / 60_000);
    const problem = sameTime
      ? "Pick a later time to postpone this notice."
      : picked.getTime() <= Date.now()
        ? "Pick a time later than right now."
        : picked.getTime() < originalStart.getTime()
          ? "A notice can be postponed, not brought forward."
          : null;
    if (!form.validate(problem ? { time: problem } : {})) {
      return;
    }

    try {
      await delayNotice({ noticeId: notice.id, visibleFrom: picked.toISOString() }).unwrap();
      onDelayed();
    } catch (caught) {
      form.failFromServer(errorMessage(caught) || "Could not postpone the notice. Try again.");
    }
  }

  return (
    <BottomSheetModal navigationBarTranslucent onRequestClose={onClose} statusBarTranslucent visible>
      {(dismiss) => (
      <>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        {/* Same shell as AddClauseSheet: the sheet needs maxHeight plus a
            shrinkable ScrollView or its content runs off the bottom of the
            screen, and Expo 56 Android needs the KAV to lift it. */}
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <SheetCloseButton onClose={() => dismiss()} />
          <Animated.View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              paddingBottom: keyboardRoom,
              maxHeight: "100%",
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.lg,
            }}
          >
            <View
              style={{
                alignItems: "center",
                flexDirection: "row",
                gap: spacing.sm,
                justifyContent: "space-between",
                marginBottom: spacing.md,
              }}
            >
              <ModalTitle
                style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 22, }}
              >
                Delay notice
              </ModalTitle>
            </View>
            <ModalTitleRule />

            <ScrollView {...revealInput}
              // 2pt of room so a field's border never meets the scroller's clip (user, 2026-11-26).
              contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xs, paddingHorizontal: 2, paddingTop: 2 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ flexShrink: 1, marginHorizontal: -2, marginTop: -2 }}
            >
            <FitText style={[type.body, { color: colors.muted }]} numberOfLines={2}>
              {notice.title}
            </FitText>

            <View style={{ gap: spacing.xs }}>
              <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 13 }}>New start time</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPickerOpen(true)}
                style={{
                  alignItems: "center",
                  borderColor: colors.border,
                  borderRadius: 14,
                  borderWidth: 1,
                  flexDirection: "row",
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                }}
              >
                <Clock color={colors.kicker} size={16} />
                <Text style={[type.body, { color: colors.ink }]}>{formatTimeOfDay(picked.toISOString())}</Text>
              </Pressable>
            </View>

            {/* Old time, arrow, new time: the same look as the meal delay
                (user, 2026-09-28). */}
            <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
              <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13.5, textDecorationLine: "line-through" }}>
                {newEnd
                  ? `${formatTimeOfDay(notice.visibleFrom)} – ${formatTimeOfDay(notice.visibleUntil ?? "")}`
                  : formatTimeOfDay(notice.visibleFrom)}
              </Text>
              <ArrowRight color={colors.kicker} size={16} strokeWidth={2.2} />
              <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>
                {newEnd
                  ? `${formatTimeOfDay(picked.toISOString())} – ${formatTimeOfDay(newEnd.toISOString())}`
                  : formatTimeOfDay(picked.toISOString())}
              </Text>
            </View>

            {notice.recurringNoticeId ? (
              <NoticeBar message="Tomorrow keeps the recurring schedule." title="Today only" tone="info" />
            ) : null}

            <FieldError message={form.errors.time} />

            </ScrollView>

            {/* Fixed under the scrolling fields (user, 2026-11-01). */}
            <View style={{ flexDirection: "row", paddingTop: spacing.md }}>
              <ActionButton
                disabled={delayState.isLoading || form.blocked}
                icon={Clock}
                label={delayState.isLoading ? "Postponing…" : "Postpone"}
                onPress={submit}
              />
            </View>

            <SafeAreaView edges={["bottom"]} style={{ paddingBottom: spacing.md }} />
          </Animated.View>
        </View>
      </KeyboardAvoidingView>

      {pickerOpen ? <DateTimePicker mode="time" onChange={onPick} value={picked} /> : null}
      {form.serverError ? <AlertModal message={form.serverError} onClose={form.dismissServerError} /> : null}
      </>
      )}
    </BottomSheetModal>
  );
}

// Chips, not a switcher: these narrow one list rather than showing a different
// thing. Same distinction as the notices Published/Visible/Archived filter.
function formatTimeOfDay(value: string) {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

/** "in 12 min" / "in 2 h 05 m" — the horizon is only three hours wide. */
function countdownLabel(visibleFrom: string) {
  const minutes = Math.round((new Date(visibleFrom).getTime() - Date.now()) / 60_000);

  if (minutes <= 0) {
    return "any moment";
  }
  if (minutes < 60) {
    return `in ${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `in ${hours} h ${String(rest).padStart(2, "0")} m`;
}

function resolveSelectedProperty(properties: OwnerProperty[], selectedPropertyId: string | null) {
  if (properties.length === 0) {
    return null;
  }
  return properties.find((property) => property.id === selectedPropertyId) ?? properties[0];
}
import { CircleHelp } from "lucide-react-native";
import { FitText } from "@/components/fit-text";
