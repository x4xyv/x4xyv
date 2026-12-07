#!/bin/sh
# ينشئ مفتاح توقيع تطبيق أندرويد مرة واحدة، خارج المستودع.
# الاستعمال: sh scripts/make-key.sh [المجلد]
# احتفظ بنسخة من المجلد في مكان آمن: من يفقد المفتاح لا يستطيع تحديث التطبيق المثبّت عند الطلاب.
set -eu
umask 077
out=${1:-$HOME/madar-key}
repo=$(cd "$(dirname "$0")/.." && pwd)
if [ -e "$out/madar.p12" ]; then echo "المفتاح موجود في $out ولم أغيّره." >&2; exit 1; fi
mkdir -p "$out"; out=$(cd "$out" && pwd)
case "$out/" in "$repo"/*) echo "اختر مجلداً خارج المستودع، فالمستودع عام." >&2; exit 1;; esac
openssl rand -hex 24 | tr -d '\n' > "$out/password.txt"
openssl req -x509 -newkey rsa:4096 -sha256 -days 18250 -nodes -subj "/CN=Madar" -keyout "$out/key.pem" -out "$out/cert.pem" 2> /dev/null
openssl pkcs12 -export -name madar -inkey "$out/key.pem" -in "$out/cert.pem" -out "$out/madar.p12" -passout "file:$out/password.txt"
base64 < "$out/madar.p12" | tr -d '\n' > "$out/madar.p12.base64.txt"
rm "$out/key.pem"
echo "تم. في GitHub: Settings ← Secrets and variables ← Actions ← New repository secret"
echo "  MADAR_KEYSTORE_BASE64    محتوى $out/madar.p12.base64.txt"
echo "  MADAR_KEYSTORE_PASSWORD  محتوى $out/password.txt"
