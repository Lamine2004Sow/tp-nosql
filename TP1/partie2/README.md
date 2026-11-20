# Partie 2 – Prise en main de MongoDB N°1 (base `lesfilms`)

Sujet : `TP1.pdf`.

Toutes les requêtes sont dans `requetes.js`. Résultats obtenus sur `films.json` (278 films).

| # | Requête | Résultat |
|---|---|---|
| 1 | `db.films.countDocuments()` | 278 |
| 2 | `db.films.findOne()` | champs : `_id`, `title`, `year`, `genre`, `summary`, `country`, `director` (objet), `actors` (tableau), `grades` (tableau `{note, grade}`) |
| 3 | `find({genre: "Action"})` | 36 films |
| 4 | `countDocuments({genre: "Action"})` | 36 |
| 5 | `find({genre: "Action", country: "FR"})` | L'Homme de Rio, Nikita, Les tontons flingueurs |
| 6 | `... , year: 1963` | Les tontons flingueurs |
| 7 | projection `{grades: 0}` | mêmes films, sans `grades` |
| 8 | projection `{grades: 0, _id: 0}` | idem, sans `_id` |
| 9 | projection `{_id: 0, title: 1, grades: 1}` | titre + grades |
| 10 | `"grades.note": {$gt: 10}` | les 3 films |
| 11 | `grades: {$not: {$elemMatch: {note: {$lte: 10}}}}` | Nikita, Les tontons flingueurs |
| 12 | `distinct("genre")` | 22 genres |
| 13 | `distinct("grades.grade")` | A, B, C, D, E, F |
| 14 | `"actors._id": {$in: [...]}` | aucun film |
| 15 | `summary` absent, vide ou `null` | Star Wars, épisode IX |
| 16 | `actors: {$elemMatch: {...DiCaprio}}, year: 1997` | Titanic |
| 17 | `$or` DiCaprio / 1997 | 9 films (6 de 1997 + Inception, Django Unchained, The Revenant) |

## Remarques

- **Q10 et Q11.** `"grades.note": {$gt: 10}` garde un film dès qu'**une** de ses notes dépasse 10 : L'Homme de Rio sort alors qu'il a une note ≤ 10. Pour exiger que **toutes** les notes dépassent 10, on exclut les films qui ont au moins une note ≤ 10, avec `$not` + `$elemMatch`.
- **Q12.** Les genres mélangent français et anglais (`Drame` / `Drama`, `Comédie` / `Comedy`, etc.) : les données ne sont pas homogènes.
- **Q14.** Dans `films.json`, les acteurs n'ont pas de champ `_id` (seul `director` en a un), et aucun réalisateur n'a les identifiants `artist:4`, `artist:18` ou `artist:11`. La requête est donc juste, mais elle ne renvoie rien sur ce jeu de données.
- **Q15.** Aucun document n'a de champ `summary` absent : le film sans résumé a une chaîne vide. La requête couvre les trois cas.
- **Q16 et Q17.** `$elemMatch` impose que le prénom et le nom soient ceux du **même** acteur.
