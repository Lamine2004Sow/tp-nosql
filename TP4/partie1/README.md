# Partie 1 – Prise en main de CouchDB

Les commandes sont dans `commandes.sh`. Je les ai exécutées sur CouchDB 3.5.4.

## 1. Présentation

CouchDB est une base NoSQL orientée documents, comme MongoDB. Les documents sont en JSON et il n'y a pas de schéma imposé.

On utilise CouchDB avec des requêtes HTTP :

| Verbe | Rôle |
|---|---|
| `GET` | lire |
| `PUT` | créer ou modifier, en donnant l'identifiant |
| `POST` | envoyer des données, par exemple un nouveau document |
| `DELETE` | supprimer |

## 2. Installation

```bash
docker run -d --name tp-nosql-couchdb \
  -e COUCHDB_USER=admin -e COUCHDB_PASSWORD=admin \
  -p 127.0.0.1:5984:5984 \
  -v tp-nosql-couchdb-data:/opt/couchdb/data couchdb:3
```

L'option `-v` garde les données même si on supprime le conteneur. L'interface graphique est sur `http://localhost:5984/_utils`.

Dans la suite, `$URL` vaut `http://admin:admin@localhost:5984`.

```bash
curl -X GET $URL
# {"couchdb":"Welcome","version":"3.5.4",...}
```

Le serveur répond.

## 3. PUT : créer

**Créer la base `films` :**

```bash
curl -X PUT $URL/films
# {"ok":true}
```

**Ajouter un document avec l'identifiant `doc` :**

```bash
curl -X PUT $URL/films/doc -d '{"nom": "Sow"}'
# {"ok":true,"id":"doc","rev":"1-cd43cf3a..."}
```

`rev` est la version du document.

**Utiliser le même identifiant une deuxième fois :**

```bash
curl -X PUT $URL/films/doc -d '{"nom": "Diallo"}'
# {"error":"conflict","reason":"Document update conflict."}
```

Il y a un conflit, car `doc` existe déjà. Avec l'identifiant `doc1`, cela fonctionne.

**Modifier un document :** il faut donner sa version actuelle.

```bash
curl -X PUT $URL/films/doc -d '{"_rev": "1-cd43cf3a...", "nom": "Sow", "prenom": "Lamine"}'
# {"ok":true,"id":"doc","rev":"2-302bbc15..."}
```

La version passe de 1 à 2.

## 4. POST : envoyer des documents

**Ajouter un document depuis un fichier :**

```bash
curl -X POST $URL/films -H "Content-Type: application/json" -d @film.json
# {"ok":true,"id":"dbf29e95485c8576772ac285a6000f86","rev":"1-33593906..."}
```

Je n'ai pas donné d'identifiant, donc CouchDB en a créé un.

**Importer tous les films d'un coup :**

```bash
curl -X POST $URL/films/_bulk_docs -H "Content-Type: application/json" -d @../films_couchdb.json
```

La base contient maintenant 281 documents : les 278 films et mes 3 documents de test.

## 5. GET : lire

```bash
curl -X GET $URL/films
# {"db_name":"films","doc_count":281,...}

curl -X GET $URL/films/movie:11
# {"_id":"movie:11","_rev":"1-c404285f...","title":"La Guerre des étoiles","year":1977,...}
```

La première commande donne des informations sur la base. La deuxième lit un film grâce à son identifiant.

## 6. DELETE : supprimer

```bash
curl -X DELETE "$URL/films/doc1?rev=1-37e3f49a..."
# {"ok":true,"id":"doc1","rev":"2-a7ac381a..."}

curl -X GET $URL/films/doc1
# {"error":"not_found","reason":"deleted"}

curl -X DELETE $URL/films
# {"ok":true}
```

Pour supprimer un document, il faut donner sa version. La dernière commande supprime toute la base.

## 7. Bilan

CouchDB est simple à utiliser, car il suffit de connaître les verbes HTTP. Un film et ses acteurs sont dans un seul document, donc on lit tout d'un coup. L'inconvénient est que les informations d'un acteur sont répétées dans plusieurs films, ce qui peut créer des incohérences.
