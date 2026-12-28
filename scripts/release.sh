#!/usr/bin/env bash
# Puts a built file on the GitHub release of the version in app.json, replacing an older copy.
set -eu
FILE=$1
TAG="v$(node -p "require('./app.json').expo.version")"
if ! gh release view "$TAG" >/dev/null 2>&1; then
  # The other platform's build may create it at the same moment.
  gh release create "$TAG" --target "$GITHUB_SHA" --title "Network Check $TAG" --notes "Android: نزّل network-check.apk وثبّته على الموبايل.

iPhone: ملف network-check-unsigned.ipa من غير توقيع، ولازم يتوقّع بحساب Apple قبل التثبيت." || gh release view "$TAG" >/dev/null
fi
gh release upload "$TAG" "$FILE" --clobber
