import { router } from "expo-router";

import { EmptyState } from "@/components/empty-state";
import { RecordDamageSheet } from "@/features/damage/record-damage-sheet";
import { useAppSelector } from "@/store/hooks";
import { Building2 } from "lucide-react-native";

/**
 * Record damage as a screen of its own (user, 2026-11-22): the Home tool. The
 * same form as the Damages & Repairs modal, which stays a modal there. Saving
 * goes back to where the owner came from.
 */
export default function OwnerRecordDamageScreen() {
  const propertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  if (!propertyId) {
    return <EmptyState icon={Building2} title="Select a property on Home first" />;
  }
  return <RecordDamageSheet asScreen onClose={() => router.back()} propertyId={propertyId} />;
}
