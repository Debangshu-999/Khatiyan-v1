import { PhoneCodeArt } from "@/components/control-art";
import { useAppSelector } from "@/store/hooks";
import { OtpCodeSheet } from "@/components/otp-code-sheet";

/**
 * The second factor on a signature.
 *
 * <p>The sheet itself is the shared {@link OtpCodeSheet}; this is its wording
 * for signing an agreement.
 *
 * <p>Deliberately never calls the code a signature. Under the IT Act this is
 * neither a s.3 digital signature nor a Second Schedule electronic signature;
 * it is evidence of assent, which is what makes the contract enforceable under
 * s.10A. Saying more would misstate the legal effect to the person relying on
 * it.
 */
export function OtpSigningSheet({
  busy,
  onClose,
  onResend,
  onSubmit,
  resending,
  sentTo,
}: {
  busy: boolean;
  onClose: () => void;
  onResend: () => void;
  onSubmit: (otp: string) => void;
  resending: boolean;
  /** Last four digits of the number the code went to. */
  sentTo: string;
}) {
  // The whole number, masked but for its first digit and the server's last four
  // (user, 2026-11-21): "+91 9*****3220". The first digit is the account's own.
  const accountPhone = useAppSelector((state) => state.auth.user?.phone ?? "").replace(/\D/g, "").slice(-10);
  const shown = accountPhone.length === 10 && accountPhone.endsWith(sentTo)
    ? `+91 ${accountPhone[0]}${"*".repeat(5)}${sentTo}`
    : `the number ending ${sentTo}`;
  return (
    <OtpCodeSheet
      art={<PhoneCodeArt size={52} />}
      busy={busy}
      busyLabel="Signing…"
      confirmLabel="Verify and sign"
      message={`We sent a six-digit code to ${shown}. Entering it records your agreement to the terms you just read.`}
      onClose={onClose}
      onResend={onResend}
      onSubmit={onSubmit}
      resending={resending}
      title="Confirm it's you"
    />
  );
}
