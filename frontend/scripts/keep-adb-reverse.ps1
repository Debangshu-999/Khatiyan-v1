# Keeps the phone's USB tunnels to the backend (8080) and Metro (8081) alive.
#
# adb reverse rules die every time the USB link drops, and on this phone and
# cable the link flaps several times a minute (seen 2026-11-27 in logcat:
# USB_STATE DISCONNECTED/CONNECTED pairs seconds apart). This re-adds them
# whenever they are missing. Leave it running in a terminal tab, Ctrl+C stops it.
$ports = 8080, 8081
Write-Host "Watching adb reverse for ports $($ports -join ', '). Ctrl+C to stop."
while ($true) {
  $state = (adb get-state 2>$null)
  if ($state -eq "device") {
    $list = (adb reverse --list 2>$null) -join "`n"
    foreach ($port in $ports) {
      if ($list -notmatch "tcp:$port tcp:$port") {
        adb reverse "tcp:$port" "tcp:$port" | Out-Null
        Write-Host "$(Get-Date -Format HH:mm:ss) re-added tcp:$port"
      }
    }
  }
  Start-Sleep -Seconds 2
}
