import { DeviceFileError } from "@/lib/device-files";
import { useMemo } from "react";

import { useToast } from "@/components/toast";
import { BillReceiptSheet } from "@/features/billing/bill-receipt-sheet";
import { downloadBillReceipt } from "@/features/billing/download-bill-receipt";
import { useAppSelector } from "@/store/hooks";
import type { BillingCycle } from "@/store/services/billing-api";
import { useListMyPropertiesQuery } from "@/store/services/property-api";

/**
 * A payment claim's bill, as its receipt (user, 2026-11-23): the bill chip on a
 * claim card opens it. The same sheet the billing screen shows, with the same
 * letterhead rule: the owner's contact only when the reader is the owner.
 */
export function ClaimBillReceiptSheet({ cycle, onClose }: { cycle: BillingCycle; onClose: () => void }) {
  const toast = useToast();
  const account = useAppSelector((state) => state.auth.user);
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const apiBaseUrl = useAppSelector((state) => state.appConfig.apiBaseUrl);
  const properties = useListMyPropertiesQuery().data ?? [];
  const property = properties.find((candidate) => candidate.id === cycle.propertyId) ?? null;
  const contact = useMemo(() => {
    const isOwner = Boolean(account && property && property.ownerId === account.id);
    return { email: isOwner ? account?.email ?? null : null, phone: isOwner ? account?.phone ?? null : null };
  }, [account, property]);

  async function download() {
    onClose();
    try {
      const fileName = await downloadBillReceipt({ apiBaseUrl, billingCycleId: cycle.id, fileName: cycle.referenceCode, token: accessToken });
      toast.success(`Receipt saved as ${fileName}`);
    } catch (error) {
      toast.error(error instanceof DeviceFileError ? error.message : "Could not download the receipt. Try again.");
    }
  }

  return (
    <BillReceiptSheet
      contact={contact}
      cycle={cycle}
      height="60%"
      onClose={onClose}
      onDownload={() => void download()}
      property={property}
      shareOnWhatsApp={{ phone: cycle.tenantPhone }}
    />
  );
}
