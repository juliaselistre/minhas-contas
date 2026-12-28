set -e
cd "$(dirname "$0")"; J=/usr/lib/android-sdk/platforms/android-23/android.jar; rm -rf out; mkdir -p out/gen out/cls
aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -I $J
javac -nowarn -Xlint:-options --release 8 -cp $J -d out/cls $(find src out/gen -name '*.java') 2>&1 | grep -v JAVA_TOOL || true
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/cls 2>&1 | grep -v JAVA_TOOL || true
aapt package -f -M AndroidManifest.xml -S res -I $J -0 arsc -F out/a.apk
(cd out && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 out/a.apk out/b.apk; ls -la out
