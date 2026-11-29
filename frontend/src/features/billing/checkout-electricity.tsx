import { useState } from "react";
import { Text, View } from "react-native";
import { CircleCheck } from "lucide-react-native";

import { Card } from "@/components/card";
import { useToast } from "@/components/toast";
import { money, shortDate, UnitsSheet } from "@/features/billing/electricity-units-sheet";
import { errorMessage } from "@/features/forms/server-error";
import { ElectricityArt } from "@/features/owner/home-tool-art";
import { ActionButton } from "@/features/owner/owner-ui";
import {
  useBillElectricityShareForExitMutation,
  useGetTenancyElectricityQuery,
} from "@/store/services/electricity-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Electricity on End tenancy (user, 2026-11-22). Only with per-room billing on.
 * A share drafted before the exit is added to the dues here, to take from the
 * deposit or collect with the rest. Not drafted yet, the room can be drafted
 * now, inside the 28 days. Skipped, the owner absorbs those nights.
 */
export function CheckoutElectricityCard({ onError, propertyId, tenancyId }: {
  onError: (message: string) => void;
  propertyId: string;
  tenancyId: string;
}) {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const query = useGetTenancyElectricityQuery(tenancyId, { skip: !tenancyId });
  const [billShare, billState] = useBillElectricityShareForExitMutation();
  const [drafting, setDrafting] = useState(false);
  const exit = query.data;
  if (!exit || exit.mode !== "UNITS") return null;
  if (!exit.draftShare && !exit.shareBilled && !exit.canDraftForExit) return null;

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <View style={{ alignItems: "center", borderColor: colors.border, borderRadius: 12, borderWidth: 1, height: 44, justifyContent: "center", width: 44 }}>
          <ElectricityArt centred size={34} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[type.metric, { color: colors.ink, fontSize: 19, lineHeight: 24 }]}>Electricity</Text>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{`Room ${exit.roomNumber}`}</Text>
        </View>
      </View>

      {exit.shareBilled ? (
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
          <CircleCheck color={colors.jade} size={17} strokeWidth={2.4} />
          <Text style={{ color: colors.jade, flex: 1, fontFamily: fonts.sansBold, fontSize: 13 }}>Their share is billed and in the dues</Text>
        </View>
      ) : exit.draftShare ? (
        <>
          <Text style={[type.description, { color: colors.inkSoft }]}>
            {`${money(exit.draftShare.amountPaise)} for ${exit.draftShare.nights} nights is drafted. Add it to the dues to settle it at move-out.`}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <ActionButton
              disabled={billState.isLoading}
              label={billState.isLoading ? "Adding…" : "Add to dues"}
              onPress={async () => {
                try {
                  await billShare(tenancyId).unwrap();
                  toast.success("Electricity added to the dues");
                } catch (caught) {
                  onError(errorMessage(caught));
                }
              }}
              variant="gradient"
            />
          </View>
        </>
      ) : (
        <>
          <Text style={[type.description, { color: colors.inkSoft }]}>
            {`Not billed since ${exit.periodStart ? shortDate(exit.periodStart) : "it was turned on"}. Draft the room now to bill their nights, or skip and the property covers them.`}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <ActionButton label="Draft electricity now" onPress={() => setDrafting(true)} variant="outline" />
          </View>
        </>
      )}

      {drafting ? (
        <UnitsSheet
          exitTenancyId={tenancyId}
          onClose={() => setDrafting(false)}
          propertyId={propertyId}
          room={{ draft: null, lastIssued: null, periodStart: exit.periodStart, roomId: exit.roomId, roomNumber: exit.roomNumber }}
        />
      ) : null}
    </Card>
  );
}
