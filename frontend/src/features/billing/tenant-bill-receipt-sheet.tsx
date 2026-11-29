import { DeviceFileError } from "@/lib/device-files";
import { useState } from "react";

import { useToast } from "@/components/toast";
import { BillReceiptSheet, type ReceiptProperty } from "@/features/billing/bill-receipt-sheet";
import { downloadBillReceipt } from "@/features/billing/download-bill-receipt";
import { freshAccessToken } from "@/auth/session-refresh";
import { useAppSelector } from "@/store/hooks";
import { store } from "@/store/store";
import { useGetBillReceiptContactQuery, type BillingCycle } from "@/store/services/billing-api";

/**
 * The tenant's copy of a bill.
 *
 * <p>
 * The owner's receipt, unchanged. It used to be a second layout built from the
 * same numbers — label-and-value blocks rather than the document — which meant a
 * tenant asking about "the receipt" and an owner looking at one were describing
 * two different papers. {@link BillReceiptSheet} is now the single template and
 * this is a name for the tenant's way into it.
 *
 * <p>
 * The letterhead carries the owner's phone and verified email, asked of the
 * server when the receipt opens (user, 2026-11-27): the same contact the PDF
 * prints, resolved from the property's owner and gated like the PDF. Before it
 * the tenant's copy on screen had no contact while their download did.
 */
export function TenantBillReceiptSheet({
  cycle,
  onClose,
  property,
}: {
  cycle: BillingCycle;
  onClose: () => void;
  property: ReceiptProperty | null;
}) {
  const toast = useToast();
  const apiBaseUrl = useAppSelector((state) => state.appConfig.apiBaseUrl);
  const [downloading, setDownloading] = useState(false);
  const contact = useGetBillReceiptContactQuery(cycle.id).data ?? EMPTY_CONTACT;

  /**
   * The same download the owner has.
   *
   * <p>The server renders the PDF and gates it on the same rule as every other
   * read of a bill, so a tenant pulls their own copy and nobody pulls anyone
   * else's — the document is byte-identical to the one the owner sends.
   */
  async function download() {
    if (downloading) {
      return;
    }
    setDownloading(true);
    try {
      await downloadBillReceipt({
        apiBaseUrl,
        billingCycleId: cycle.id,
        fileName: cycle.referenceCode,
        // By hand, so it does not get the renewal every other request does.
        token: await freshAccessToken(store),
      });
      // Saved to the phone's download folder now (user, 2026-11-29).
      toast.ok(`Receipt saved for bill ${cycle.referenceCode}`);
    } catch (error) {
      toast.error(error instanceof DeviceFileError ? error.message : "Could not download the receipt. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <BillReceiptSheet
      contact={contact}
      cycle={cycle}
      downloadLabel={downloading ? "Preparing…" : "Download PDF"}
      onClose={onClose}
      onDownload={download}
      property={property}
      // Their own bill or receipt, to whoever they choose (user, 2026-11-15).
      shareOnWhatsApp={{ phone: null }}
    />
  );
}

const EMPTY_CONTACT = { email: null, phone: null };
