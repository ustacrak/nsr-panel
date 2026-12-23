#!/usr/bin/env bash
# NSR Panel APK derleyicisi: aapt2 + javac + d8 + zipalign + apksigner (Gradle yok).
# Kullanım:  ./derle.sh [surum] [--debug]
#   surum    : 1.2.3 (verilmezse ../surum.json {"surum":"1.2.3"}, o da yoksa 0.0.0)
#   --debug  : debuggable derleme (WebView uzaktan hata ayıklama); çıktı ../dist/NSR-Panel-debug.apk
# Ortam: ANDROID_HOME, PANEL_HTML, NSR_KEYSTORE, NSR_KEYSTORE_PASS
set -euo pipefail
cd "$(dirname "$0")"
KOK="$PWD"
DIST="$KOK/../dist"
ARA="$KOK/.derleme"

SURUM=""; DEBUG=0
for a in "$@"; do
  case "$a" in
    --debug) DEBUG=1 ;;
    *) SURUM="$a" ;;
  esac
done
if [ -z "$SURUM" ] && [ -f "$KOK/../surum.json" ]; then
  SURUM=$(sed -n 's/.*"surum"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$KOK/../surum.json" | head -n1)
fi
SURUM=${SURUM:-0.0.0}
IFS=. read -r SA SB SC _ <<<"$SURUM"
SA=${SA//[!0-9]/}; SB=${SB//[!0-9]/}; SC=${SC//[!0-9]/}
KOD=$(( ${SA:-0} * 10000 + ${SB:-0} * 100 + ${SC:-0} ))
[ "$KOD" -ge 1 ] || KOD=1

SDK="${ANDROID_HOME:-$HOME/Projeler/kaynak/android-sdk}"
BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -n1)
AJAR="$SDK/platforms/android-35/android.jar"
[ -d "$BT" ] && [ -f "$AJAR" ] || { echo "SDK eksik: $SDK (build-tools + platforms;android-35)"; exit 1; }

# d8/apksigner/keytool için JDK 21 ya da 17; javac için bulunan en yeni JDK (--release 11)
for j in /usr/lib/jvm/java-21-openjdk /usr/lib/jvm/java-17-openjdk "${JAVA_HOME:-}"; do
  [ -n "$j" ] && [ -x "$j/bin/java" ] && { export JAVA_HOME="$j"; break; }
done
JAVAC=$(command -v javac || true)
for j in /usr/lib/jvm/java-*-openjdk; do [ -x "$j/bin/javac" ] && JAVAC="$j/bin/javac"; done
[ -n "$JAVAC" ] || { echo "javac bulunamadi"; exit 1; }

# Panel HTML
PANEL="${PANEL_HTML:-}"
if [ -z "$PANEL" ]; then
  for p in "$DIST/NSR-Panel/NSR Panel.html" "$DIST/Sinav-Yerlesim/sinav-yerlesim.html" "$DIST/Ornek-Okul/sinav-yerlesim.html"; do
    [ -f "$p" ] && { PANEL="$p"; break; }
  done
fi
[ -f "$PANEL" ] || { echo "Panel HTML bulunamadi (../dist/NSR-Panel/NSR Panel.html)"; exit 1; }

# İmza anahtarı (proje dışında)
if [ -n "${NSR_KEYSTORE:-}" ]; then
  KS="$NSR_KEYSTORE"; KSPASS="env:NSR_KEYSTORE_PASS"
else
  IMZA="$HOME/.local/share/nsr-panel/imza"
  KS="$IMZA/nsr.keystore"; PF="$IMZA/parola"
  if [ ! -f "$KS" ]; then
    mkdir -p "$IMZA"; chmod 700 "$IMZA"
    (umask 077; head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$PF")
    "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KS" -storetype PKCS12 -alias nsr \
      -keyalg RSA -keysize 3072 -validity 36500 -dname "CN=NSR Panel, O=NSR" \
      -storepass:file "$PF" -keypass:file "$PF" >/dev/null
    chmod 600 "$KS"
    echo "Yeni imza anahtari uretildi: $KS"
  fi
  KSPASS="file:$PF"
fi

rm -rf "$ARA/apk" "$ARA/sinif" "$ARA/dex" "$ARA/assets" "$ARA/res.zip"
mkdir -p "$ARA"/{apk,sinif,dex,assets}
cp "$PANEL" "$ARA/assets/panel.html"

"$BT/aapt2" compile --dir res -o "$ARA/res.zip"
LINK=(link -o "$ARA/ham.apk" -I "$AJAR" --manifest AndroidManifest.xml
      --min-sdk-version 24 --target-sdk-version 35
      --version-code "$KOD" --version-name "$SURUM" -A "$ARA/assets" "$ARA/res.zip")
[ "$DEBUG" = 1 ] && LINK+=(--debug-mode)
"$BT/aapt2" "${LINK[@]}"

find src -name '*.java' > "$ARA/kaynaklar.txt"
"$JAVAC" --release 11 -Xlint:-options -cp "$AJAR" -d "$ARA/sinif" @"$ARA/kaynaklar.txt"
find "$ARA/sinif" -name '*.class' > "$ARA/siniflar.txt"
"$BT/d8" --lib "$AJAR" --min-api 24 --output "$ARA/dex" $([ "$DEBUG" = 1 ] && echo --debug || echo --release) @"$ARA/siniflar.txt"

cp "$ARA/ham.apk" "$ARA/birlesik.apk"
python3 -I -c 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1],"a"); z.write(sys.argv[2],"classes.dex",zipfile.ZIP_DEFLATED); z.close()' "$ARA/birlesik.apk" "$ARA/dex/classes.dex"

mkdir -p "$DIST"
if [ "$DEBUG" = 1 ]; then CIKTI="$DIST/NSR-Panel-debug.apk"; else CIKTI="$DIST/NSR-Panel.apk"; fi
rm -f "$CIKTI" "$CIKTI.idsig"
"$BT/zipalign" -f -p 4 "$ARA/birlesik.apk" "$ARA/hizali.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "$KSPASS" --out "$CIKTI" "$ARA/hizali.apk"
"$BT/apksigner" verify "$CIKTI"
rm -f "$CIKTI.idsig"
echo "Tamam: $CIKTI  (surum $SURUM, kod $KOD, $(du -h "$CIKTI" | cut -f1))"
