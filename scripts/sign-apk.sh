#!/bin/sh
# يوقّع APK بمفتاح مدار الدائم على هذا الجهاز، فلا يغادره المفتاح. يحتاج Java 17 فأحدث.
# يُستعمل حين لا يكون المفتاح في أسرار GitHub: ابنِ APK من Actions، ثم وقّعه هنا.
# الاستعمال: sh scripts/sign-apk.sh in.apk out.apk [مجلد المفتاح، الافتراضي ~/madar-key]
set -eu
[ $# -ge 2 ] || { echo "الاستعمال: sh scripts/sign-apk.sh in.apk out.apk [مجلد المفتاح]" >&2; exit 2; }
in=$1; out=$2; key=${3:-$HOME/madar-key}
dir=$(cd "$(dirname "$0")" && pwd); tools=${MADAR_TOOLS:-$HOME/madar-tools}
# مكتبة التوقيع الرسمية من Google، بنسخة وبصمة ثابتتين
v=9.5.3; sha=7ae2e5980c77d853e3513074ee7c822bbdcdcde1668889d17faa7fe8bc8aa821; jar=$tools/apksig-$v.jar
if [ ! -f "$jar" ]; then
  mkdir -p "$tools"
  curl -fsSL -o "$jar.part" "https://dl.google.com/android/maven2/com/android/tools/build/apksig/$v/apksig-$v.jar"
  echo "$sha  $jar.part" | sha256sum -c - > /dev/null || { rm -f "$jar.part"; echo "بصمة apksig لا تطابق" >&2; exit 1; }
  mv "$jar.part" "$jar"
fi
java -cp "$jar" "$dir/Sign.java" "$in" "$out" "$key/madar.p12" "$key/password.txt"
