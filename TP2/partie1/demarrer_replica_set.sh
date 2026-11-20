#!/usr/bin/env bash
# Démarre 3 serveurs MongoDB (mongo1:27017, mongo2:27018, mongo3:27019) sur un réseau Docker commun,
# chacun lancé avec --replSet rs0 pour qu'ils puissent former un Replica Set.
set -euo pipefail

docker network create tp2-net 2>/dev/null || true

for i in 1 2 3; do
  port=$((27016 + i))
  docker run -d --name "mongo$i" --hostname "mongo$i" --network tp2-net \
    mongo:7 mongod --replSet rs0 --port "$port" --bind_ip_all
done
