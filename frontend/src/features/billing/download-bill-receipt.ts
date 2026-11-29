import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { normalizeApiBaseUrl } from "@/config/api";
import { saveToDevice } from "@/lib/device-files";

/**
 * Downloads a bill's receipt PDF.
 *
 * <p>
 * <b>The PDF is made on the server.</b> It used to be an HTML string built here
 * and handed to expo-print, whose web module is a bare {@code window.print()}
 * that ignores the markup — a browser printed the billing screen rather than
 * the bill, and produced no file at all. The server now renders it, so this is
 * an ordinary file download exactly like the monthly CSV export, and the owner
 * and the tenant receive a byte-identical document.
 *
 * @returns the filename that was saved, for the confirmation message.
 */
export async function downloadBillReceipt({
  apiBaseUrl,
  billingCycleId,
  fileName,
  token,
}: {
  apiBaseUrl: string;
  billingCycleId: string;
  /** What the file is called once saved — the bill's reference code. */
  fileName: string;
  token: string | null;
}): Promise<string> {
  const baseUrl = normalizeApiBaseUrl(apiBaseUrl);
  const url = `${baseUrl}/api/v1/billing/cycles/${billingCycleId}/receipt.pdf`;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Receipt download failed (${response.status})`);
  }

  const safeName = `${fileName.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    // The anchor-and-blob trick the CSV export already uses. A real download,
    // not a print dialog.
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
    return safeName;
  }

  // Written to the cache under its proper name, then saved to the phone's
  // download folder (user, 2026-11-29: a real Download, not the share sheet).
  const cached = writeToCache(safeName, new Uint8Array(await response.arrayBuffer()));
  await saveToDevice({ mimeType: "application/pdf", name: safeName, uri: cached });
  return safeName;
}

/**
 * Shares the receipt PDF itself (user, 2026-11-29): Share on WhatsApp sends the
 * file, not the bill's details as text. The phone's share sheet opens with the
 * PDF attached, WhatsApp among the apps.
 */
export async function shareBillReceipt({
  apiBaseUrl,
  billingCycleId,
  fileName,
  token,
}: {
  apiBaseUrl: string;
  billingCycleId: string;
  fileName: string;
  token: string | null;
}) {
  const baseUrl = normalizeApiBaseUrl(apiBaseUrl);
  const url = `${baseUrl}/api/v1/billing/cycles/${billingCycleId}/receipt.pdf`;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Receipt download failed (${response.status})`);
  }
  const safeName = `${fileName.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
  const cached = writeToCache(safeName, new Uint8Array(await response.arrayBuffer()));
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is not available on this device");
  }
  await Sharing.shareAsync(cached, { UTI: "com.adobe.pdf", dialogTitle: safeName, mimeType: "application/pdf" });
}

function writeToCache(name: string, bytes: Uint8Array) {
  const target = new File(Paths.cache, name);
  if (target.exists) {
    target.delete();
  }
  target.create();
  target.write(bytes);
  return target.uri;
}
