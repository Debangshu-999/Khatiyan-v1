import { useState } from "react";
import { IdentityCardArt } from "@/components/id-card-art";
import { Linking, Platform, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, FileText, Info, ShieldCheck } from "lucide-react-native";
import { InfoModal } from "@/components/info-modal";
import { AlertModal } from "@/components/alert-modal";
import { DeleteIcon } from "@/components/delete-icon";

import { AnimatedPressable } from "@/components/animated-pressable";
import { KycVerificationArt } from "@/components/control-art";
import { Card } from "@/components/card";
import { RingSpinner } from "@/components/ring-spinner";
import { useFooterSlot } from "@/components/footer-slot";
import { errorCode } from "@/features/forms/server-error";
import { ActionButton, FormInput } from "@/features/owner/owner-ui";
import {
  CheckHeader,
  CheckResult,
  InstructionPoint,
  errorMessage,
} from "@/features/compliance/verification-flow-parts";
import { useGetProfileQuery } from "@/store/services/auth-api";
import {
  useVerifyAadhaarFileMutation,
  type VerificationAttempt,
  type VerificationGrant,
} from "@/store/services/verification-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The Aadhaar check by the tenant's own e-Aadhaar PDF (user, 2026-11-28): the
 * steps, then the upload, then the check. Card photos were dropped the same day:
 * a photo cannot carry UIDAI's PDF signature, the full mobile or a recent download.
 *
 * <p>The backend reads the QR from the file, checks UIDAI's signature over it,
 * that a PDF was downloaded in the last few days (which needs an OTP on the
 * Aadhaar mobile), that the mobile's last four digits are this phone's, and the
 * name. A file it cannot use is refused with what to fix, and uses no attempt.
 * The file itself is never kept.
 */
type Stage = "INSTRUCTIONS" | "UPLOAD" | "RESULT";

/** UIDAI's own site, where the e-Aadhaar is downloaded with an OTP. */
const UIDAI_DOWNLOAD_URL = "https://myaadhaar.uidai.gov.in/genricDownloadAadhaar";

type Picked = { kind: "pdf"; name: string; size: number | null; uri: string };

/** What each upload may be (user, 2026-11-28). The backend holds to the same. */
const MOST_PDF_BYTES = 5 * 1024 * 1024;

/** The e-Aadhaar password's format, in its own bottom-up modal (user, 2026-11-28). */
const PASSWORD_FORMAT_POINTS = [
  "The first 4 letters of your name in capitals, then your birth year.",
  "For example ARJU2001 if your name is Arjun and you were born in 2001.",
] as const;

/** Each upload's rules, said in its own ? modal. */
const UPLOAD_RULES = {
  pdf: {
    points: [
      "Only PDF files, up to 5 MB.",
      "Download it from the official UIDAI website, myaadhaar.uidai.gov.in, with an OTP on your Aadhaar mobile.",
      "It must be downloaded in the last 3 days.",
      "Keep its password ready: the first 4 letters of your name in capitals and your birth year.",
    ],
    title: "e-Aadhaar PDF",
  },
} as const;

/**
 * The chosen file as base64. On a phone through expo-file-system; on the web,
 * where that module has nothing to read, through the browser's own file reader
 * (2026-11-28: Verify failed on the web before any request went out).
 *
 * Expo Go refuses File.base64 on the picker's copy (ERR_INVALID_PERMISSION,
 * 2026-11-28), so a refused read falls back to React Native's own reader,
 * which opens file:// and content:// itself.
 */
async function readAsBase64(uri: string): Promise<string> {
  if (Platform.OS !== "web") {
    try {
      return await new File(uri).base64();
    } catch (error) {
      if (__DEV__) console.warn("[aadhaar-file] file system read refused, using fetch", error);
    }
  }
  return await readThroughFetch(uri);
}

async function readThroughFetch(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("The file could not be read"));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

function sizeLabel(bytes: number | null) {
  if (bytes == null) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AadhaarFileCheckFlow({
  grant,
  onClose,
  onVerified,
  submit,
}: {
  /** The tenancy's check. Absent for the account's own check, which passes `submit`. */
  grant?: VerificationGrant;
  onClose: () => void;
  onVerified: () => void;
  /** The account's own check (user, 2026-11-28), in place of the tenancy's. */
  submit?: (input: { fileBase64: string; password?: string }) => Promise<{ passed: boolean; refusal: string | null }>;
}) {
  const { colors, fonts, type } = useTheme();
  const profileQuery = useGetProfileQuery();
  const [verifyFile] = useVerifyAadhaarFileMutation();

  const [stage, setStage] = useState<Stage>("INSTRUCTIONS");
  // The file going up: the tile says Uploading and Verify waits (user, 2026-11-28).
  const [uploading, setUploading] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Under the password field itself (user, 2026-11-28).
  const [passwordError, setPasswordError] = useState<string | null>(null);
  // What the server refused, in the centred alert (user, 2026-11-28). The card's own
  // checks (no file, no password) stay under their field.
  const [refusal, setRefusal] = useState<string | null>(null);
  // A named refusal (2026-11-28): "Unverified document" when UIDAI's signature does not check out.
  const [refusalTitle, setRefusalTitle] = useState<string | null>(null);
  // The hourly limit, said under the check card rather than in a modal (user, 2026-11-28).
  const [rateLimited, setRateLimited] = useState<string | null>(null);
  const [rulesFor, setRulesFor] = useState<"pdf" | null>(null);
  const [passwordHelp, setPasswordHelp] = useState(false);
  const [attempt, setAttempt] = useState<VerificationAttempt | null>(null);

  const verified = attempt?.status === "SUCCEEDED";

  async function pickPdf() {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: "application/pdf" });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    // Held to at once, not after an upload the server would refuse.
    const isPdf = (asset.mimeType ?? "").includes("pdf") || /\.pdf$/i.test(asset.name ?? "");
    if (!isPdf) {
      setProblem("Choose a PDF file.");
      return;
    }
    if (asset.size != null && asset.size > MOST_PDF_BYTES) {
      setProblem("The PDF is larger than 5 MB. Upload the e-Aadhaar as downloaded.");
      return;
    }
    setPicked({ kind: "pdf", name: asset.name ?? "e-Aadhaar.pdf", size: asset.size ?? null, uri: asset.uri });
    setProblem(null);
  }

  async function verify() {
    if (!picked) {
      setProblem("Choose your e-Aadhaar PDF first.");
      return;
    }
    if (picked.kind === "pdf" && !password.trim()) {
      setPasswordError("Enter the PDF password.");
      return;
    }
    if (uploading) return;
    setProblem(null);
    setRateLimited(null);
    setUploading(true);
    let fileBase64: string;
    try {
      fileBase64 = await readAsBase64(picked.uri);
    } catch (error) {
      if (__DEV__) console.warn("[aadhaar-file] reading the file failed", error);
      setRefusal("This file could not be opened on this phone. Choose it again and try once more.");
      setUploading(false);
      return;
    }
    try {
      const filePassword = picked.kind === "pdf" ? password.trim() : undefined;
      if (submit) {
        // The account's own check answers passed or not, shown as the same result.
        const answer = await submit({ fileBase64, password: filePassword });
        setAttempt({ failureReason: answer.refusal, status: answer.passed ? "SUCCEEDED" : "FAILED" } as VerificationAttempt);
      } else {
        if (!grant) throw new Error("A tenancy check needs its grant");
        const result = await verifyFile({ fileBase64, grantId: grant.id, password: filePassword }).unwrap();
        setAttempt(result);
      }
      setStage("RESULT");
    } catch (error) {
      // A file the server could not use: back to the upload, the reason in the alert.
      // A request that never got its answer says which way it failed (2026-11-28).
      if (__DEV__) console.warn("[aadhaar-file] verify failed", error);
      const status = (error as { status?: unknown } | undefined)?.status;
      const fallback = status === "TIMEOUT_ERROR"
        ? "The check took too long. Check your internet and try again."
        : status === "FETCH_ERROR"
          ? "Khatiyan could not be reached. Check your internet and try again."
          : "Your Aadhaar could not be checked. Try again.";
      if (errorCode(error) === "AADHAAR_CHECK_RATE_LIMITED") {
        setRateLimited(errorMessage(error, "Too many requests. Try again after some time."));
        return;
      }
      setRefusalTitle(errorCode(error) === "AADHAAR_UNVERIFIED_DOCUMENT" ? "Unverified document" : null);
      setRefusal(errorMessage(error, fallback));
    } finally {
      setUploading(false);
    }
  }

  function retry() {
    setAttempt(null);
    setPicked(null);
    setPassword("");
    setProblem(null);
    setPasswordError(null);
    setStage("UPLOAD");
  }

  // Fixed at the foot of the screen, outside the scroller (user, 2026-11-28).
  useFooterSlot(
    stage === "INSTRUCTIONS" ? (
      // Side by side in one row (user, 2026-11-29).
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <ActionButton
          icon={ExternalLink}
          label="UIDAI website"
          onPress={() => void Linking.openURL(UIDAI_DOWNLOAD_URL)}
          variant="outline"
        />
        <ActionButton label="Continue" onPress={() => setStage("UPLOAD")} />
      </View>
    ) : stage === "UPLOAD" ? (
      // Inert until a file is chosen, and while it goes up (user, 2026-11-28).
      <View style={{ flexDirection: "row" }}>
        <ActionButton
          disabled={!picked || uploading}
          icon={ShieldCheck}
          label={uploading ? "Uploading…" : "Verify"}
          onPress={() => void verify()}
        />
      </View>
    ) : stage === "RESULT" && attempt && !verified ? (
      // Not verified: Not now and Try again pinned the same way (user, 2026-11-29).
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <ActionButton label="Not now" onPress={onClose} variant="secondary" />
        <ActionButton label="Try again" onPress={retry} />
      </View>
    ) : null,
  );

  return (
    <>
    <Card>
      {/* The colour shield, not the grey one (user, 2026-11-28). */}
      {/* Aadhaar is the only method, so nothing to close to (user, 2026-11-29). */}
      <CheckHeader art={KycVerificationArt} label="Aadhaar verification" />
      {/* A rule the width of the card under the title (user, 2026-11-28). */}
      <View style={{ backgroundColor: colors.border, height: 1, marginHorizontal: -spacing.lg }} />

      {stage === "INSTRUCTIONS" ? (
        <>
          <InstructionPoint
            body={
              (profileQuery.data?.fullName
                ? `Your name here is "${profileQuery.data.fullName}". It must match your Aadhaar exactly, middle name included. If it does not, change it in your account.`
                : "Your name here must match your Aadhaar exactly, middle name included. If it does not, change it in your account.")
              // When the name locks (user, 2026-11-29).
              + " Verified names will be locked once you sign the tenancy."
            }
            number={1}
            title="Name matching"
          />
          <InstructionPoint
            body="Your date of birth and gender are taken from your Aadhaar and replace what is in your account. They are locked once you sign the agreement. You must be 18 or older."
            number={2}
            title="Details from your Aadhaar"
          />
          {/* What a pass earns (user, 2026-11-29). */}
          <InstructionPoint
            body="Successful Aadhaar verification makes you a verified tenant, and the status will be visible across current and future tenancies."
            number={3}
            title="Verified tenant"
          />
          <InstructionPoint
            body="Download your e-Aadhaar PDF from the official UIDAI website. It needs an OTP on your Aadhaar mobile, which must be this phone's number."
            number={4}
            title="Get your e-Aadhaar"
          />
        </>
      ) : null}

      {stage === "UPLOAD" ? (
        <>
          {picked ? (
            // Once a file is chosen, only it shows, in the upload card's style,
            // with a red bin that removes it (user, 2026-11-28).
            <UploadedDocumentCard
              name={picked.name}
              onRemove={() => {
                setPicked(null);
                setPassword("");
                setProblem(null);
                setPasswordError(null);
              }}
              size={sizeLabel(picked.size)}
              uploading={uploading}
            />
          ) : (
            // The e-Aadhaar PDF only, as a full upload card (user, 2026-11-28).
            <UploadDocumentCard onHelp={() => setRulesFor("pdf")} onPress={() => void pickPdf()} />
          )}
          {picked?.kind === "pdf" ? (
            <View style={{ gap: 6 }}>
              <FormInput
                autoCapitalize="characters"
                disabled={uploading}
                error={passwordError ?? undefined}
                label="PDF password"
                // The format behind an i beside the label, bottom up (user, 2026-11-28).
                labelAccessory={
                  <AnimatedPressable
                    accessibilityLabel="PDF password format"
                    accessibilityRole="button"
                    hitSlop={10}
                    onPress={() => setPasswordHelp(true)}
                  >
                    <Info color={colors.muted} size={16} strokeWidth={2.2} />
                  </AnimatedPressable>
                }
                onChangeText={(next) => {
                  setPassword(next.replace(/\s/g, "").toUpperCase());
                  setProblem(null);
                  setPasswordError(null);
                }}
                placeholder="ARJU2001"
                value={password}
              />
            </View>
          ) : null}
          {problem ? (
            <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger, lineHeight: 18 }]}>{problem}</Text>
          ) : null}
          {refusal ? <AlertModal message={refusal} onClose={() => { setRefusal(null); setRefusalTitle(null); }} title={refusalTitle ?? undefined} /> : null}
          {passwordHelp ? (
            <InfoModal bottomUp onClose={() => setPasswordHelp(false)} title="PDF password format">
              <View style={{ gap: spacing.md }}>
                {PASSWORD_FORMAT_POINTS.map((point, index) => (
                  <InstructionPoint body={point} key={point} number={index + 1} />
                ))}
              </View>
            </InfoModal>
          ) : null}
          {rulesFor ? (
            // Bottom-up, numbered (user, 2026-11-28).
            <InfoModal bottomUp onClose={() => setRulesFor(null)} title={UPLOAD_RULES[rulesFor].title}>
              <View style={{ gap: spacing.md }}>
                {UPLOAD_RULES[rulesFor].points.map((point, index) => (
                  <InstructionPoint body={point} key={point} number={index + 1} />
                ))}
              </View>
            </InfoModal>
          ) : null}
        </>
      ) : null}

      {stage === "RESULT" && attempt ? (
        <CheckResult
          // Aadhaar has no limit on tries (user, 2026-11-28).
          attemptsLeft={null}
          buttonsInRow
          doneBelow
          retryInFooter
          cardArt
          // Left aligned, it reads as a paragraph rather than a caption (user, 2026-11-28).
          messageAlign="left"
          message={
            verified
              ? "Your name, date of birth, gender and other details have been verified from your Aadhaar and updated in your profile. Your date of birth and gender lock once you sign the agreement, and any change to your verified details before then will stop the signing."
              : (attempt.failureReason ?? "That did not work.")
          }
          onClose={onClose}
          onRetry={retry}
          onVerified={onVerified}
          verified={verified}
        />
      ) : null}
    </Card>
    {/* Under the check card, pale red with a red border (user, 2026-11-28). */}
    {rateLimited ? (
      <View
        accessibilityRole="alert"
        style={{
          alignItems: "center",
          backgroundColor: colors.dangerSoft,
          borderColor: colors.danger,
          borderCurve: "continuous",
          borderRadius: radii.card,
          borderWidth: 1,
          flexDirection: "row",
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: 12,
        }}
      >
        <AlertTriangle color={colors.danger} size={18} strokeWidth={2.3} />
        <Text style={[type.caption, { color: colors.danger, flex: 1, fontFamily: fonts.sansSemiBold, lineHeight: 18 }]}>
          {rateLimited}
        </Text>
      </View>
    ) : null}
    {/* Just below the Identity verified card, not inside it (user, 2026-11-28). */}
    {/* The account's check only: on a tenancy, Continue to signing is pinned
        at the foot instead, with no Done (user, 2026-11-29). */}
    {stage === "RESULT" && verified && submit ? (
      <View style={{ flexDirection: "row" }}>
        <ActionButton label="Done" onPress={onVerified} variant="gradient" />
      </View>
    ) : null}
    </>
  );
}

/**
 * The upload itself, as a full card (user, 2026-11-28): a grey dashed section
 * with the upload drawing, what to upload and its limits, the rules behind a ?,
 * and a small black Choose file button. Only the button picks a file: the
 * section around it is not pressable.
 */
function UploadDocumentCard({ onHelp, onPress }: { onHelp: () => void; onPress: () => void }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderStyle: "dashed",
        borderWidth: 1.5,
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xl,
      }}
    >
      <AnimatedPressable
        accessibilityLabel="About the e-Aadhaar PDF"
        accessibilityRole="button"
        hitSlop={10}
        onPress={onHelp}
        style={{ position: "absolute", right: spacing.md, top: spacing.md }}
      >
        <CircleHelp color={colors.muted} size={19} strokeWidth={2.2} />
      </AnimatedPressable>
      <IdentityCardArt size={64} status="upload" />
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>Upload e-Aadhaar PDF</Text>
      <Text style={[type.caption, { color: colors.muted, textAlign: "center" }]}>
        PDF up to 5 MB, downloaded from the UIDAI website
      </Text>
      <AnimatedPressable
        accessibilityLabel="Choose file"
        accessibilityRole="button"
        onPress={onPress}
        style={{
          backgroundColor: colors.ink,
          borderCurve: "continuous",
          borderRadius: 10,
          marginTop: spacing.xs,
          paddingHorizontal: spacing.md,
          paddingVertical: 7,
        }}
      >
        <Text style={{ color: colors.surface, fontFamily: fonts.sansBold, fontSize: 12.5 }}>Choose file</Text>
      </AnimatedPressable>
    </View>
  );
}

/**
 * The chosen e-Aadhaar, in the upload card's style (user, 2026-11-28): the same
 * grey section, its border solid now a file is in, the PDF mark, the name cut
 * with an ellipsis and the size kept whole, and the red bin. While the file goes
 * up a small spinner takes the bin's place. Not pressable itself.
 */
function UploadedDocumentCard({
  name,
  onRemove,
  size,
  uploading,
}: {
  name: string;
  onRemove: () => void;
  size: string | null;
  uploading: boolean;
}) {
  const { colors, fonts, type } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1.5,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
      }}
    >
      {/* The PDF mark, bare: no fill round it. */}
      <View style={{ alignItems: "center", width: 36 }}>
        <FileText color="#DC2626" size={30} strokeWidth={1.9} />
        <Text style={{ color: "#DC2626", fontFamily: fonts.sansBold, fontSize: 9, letterSpacing: 0.6, marginTop: -2 }}>PDF</Text>
      </View>
      {/* Room before the bin, so a long name is cut short of it (user, 2026-11-28). */}
      <View style={{ flex: 1, gap: 2, marginRight: spacing.md, minWidth: 0 }}>
        <Text ellipsizeMode="tail" numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={[type.caption, { color: colors.muted }]}>
          {size ? `e-Aadhaar PDF · ${size}` : "e-Aadhaar PDF"}
        </Text>
      </View>
      {uploading ? (
        <RingSpinner size={20} stroke={3} />
      ) : (
        // Just the red filled bin, no box round it (user, 2026-11-28).
        <AnimatedPressable
          accessibilityLabel={`Remove ${name}`}
          accessibilityRole="button"
          hitSlop={10}
          onPress={onRemove}
          // Nearer the card's edge (user, 2026-11-28).
          style={{ marginRight: -6 }}
        >
          <DeleteIcon size={18} />
        </AnimatedPressable>
      )}
    </View>
  );
}
