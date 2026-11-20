# TP1 – Prise en main de MongoDB

| Dossier | Sujet | Base |
|---|---|---|
| `exo1/` | `TP1.pdf` | `lesfilms` (importée depuis `films.json`) |
| `mflix/` | `TPMongoDB.pdf`, parties 1 à 5 | `sample_mflix` |

## Lancer MongoDB

```bash
docker run -d --name tp-nosql-mongo -p 127.0.0.1:27017:27017 mongo:7
```

## Importer les données

```bash
# lesfilms
docker cp films.json tp-nosql-mongo:/tmp/films.json
docker exec tp-nosql-mongo mongoimport --db lesfilms --collection films --file /tmp/films.json --jsonArray

# sample_mflix (archive BSON, donc mongorestore)
curl https://atlas-education.s3.amazonaws.com/sampledata.archive -o sampledata.archive
docker cp sampledata.archive tp-nosql-mongo:/tmp/sampledata.archive
docker exec tp-nosql-mongo mongorestore --archive=/tmp/sampledata.archive --nsInclude='sample_mflix.*'
```

## Exécuter un script

```bash
docker cp exo1/requetes.js tp-nosql-mongo:/tmp/q.js
docker exec tp-nosql-mongo mongosh --quiet /tmp/q.js
```
