import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { EmptyState } from "@/components/empty-state";
import { AgreementDocument } from "@/features/compliance/agreement-document";
import { useAppSelector } from "@/store/hooks";

export default function OwnerAgreementPreviewScreen() {
  const document = useAppSelector((state) => state.agreementPreview.document);

  return (
    <ScreenScrollView refreshable={false} safeAreaEdges={["top", "bottom"]}>
      {/* The app's own header, fixed above the agreement as it scrolls, with its back arrow (user, 2026-11-21). */}
      <ScreenHeader italicTail="preview" title="Agreement" />
      {document ? (
        <AgreementDocument clauses={document.clauses} preamble={document.preamble} />
      ) : (
        <EmptyState title="No preview available" description="Return to onboarding and open the agreement preview again." />
      )}
    </ScreenScrollView>
  );
}
