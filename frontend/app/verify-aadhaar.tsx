import { useRouter } from "expo-router";
import { View } from "react-native";

import { FooterSlotHost } from "@/components/footer-slot";
import { PINNED_FOOTER_CLEARANCE } from "@/components/pinned-footer";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { AadhaarFileCheckFlow } from "@/features/compliance/aadhaar-file-check-flow";
import { useVerifyAccountAadhaarFileMutation } from "@/store/services/verification-api";
import { useTheme } from "@/theme/use-theme";

/**
 * The account's own Aadhaar check (user, 2026-11-28), from the Aadhaar
 * verification card on the Account tab. The same e-Aadhaar PDF flow as a
 * tenancy's, with no tenancy behind it: a pass earns the Verified tenant badge.
 */
export default function VerifyAadhaarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [verify] = useVerifyAccountAadhaarFileMutation();

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView bottomPaddingCovered contentContainerStyle={{ paddingBottom: PINNED_FOOTER_CLEARANCE }} safeAreaEdges={["top"]}>
        <ScreenHeader italicTail="Aadhaar." title="Verify your" />
        <AadhaarFileCheckFlow
          onClose={() => router.back()}
          onVerified={() => router.back()}
          submit={(input) => verify(input).unwrap()}
        />
      </ScreenScrollView>
      <FooterSlotHost />
    </View>
  );
}
