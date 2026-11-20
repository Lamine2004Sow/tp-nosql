# TP MongoDB – base `sample_mflix`

Un script par partie (`partie1.js` à `partie5.js`). Résultats obtenus sur la collection `movies` (21 349 films).

## Partie 1 – Filtrer et projeter

| # | Requête | Résultat |
|---|---|---|
| 1 | `find({year: {$gte: 2015}}).limit(5)` | Jurassic World, The Stanford Prison Experiment, Ex Machina, Ant-Man, The Danish Girl |
| 2 | `find({genres: "Comedy"})` | 6 532 films |
| 3 | `find({year: {$gte: 2000, $lte: 2005}}, {title: 1, year: 1})` | 3 809 films |
| 4 | `find({genres: {$all: ["Drama", "Romance"]}})` | 2 297 films |
| 5 | `find({rated: {$exists: false}})` | 9 894 films |

- `genres: "Comedy"` suffit sur un tableau : MongoDB teste chaque élément.
- `$all` exige les deux genres ; `$in` en demanderait un seul des deux.
- Dans les projections, l'ordre des champs affichés peut varier d'un document à l'autre : il suit l'ordre stocké dans le document.

## Partie 2 – Agrégation

| # | Pipeline | Résultat |
|---|---|---|
| 6 | `$group` par `$year`, `$sum: 1`, tri par année | 1896 : 2 films, 1903 : 1, 1909 : 1… |
| 7 | `$unwind` genres, `$avg` de `imdb.rating` | Film-Noir 7,40 ; Short 7,38 ; Documentary 7,37… |
| 8 | `$unwind` countries, `$sum: 1` | USA 10 921 ; UK 2 652 ; France 2 647 ; Germany 1 494… |
| 9 | `$unwind` directors, `$sum: 1`, `$limit: 5` | Woody Allen 40 ; Martin Scorsese 32 ; Takashi Miike 31 ; Sidney Lumet 29 ; John Ford 29 |
| 10 | `$sort` sur `imdb.rating`, `$project` | Band of Brothers 9,6 ; Planet Earth 9,5 ; The Civil War 9,4… |

- `$unwind` crée un document par élément du tableau : un film à 3 genres compte dans 3 groupes.
- `$avg` ignore les valeurs non numériques, donc les films sans note ne faussent pas la moyenne.
- **Q10.** Certains films ont `imdb.rating: ""`. En tri décroissant, une chaîne passe avant un nombre dans l'ordre BSON : sans filtre, ces films sortent en tête. J'ajoute donc `$match: {"imdb.rating": {$type: "number"}}` avant le tri.
- Des doublons apparaissent (The Shawshank Redemption deux fois) : ils viennent du jeu de données.

## Partie 3 – Mises à jour

| # | Requête | Résultat |
|---|---|---|
| 11 | `updateOne({title: "Jaws"}, {$set: {etat: "culte"}})` | 1 modifié, Jaws a `etat: "culte"` |
| 12 | `updateOne({title: "Inception"}, {$inc: {"imdb.votes": 100}})` | votes : 1 294 646 → 1 294 746 |
| 13 | `updateMany({}, {$unset: {poster: ""}})` | 21 349 trouvés, 18 044 modifiés, plus aucun `poster` |
| 14 | `updateOne({title: "Titanic", year: 1997}, {$set: {directors: ["James Cameron"]}})` | 1 trouvé, 0 modifié |

- **Q13.** `matchedCount` (21 349) ≠ `modifiedCount` (18 044) : 3 305 films n'avaient pas de `poster`, il n'y avait rien à retirer.
- **Q14.** La base contient deux « Titanic » (1996 et 1997). Avec le seul titre, `updateOne` aurait modifié le premier trouvé, le téléfilm de 1996. J'ajoute donc l'année. Le film de 1997 avait déjà `["James Cameron"]`, d'où `modifiedCount: 0`.
- `$inc` n'est pas idempotent : relancer le script ajoute encore 100 votes.
