import { useEffect, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { UserRound } from "lucide-react-native";

import { EmptyState } from "@/components/empty-state";
import { LoadFailedScreen, loadFailure } from "@/components/load-failed";
import { ListLoading } from "@/components/ring-spinner";
import { useToast } from "@/components/toast";
import { AlertModal } from "@/components/alert-modal";
import { ConfirmDialog } from "@/features/owner/owner-ui";
import {
  EndEmploymentChoiceSheet,
  EndEmploymentSheet,
  ManagerDetailModal,
  ManagerEmploymentModal,
  StaffMemberModal,
  HISTORY_PER_PAGE,
  HistoryCard,
  NO_PERSON_ILLUSTRATION,
  StaffPage,
  errorMessage,
  type EndMode,
  type EndTarget,
} from "@/features/owner/staff-workspace";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useAppSelector } from "@/store/hooks";
import { useListMyPropertiesQuery, useListPropertyManagersQuery, useShiftPropertyManagerMutation, type OwnerProperty } from "@/store/services/property-api";
import { useListEmployeeHistoryQuery, useListManagerEmploymentQuery, useListStaffCategoriesQuery, useListStaffMembersQuery, type EmployeeHistoryItem } from "@/store/services/staff-api";
import { ListEnd } from "@/components/list-end";
import { RingSpinner } from "@/components/ring-spinner";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The staff flows as screens (user, 2026-11-27): each reads what it needs from
 * the same queries the staff list uses, so a screen opened from a link or after
 * a reload stands on its own. Back walks the way you came, and ending an
 * employment returns to the staff list.
 */

type Params = { kind?: string; managerUserId?: string; mode?: string; propertyId?: string; referenceCode?: string };

function Waiting({ title }: { title: string }) {
  return (
    <StaffPage title={title}>
      <ListLoading />
    </StaffPage>
  );
}

function Missing({ title, what }: { title: string; what: string }) {
  return (
    <StaffPage title={title}>
      <EmptyState description="It may have been removed. Go back to the staff list." icon={UserRound} title={`${what} not found`} />
    </StaffPage>
  );
}

/** Manager details: account, employment, access, transfer, and Remove or Edit. */
export function ManagerDetailsScreen() {
  const { managerUserId, propertyId = "" } = useLocalSearchParams<Params>();
  const router = useGuardedRouter();
  const toast = useToast();
  const assignmentsQuery = useListPropertyManagersQuery(propertyId, { skip: !propertyId });
  const employmentQuery = useListManagerEmploymentQuery(propertyId, { skip: !propertyId });
  const properties = useListMyPropertiesQuery().data ?? [];
  const currentUserId = useAppSelector((state) => state.auth.user?.id) ?? null;
  const [shiftManager] = useShiftPropertyManagerMutation();
  const [pendingShift, setPendingShift] = useState<OwnerProperty | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [choosingEnd, setChoosingEnd] = useState(false);

  const failed = loadFailure(assignmentsQuery, employmentQuery);
  if (failed) return <LoadFailedScreen failure={failed} />;
  if (assignmentsQuery.isLoading || employmentQuery.isLoading) return <Waiting title="Manager details" />;
  const assignment = assignmentsQuery.data?.find((item) => item.managerUserId === managerUserId);
  if (!assignment) return <Missing title="Manager details" what="Manager" />;
  const employment = employmentQuery.data?.find((item) => item.phone === assignment.managerPhone) ?? null;
  const shiftTargets = properties.filter((candidate) => candidate.ownerId === currentUserId && candidate.id !== propertyId);

  async function confirmShift() {
    const target = pendingShift;
    setPendingShift(null);
    if (!target || !assignment) return;
    try {
      await shiftManager({ managerUserId: assignment.managerUserId, propertyId, targetPropertyId: target.id, version: assignment.version }).unwrap();
      toast.show("Manager transferred successfully.");
      router.back();
    } catch (error) {
      setFailure(errorMessage(error, "Could not transfer the manager."));
    }
  }

  return (
    <>
      <ManagerDetailModal
        entry={{ assignment, employment }}
        onClose={() => router.back()}
        onEdit={() => {
          if (!employment) {
            toast.show("Employment details are still loading. Pull down to refresh.");
            return;
          }
          router.push({ params: { propertyId, referenceCode: employment.referenceCode }, pathname: "/owner-edit-manager" });
        }}
        onPermissions={() =>
          router.push({
            params: { managerName: assignment.managerFullName, managerUserId: assignment.managerUserId, propertyId },
            pathname: "/owner-manager-permissions",
          })
        }
        onRemove={() => {
          if (!employment) {
            toast.show("Employment details are still loading. Pull down to refresh.");
            return;
          }
          setChoosingEnd(true);
        }}
        onShift={setPendingShift}
        shiftTargets={shiftTargets}
      />
      {pendingShift ? (
        <ConfirmDialog
          confirmLabel="Transfer"
          message={`Transfer ${assignment.managerFullName} to ${pendingShift.name}?`}
          onCancel={() => setPendingShift(null)}
          onConfirm={() => void confirmShift()}
          title="Transfer manager?"
        />
      ) : null}
      {choosingEnd && employment ? (
        <EndEmploymentChoiceSheet
          name={assignment.managerFullName}
          onClose={() => setChoosingEnd(false)}
          onPick={(mode: EndMode) => {
            setChoosingEnd(false);
            router.push({ params: { kind: "MANAGER", mode, propertyId, referenceCode: employment.referenceCode }, pathname: "/owner-end-employment-confirm" });
          }}
        />
      ) : null}
      {failure ? <AlertModal message={failure} onClose={() => setFailure(null)} /> : null}
    </>
  );
}

/** Edit manager: their pay and employment terms. */
export function EditManagerScreen() {
  const { propertyId = "", referenceCode } = useLocalSearchParams<Params>();
  const router = useGuardedRouter();
  const employmentQuery = useListManagerEmploymentQuery(propertyId, { skip: !propertyId });
  const failed = loadFailure(employmentQuery);
  if (failed) return <LoadFailedScreen failure={failed} />;
  if (employmentQuery.isLoading) return <Waiting title="Edit manager" />;
  const manager = employmentQuery.data?.find((item) => item.referenceCode === referenceCode);
  if (!manager) return <Missing title="Edit manager" what="Manager" />;
  return <ManagerEmploymentModal manager={manager} onClose={() => router.back()} propertyId={propertyId} />;
}

/** Add or edit a tracked staff member. No reference code means a new one. */
export function StaffMemberScreen() {
  const { propertyId = "", referenceCode } = useLocalSearchParams<Params>();
  const router = useGuardedRouter();
  const categoriesQuery = useListStaffCategoriesQuery(propertyId, { skip: !propertyId });
  const membersQuery = useListStaffMembersQuery({ propertyId }, { skip: !propertyId || !referenceCode });
  const title = referenceCode ? "Edit staff member" : "Add staff member";
  const [choosingEnd, setChoosingEnd] = useState(false);
  const failed = loadFailure(categoriesQuery, membersQuery);
  if (failed) return <LoadFailedScreen failure={failed} />;
  if (categoriesQuery.isLoading || membersQuery.isLoading) return <Waiting title={title} />;
  const member = referenceCode ? membersQuery.data?.find((item) => item.referenceCode === referenceCode) ?? null : null;
  if (referenceCode && !member) return <Missing title={title} what="Staff member" />;
  return (
    <>
      <StaffMemberModal
        categories={categoriesQuery.data ?? []}
        member={member}
        onClose={() => router.back()}
        onEnd={member ? () => setChoosingEnd(true) : undefined}
        propertyId={propertyId}
      />
      {choosingEnd && member ? (
        <EndEmploymentChoiceSheet
          name={member.fullName}
          onClose={() => setChoosingEnd(false)}
          onPick={(mode: EndMode) => {
            setChoosingEnd(false);
            router.push({ params: { kind: "STAFF", mode, propertyId, referenceCode: member.referenceCode }, pathname: "/owner-end-employment-confirm" });
          }}
        />
      ) : null}
    </>
  );
}

/** Who is being ended, read from the list their kind lives in. */
function useEndTarget(kind: string | undefined, propertyId: string, referenceCode: string | undefined) {
  const staffQuery = useListStaffMembersQuery({ propertyId }, { skip: !propertyId || kind !== "STAFF" });
  const managersQuery = useListManagerEmploymentQuery(propertyId, { skip: !propertyId || kind !== "MANAGER" });
  const failed = loadFailure(staffQuery, managersQuery);
  const loading = staffQuery.isLoading || managersQuery.isLoading;
  let target: EndTarget | null = null;
  if (kind === "STAFF") {
    const member = staffQuery.data?.find((item) => item.referenceCode === referenceCode);
    if (member) target = { kind: "STAFF", name: member.fullName, referenceCode: member.referenceCode, salaryStructure: member.salaryStructure, version: member.version };
  } else if (kind === "MANAGER") {
    const manager = managersQuery.data?.find((item) => item.referenceCode === referenceCode);
    if (manager) target = { kind: "MANAGER", name: manager.fullName, referenceCode: manager.referenceCode, salaryStructure: manager.salaryStructure, version: manager.version };
  }
  return { failed, loading, target };
}

/** End now or Schedule end. Done returns to the staff list. */
export function EndEmploymentConfirmScreen() {
  const { kind, mode, propertyId = "", referenceCode } = useLocalSearchParams<Params>();
  const router = useGuardedRouter();
  const { failed, loading, target } = useEndTarget(kind, propertyId, referenceCode);
  const scheduling = mode === "scheduled";
  const title = scheduling ? "Schedule end" : "End now";
  if (failed) return <LoadFailedScreen failure={failed} />;
  if (loading) return <Waiting title={title} />;
  if (!target) return <Missing title={title} what="Employee" />;
  return (
    <EndEmploymentSheet
      mode={scheduling ? "scheduled" : "now"}
      onClose={() => router.dismissTo("/owner-staff")}
      propertyId={propertyId}
      target={target}
    />
  );
}

/**
 * Team history (user, 2026-11-27): everyone who has left, as a screen that
 * loads the next page as you near the bottom, with no "Show more" button.
 */
export function TeamHistoryScreen() {
  const { propertyId = "" } = useLocalSearchParams<Params>();
  const { colors, type } = useTheme();
  const [page, setPage] = useState(0);
  const query = useListEmployeeHistoryQuery({ page, propertyId, size: HISTORY_PER_PAGE }, { skip: !propertyId });
  const pageData = query.data;
  const [items, setItems] = useState<EmployeeHistoryItem[]>([]);

  // Every page seen so far, appended. Page 0 replaces, which is what a refetch is.
  useEffect(() => {
    if (!pageData) return;
    setItems((current) => {
      if (pageData.page === 0) return pageData.items;
      const seen = new Set(current.map((item) => `${item.holderType}-${item.referenceCode}`));
      return [...current, ...pageData.items.filter((item) => !seen.has(`${item.holderType}-${item.referenceCode}`))];
    });
  }, [pageData]);

  const { height: windowHeight } = useWindowDimensions();
  const failed = loadFailure(query);
  if (failed && items.length === 0) return <LoadFailedScreen failure={failed} />;
  const total = pageData?.totalElements;
  const firstLoad = query.isFetching && items.length === 0;

  function loadMore() {
    if (pageData?.hasNext && !query.isFetching) setPage((current) => current + 1);
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView
        contentContainerStyle={{ gap: spacing.md }}
        onScroll={({ nativeEvent }) => {
          const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 480) loadMore();
        }}
        // A first page shorter than the screen cannot be scrolled, so it asks for the next itself.
        onContentSizeChange={(_width, height) => {
          if (height < windowHeight) loadMore();
        }}
        safeAreaEdges={["top", "bottom"]}
        scrollEventThrottle={120}
      >
        <ScreenHeader
          italicTail="history."
          subtitle={total === undefined ? "Everyone who has left this property." : `${total} ${total === 1 ? "person has" : "people have"} left this property.`}
          title="Team"
        />
        {firstLoad ? (
          <ListLoading />
        ) : items.length === 0 ? (
          <EmptyState
            artwork={NO_PERSON_ILLUSTRATION}
            description="Employees you end will appear here with their service span, settlement and exit review."
            title="No past employees yet"
          />
        ) : (
          items.map((item) => <HistoryCard item={item} key={`${item.holderType}-${item.referenceCode}`} propertyId={propertyId} />)
        )}
        {items.length > 0 ? (
          query.isFetching || pageData?.hasNext ? (
            <View style={{ alignItems: "center", paddingVertical: spacing.md }}>
              <RingSpinner size={30} stroke={5} />
            </View>
          ) : (
            <ListEnd message={`${items.length} ${items.length === 1 ? "record" : "records"}`} />
          )
        ) : null}
        {failed && items.length > 0 ? (
          <Text style={[type.caption, { color: colors.danger, textAlign: "center" }]}>Could not load more. Pull down to try again.</Text>
        ) : null}
      </ScreenScrollView>
    </View>
  );
}
