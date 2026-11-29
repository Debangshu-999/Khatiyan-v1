import type { ReactNode } from "react";

import { AppSwitch } from "@/components/app-switch";

/**
 * A switch with a picture on its knob. Since 2026-11-28 (user: every toggle is
 * Account settings' kind, keeping its icon) it is the app's one switch,
 * {@link AppSwitch}, with the caller's picture on the knob. `raised` is kept so
 * no caller had to change, and no longer alters anything.
 */
export function IconSwitch({
  accessibilityLabel,
  busy,
  disabled,
  enabled,
  onChange,
  renderIcon,
}: {
  accessibilityLabel: string;
  busy: boolean;
  disabled?: boolean;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  raised?: boolean;
  renderIcon: (color: string) => ReactNode;
}) {
  return (
    <AppSwitch
      accessibilityLabel={accessibilityLabel}
      disabled={busy || Boolean(disabled)}
      onChange={onChange}
      renderIcon={renderIcon}
      value={enabled}
    />
  );
}
