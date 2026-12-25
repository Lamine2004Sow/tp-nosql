# TP4 – CouchDB et MapReduce

| Dossier | Contenu |
|---|---|
| `partie1/` | Prise en main de CouchDB |
| `partie2/` | MapReduce avec MongoDB (`TPMapeReduceMongoDB.pdf`) |

## Lancer la partie 1

La commande pour démarrer CouchDB est dans `partie1/README.md`. Ensuite :

```bash
cd partie1
./commandes.sh
```

## Lancer la partie 2

MongoDB et la base `lesfilms` doivent être prêts (voir le TP1). Ensuite :

```bash
docker cp partie2/mapreduce.js tp-nosql-mongo:/tmp/mapreduce.js
docker exec tp-nosql-mongo mongosh --quiet /tmp/mapreduce.js
```
