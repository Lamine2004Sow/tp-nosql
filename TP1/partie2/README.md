# Partie 2 – MongoDB N°1 (base `lesfilms`)

Sujet : `TP1.pdf`. Les requêtes complètes sont dans `requetes.js`. La base contient 278 films.

| # | Requête | Résultat |
|---|---|---|
| 1 | `countDocuments()` | 278 films |
| 2 | `findOne()` | un film avec titre, année, genre, résumé, pays, réalisateur, acteurs et notes |
| 3 | `find({genre: "Action"})` | la liste des films d'action |
| 4 | `countDocuments({genre: "Action"})` | 36 films |
| 5 | `find({genre: "Action", country: "FR"})` | L'Homme de Rio, Nikita, Les tontons flingueurs |
| 6 | Q5 avec `year: 1963` | Les tontons flingueurs |
| 7 | Q5 avec `{grades: 0}` | les 3 films sans les notes |
| 8 | Q5 avec `{grades: 0, _id: 0}` | les 3 films sans les notes ni l'identifiant |
| 9 | Q5 avec `{_id: 0, title: 1, grades: 1}` | le titre et les notes |
| 10 | `"grades.note": {$gt: 10}` | les 3 films |
| 11 | `grades: {$not: {$elemMatch: {note: {$lte: 10}}}}` | Nikita, Les tontons flingueurs |
| 12 | `distinct("genre")` | 22 genres |
| 13 | `distinct("grades.grade")` | A, B, C, D, E, F |
| 14 | `"actors._id": {$in: [...]}` | aucun film |
| 15 | `summary` absent, vide ou `null` | Star Wars, épisode IX |
| 16 | DiCaprio et `year: 1997` | Titanic |
| 17 | `$or` : DiCaprio ou 1997 | 9 films |

## Remarques

- **Q10 :** il suffit d'une note supérieure à 10 pour que le film soit affiché.
- **Q11 :** ici, toutes les notes doivent dépasser 10. J'enlève donc les films qui ont une note de 10 ou moins. Le sujet parle aussi de 40, mais la question demande 10 : j'ai gardé 10.
- **Q14 :** il n'y a pas de résultat, car les acteurs n'ont pas d'`_id` dans ce fichier.
- **Q15 :** le résumé de ce film existe, mais il est vide.
- **Q16 :** `$elemMatch` vérifie que le nom et le prénom sont ceux du même acteur.
