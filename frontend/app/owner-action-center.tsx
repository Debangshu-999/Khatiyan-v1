import { useCallback, useMemo, useState } from "react";
import { LoadFailed } from "@/components/load-failed";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useRouteGate } from "@/features/owner/route-gates";
import { View } from "react-native";
import { Check } from "lucide-react-native";

import { EmptyState } from "@/components/empty-state";
import { FilterPillRow } from "@/components/filter-bubbles";
import { ActionCard } from "@/features/owner/action-card";
import { OwnerActionCenterSkeleton } from "@/components/skeletons/owner";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { useFocusEffect } from "expo-router";
import { useAppSelector } from "@/store/hooks";
import { useGetOwnerDashboardQuery } from "@/store/services/dashboard-api";
import { spacing } from "@/theme/spacing";

const ALL_CAUGHT_UP_ILLUSTRATION = require("../assets/empty-states/All-Caught-Up_512x512.png");

import { ACTION_FILTERS as FILTERS, buildActionItems, countActionItems, type ActionFilter } from "@/features/owner/action-center";

export default function OwnerActionCenterScreen() {
  const router = useGuardedRouter();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const { dialog: routeGateDialog, gate: routeGate } = useRouteGate(selectedPropertyId);
  const dashboardQuery = useGetOwnerDashboardQuery(selectedPropertyId ?? "", {
    skip: !selectedPropertyId, refetchOnMountOrArgChange: true, refetchOnFocus: true,
    refetchOnReconnect: true, pollingInterval: 60_000, skipPollingIfUnfocused: true,
  });
  const dashboard = dashboardQuery.currentData;
  useFocusEffect(useCallback(() => {
    if (selectedPropertyId && !dashboardQuery.isUninitialized) void dashboardQuery.refetch();
  }, [selectedPropertyId, dashboardQuery.isUninitialized, dashboardQuery.refetch]));

  const actionItems = useMemo(() => (dashboard ? buildActionItems(dashboard) : []), [dashboard]);
  const [filter, setFilter] = useState<ActionFilter>("all");

  const filters = FILTERS.map((entry) => ({
    count: dashboard
      ? entry.key === "all"
        ? countActionItems(actionItems)
        : countActionItems(actionItems.filter((item) => item.source === entry.key))
      : undefined,
    label: entry.label,
    value: entry.key,
  }));
  const visibleItems = filter === "all" ? actionItems : actionItems.filter((item) => item.source === filter);
  const activeLabel = FILTERS.find((entry) => entry.key === filter)?.label ?? "All";

  return (
    <ScreenScrollView safeAreaEdges={["top", "bottom"]} onRefresh={async () => { await dashboardQuery.refetch(); }}>
      <ScreenHeader
        title="Action"
        italicTail="center."
        subtitle="Everything that needs your attention in one continuous list. Filter by topic or scan them all."
      />

      {!selectedPropertyId ? (
        <EmptyState
          icon={Check}

          title="No property selected"
          description="Choose an active property from Home before opening the action center."
        />
      ) : null}

      {selectedPropertyId && dashboardQuery.isFetching && !dashboard ? (
        <View style={{ gap: spacing.lg }}>
          <FilterPillRow onChange={setFilter} options={filters} value={filter} />
          <OwnerActionCenterSkeleton />
        </View>
      ) : null}

      {selectedPropertyId && dashboard ? (
        <View style={{ gap: spacing.lg }}>
          <FilterPillRow onChange={setFilter} options={filters} value={filter} />

          {visibleItems.length === 0 ? (
            <EmptyState
              artwork={ALL_CAUGHT_UP_ILLUSTRATION}
              title={filter === "all" ? "You're all caught up" : `No ${activeLabel.toLowerCase()} actions`}
              description={
                filter === "all"
                  ? "Nothing pending across billing, concerns, tenancy or budget right now."
                  : `Nothing in ${activeLabel} needs attention at the moment.`
              }
            />
          ) : (
            <View style={{ gap: spacing.md }}>
              {visibleItems.map((item) => (
                // No moving red glow any more (user, 2026-10-27): the card's fill says how urgent it is.
                <ActionCard item={item} key={item.key} onPress={() => routeGate(item.route, () => router.push(item.route))} />
              ))}
            </View>
          )}
        </View>
      ) : null}
      {selectedPropertyId && dashboardQuery.isError ? (
        <LoadFailed error={dashboardQuery.error} onReload={() => void dashboardQuery.refetch()} />
      ) : null}
      {routeGateDialog}
    </ScreenScrollView>
  );
}
