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
scroll_to() {
  # Found means clear of the tab bar that floats over the bottom of the screen.
  local y
  for _ in 1 2 3 4 5 6 7 8; do
    y=$(screen | grep -oP "(text|content-desc)=\"[^\"]*$1[^\"]*\"[^>]*bounds=\"\[\d+,\K\d+" | tail -1)
    [ -n "$y" ] && [ "$y" -lt 1800 ] && return 0
    adb shell input swipe 540 1500 540 1000 400; sleep 1
  done
  return 1
}
texts() { screen | grep -oP '(text|content-desc)="\K[^"]+' | head -60; }
samples() { adb shell cat /data/data/$APP/files/netcheck-samples.log; }
open_app() { adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 >/dev/null; }

adb root >/dev/null; sleep 3; adb wait-for-device
adb install -r "$APK" || fail "Install" "APK did not install"
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS
adb shell pm grant $APP android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant $APP android.permission.ACCESS_FINE_LOCATION
adb shell cmd location set-location-enabled true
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
say "Return" "The app came back with monitoring still on"

# Wi-Fi, then mobile data: each must get its own record.
adb shell svc wifi disable; sleep 25
adb shell svc wifi enable; sleep 25
tap_text "السجل"; sleep 3
scroll_to "شغالة دلوقتي" || fail "Networks" "$(texts)"
NETS=$(texts)
echo "$NETS" | grep -q "AndroidWifi" && echo "$NETS" | grep -q "T-Mobile" || fail "Networks" "$NETS"
say "Networks" "Wi-Fi and mobile data are kept apart"
tap_text "المراقبة"; sleep 2; tap_text "السجل"; sleep 3
scroll_to "تقرير PDF للشركة" || fail "PDF button" "$(texts)"
tap_text "تقرير PDF للشركة"; sleep 12
PDF=$(adb shell "ls -l /data/data/$APP/cache/network-report-*.pdf" | awk '{print $5}')
[ "${PDF:-0}" -gt 3000 ] || fail "PDF" "$(adb shell ls -lR /data/data/$APP/cache | head -30) $(texts) $(crashes)"
adb shell dumpsys activity activities | grep -qE "ResolverActivity|ChooserActivity" || fail "Share sheet" "$(texts) $(crashes)"
say "PDF" "Report of $PDF bytes made, and the share sheet opened"
adb shell input keyevent KEYCODE_BACK; sleep 3

tap_text "الإعدادات"; sleep 3
scroll_to "ضيف الـ Widget" || fail "Widget row" "$(texts)"
tap_text "ضيف الـ Widget"; sleep 6
tap_text "Add to home screen" || tap_text "Add automatically" || tap_text "Add" || fail "Widget dialog" "$(texts)"
sleep 8
adb shell input keyevent KEYCODE_HOME; sleep 10
UI=$(texts)
echo "$UI" | grep -qE "الخط (تمام|بطيء|ضعيف)" || fail "Widget" "$UI $(adb shell dumpsys appwidget | grep -A12 networkcheck | head -40)"
say "Widget" "On the home screen: $(echo "$UI" | grep -A6 -E 'الخط ' | tr '\n' ' ')"
JS=$(crashes)
[ -z "$JS" ] || fail "Errors in log" "$JS"

BEFORE=$(samples | wc -l)
adb reboot; sleep 20; adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 3; done
sleep 60
adb root >/dev/null; sleep 4; adb wait-for-device
adb shell dumpsys activity services $APP | grep -q "isForeground=true" || fail "After reboot" "$(adb shell dumpsys activity services $APP | head -30) $(adb logcat -d | grep -i networkcheck | tail -15)"
AFTER=$(samples | wc -l)
[ "$AFTER" -gt "$BEFORE" ] || fail "After reboot" "$BEFORE then $AFTER samples"
say "Reboot" "Monitoring started again by itself. Last: $(samples | tail -1)"
