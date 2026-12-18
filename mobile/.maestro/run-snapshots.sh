#!/usr/bin/env bash
# Runs every Maestro flow of one app on the booted emulator and collects PNGs in $SNAP_OUT.
# Env: APP (customer|business), APP_ID, SNAP_OUT, RUNNER_TEMP; optional STAGING_TESTER_EMAIL/PASSWORD.
# A failing flow never stops the run: whatever screenshots were taken before it failed are kept,
# and Maestro's own failure screenshot goes to $SNAP_OUT/_debug/<flow>/ (not for the logged-in pass).
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FLOWS="$ROOT/.maestro/snapshots/$APP"
export PATH="$HOME/.maestro/bin:$PATH"
mkdir -p "$SNAP_OUT/_debug"

adb wait-for-device
adb shell input keyevent 82 || true
# Arabic device, like the target audience (the apps default to Arabic anyway).
adb install -r -t "$RUNNER_TEMP/app.apk"
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true

# The software-rendered emulator is slow right after boot: hide ANR dialogs (they end up in screenshots) and let it settle.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
adb shell input keyevent KEYCODE_HOME || true
sleep 45

pass=0; fail=0
run_flow() { # file, debug(yes|no)
  local f="$1" dbg="$2" name; name="$(basename "$f" .yaml)"
  echo "::group::flow $APP/$name"
  local args=(test)
  [ "$dbg" = yes ] && args+=(--test-output-dir "$SNAP_OUT/_debug/$name")
  # Screenshots land in the working directory.
  if (cd "$SNAP_OUT" && timeout 600 maestro "${args[@]}" "$f"); then pass=$((pass+1)); echo "flow $name: ok"
  else fail=$((fail+1)); echo "::warning title=Flow failed::$APP/$name"; fi
  echo "::endgroup::"
}

for f in "$FLOWS"/*.yaml; do run_flow "$f" yes; done

# With --test-output-dir Maestro keeps screenshots under the output dir: flatten them next to the other PNGs.
find "$SNAP_OUT/_debug" -path '*/takeScreenshot/*.png' -exec cp {} "$SNAP_OUT/" \;

# Copied before the logged-in pass: those runs record the typed credentials in their logs.
cp -r "$HOME/.maestro/tests" "$SNAP_OUT/_debug/maestro-tests" 2>/dev/null || true
rm -rf "$HOME/.maestro/tests"

if [ -d "$FLOWS/auth" ]; then
  if [ -n "${STAGING_TESTER_EMAIL:-}" ] && [ -n "${STAGING_TESTER_PASSWORD:-}" ]; then
    echo "Logged-in pass (credentials from secrets, not printed)."
    for f in "$FLOWS"/auth/*.yaml; do
      name="$(basename "$f" .yaml)"
      echo "::group::flow $APP/auth/$name"
      # Credentials go in as environment, never as arguments; no debug output (it would hold the typed text).
      if (cd "$SNAP_OUT" && MAESTRO_EMAIL="$STAGING_TESTER_EMAIL" MAESTRO_PASSWORD="$STAGING_TESTER_PASSWORD" timeout 600 maestro test "$f" >/dev/null 2>&1); then pass=$((pass+1)); echo "flow $name: ok"
      else fail=$((fail+1)); echo "::warning title=Flow failed::$APP/auth/$name"; fi
      echo "::endgroup::"
    done
  else
    echo "::notice title=Logged-in pass skipped::STAGING_TESTER_EMAIL / STAGING_TESTER_PASSWORD secrets not set."
  fi
fi

rm -rf "$HOME/.maestro/tests"
adb exec-out screencap -p > "$SNAP_OUT/_final-state.png" 2>/dev/null || true

echo "flows ok: $pass, failed: $fail"
echo "PNGs:"; ls "$SNAP_OUT"/*.png 2>/dev/null | wc -l
# Succeed if at least one real screenshot exists; the workflow's artifact step reports the rest.
[ "$(ls "$SNAP_OUT"/[0-9]*.png 2>/dev/null | wc -l)" -gt 0 ]
