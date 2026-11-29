/**
 * What a UPI QR holds (user, 2026-11-22): the `upi://pay` link, read here for
 * the payee's address and name. A QR's own amount and note are dropped, so a
 * merchant QR with a fixed amount never fixes what a bill asks for.
 */
export type UpiQrPayee = { name: string | null; vpa: string };

/** The payee in a scanned QR's text, or null when it is not a UPI payment QR. */
export function parseUpiQr(text: string | null | undefined): UpiQrPayee | null {
  const raw = (text ?? "").trim();
  if (!/^upi:\/\/pay\?/i.test(raw)) return null;
  const query = raw.slice(raw.indexOf("?") + 1);
  const params = new Map<string, string>();
  for (const pair of query.split("&")) {
    const [key, ...rest] = pair.split("=");
    if (!key) continue;
    try {
      params.set(key.toLowerCase(), decodeURIComponent(rest.join("=").replace(/\+/g, " ")));
    } catch {
      params.set(key.toLowerCase(), rest.join("="));
    }
  }
  const vpa = (params.get("pa") ?? "").trim();
  // A UPI address is name@handle; anything else is not one to pay.
  if (!/^[\w.\-]{2,256}@[a-zA-Z][\w.\-]{1,64}$/.test(vpa)) return null;
  const name = (params.get("pn") ?? "").trim();
  return { name: name || null, vpa };
}

/** The standard UPI pay link for a payee, with the amount when it is known. */
export function upiPayLink(payee: { name?: string | null; vpa: string }, amountPaise?: number) {
  const params = [`pa=${encodeURIComponent(payee.vpa)}`];
  if (payee.name) params.push(`pn=${encodeURIComponent(payee.name)}`);
  if (amountPaise != null && amountPaise > 0) params.push(`am=${(amountPaise / 100).toFixed(2)}`);
  params.push("cu=INR");
  return `upi://pay?${params.join("&")}`;
}

/**
 * The bank behind a UPI address's handle, for the common ones (user, 2026-11-22):
 * "oksbi" is State Bank of India: the bank alone, not the app (user, 2026-11-22). Null for a handle not
 * listed here, rather than a guess. A QR carries no bank of its own; the
 * handle after the @ is the only place it shows.
 */
const UPI_HANDLE_BANKS: Record<string, string> = {
  okaxis: "Axis Bank",
  okhdfcbank: "HDFC Bank",
  okicici: "ICICI Bank",
  oksbi: "State Bank of India",
  ybl: "Yes Bank",
  ibl: "ICICI Bank",
  axl: "Axis Bank",
  paytm: "Paytm Payments Bank",
  ptyes: "Yes Bank",
  ptaxis: "Axis Bank",
  pthdfc: "HDFC Bank",
  ptsbi: "State Bank of India",
  apl: "Axis Bank",
  yapl: "Yes Bank",
  upi: "BHIM UPI",
  sbi: "State Bank of India",
  icici: "ICICI Bank",
  hdfcbank: "HDFC Bank",
  axisbank: "Axis Bank",
  kotak: "Kotak Mahindra Bank",
  kmbl: "Kotak Mahindra Bank",
  pnb: "Punjab National Bank",
  barodampay: "Bank of Baroda",
  cnrb: "Canara Bank",
  unionbank: "Union Bank of India",
  idfcbank: "IDFC FIRST Bank",
  indus: "IndusInd Bank",
  federal: "Federal Bank",
  aubank: "AU Small Finance Bank",
};

export function upiBankName(vpa: string | null | undefined): string | null {
  const handle = (vpa ?? "").split("@")[1]?.trim().toLowerCase();
  return handle ? UPI_HANDLE_BANKS[handle] ?? null : null;
}
