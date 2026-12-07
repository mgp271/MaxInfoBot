#!/bin/sh
# MAX health check: sends "hello" through the real REST channel on loopback and
# expects MAX's greeting. On failure it logs to the journal and restarts both services.
# Runs as root from max-healthcheck.timer. Exit 0 = healthy.
set -u
URL="http://127.0.0.1:5005/webhooks/rest/webhook"

# Do not interfere while systemd is still starting the services (model load).
for unit in max-actions max-rasa; do
    state=$(systemctl show -p ActiveState --value "$unit")
    [ "$state" = "activating" ] && exit 0
done

resp=$(curl -fsS -m 15 -H 'Content-Type: application/json' \
    -d '{"sender":"healthcheck","message":"hello"}' "$URL" 2>&1)
if printf '%s' "$resp" | grep -qi "max"; then
    exit 0
fi

logger -t max-health "MAX health check failed (${resp:-no response}); restarting services"
systemctl restart max-actions.service max-rasa.service
exit 1
