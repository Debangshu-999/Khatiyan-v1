import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { SheetCloseButton } from "@/components/help-modal-header";
import { ModalTitleRule } from "@/components/modal-title-rule";
import { ModalTitle } from "@/components/modal-title";
import { formatIndianPhone } from "@/features/owner/phone-display";
import { SheetShell } from "@/components/sheet-shell";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { CheckCircle2, ChevronRight, Clock3, ImageOff, Images, Phone, ShieldAlert, Undo2, UserRoundPlus, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cardShadow } from "@/theme/shadows";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";
import { InitialsAvatar } from "@/features/owner/staff-sheet-parts";

import { AnimatedPressable } from "@/components/animated-pressable";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import { Card } from "@/components/card";
import { ConcernDataCard, NoteCard } from "@/components/concern-detail-cards";
import { EscalationCallout } from "@/features/concerns/escalation-banner";
import { ImageCarousel } from "@/components/image-carousel";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { PINNED_FOOTER_CLEARANCE, PinnedFooter } from "@/components/pinned-footer";
import { AlertModal } from "@/components/alert-modal";
import { OwnerConcernDetailSkeleton, OwnerStaffListSkeleton } from "@/components/skeletons/owner";
import { classifyToast } from "@/components/toast";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useToast } from "@/components/toast";
import { ActionButton, ConfirmDialog, FormInput, IconButton, humanizeToken, ViewOnlyChip } from "@/features/owner/owner-ui";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import {
  type ConcernStatus,
  type ConcernSummary,
  useAssignConcernMutation,
  useListPropertyAvailableConcernsQuery,
  useListPropertyConcernHistoryQuery,
  useListPropertyConcernMonitorQuery,
  useListPropertyEscalatedConcernsQuery,
  useListUndertakenConcernsQuery,
  useResolveConcernMutation,
  useUpdateConcernStatusMutation,
} from "@/store/services/concern-api";
import { useAppSelector } from "@/store/hooks";
import { useListPropertyManagersQuery, type PropertyManager } from "@/store/services/property-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const NO_PERSON_ILLUSTRATION = require("../assets/empty-states/No-Person_512x512.png");

type DetailMode = "property" | "taken" | "history";

export default function OwnerConcernDetailScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const toast = useToast();
  const currentUserRole = useAppSelector((state) => state.auth.user?.role);
  const params = useLocalSearchParams<{ concernId?: string; propertyId?: string; mode?: DetailMode }>();
  const concernId = typeof params.concernId === "string" ? params.concernId : "";
  const propertyId = typeof params.propertyId === "string" ? params.propertyId : "";
  const mode: DetailMode = params.mode === "history" || params.mode === "taken" ? params.mode : "property";

  const availableQuery = useListPropertyAvailableConcernsQuery(propertyId, { skip: !propertyId });
  const escalatedQuery = useListPropertyEscalatedConcernsQuery(propertyId, { skip: !propertyId });
  // Lookup-only (find this concern by id), so request a large page to stay
  // consistent with the sibling full-list queries above.
  const historyQuery = useListPropertyConcernHistoryQuery({ page: 0, propertyId, size: 200 }, { skip: !propertyId });
  const monitorQuery = useListPropertyConcernMonitorQuery(propertyId, { skip: !propertyId || currentUserRole !== "OWNER" });
  const undertakenQuery = useListUndertakenConcernsQuery(undefined, { skip: !propertyId });
  const managersQuery = useListPropertyManagersQuery(propertyId, { skip: !propertyId || currentUserRole !== "OWNER" });
  const [updateStatus, updateState] = useUpdateConcernStatusMutation();
  const [assignConcern, assignState] = useAssignConcernMutation();
  const [resolveConcern, resolveState] = useResolveConcernMutation();
  const [statusNote, setStatusNote] = useState("");
  // The note with its Save button, kept above the keyboard as one block (user, 2026-11-27).
  const noteBlock = useRef<View>(null);
  const [footerHeight, setFooterHeight] = useState(PINNED_FOOTER_CLEARANCE);
  const [resolutionNote, setResolutionNote] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [releaseConfirm, setReleaseConfirm] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  // Action results route to the global toast; failures/validation read as errors.
  // Failures raised anywhere on this screen; no field owns them.
  const opErrors = useFormErrors<never>();

  const setMessage = (value: string | null) => {
    if (!value) {
      return;
    }
    // A failure ends the attempt, so it interrupts; a confirmation does not.
    if (classifyToast(value) === "error") {
      opErrors.failFromServer(value);
      return;
    }
    toast.show(value);
  };

  const liveConcern = useMemo(() => {
    return [
      ...(availableQuery.data ?? []),
      ...(escalatedQuery.data ?? []),
      ...(monitorQuery.data ?? []),
      ...(undertakenQuery.data ?? []).filter((item) => item.propertyId === propertyId),
      ...(historyQuery.data?.items ?? []),
    ].find((item) => item.id === concernId) ?? null;
  }, [availableQuery.data, concernId, escalatedQuery.data, historyQuery.data, monitorQuery.data, propertyId, undertakenQuery.data]);

  // Retain the last-known concern so it doesn't flash "not found" while the
  // queues refetch after a status change.
  const [retained, setRetained] = useState<ConcernSummary | null>(null);
  useEffect(() => {
    if (liveConcern) {
      setRetained(liveConcern);
    }
  }, [liveConcern]);
  const concern = liveConcern ?? retained;
  // View-only managers see the concern in full; every control that changes it is
  // absent rather than disabled — a greyed button invites a tap and explains
  // nothing. The API refuses these too, so this only removes the dead end.
  const { canManage } = usePropertyPermissions(concern?.propertyId);
  const canAct = canManage("CONCERNS");

  // Prefill the status note once per concern (in non-property modes) so editing
  // works against the current note instead of a blank field.
  useEffect(() => {
    if (mode !== "property" && concern) {
      setStatusNote(concern.reopened && concern.statusNote === concern.reopenReason ? "" : concern.statusNote ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [concern?.id]);

  const loading = availableQuery.isFetching || escalatedQuery.isFetching || monitorQuery.isFetching || undertakenQuery.isFetching || historyQuery.isFetching;
  const noteDirty = !!concern && statusNote.trim() !== (concern.reopened && concern.statusNote === concern.reopenReason ? "" : concern.statusNote ?? "").trim();
  const canAssignManager = currentUserRole === "OWNER"
    && mode === "property"
    && !!concern
    && concern.status !== "RESOLVED"
    && concern.status !== "CLOSED";

  async function changeStatus(status: ConcernStatus) {
    if (!concern) return;
    try {
      await updateStatus({ concernId: concern.id, status, statusNote: statusNote.trim() || null, version: concern.version }).unwrap();
      // Transitions that move the concern out of this view return to the queue,
      // which refetches and shows it in its new tab — avoids in-place churn.
      if (status === "UNDER_REVIEW" || status === "OPEN") {
        router.back();
        return;
      }
      setMessage(`Concern moved to ${humanizeToken(status)}.`);
    } catch {
      setMessage("Could not update status.");
    }
  }

  async function saveStatusNote() {
    if (!concern) return;
    try {
      await updateStatus({ concernId: concern.id, status: concern.status, statusNote: statusNote.trim() || null, version: concern.version }).unwrap();
      setMessage("Status note saved.");
    } catch {
      setMessage("Could not save status note.");
    }
  }

  async function submitResolution() {
    if (!concern) return;
    if (!resolutionNote.trim()) {
      setMessage("Resolution note is required.");
      return;
    }
    try {
      await resolveConcern({ concernId: concern.id, resolutionNote: resolutionNote.trim(), version: concern.version }).unwrap();
      setResolutionNote("");
      setResolveOpen(false);
      setMessage("Concern resolved.");
      router.back();
    } catch {
      setMessage("Could not resolve concern.");
    }
  }

  async function submitAssignment(managerUserId: string) {
    if (!concern) return;
    try {
      await assignConcern({ assignedToUserId: managerUserId, concernId: concern.id, version: concern.version }).unwrap();
      setAssignOpen(false);
      setMessage("Concern assigned.");
      router.back();
    } catch {
      setMessage("Could not assign concern.");
    }
  }

  const loadFailed = loadFailure(availableQuery, escalatedQuery, historyQuery, undertakenQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  // The status actions sit in a pinned footer (user, 2026-11-27).
  const showActions = Boolean(concern) && canAct && mode !== "history" && concern?.status !== "RESOLVED" && concern?.status !== "CLOSED";

  return (
    <View style={{ flex: 1 }}>
    <ScreenScrollView
      // A little higher on the screen (user, 2026-11-27).
      contentContainerStyle={{ paddingBottom: showActions ? footerHeight + spacing.lg : undefined, paddingTop: spacing.xs }}
      // The status note makes room from the moment it is tapped (user, 2026-11-27).
      keyboardEarly
      keyboardRevealRef={noteBlock}
      safeAreaEdges={showActions ? ["top"] : ["top", "bottom"]}
    >
      <ScreenHeader
        badge={!canAct ? <ViewOnlyChip /> : null}
        title="Concern"
        italicTail="Details"
        subtitle="Review the concern, keep the tenant updated, and resolve it."
      />

      {loading && !concern ? <OwnerConcernDetailSkeleton /> : null}
      {!loading && !concern ? <EmptyState icon={ImageOff} title="Concern not found" description="Refresh the queue and open the concern again." /> : null}

      {concern ? (
        <>
          {/* First thing on the screen when it has escalated (user, 2026-11-27). */}
          <EscalationCallout concern={concern} />

          <ConcernMediaCarousel concern={concern} />

          {/* What the concern IS, before how it is being handled. */}
          <NoteCard title="Description" heading={concern.title} body={concern.description} />

          <ConcernDataCard concern={concern} />

          {concern.resolutionNote ? <NoteCard title="Resolution note" body={concern.resolutionNote} /> : null}

          {canAct && mode !== "history" && concern.status !== "RESOLVED" && concern.status !== "CLOSED" ? (
            <>
              {/* On the screen itself, not boxed in a card (user, 2026-11-27). */}
              <View ref={noteBlock} style={{ gap: spacing.md }}>
                  <FormInput
                    label="Status note (shared with tenant)"
                    multiline
                    onChangeText={setStatusNote}
                    placeholder="Update the tenant about the latest progress"
                    value={statusNote}
                  />
                  {mode !== "property" ? (
                    <ActionButton disabled={updateState.isLoading || !noteDirty} icon={CheckCircle2} label="Save" onPress={saveStatusNote} />
                  ) : null}
              </View>
            </>
          ) : concern.statusNote && !(concern.reopened && concern.statusNote === concern.reopenReason) ? (
            <NoteCard title="Status note" body={concern.statusNote} />
          ) : null}

          {resolveOpen && canAct && mode === "taken" && concern.status === "IN_PROGRESS" ? (
            // A bottom-up sheet, its button pinned (user, 2026-11-27).
            <SheetShell
              footer={(
                <View style={{ flexDirection: "row" }}>
                  <ActionButton disabled={resolveState.isLoading} icon={CheckCircle2} label={resolveState.isLoading ? "Resolving" : "Resolve concern"} onPress={submitResolution} />
                </View>
              )}
              onClose={() => { if (!resolveState.isLoading) setResolveOpen(false); }}
              size="content"
              title="Resolve concern"
            >
              <FormInput label="Resolution note" multiline onChangeText={setResolutionNote} placeholder="What was done to resolve this?" value={resolutionNote} />
            </SheetShell>
          ) : null}

          {assignOpen && concern ? (
            <AssignConcernModal
              loading={managersQuery.isFetching || assignState.isLoading}
              managers={(managersQuery.data ?? []).filter((manager) => manager.active && manager.accountActive)}
              onAssign={submitAssignment}
              onClose={() => setAssignOpen(false)}
            />
          ) : null}
        </>
      ) : null}
      {releaseConfirm ? (
        // Release asks first (user, 2026-11-27).
        <ConfirmDialog
          confirmLabel="Release"
          message="It goes back to the property queue for anyone to take up."
          onCancel={() => setReleaseConfirm(false)}
          onConfirm={() => { setReleaseConfirm(false); void changeStatus("OPEN"); }}
          title="Release this concern?"
        />
      ) : null}
      {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}
    </ScreenScrollView>
    {showActions && concern ? (
      <PinnedFooter onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}>
              {mode === "property" ? (
                // Assign first, in its own gradient (user, 2026-11-27).
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {canAssignManager ? (
                    <ActionButton
                      disabled={assignState.isLoading}
                      icon={UserRoundPlus}
                      label="Assign"
                      onPress={() => setAssignOpen(true)}
                      variant="gradientTeal"
                    />
                  ) : null}
                  <ActionButton disabled={updateState.isLoading} icon={Clock3} label="Mark in review" onPress={() => changeStatus("UNDER_REVIEW")} />
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <ActionButton disabled={updateState.isLoading} icon={Undo2} label="Release" onPress={() => setReleaseConfirm(true)} variant="gradient" />
                  {concern.status === "UNDER_REVIEW" ? (
                    <ActionButton disabled={updateState.isLoading} icon={ShieldAlert} label="Mark in progress" onPress={() => changeStatus("IN_PROGRESS")} />
                  ) : null}
                  {mode === "taken" && concern.status === "IN_PROGRESS" ? (
                    <ActionButton icon={CheckCircle2} label="Resolve" onPress={() => { setResolutionNote(""); setResolveOpen(true); }} />
                  ) : null}
                </View>
              )}
      </PinnedFooter>
    ) : null}
    </View>
  );
}

function AssignConcernModal({
  loading,
  managers,
  onAssign,
  onClose,
}: {
  loading: boolean;
  managers: PropertyManager[];
  onAssign: (managerUserId: string) => void;
  onClose: () => void;
}) {
  const { colors, fonts, type } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <BottomSheetModal navigationBarTranslucent onRequestClose={onClose} statusBarTranslucent visible>
      {/* Full width, flush with the bottom edge like the other sheets (user, 2026-11-27). */}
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
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <ModalTitle style={[type.display, { color: colors.ink, fontSize: 24, lineHeight: 30 }]}>Choose a manager</ModalTitle>
            </View>
          </View>
          <ModalTitleRule />

          {loading ? <OwnerStaffListSkeleton rows={2} /> : null}
          {!loading && managers.length === 0 ? (
            <EmptyState artwork={NO_PERSON_ILLUSTRATION} title="No active managers" description="Add a manager to this property before assigning concerns." />
          ) : null}
          {!loading && managers.length > 0 ? (
            // Room round the rows for their shadow (field borders need scroller room).
            <ScrollView contentContainerStyle={{ gap: spacing.sm, padding: 2 }} showsVerticalScrollIndicator={false} style={{ margin: -2 }}>
              {managers.map((manager) => (
                // A row like the staff lists' (user, 2026-11-27): the manager's
                // initials disc, name over phone, and an arrow to assign.
                <AnimatedPressable
                  accessibilityLabel={`Assign to ${manager.managerFullName}`}
                  accessibilityRole="button"
                  key={manager.managerUserId}
                  onPress={() => dismiss(() => onAssign(manager.managerUserId))}
                  style={{
                    alignItems: "center",
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderCurve: "continuous",
                    borderRadius: radii.card,
                    borderWidth: 1,
                    flexDirection: "row",
                    gap: spacing.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm + 2,
                    ...cardShadow(colors.shadow),
                  }}
                >
                  <InitialsAvatar name={manager.managerFullName} size={42} tone="manager" />
                  <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                    <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15.5 }}>{cardName(manager.managerFullName)}</FitText>
                    <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
                      <Phone color={colors.muted} size={13} strokeWidth={2.2} />
                      <Text style={[type.caption, { color: colors.muted }]}>{formatIndianPhone(manager.managerPhone)}</Text>
                    </View>
                  </View>
                  <ChevronRight color={colors.muted} size={18} strokeWidth={2.2} />
                </AnimatedPressable>
              ))}
            </ScrollView>
          ) : null}
        </View>
      </View>}
    </BottomSheetModal>
  );
}

function ConcernMediaCarousel({ concern }: { concern: ConcernSummary }) {
  const { colors } = useTheme();
  const images = useMemo(() => concern.photos.map((photo) => photo.photoUrl).filter((url): url is string => Boolean(url)), [concern.photos]);

  if (!images.length) {
    return (
      <View style={{ alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 16, gap: spacing.sm, justifyContent: "center", minHeight: 220, padding: spacing.lg }}>
        <Images color={colors.primary} size={42} strokeWidth={1.8} />
        <Text style={{ color: colors.primary, fontSize: 18, fontWeight: "900", textAlign: "center" }}>No images available</Text>
      </View>
    );
  }

  return (
    <ImageCarousel images={images} />
  );
}
