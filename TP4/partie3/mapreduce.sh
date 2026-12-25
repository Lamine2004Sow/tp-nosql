#!/usr/bin/env bash
# TP4 - Partie 3 : MapReduce avec CouchDB. Lancer depuis le dossier partie3.
URL=http://admin:admin@localhost:5984
JSON="Content-Type: application/json"

# Créer la base et importer les films
curl -s -X PUT $URL/films
curl -s -X POST $URL/films/_bulk_docs -H "$JSON" -d @../films_couchdb.json > /dev/null

# Créer les deux vues
curl -s -X PUT $URL/films/_design/stats -H "$JSON" -d @vues.json

echo "--- 1. Films par année : map seul"
curl -s "$URL/films/_design/stats/_view/par_annee?reduce=false&limit=5"

echo "--- 2. Films par année : map et reduce"
curl -s "$URL/films/_design/stats/_view/par_annee?group=true&limit=5"

echo "--- 3. Films par acteur : map seul, pour Harrison Ford"
curl -s -G "$URL/films/_design/stats/_view/par_acteur" -d reduce=false -d limit=3 --data-urlencode 'key="Harrison Ford"'

echo "--- 4. Films par acteur : map et reduce, pour Harrison Ford"
curl -s -G "$URL/films/_design/stats/_view/par_acteur" -d group=true --data-urlencode 'key="Harrison Ford"'
