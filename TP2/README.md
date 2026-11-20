# TP2 – Réplication et tolérance aux pannes avec MongoDB et Cassandra

| Dossier | Partie du sujet |
|---|---|
| `partie1/` | Partie 1 – reproduire et expliquer les manipulations : principe de la réplication, maître-esclave, Replica Set MongoDB, réplication Cassandra |
| `partie2/` | Partie 2 – réponses aux questions de `TPRéplicationMongoDB.pdf` |

## Lancer l'environnement

```bash
cd partie1
./demarrer_replica_set.sh                         # mongo1, mongo2, mongo3 (--replSet rs0)
docker exec -it mongo1 mongosh --port 27017       # puis rs.initiate(...) : voir partie1/README.md

./demarrer_cassandra.sh                           # cass1, cass2, cass3
docker exec -i cass1 cqlsh < cassandra.cql
```

## Tout arrêter et supprimer

```bash
docker rm -f mongo1 mongo2 mongo3 mongo4 mongo5 cass1 cass2 cass3
docker network rm tp2-net tp2-cass
```
