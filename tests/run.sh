#!/bin/bash
# يشغّل اختبارات مدار على محاكي Firestore المحلي بالقواعد الحالية.
# الاستعمال: tests/run.sh [ops|new|native|ui|ui2|ui3|ui4|e2e ...]
# المحاكي: firebase emulators:start --only firestore,auth --project x4xyv-b2abb
cd "$(dirname "$0")"; R=$(cd .. && pwd); H=http://127.0.0.1:8080; P=x4xyv-b2abb
python3 -c "import json,sys;print(json.dumps({'rules':{'files':[{'name':'firestore.rules','content':open(sys.argv[1]).read()}]}}))" "$R/firestore.rules" > /tmp/madar-rules.json
curl -s -m 60 -X PUT -H 'Content-Type: application/json' --data-binary @/tmp/madar-rules.json "$H/emulator/v1/projects/$P:securityRules" > /tmp/madar-rules.out; grep -qi '"error"' /tmp/madar-rules.out && { echo "rules upload failed:"; head -c 2000 /tmp/madar-rules.out; exit 1; }
rc=0
for t in "${@:-ops}"; do
  curl -s -m 30 -X DELETE "$H/emulator/v1/projects/$P/databases/(default)/documents" >/dev/null
  curl -s -m 30 -X DELETE "http://127.0.0.1:9099/emulator/v1/projects/$P/accounts" >/dev/null
  echo "== $t"
  case $t in ui*|native|seed) L=${LOG:-/tmp/madar-$t.log}; : > "$L"
    APP_JS=$R/public/js PUB=$R/public LOG=$L timeout 2400 node --no-warnings $t.test.mjs; grep -a -v '^ok' "$L" ;;
    *) APP_JS=$R/public/js PUB=$R/public timeout 600 node --no-warnings --import ./reg.mjs $t.test.mjs ;; esac 2>&1 | grep -v "GrpcConnection RPC\|^$\|@firebase/firestore"
  [ "${PIPESTATUS[0]}" = 0 ] || rc=1
done
exit $rc
