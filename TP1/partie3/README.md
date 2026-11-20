# Partie 3 – Prise en main de MongoDB N°2 (base `sample_mflix`)

Sujet : `TPMongoDB.pdf`, découpé en 5 sections. Un script par section (`1_filtrer.js` à `5_indexation.js`). Résultats obtenus sur la collection `movies` (21 349 films).

## Section 1 – Filtrer et projeter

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

## Section 2 – Agrégation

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

## Section 3 – Mises à jour

| # | Requête | Résultat |
|---|---|---|
| 11 | `updateOne({title: "Jaws"}, {$set: {etat: "culte"}})` | 1 modifié, Jaws a `etat: "culte"` |
| 12 | `updateOne({title: "Inception"}, {$inc: {"imdb.votes": 100}})` | votes : 1 294 646 → 1 294 746 |
| 13 | `updateMany({}, {$unset: {poster: ""}})` | 21 349 trouvés, 18 044 modifiés, plus aucun `poster` |
| 14 | `updateOne({title: "Titanic", year: 1997}, {$set: {directors: ["James Cameron"]}})` | 1 trouvé, 0 modifié |

- **Q13.** `matchedCount` (21 349) ≠ `modifiedCount` (18 044) : 3 305 films n'avaient pas de `poster`, il n'y avait rien à retirer.
- **Q14.** La base contient deux « Titanic » (1996 et 1997). Avec le seul titre, `updateOne` aurait modifié le premier trouvé, le téléfilm de 1996. J'ajoute donc l'année. Le film de 1997 avait déjà `["James Cameron"]`, d'où `modifiedCount: 0`.
- `$inc` n'est pas idempotent : relancer le script ajoute encore 100 votes.

## Section 4 – Requêtes complexes

**Q15 – meilleur film par décennie.** Je trie d'abord par note décroissante, puis je prends le titre avec `$first` dans le `$group`. La requête du sujet (`$max`) donne la note mais pas le film.

| Décennie | Note | Film |
|---|---|---|
| 1890 | 5,9 | The Kiss |
| 1900 | 7,4 | The Great Train Robbery |
| 1910 | 7,6 | The Perils of Pauline |
| 1920 | 8,3 | One Week |
| 1930 | 8,6 | City Lights |
| 1940 | 8,6 | Casablanca |
| 1950 | 8,6 | Rear Window |
| 1960 | 8,8 | Father of a Soldier |
| 1970 | 9,2 | The Godfather |
| 1980 | 9,3 | Cosmos |
| 1990 | 9,4 | The Civil War |
| 2000 | 9,6 | Band of Brothers |
| 2010 | 9,4 | A Brave Heart: The Lizzie Velasquez Story |

En cas d'égalité de note, `$first` garde l'un des films à égalité.

| # | Requête | Résultat |
|---|---|---|
| 16 | `find({title: /^Star/})` | 51 films (Stars, Star!, Stardust, Star Wars: Episode IV…) |
| 17 | `$where`, `$expr` + `$size`, `"genres.2": {$exists: true}` | 8 696 films avec les trois écritures |
| 18 | `find({directors: "Christopher Nolan"})` | 9 films, de Following (1998) à Interstellar (2014) ; meilleure note : The Dark Knight (9,0) |

- **Q16.** Une regex ancrée par `^` peut utiliser un index sur `title`, contrairement à une regex non ancrée.
- **Q17.** `countDocuments` refuse `$where` (`$where is not allowed in this context`), car il passe par une agrégation : je compte donc le résultat de `find()`. `$where` exécute du JavaScript pour chaque document ; `$expr` + `$size` ou `"genres.2"` (le 3ᵉ élément existe) donnent le même résultat sans JavaScript. Le `$ifNull` évite une erreur sur les films sans `genres`.

## Section 5 – Indexation

Requête testée : `db.movies.find({year: 1995}).explain("executionStats")` (372 films).

| Situation | Étape | Clés examinées | Documents examinés | Temps |
|---|---|---|---|---|
| Sans index | `COLLSCAN` | 0 | 21 349 | 12 ms |
| Index `{year: 1}` | `IXSCAN` | 372 | 372 | 1 ms |
| Index composé `{year: 1, "imdb.rating": -1}` | `IXSCAN` | 372 | 372 | 1 ms |

- Sans index, MongoDB lit toute la collection (`COLLSCAN`). Avec l'index, il ne lit que les 372 documents qui correspondent.
- `getIndexes()` montre aussi `_id_` (créé d'office) et un index texte fourni avec `sample_mflix`.
- L'index composé sert encore pour un filtre sur `year` seul, car `year` est son premier champ (préfixe). Il sert aussi pour `find({year: 1995}).sort({"imdb.rating": -1})` sans tri en mémoire. Un filtre sur `imdb.rating` seul ne pourrait pas l'utiliser.
- Les temps varient d'une exécution à l'autre ; le nombre de documents examinés est l'indicateur fiable.
