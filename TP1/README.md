# TP1 – Exemples de systèmes NoSQL : clé-valeur (Redis) et documents (MongoDB)

| Dossier | Partie du sujet | Outil / base |
|---|---|---|
| `partie1/` | Partie 1 – installer et utiliser Redis, le situer parmi les familles NoSQL | Redis |
| `partie2/` | Partie 2 – Prise en main de MongoDB N°1 (`TP1.pdf`) | MongoDB, base `lesfilms` (`films.json`) |
| `partie3/` | Partie 3 – Prise en main de MongoDB N°2 (`TPMongoDB.pdf`) | MongoDB, base `sample_mflix` |

## Lancer les serveurs (Docker)

```bash
docker run -d --name tp-nosql-redis -p 127.0.0.1:6379:6379 redis:7
docker run -d --name tp-nosql-mongo -p 127.0.0.1:27017:27017 mongo:7
```

## Importer les données MongoDB

```bash
# lesfilms (partie 2)
docker cp films.json tp-nosql-mongo:/tmp/films.json
docker exec tp-nosql-mongo mongoimport --db lesfilms --collection films --file /tmp/films.json --jsonArray

# sample_mflix (partie 3) : archive BSON, donc mongorestore
curl https://atlas-education.s3.amazonaws.com/sampledata.archive -o sampledata.archive
docker cp sampledata.archive tp-nosql-mongo:/tmp/sampledata.archive
docker exec tp-nosql-mongo mongorestore --archive=/tmp/sampledata.archive --nsInclude='sample_mflix.*'
```

## Exécuter un script

```bash
# MongoDB
docker cp partie2/requetes.js tp-nosql-mongo:/tmp/q.js
docker exec tp-nosql-mongo mongosh --quiet /tmp/q.js

# Redis
docker exec -i tp-nosql-redis redis-cli < partie1/commandes.redis
```
