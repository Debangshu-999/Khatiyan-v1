import { useEffect, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";

import { EmptyState } from "@/components/empty-state";
import { ListEnd } from "@/components/list-end";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SearchField } from "@/components/search-field";
import { OwnerConcernQueueSkeleton } from "@/components/skeletons/owner";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useListPropertyConcernHistoryQuery, type ConcernSummary } from "@/store/services/concern-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { ConcernCard } from "./owner-concerns";

/** A little more room between a concern empty state's picture and its words (user, 2026-11-14). */
const CONCERN_EMPTY_GAP = spacing.lg + spacing.xs;

const CONCERN_EMPTY_ILLUSTRATION = require("../assets/empty-states/concern-empty_state.png");

/** One page at a time (user, 2026-11-27): it loaded 200 concerns before it could open. */
const PAGE_SIZE = 15;

/**
 * Every resolved and closed concern on a property, a screen of its own like the
 * tenant's closed concerns (user, 2026-11-14), with a search by concern ID that
 * sticks to the top as the list scrolls.
 *
 * <p>Paged on the server (user, 2026-11-27): the next page loads as you near the
 * bottom, the skeleton shows while the first one comes, and the search runs on
 * the server so it finds concerns on pages not loaded yet.
 */
export default function OwnerConcernHistoryScreen() {
  const { colors } = useTheme();
  const router = useGuardedRouter();
  const { propertyId = "" } = useLocalSearchParams<{ propertyId?: string }>();
  const { height: windowHeight } = useWindowDimensions();
  const [search, setSearch] = useState("");
  // The search sent to the server, a moment after typing stops.
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ConcernSummary[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // A new search starts again from the first page.
  useEffect(() => {
    setPage(0);
  }, [query]);

  const historyQuery = useListPropertyConcernHistoryQuery(
    { page, propertyId, search: query, size: PAGE_SIZE },
    { skip: !propertyId },
  );
  const pageData = historyQuery.data;

  // Every page seen so far, appended. Page 0 replaces: a refetch or a new search.
  useEffect(() => {
    if (!pageData) return;
    setItems((current) => {
      if (pageData.page === 0) return pageData.items;
      const seen = new Set(current.map((concern) => concern.id));
      return [...current, ...pageData.items.filter((concern) => !seen.has(concern.id))];
    });
  }, [pageData]);

  function loadMore() {
    if (pageData?.hasNext && !historyQuery.isFetching) setPage((current) => current + 1);
  }

  const failed = loadFailure(historyQuery);
  if (failed && items.length === 0) {
    return <LoadFailedScreen failure={failed} />;
  }

  // The skeleton until the first page of this search is in. Keyed on there being
  // no result for these args yet (2026-11-27): on the very first render the query
  // has not started, so isFetching was false and the empty state flashed instead.
  // A cached first page lands one render before the list takes it, so that
  // render counts as loading too, not "No history yet".
  const firstLoad = page === 0 && !failed
    && (historyQuery.currentData === undefined || (items.length === 0 && historyQuery.currentData.items.length > 0));

  return (
    <ScreenScrollView
      onContentSizeChange={(_width, height) => {
        // A first page shorter than the screen cannot be scrolled, so it asks for the next itself.
        if (height < windowHeight) loadMore();
      }}
      onScroll={({ nativeEvent }) => {
        const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
        if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 480) loadMore();
      }}
      safeAreaEdges={["top", "bottom"]}
      scrollEventThrottle={120}
      stickyHeaderIndices={[1]}
      surface={colors.background}
    >
      <ScreenHeader italicTail="history." subtitle="Every resolved and closed concern on this property." title="Concern" />

      {/* On a phone a sticky child's style moves to a wrapper: the row needs its own View. */}
      <View style={{ backgroundColor: colors.background, marginHorizontal: -spacing.lg, paddingBottom: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xs }}>
        <View>
          <SearchField autoCapitalize="characters" onChangeText={setSearch} placeholder="Search by concern ID" value={search} />
        </View>
      </View>

      {firstLoad ? (
        <OwnerConcernQueueSkeleton />
      ) : items.length === 0 ? (
        <EmptyState artworkTextGap={CONCERN_EMPTY_GAP}
          artwork={CONCERN_EMPTY_ILLUSTRATION}
          description={query ? "Try another concern ID." : "Resolved and closed concerns appear here."}
          title={query ? "No matching concerns" : "No history yet"}
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {items.map((concern) => (
            <ConcernCard
              actionLabel="View"
              concern={concern}
              key={concern.id}
              onPress={() => router.push({ pathname: "/owner-concern-detail", params: { concernId: concern.id, mode: "history", propertyId: concern.propertyId } })}
            />
          ))}
          {/* The next page loads behind a skeleton card, like the first (user, 2026-11-27). */}
          {historyQuery.isFetching || pageData?.hasNext ? (
            <OwnerConcernQueueSkeleton rows={1} />
          ) : (
            <ListEnd message={`${pageData?.totalElements ?? items.length} ${(pageData?.totalElements ?? items.length) === 1 ? "concern" : "concerns"}`} />
          )}
        </View>
      )}
    </ScreenScrollView>
  );
}
