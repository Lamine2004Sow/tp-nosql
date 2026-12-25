#!/usr/bin/env bash
# TP4 - Partie 1 : CouchDB. Lancer depuis le dossier partie1.
URL=http://admin:admin@localhost:5984

echo "--- 1. GET : le serveur répond"
curl -s -X GET $URL

echo "--- 2. PUT : créer la base films"
curl -s -X PUT $URL/films

echo "--- 3. GET : informations sur la base"
curl -s -X GET $URL/films

echo "--- 4. PUT : ajouter un document avec l'identifiant doc"
curl -s -X PUT $URL/films/doc -d '{"nom": "Sow"}'

echo "--- 5. PUT : même identifiant, donc conflit"
curl -s -X PUT $URL/films/doc -d '{"nom": "Diallo"}'

echo "--- 6. PUT : autre identifiant"
curl -s -X PUT $URL/films/doc1 -d '{"nom": "Diallo"}'

echo "--- 7. PUT : modifier doc en donnant sa version _rev"
REV=$(curl -s $URL/films/doc | grep -o '"_rev":"[^"]*"' | cut -d'"' -f4)
curl -s -X PUT $URL/films/doc -d "{\"_rev\": \"$REV\", \"nom\": \"Sow\", \"prenom\": \"Lamine\"}"

echo "--- 8. POST : ajouter un document depuis un fichier"
curl -s -X POST $URL/films -H "Content-Type: application/json" -d @film.json

echo "--- 9. POST : importer les 278 films"
curl -s -X POST $URL/films/_bulk_docs -H "Content-Type: application/json" -d @../films_couchdb.json | head -n 3

echo "--- 10. GET : nombre de documents"
curl -s $URL/films | grep -o '"doc_count":[0-9]*'

echo "--- 11. GET : lire un film avec son identifiant"
curl -s -X GET $URL/films/movie:11

echo "--- 12. DELETE : supprimer un document"
REV=$(curl -s $URL/films/doc1 | grep -o '"_rev":"[^"]*"' | cut -d'"' -f4)
curl -s -X DELETE "$URL/films/doc1?rev=$REV"
curl -s -X GET $URL/films/doc1

echo "--- 13. DELETE : supprimer la base"
curl -s -X DELETE $URL/films
