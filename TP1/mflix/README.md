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
