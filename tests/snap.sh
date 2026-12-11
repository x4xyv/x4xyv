#!/bin/bash
# ينسخ الواجهة والقواعد والاختبارات إلى مجلد جديد ثم يشغّل run.sh هناك،
# فيكمل التعديل على المستودع أثناء الاختبار دون أن يختلط ما يُختبر.
# الاستعمال: tests/snap.sh ops new native   (المجلد في SNAP_ROOT، الافتراضي /tmp)
set -e
R=$(cd "$(dirname "$0")/.." && pwd); D=$(mktemp -d "${SNAP_ROOT:-/tmp}/madar-snap.XXXXXX")
mkdir -p "$D/tests"
cp -r "$R/public" "$D/public"
cp "$R/firestore.rules" "$R/firebase.json" "$D/"
cp "$R"/tests/*.mjs "$R"/tests/*.sh "$R"/tests/package.json "$D/tests/"
ln -s "$(readlink -f "$R/tests/node_modules")" "$D/tests/node_modules"
echo "snapshot: $D"
exec "$D/tests/run.sh" "$@"
