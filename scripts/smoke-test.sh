#!/usr/bin/env bash
# Opens the release APK on an emulator, starts monitoring, leaves the app, and checks that the
# background service keeps measuring. Results show as annotations on the run.
set -u
APP=com.ibrahimadel.networkcheck
APK=$(ls android/app/build/outputs/apk/release/*.apk | head -1)

say() { echo "::notice title=$1::$2"; }
fail() {
  echo "::error title=$1::$(printf '%s' "${2:-}" | tail -c 3500 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
  exit 1
}
crashes() { adb logcat -d -s AndroidRuntime:E ReactNativeJS:E | grep -vE '^-----' | tail -40; }
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml; }
tap_text() {
  local b
  b=$(screen | grep -oP "(text|content-desc)=\"[^\"]*$1[^\"]*\"[^>]*bounds=\"\K[^\"]+" | tail -1) # the tab bar comes last
  [ -n "$b" ] || return 1
  adb shell input tap $(echo "$b" | tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')
}

# Waits up to a minute for a text, and closes "isn't responding" dialogs of the emulator itself.
wait_text() {
  for _ in $(seq 1 12); do
    local ui; ui=$(screen)
    echo "$ui" | grep -q "$1" && return 0
    if echo "$ui" | grep -q "Launcher isn\|System UI isn"; then
      tap_text "Wait"
      open_app
    fi
    sleep 5
  done
  return 1
}
open_app() { adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 >/dev/null; }

adb root >/dev/null; sleep 3; adb wait-for-device
adb install -r "$APK" || fail "Install" "APK did not install"
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS
adb shell settings put global hide_error_dialogs 1
sleep 20
adb logcat -c
open_app
sleep 10
wait_text "ابدأ المراقبة"
[ -n "$(adb shell pidof $APP)" ] || fail "Crashed on launch" "$(crashes)"
UI=$(screen)
echo "$UI" | grep -q "ابدأ المراقبة" || fail "First screen" "$(crashes) $(echo "$UI" | grep -oP '(text|content-desc)="\K[^"]+' | head -40)"
say "Launch" "The app opened and shows the first screen"

for tab in السجل الفحص الإعدادات المراقبة; do
  tap_text "$tab" || fail "Tab" "$tab not found"
  sleep 3
  [ -n "$(adb shell pidof $APP)" ] || fail "Crashed on $tab" "$(crashes)"
done
say "Tabs" "All four screens open"

tap_text "ابدأ المراقبة" || fail "Start button" "$(screen | grep -oP '(text|content-desc)="\K[^"]+' | head -40)"
sleep 12
adb shell dumpsys activity services $APP | grep -q "isForeground=true" || fail "Service" "$(adb shell dumpsys activity services $APP) $(crashes)"
adb shell input keyevent KEYCODE_HOME
sleep 40
LOG=$(adb shell cat /data/data/$APP/files/netcheck-samples.log)
LINES=$(echo "$LOG" | grep -c ',')
[ "$LINES" -ge 4 ] || fail "Background" "only $LINES samples: $LOG $(crashes)"
say "Background" "$LINES measurements while the app was not on screen. Last: $(echo "$LOG" | tail -1)"

open_app
wait_text "إيقاف المراقبة" || fail "Return" "$(crashes)"
JS=$(crashes)
[ -z "$JS" ] || fail "Errors in log" "$JS"
say "Return" "The app came back with monitoring still on and no errors"
