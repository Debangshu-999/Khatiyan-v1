import { Linking } from "react-native";

/**
 * WhatsApp without a paid API (user, 2026-11-15): a wa.me link opens WhatsApp with
 * the message already typed, and the person still taps Send. Nothing is sent by
 * Khatiyan. Without the app installed the link opens in the browser instead.
 */

/** The wa.me number for an Indian mobile ("91" and ten digits), or null when it is not one. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `91${digits}` : null;
}

/** The link that opens a chat, to that number when there is one, else WhatsApp asks who to send it to. */
export function whatsappLink(phone: string | null | undefined, text?: string): string {
  const number = whatsappNumber(phone);
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${number ?? ""}${query}`;
}

export async function openWhatsApp(phone: string | null | undefined, text?: string): Promise<boolean> {
  try {
    await Linking.openURL(whatsappLink(phone, text));
    return true;
  } catch {
    return false;
  }
}

/** The bill as the messages need it, any bill-shaped record will do. */
export type WhatsAppBill = {
  /** Set on rent cycles only, the bills with a period to state. */
  cycleNumber?: number | null;
  referenceCode: string;
  periodStartDate: string;
  periodEndDate: string;
  rentDueDate: string;
  totalAmountPaise: number;
  status: string;
  paidAt: string | null;
  tenantNameSnapshot?: string | null;
};

export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`;
}

function day(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata", year: "numeric" }).format(date);
}

const STATUS_WORDS: Record<string, string> = {
  CANCELLED: "Cancelled",
  CONFIRMATION_PENDING: "Payment being confirmed",
  OVERDUE: "Overdue",
  PAID: "Paid",
  UNPAID: "Unpaid",
  UPCOMING: "Upcoming",
};

/** "your bill Rent cycle #6 with ID BIL-7K2Q" (user, 2026-11-15): its name, then its code. */
function namedBill(bill: WhatsAppBill, billName: string): string {
  return `your bill ${billName} with ID ${bill.referenceCode}`;
}

/**
 * A bill to share, or its receipt once it is paid. Details only, no links. Only a
 * rent cycle states its period: a one-off bill has none worth saying.
 */
export function billShareText(bill: WhatsAppBill, propertyName: string | null | undefined, billName: string): string {
  const named = namedBill(bill, billName);
  const lines = propertyName ? [propertyName] : [];
  lines.push(bill.status === "PAID" ? `Receipt for ${named}` : named.charAt(0).toUpperCase() + named.slice(1));
  if (bill.cycleNumber != null) lines.push(`Period: ${day(bill.periodStartDate)} to ${day(bill.periodEndDate)}`);
  if (bill.status === "PAID") {
    lines.push(`Amount paid: ${rupees(bill.totalAmountPaise)}`);
    if (bill.paidAt) lines.push(`Paid on: ${day(bill.paidAt)}`);
  } else {
    lines.push(`Amount: ${rupees(bill.totalAmountPaise)}`, `Due on: ${day(bill.rentDueDate)}`, `Status: ${STATUS_WORDS[bill.status] ?? bill.status}`);
  }
  return lines.join("\n");
}

/** Only an unpaid or overdue bill is ever reminded about. */
export function canRemind(bill: Pick<WhatsAppBill, "status" | "totalAmountPaise">): boolean {
  return (bill.status === "UNPAID" || bill.status === "OVERDUE") && bill.totalAmountPaise > 0;
}

/** A short, polite reminder, sent by hand from the person's own WhatsApp. */
export function billReminderText(bill: WhatsAppBill, propertyName: string | null | undefined, billName: string): string {
  const first = (bill.tenantNameSnapshot ?? "").trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : "Hi,";
  const where = propertyName ? ` at ${propertyName}` : "";
  const state = bill.status === "OVERDUE" ? "is now overdue" : "is still unpaid";
  return `${hello} a reminder that ${namedBill(bill, billName)}, for ${rupees(bill.totalAmountPaise)}${where}, was due on ${day(bill.rentDueDate)} and ${state}. Please pay it in the Khatiyan app. Thank you.`;
}
