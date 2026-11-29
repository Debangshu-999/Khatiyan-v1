import { CardNameRow, CardStatus, cardText, smallerCardText } from "@/components/card-name-row";
import { SheetCloseButton } from "@/components/help-modal-header";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { ModalTitleRule } from "@/components/modal-title-rule";
import { ModalTitle } from "@/components/modal-title";
import { type ComponentType, useMemo, useState } from "react";
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { AlertModal } from "@/components/alert-modal";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import { AppTextInput } from "@/components/app-text-input";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { FieldError } from "@/components/field-error";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { ArrowRight, CalendarDays, Check, Clock, FileClock, History, IndianRupee, Info, LockOpen, Repeat2, RotateCcw, UserRound, X, type LucideProps } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { ListEnd } from "@/components/list-end";
import { RequestTimelineSheet } from "@/features/tenancy/request-timeline-sheet";
import { RequestReasonInfo } from "@/features/tenancy/request-reason-info";
import { FactColumn } from "@/features/tenancy/request-form-cards";
import {
  DecisionLine,
  PlaceLine,
  RequestCardHeader,
  RequestFacts,
  RequestHistoryLinkCard,
  propertyNoteLabel,
} from "@/features/tenancy/request-card-parts";
import {
  buildRoomChangeRequestChains,
  roomChangeTimelineEntries,
  type RoomChangeRequestChain,
} from "@/features/tenancy/request-chain";
import {
  matchesRequestSearch,
  splitByActivity,
  splitByAttention,
  type RequestFilter,
} from "@/features/tenancy/request-activity";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { CountTabPills } from "@/components/filter-bubbles";
import { OwnerRequestListSkeleton } from "@/components/skeletons/owner";
import { ScreenHeader } from "@/components/screen-header";
import { ActionButton, ConfirmDialog, IconButton, ViewOnlyChip } from "@/features/owner/owner-ui";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import { useAppSelector } from "@/store/hooks";
import { useListMyPropertiesQuery, useListPropertyRoomsQuery, type OwnerProperty } from "@/store/services/property-api";
import {
  useApproveRoomChangeRequestMutation,
  useListPropertyRoomChangeRequestsQuery,
  useRejectRoomChangeRequestMutation,
  useRevertRoomChangeApprovalMutation,
  type TenancyRoomChangeRequest,
} from "@/store/services/tenancy-api";
import { cardShadow, softShadow } from "@/theme/shadows";
import { metricFontSize } from "@/theme/metric-size";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { SearchField } from "@/components/search-field";
import { useKeyboardRoom, useRevealInputScroll } from "@/components/use-keyboard-inset";

const REQUEST_EMPTY_ILLUSTRATION = require("../assets/empty-states/concern-empty_state.png");

type ReviewMode = "approve" | "reject";

export default function OwnerRoomChangeRequestsScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const propertiesQuery = useListMyPropertiesQuery();
  const properties = propertiesQuery.data ?? [];
  const selectedProperty = resolveSelectedProperty(properties, selectedPropertyId);

  // Deciding a request is ROOM_CHANGES at MANAGE. Without this the buttons were
  // live for a view-only manager and only the API refused — a 403 after
  // the tap, where the control should never have invited one.
  const { canManage: canManageResource } = usePropertyPermissions(selectedProperty?.id);
  const canManageRoomChanges = canManageResource("ROOM_CHANGES");

  const requestsQuery = useListPropertyRoomChangeRequestsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  const roomsQuery = useListPropertyRoomsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  const roomLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const room of roomsQuery.data ?? []) {
      map[room.id] = `Room ${room.roomNumber}`;
    }
    return map;
  }, [roomsQuery.data]);

  const [selected, setSelected] = useState<TenancyRoomChangeRequest | null>(null);
  const [mode, setMode] = useState<ReviewMode | null>(null);
  const [revertTarget, setRevertTarget] = useState<TenancyRoomChangeRequest | null>(null);
  const [revertError, setRevertError] = useState<string | null>(null);
  const [revertRoomChangeApproval, revertState] = useRevertRoomChangeApprovalMutation();
  const [search, setSearch] = useState("");
  const [activePage, setActivePage] = useState(0);
  /**
   * Null until the owner picks one, so the default can depend on data that
   * had not arrived when the screen mounted. A `useState("unattended")`
   * would strand someone on an empty queue whenever nothing needs them.
   */
  const [attention, setAttention] = useState<RequestFilter | null>(null);

  const roomChangeChains = useMemo(
    () => buildRoomChangeRequestChains(requestsQuery.data ?? []),
    [requestsQuery.data],
  );
  const chainByHeadId = useMemo(
    () => new Map(roomChangeChains.map((chain) => [chain.head.id, chain])),
    [roomChangeChains],
  );
  const requests = roomChangeChains.map((chain) => chain.head).sort(byPendingFirst);
  // Same rule as exits: active means "not yet expired". A room change expires
  // the moment it is decided — there is no withdrawal window — so in practice
  // this matches the old "still REQUESTED" test, but it now comes from the
  // server's own expiry rather than a status the client interprets.
  const searched = requests.filter((request) => matchesRequestSearch(request, search));
  const { active: liveRequests, history: expiredRequests } = splitByActivity(searched);
  // Waiting on a decision vs decided-but-still-open. The queue opens on the
  // former because that is the only half the owner has to act on.
  const { attended, unattended } = splitByAttention(liveRequests);
  // Opens on what needs answering, unless nothing does — then All, so the
  // screen never opens on an empty list while requests sit one tap away.
  const filter = attention ?? (unattended.length > 0 ? "unattended" : "all");
  const activeRequests =
    filter === "unattended" ? unattended : filter === "attended" ? attended : liveRequests;
  const activePaged = paginateArray(activeRequests, activePage, ACTIVE_PAGE_SIZE);

  function openReview(request: TenancyRoomChangeRequest, reviewMode: ReviewMode) {
    setSelected(request);
    setMode(reviewMode);
  }

  function closeReview() {
    setSelected(null);
    setMode(null);
  }

  async function confirmApprovalRevert() {
    if (!revertTarget || revertState.isLoading) {
      return;
    }
    const requestId = revertTarget.id;
    const version = revertTarget.version;
    setRevertTarget(null);
    try {
      await revertRoomChangeApproval({ requestId, version }).unwrap();
    } catch (caught) {
      setRevertError(errorMessage(caught) || "Could not return this room change for a new decision.");
    }
  }

  const loadFailed = loadFailure(propertiesQuery, requestsQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView safeAreaEdges={["top", "bottom"]}>
      <ScreenHeader
        badge={!canManageRoomChanges ? <ViewOnlyChip /> : null}
        italicTail="changes."
        subtitle={
          selectedProperty
            ? `Review and decide tenants' requests to move to another room at ${selectedProperty.name}.`
            : "Select a property on Home first."
        }
        title="Room"
      />

      {!selectedProperty && !propertiesQuery.isFetching ? (
        <EmptyState
          icon={Repeat2}

          title="No active property selected"
          description="Choose the property whose room-change requests you want to manage from Home."
        />
      ) : null}

      {selectedProperty ? (
        <>
          {/* No count tiles, and the history is one compact card, the whole of it a
              button (user, 2026-11-21). */}
          <RequestHistoryLinkCard
            count={expiredRequests.length}
            onPress={() => router.push("/owner-room-change-history")}
            title="Room change history"
          />

          <View style={{ gap: spacing.md }}>
            {/* The shared search box, so this screen has the magnifier, the
                clear button and the focus border every other search has. It was
                a bare text input with none of them. */}
            <SearchField
              autoCapitalize="characters"
              onChangeText={(next) => {
                setSearch(next);
                setActivePage(0);
              }}
              placeholder="Search by request ID"
              value={search}
            />
            {/* Counts on the pills, not in a heading. The heading said "4
                requests", which was only ever the count of the filter already
                chosen — so the number moved when a tab was tapped and the other
                tabs gave no hint of what they held. */}
            <CountTabPills
              onChange={(next) => {
                setAttention(next);
                setActivePage(0);
              }}
              options={[
                // All leads, as it does on every other filter strip in the app
                // — the widest set first, then the narrowings of it. The screen
                // still OPENS on "Needs action" when anything is waiting; where
                // a tab sits and which one is selected are separate questions.
                { count: liveRequests.length, label: "All", value: "all" as const },
                { count: unattended.length, label: "Needs action", value: "unattended" as const },
                { count: attended.length, label: "Decided", value: "attended" as const },
              ]}
              value={filter}
            />

            {requestsQuery.isFetching && requests.length === 0 ? (
              <OwnerRequestListSkeleton />
            ) : activeRequests.length === 0 ? (
              <EmptyState
                artwork={REQUEST_EMPTY_ILLUSTRATION}
                title={filter === "unattended" ? "Nothing waiting on you" : "No decided requests"}
                description={
                  filter === "unattended"
                    ? "Requests you have not answered yet appear here."
                    : "Requests you have decided stay here until they expire."
                }
              />
            ) : (
              <View style={{ gap: spacing.sm }}>
                {activePaged.pageItems.map((request) => (
                  <RoomChangeCard
                    chain={chainByHeadId.get(request.id)}
                    key={request.id}
                    request={request}
                    currentRoomLabel={roomLabels[request.currentRoomId]}
                    targetRoomLabel={roomLabels[request.targetRoomId]}
                    canManage={canManageRoomChanges}
                    onApprove={() => openReview(request, "approve")}
                    onReject={() => openReview(request, "reject")}
                    onRevert={() => setRevertTarget(request)}
                  />
                ))}
                {activeRequests.length > 0 ? (
                  <PaginationBar
                    hasNext={activePaged.hasNext}
                    hasPrevious={activePaged.hasPrevious}
                    onNext={() => setActivePage(activePaged.page + 1)}
                    onPrevious={() => setActivePage(Math.max(0, activePaged.page - 1))}
                    page={activePaged.page}
                    totalElements={activeRequests.length}
                    totalPages={activePaged.totalPages}
                  />
                ) : null}
              </View>
            )}
          </View>
        </>
      ) : null}

      {selected && mode ? <RoomChangeReviewModal mode={mode} onClose={closeReview} request={selected} /> : null}
      {revertTarget ? (
        <ConfirmDialog
          confirmLabel="Revert approval"
          message={`This releases ${roomLabels[revertTarget.targetRoomId] ?? "the target room"} and returns ${revertTarget.referenceCode} to Needs action for a fresh decision.`}
          onCancel={() => setRevertTarget(null)}
          onConfirm={() => void confirmApprovalRevert()}
          title="Revert room-change approval?"
        />
      ) : null}
      {revertError ? <AlertModal message={revertError} onClose={() => setRevertError(null)} /> : null}
    </ScreenScrollView>
  );
}

const ACTIVE_PAGE_SIZE = 5;
const PAST_PAGE_SIZE = 8;

function paginateArray<T>(items: T[], page: number, size: number) {
  const totalElements = items.length;
  const totalPages = Math.ceil(totalElements / size);
  const safePage = totalPages === 0 ? 0 : Math.min(page, totalPages - 1);
  const start = safePage * size;
  return {
    hasNext: safePage + 1 < totalPages,
    hasPrevious: safePage > 0,
    page: safePage,
    pageItems: items.slice(start, start + size),
    totalElements,
    totalPages,
  };
}

/**
 * Reviewed room changes, on a screen of their own (user, 2026-11-07). It was a sheet,
 * and a request's timeline opened a second sheet on top of it.
 */
export function RoomChangeHistoryScreen() {
  const { colors } = useTheme();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const propertiesQuery = useListMyPropertiesQuery();
  const selectedProperty = resolveSelectedProperty(propertiesQuery.data ?? [], selectedPropertyId);
  const requestsQuery = useListPropertyRoomChangeRequestsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  const roomsQuery = useListPropertyRoomsQuery(selectedProperty?.id ?? "", { skip: !selectedProperty });
  const roomLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const room of roomsQuery.data ?? []) {
      map[room.id] = `Room ${room.roomNumber}`;
    }
    return map;
  }, [roomsQuery.data]);
  // Infinite scroll (user, 2026-10-28): the list is loaded whole, so it shows a page
  // more each time the reader nears the end, and says when it is over.
  const [shown, setShown] = useState(PAST_PAGE_SIZE);

  const chains = useMemo(() => buildRoomChangeRequestChains(requestsQuery.data ?? []), [requestsQuery.data]);
  const chainByHeadId = useMemo(() => new Map(chains.map((chain) => [chain.head.id, chain])), [chains]);
  const { history } = splitByActivity(chains.map((chain) => chain.head).sort(byPendingFirst));
  const visible = history.slice(0, shown);
  const more = shown < history.length;

  const loadFailed = loadFailure(propertiesQuery, requestsQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        if (more && contentOffset.y + layoutMeasurement.height >= contentSize.height - 240) {
          setShown((current) => current + PAST_PAGE_SIZE);
        }
      }}
      safeAreaEdges={["top", "bottom"]}
      scrollEventThrottle={64}
    >
      <ScreenHeader italicTail="history." title="Room change" />
      {requestsQuery.isLoading ? (
        <ActivityIndicator color={colors.muted} style={{ padding: spacing.lg }} />
      ) : history.length === 0 ? (
        <EmptyState artwork={REQUEST_EMPTY_ILLUSTRATION} title="No past requests" description="Reviewed room-change requests appear here once you approve or reject them." />
      ) : (
        <>
          {visible.map((request) => (
            <RoomChangeCard
              chain={chainByHeadId.get(request.id)}
              key={request.id}
              currentRoomLabel={roomLabels[request.currentRoomId]}
              onApprove={() => {}}
              onReject={() => {}}
              request={request}
              targetRoomLabel={roomLabels[request.targetRoomId]}
            />
          ))}
          {more ? <ActivityIndicator color={colors.muted} style={{ padding: spacing.sm }} /> : <ListEnd />}
        </>
      )}
    </ScreenScrollView>
  );
}

/**
 * A room change as the tenant's own card draws it (user, 2026-11-21): their name,
 * the code and the state, the figures on one ruled row, the move, who decided,
 * the reasons as pills that open a sheet. The owner's decisions sit under it.
 */
function RoomChangeCard({
  canManage = true,
  chain,
  currentRoomLabel,
  onApprove,
  onReject,
  onRevert,
  request,
  targetRoomLabel,
}: {
  canManage?: boolean;
  chain?: RoomChangeRequestChain;
  currentRoomLabel?: string;
  onApprove: () => void;
  onReject: () => void;
  onRevert?: () => void;
  request: TenancyRoomChangeRequest;
  targetRoomLabel?: string;
}) {
  const { colors } = useTheme();
  const pending = request.status === "REQUESTED";
  const [showTimeline, setShowTimeline] = useState(false);
  const attempts = chain?.links.length ?? 1;

  return (
    <Card>
      <View style={{ gap: spacing.sm }}>
        <RequestCardHeader
          kind="ROOM_CHANGE"
          referenceCode={request.referenceCode}
          status={request.status}
          title={cardName(request.tenantName ?? "Tenant")}
        />

        <RequestFacts>
          <FactColumn label="Move date" value={formatDate(request.effectiveTransferDate)} />
          <FactColumn divided label="Rent asked" value={formatMoney(request.requestedRoomRentAmountPaise)} />
          {request.executedRentAmountPaise != null ? (
            <FactColumn divided label="New rent" tone={colors.jade} value={formatMoney(request.executedRentAmountPaise)} />
          ) : null}
        </RequestFacts>
        <PlaceLine
          icon={Repeat2}
          name={currentRoomLabel ?? "Current room"}
          room={`to ${targetRoomLabel ?? "the new room"}`}
        />
        <DecisionLine at={request.decidedAt} by={request.decidedByName} rejected={request.status === "REJECTED"} />

        {request.tenantReason || request.adminNotes ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {request.tenantReason ? <RequestReasonInfo label="Tenant's reason" value={request.tenantReason} /> : null}
            {request.adminNotes ? <RequestReasonInfo label={propertyNoteLabel(request.status)} value={request.adminNotes} /> : null}
          </View>
        ) : null}

        {pending ? (
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <ActionButton disabled={!canManage} label="Approve" onPress={onApprove} />
            <ActionButton disabled={!canManage} label="Reject" onPress={onReject} variant="danger" />
          </View>
        ) : null}

        {request.approvalRevertAllowed && onRevert ? (
          <ActionButton disabled={!canManage} icon={RotateCcw} label="Revert approval" onPress={onRevert} variant="secondary" />
        ) : null}

        <View style={{ flexDirection: "row" }}>
          <ActionButton
            icon={History}
            label={attempts > 1 ? `View timeline (${attempts})` : "View timeline"}
            borderColor={colors.borderStrong}
            onPress={() => setShowTimeline(true)}
            variant="outline"
          />
        </View>
      </View>
      {showTimeline ? (
        <RequestTimelineSheet
          entries={roomChangeTimelineEntries(chain ?? request)}
          onClose={() => setShowTimeline(false)}
          referenceCode={request.referenceCode}
          roomLabel={currentRoomLabel}
          tenantName={request.tenantName}
          viewer="MANAGEMENT"
        />
      ) : null}
    </Card>
  );
}

function RoomChangeReviewModal({
  mode,
  onClose,
  request,
}: {
  mode: ReviewMode;
  onClose: () => void;
  request: TenancyRoomChangeRequest;
}) {
  const { colors, fonts, type } = useTheme();
  const { room: keyboardRoom } = useKeyboardRoom();
  // The list scrolls to the focused input with the keyboard up (user, 2026-11-08).
  const revealInput = useRevealInputScroll();
  const insets = useSafeAreaInsets();
  const [notes, setNotes] = useState("");
  // No required field on this sheet — the note is optional — so every failure
  // here is a server one.
  const opErrors = useFormErrors<never>();
  const [confirm, setConfirm] = useState<{ confirmLabel: string; destructive?: boolean; message: string; title: string } | null>(null);

  const [approveRoomChange, approveState] = useApproveRoomChangeRequestMutation();
  const [rejectRoomChange, rejectState] = useRejectRoomChangeRequestMutation();
  const busy = approveState.isLoading || rejectState.isLoading;

  const title = mode === "approve" ? "Approve room change" : "Reject room change";

  function handleSubmit() {
    if (busy) {
      return;
    }

    if (mode === "approve") {
      setConfirm({
        confirmLabel: "Approve",
        message: "Approval authorizes the transfer. It executes automatically at the end of the current billing cycle.",
        title: "Approve room change?",
      });
      return;
    }

    setConfirm({
      confirmLabel: "Reject",
      destructive: true,
      message: "Reject this room-change request?",
      title: "Reject room change?",
    });
  }

  async function submit() {
    try {
      if (mode === "approve") {
        await approveRoomChange({ adminNotes: notes.trim() || null, requestId: request.id, version: request.version }).unwrap();
      } else {
        await rejectRoomChange({ adminNotes: notes.trim() || null, requestId: request.id, version: request.version }).unwrap();
      }
      onClose();
    } catch (caught) {
      opErrors.failFromServer(errorMessage(caught));
    }
  }

  return (
    <>
    <BottomSheetModal navigationBarTranslucent onRequestClose={onClose} statusBarTranslucent visible>
      {(dismiss) => (
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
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
              paddingTop: spacing.lg,
            }}
          >
            <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing.lg }}>
              <View style={{ flex: 1 }}>
                <ModalTitle style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 24, }}>
                  {title}
                </ModalTitle>
              </View>
            </View>
            <ModalTitleRule inset={0} />

            <ScrollView {...revealInput}
              contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              style={{ flexShrink: 1 }}
            >
              <FormInput multiline label={mode === "reject" ? "Rejection note" : "Note (optional)"} onChangeText={setNotes} placeholder="Optional note for the tenant" value={notes} />
              {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}
            </ScrollView>

            {/* A plain bordered footer, NOT PinnedFooter — that one paints a
                gradient fade for full screens and expects scroll clearance this
                sheet never adds, so the fade read as a stray shadow and the last
                input clipped under the button. */}
            <View
              style={{
                borderTopColor: colors.border,
                borderTopWidth: 1,
                flexDirection: "row",
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
              }}
            >
              <ActionButton
                disabled={busy}
                label={busy ? "Saving" : mode === "approve" ? "Approve" : "Reject"}
                onPress={handleSubmit}
                variant={mode === "approve" ? "primary" : "danger"}
              />
            </View>
            {/* The gesture bar sits under the sheet on edge-to-edge Android and
                on iOS, so without this the button is half-covered. */}
            <SafeAreaView edges={["bottom"]} style={{ paddingBottom: spacing.md }} />
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
      )}
    </BottomSheetModal>
    {confirm ? (
      <ConfirmDialog
        confirmLabel={confirm.confirmLabel}
        destructive={confirm.destructive}
        message={confirm.message}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void submit();
        }}
        title={confirm.title}
      />
    ) : null}
    </>
  );
}

// LOCAL VARIANT — deliberately NOT the shared FormInput in
// `@/features/owner/owner-ui`. It differs (no prefix/error affordances), so editing the shared
// one does NOT change this screen. Unify before adding behaviour to either.
function FormInput({
  error,
  label,
  multiline,
  onChangeText,
  placeholder,
  value,
}: {
  error?: string;
  label: string;
  multiline?: boolean;
  onChangeText: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[type.caption, { color: colors.muted, fontWeight: "700" }]}>
        {label}
      </Text>
      <AppTextInput
        multiline={multiline}
        numberOfLines={multiline ? 4 : undefined}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.kicker}
        style={{
          borderColor: error ? colors.danger : colors.border,
          borderRadius: 12,
          borderWidth: 1,
          color: colors.ink,
          minHeight: multiline ? 96 : 46,
          paddingHorizontal: spacing.md,
          paddingVertical: multiline ? spacing.sm : 0,
          textAlignVertical: multiline ? "top" : "center",
        }}
        value={value}
      />
      <FieldError message={error} />
    </View>
  );
}

// LOCAL VARIANT — deliberately NOT the shared ActionButton in
// `@/features/owner/owner-ui`. It differs (13px label, no danger variant, no haptics), so editing the shared
// one does NOT change this screen. Unify before adding behaviour to either.

function resolveSelectedProperty(properties: OwnerProperty[], selectedPropertyId: string | null) {
  if (selectedPropertyId) {
    return properties.find((property) => property.id === selectedPropertyId) ?? null;
  }
  return properties.length === 1 ? properties[0] : null;
}

function byPendingFirst(left: TenancyRoomChangeRequest, right: TenancyRoomChangeRequest) {
  const leftPending = left.status === "REQUESTED" ? 0 : 1;
  const rightPending = right.status === "REQUESTED" ? 0 : 1;
  if (leftPending !== rightPending) {
    return leftPending - rightPending;
  }
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

function humanizeToken(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: 0, style: "currency" }).format(value / 100);
}

function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
  }).format(new Date(value));
}
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";
