import { useState } from "react";
import { CircleHelp } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { InfoModal } from "@/components/info-modal";
import { InfoPoints } from "@/components/charts/chart-card";
import { DOCUMENT_UPLOAD, PDF_UPLOAD, PHOTO_UPLOAD } from "@/features/uploads/upload-limits";
import { useTheme } from "@/theme/use-theme";

/**
 * The "i" beside an upload section, stating what will be accepted.
 *
 * <p>Rules are better read before picking than discovered by rejection — the
 * alternative is choosing eight photos and being told about the ninth.
 */
export function UploadRulesInfo({
  documents = false,
  max,
}: {
  /** Also list the document rules — notices take both. "pdf" for a PDF-only field. */
  documents?: boolean | "pdf";
  /** How many files this section accepts, when it is capped. */
  max?: number;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AnimatedPressable
        accessibilityLabel="What can be uploaded"
        accessibilityRole="button"
        hitSlop={10}
        onPress={() => setOpen(true)}
        style={{ alignItems: "center", height: 26, justifyContent: "center", width: 26 }}
        tapLockMs={0}
      >
        <CircleHelp color={colors.kicker} size={17} strokeWidth={2.4} />
      </AnimatedPressable>

      {open ? (
        // The analytics info style, each term a sub-heading (P3.12.b, 2026-11-27).
        <InfoModal onClose={() => setOpen(false)} title="What you can upload">
          <InfoPoints
            points={[
              ...(max != null ? [`How many: up to ${max} ${documents ? "files" : "images"}`] : []),
              `Photo formats: ${PHOTO_UPLOAD.label}`,
              `Photo size: up to ${PHOTO_UPLOAD.maxLabel} each, larger photos are shrunk to fit`,
              ...(documents
                ? [
                    `Document formats: ${(documents === "pdf" ? PDF_UPLOAD : DOCUMENT_UPLOAD).label}`,
                    `Document size: up to ${(documents === "pdf" ? PDF_UPLOAD : DOCUMENT_UPLOAD).maxLabel} each`,
                  ]
                : []),
              "Anything outside these is refused at upload.",
            ]}
          />
        </InfoModal>
      ) : null}
    </>
  );
}
