import { Text, View } from "react-native";
import { FileText, Image as ImageIcon } from "lucide-react-native";
import Svg, { Circle, Rect } from "react-native-svg";

import { AnimatedPressable } from "@/components/animated-pressable";
import { SheetShell } from "@/components/sheet-shell";
import { useRecentFiles, type RecentFile } from "@/features/chat/recent-files";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * What the chat's paperclip opens (user, 2026-11-29), as a messenger has it:
 * a bottom sheet on Files, with Internal storage to browse the phone and the
 * files recently sent from Khatiyan, and a bar at its foot with Gallery and
 * Files. Gallery opens the Android photo picker, as photo uploads do.
 */
export function AttachSheet({
  onClose,
  onGallery,
  onInternalStorage,
  onRecent,
}: {
  onClose: () => void;
  onGallery: () => void;
  onInternalStorage: () => void;
  onRecent: (file: RecentFile) => void;
}) {
  const { colors, fonts } = useTheme();
  const recent = useRecentFiles();
  // The app's card depth on each card (user, 2026-11-29).
  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderCurve: "continuous" as const, borderRadius: radii.card, borderWidth: 1, ...cardShadow(colors.shadow) };

  return (
    <SheetShell
      footer={
        // Gallery and Files only (user, 2026-11-29), Files chosen.
        <View style={{ ...card, flexDirection: "row", padding: 4 }}>
          <BarItem active={false} icon={ImageIcon} label="Gallery" onPress={onGallery} />
          <BarItem active icon={FileText} label="Files" onPress={() => {}} />
        </View>
      }
      // No cross on this sheet (user, 2026-11-29): a swipe down or back closes it.
      closeHidden
      onClose={onClose}
      size="content"
      title=""
    >
      <View style={{ gap: spacing.md }}>
        <AnimatedPressable accessibilityRole="button" onPress={onInternalStorage} style={{ ...card, alignItems: "center", flexDirection: "row", gap: spacing.md, padding: spacing.md }}>
          <View style={{ alignItems: "center", backgroundColor: "#22C55E", borderRadius: 999, height: 44, justifyContent: "center", width: 44 }}>
            <StorageGlyph />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>Internal storage</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.sans, fontSize: 12.5 }}>Browse your files: PDF, Word, Excel or CSV</Text>
          </View>
        </AnimatedPressable>

        <View style={{ ...card, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 13.5, paddingVertical: spacing.xs }}>Recent files</Text>
          {recent.length === 0 ? (
            // Centred under a file mark, as an empty state (user, 2026-11-29).
            <View style={{ alignItems: "center", gap: spacing.xs, paddingBottom: spacing.md, paddingTop: spacing.sm }}>
              <FileText color={colors.kicker} size={30} strokeWidth={1.8} />
              <Text style={{ color: colors.muted, fontFamily: fonts.sans, fontSize: 12.5, textAlign: "center" }}>
                No recent files
              </Text>
            </View>
          ) : (
            recent.map((file) => (
              <AnimatedPressable
                accessibilityLabel={`Send ${file.name}`}
                accessibilityRole="button"
                key={file.id}
                onPress={() => onRecent(file)}
                style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, paddingVertical: spacing.sm }}
              >
                <TypeTile name={file.name} />
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <Text ellipsizeMode="middle" numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
                    {file.name}
                  </Text>
                  {file.size != null ? (
                    <Text style={{ color: colors.muted, fontFamily: fonts.sans, fontSize: 12 }}>{formatSize(file.size)}</Text>
                  ) : null}
                </View>
              </AnimatedPressable>
            ))
          )}
        </View>
      </View>
    </SheetShell>
  );
}

/** Internal storage's mark, as a messenger draws it: three stacked rows, a dot at each one's start. */
function StorageGlyph() {
  return (
    <Svg height={22} viewBox="0 0 24 24" width={22}>
      {[3, 9.5, 16].map((y) => (
        <Rect fill="#FFFFFF" height={5} key={`row-${y}`} rx={1.6} width={18} x={3} y={y} />
      ))}
      {[5.5, 12, 18.5].map((cy) => (
        <Circle cx={6.2} cy={cy} fill="#22C55E" key={`dot-${cy}`} r={1} />
      ))}
    </Svg>
  );
}

function BarItem({ active, icon: Icon, label, onPress }: { active: boolean; icon: typeof FileText; label: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ alignItems: "center", backgroundColor: active ? colors.primarySoft : "transparent", borderRadius: 12, flex: 1, gap: 2, paddingVertical: spacing.xs + 2 }}
    >
      <Icon color={active ? colors.primary : colors.inkSoft} size={20} strokeWidth={2.2} />
      <Text style={{ color: active ? colors.primary : colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12 }}>{label}</Text>
    </AnimatedPressable>
  );
}

/** A coloured tile with the file's type: red pdf, blue doc, green xls or csv. */
function TypeTile({ name }: { name: string }) {
  const { fonts } = useTheme();
  const extension = (name.includes(".") ? name.split(".").pop() ?? "" : "").toLowerCase();
  const kind = extension === "pdf" ? "pdf" : extension.startsWith("doc") ? "doc" : extension.startsWith("xls") ? "xls" : extension === "csv" ? "csv" : "file";
  const fill = { csv: "#16A34A", doc: "#2563EB", file: "#64748B", pdf: "#EF4444", xls: "#16A34A" }[kind];
  return (
    <View style={{ alignItems: "center", backgroundColor: fill, borderRadius: 10, height: 44, justifyContent: "center", width: 40 }}>
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12 }}>{kind}</Text>
    </View>
  );
}

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
