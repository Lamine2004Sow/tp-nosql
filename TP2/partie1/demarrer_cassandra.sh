#!/usr/bin/env bash
# Démarre un cluster Cassandra de 3 nœuds (cass1, cass2, cass3) dans un même datacenter dc1.
# cass1 sert de "seed" : les autres nœuds le contactent pour rejoindre l'anneau.
# On démarre les nœuds un par un : Cassandra refuse que deux nœuds rejoignent l'anneau en même temps.
set -euo pipefail

docker network create tp2-cass 2>/dev/null || true

for i in 1 2 3; do
  docker run -d --name "cass$i" --hostname "cass$i" --network tp2-cass \
    -e CASSANDRA_CLUSTER_NAME=tp2 -e CASSANDRA_SEEDS=cass1 \
    -e CASSANDRA_DC=dc1 -e CASSANDRA_ENDPOINT_SNITCH=GossipingPropertyFileSnitch \
    -e MAX_HEAP_SIZE=512M -e HEAP_NEWSIZE=128M \
    cassandra:4.1
  # attendre que le nœud soit "UN" (Up / Normal) avant de lancer le suivant
  until docker exec "cass$i" nodetool status 2>/dev/null | grep -q "^UN.*$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "cass$i")"; do
    sleep 5
  done
  echo "cass$i prêt"
done
