#!/bin/sh
# Starts the routing engine's image and asks it what Bidean will: the roads of a drive, the same
# drive off the toll roads, and a request too big, which it must refuse. Run by `make router` and by
# the workflow before an image is published.
#   router/check.sh <image>
set -eu

image=${1:?Which image? router/check.sh <image>}
name=bidean-router-check
port=5099
# Town halls, more or less: Vitoria-Gasteiz, Amurrio and Bilbao.
vitoria=-2.6727,42.8467
amurrio=-3.0003,43.0522
bilbao=-2.9350,43.2630

cleanup() { docker rm --force "$name" > /dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
# Under the ceilings it has in the stack (compose.yaml).
docker run --detach --name "$name" --memory 768m --cpus 1 --read-only --cap-drop ALL \
	--publish "127.0.0.1:$port:5000" "$image" > /dev/null

for _ in $(seq 1 60); do
	[ "$(docker inspect --format '{{.State.Health.Status}}' "$name")" = healthy ] && break
	sleep 1
done
[ "$(docker inspect --format '{{.State.Health.Status}}' "$name")" = healthy ] || {
	echo "The engine did not become healthy:" >&2
	docker logs "$name" 2>&1 | tail -n 20 >&2
	exit 1
}

ask() { curl --silent --max-time 10 "http://127.0.0.1:$port/$1"; }
# The codes of the roads a drive goes along, in order, each once.
roads() { grep -o '"ref":"[^"]*"' | cut -d'"' -f4 | tr ';' '\n' | sed 's/^ *//; s/ *$//' | awk 'NF && !seen[$0]++' | tr '\n' ' '; }
fail() {
	echo "FAILED: $1" >&2
	exit 1
}

drive=$(ask "route/v1/driving/$vitoria;$amurrio?steps=true&overview=false")
echo "Vitoria-Gasteiz to Amurrio: $(echo "$drive" | roads)"
echo "$drive" | grep -q '"code":"Ok"' || fail "no route between Vitoria-Gasteiz and Amurrio"
echo "$drive" | roads | grep -q 'N-622' || fail "the drive to Amurrio does not take the N-622"
echo "$drive" | grep -q '"data_version":"20' || fail "the answer does not say which day its map is of"
echo "Map of $(echo "$drive" | grep -o '"data_version":"[^"]*"' | cut -d'"' -f4)"

free=$(ask "route/v1/driving/$vitoria;$bilbao?steps=true&overview=false&exclude=toll")
echo "Vitoria-Gasteiz to Bilbao, off the toll roads: $(echo "$free" | roads)"
echo "$free" | grep -q '"code":"Ok"' || fail "no route off the toll roads"
echo "$free" | roads | grep -q 'AP-' && fail "a drive off the toll roads takes one"

both=$(ask "route/v1/driving/$vitoria;$bilbao?steps=true&overview=false&alternatives=2")
echo "$both" | grep -q '"code":"Ok"' || fail "no route when asked for another way too"

many=$(ask "route/v1/driving/$vitoria;$amurrio;$bilbao;$vitoria?overview=false")
echo "$many" | grep -q '"code":"TooBig"' || fail "a request of four places was not refused: $many"

echo "Memory: $(docker stats --no-stream --format '{{.MemUsage}}' "$name")"
echo "The engine answers as Bidean needs."
