#!/usr/bin/env bash
# TP3 : démarre un config server, deux shards et un routeur mongos.
set -euo pipefail

docker network create tp3-net 2>/dev/null || true

# Config server
docker run -d --name tp3-config --hostname tp3-config --network tp3-net \
  mongo:7 mongod --configsvr --replSet replicaconfig --port 27019 --bind_ip_all

# Deux shards
docker run -d --name tp3-shard1 --hostname tp3-shard1 --network tp3-net \
  mongo:7 mongod --shardsvr --replSet replicashard1 --port 20004 --bind_ip_all
docker run -d --name tp3-shard2 --hostname tp3-shard2 --network tp3-net \
  mongo:7 mongod --shardsvr --replSet replicashard2 --port 20005 --bind_ip_all

# Attendre qu'un serveur réponde
attendre() {
  until docker exec "$1" mongosh --quiet --port "$2" --eval 'db.runCommand({ping: 1})' >/dev/null 2>&1; do sleep 1; done
}
attendre tp3-config 27019
attendre tp3-shard1 20004
attendre tp3-shard2 20005

# Initialiser les trois replica sets (un seul membre chacun)
docker exec tp3-config mongosh --quiet --port 27019 --eval \
  'rs.initiate({_id: "replicaconfig", configsvr: true, members: [{_id: 0, host: "tp3-config:27019"}]})'
docker exec tp3-shard1 mongosh --quiet --port 20004 --eval \
  'rs.initiate({_id: "replicashard1", members: [{_id: 0, host: "tp3-shard1:20004"}]})'
docker exec tp3-shard2 mongosh --quiet --port 20005 --eval \
  'rs.initiate({_id: "replicashard2", members: [{_id: 0, host: "tp3-shard2:20005"}]})'

# Routeur
docker run -d --name tp3-mongos --hostname tp3-mongos --network tp3-net -p 127.0.0.1:27017:27017 \
  mongo:7 mongos --configdb replicaconfig/tp3-config:27019 --port 27017 --bind_ip_all
attendre tp3-mongos 27017
echo "Cluster prêt"
