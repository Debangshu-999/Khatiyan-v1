import { View } from "react-native";
import { ClipboardList } from "lucide-react-native";

import { SkeletonBoundary } from "@/components/skeletons/boundary";
import { ActionCard } from "@/features/owner/action-card";
import type { ActionItem } from "@/features/owner/action-center";
import { spacing } from "@/theme/spacing";

const GHOST: ActionItem = {
  badge: "1",
  count: 1,
  detail: "Waiting on you",
  emphasize: false,
  icon: ClipboardList,
  key: "ghost",
  label: "Action",
  route: "/owner-tenancy",
  source: "tenancy",
  tone: "primary",
};

/** The real action cards, ghosted, as far as the fold; the filters stay usable above. */
export function OwnerActionCenterSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <SkeletonBoundary>
      <View style={{ gap: spacing.md }}>
        {Array.from({ length: rows }).map((_, index) => (
          <ActionCard item={{ ...GHOST, key: `ghost-${index}` }} key={index} onPress={() => undefined} />
        ))}
      </View>
    </SkeletonBoundary>
  );
}
