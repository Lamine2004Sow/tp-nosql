# Partie 2 – MapReduce avec MongoDB

Sujet : `TPMapeReduceMongoDB.pdf`. Le code complet est dans `mapreduce.js`. J'utilise la base `lesfilms` du TP1 (278 films).

## 1. Le principe

- **map** : lit chaque film et envoie des paires clé / valeur avec `emit`.
- **reduce** : regroupe les valeurs qui ont la même clé.
- **finalize** : fait un dernier calcul sur le résultat (facultatif).

**Exemple : compter les films par genre (Q2)**

```js
db.films.mapReduce(
  function () { emit(this.genre, 1); },                      // map
  function (cle, valeurs) { return Array.sum(valeurs); },    // reduce
  { out: { inline: 1 } }
)
```

Chaque film envoie son genre avec la valeur 1. Ensuite, `reduce` additionne les 1.

**Exemple : note moyenne par genre (Q7)**

```js
db.films.mapReduce(
  function () { this.grades.forEach(g => emit(this.genre, { somme: g.note, nb: 1 })); },
  function (cle, valeurs) {
    const r = { somme: 0, nb: 0 };
    valeurs.forEach(v => { r.somme += v.somme; r.nb += v.nb; });
    return r;
  },
  { out: { inline: 1 }, finalize: function (cle, r) { return r.somme / r.nb; } }
)
```

MongoDB peut appeler `reduce` plusieurs fois pour la même clé. On garde donc la somme et le nombre de notes, et on fait la division à la fin.

## 2. Résultats

| # | Question | Ce qu'envoie `map` | Résultat |
|---|---|---|---|
| 1 | Nombre de films | `"total"`, 1 | 278 |
| 2 | Films par genre | genre, 1 | 22 genres : Drame 96, Action 36, Crime 29… |
| 3 | Films par réalisateur | réalisateur, 1 | 133 réalisateurs : Steven Spielberg 13, Alfred Hitchcock 10, Woody Allen 8… |
| 4 | Acteurs uniques | acteur, 1 | 1 210 acteurs |
| 5 | Films par année | année, 1 | 82 années : 1921 : 1, 1927 : 1… 2019 : 10 |
| 6 | Moyenne par film | titre, somme et nombre | Jurassic Park 89,25 ; Les Aventuriers de l'arche perdue 84,75… |
| 7 | Moyenne par genre | genre, somme et nombre | Histoire 83,75 ; War 70 ; Guerre 69,5… |
| 8 | Moyenne par réalisateur | réalisateur, somme et nombre | William Wyler 79,25 ; Wolfgang Petersen 75,25 ; Mati Diop 75… |
| 9 | Note la plus élevée | `"max"`, note et titre | 100, obtenue par 18 films (Taxi Driver, Ben-Hur, The Thing…) |
| 10 | Notes supérieures à 70 | `"notes > 70"`, 1 | 317 notes |
| 11 | Acteurs par genre | genre, liste d'acteurs | Drame 488 acteurs, Action 188, Crime 154… |
| 12 | Acteurs les plus présents | acteur, 1 | Harrison Ford 13 films, Robert De Niro 8, Kirsten Dunst et Al Pacino 7 |
| 13 | Films par grade majoritaire | grade, titre | A : 92, B : 61, C : 39, D : 34, E : 33, F : 19 |
| 14 | Moyenne par année | année, somme et nombre | 1921 : 51,25 ; 1927 : 33,5 ; 1931 : 68,25… |
| 15 | Réalisateurs avec une moyenne supérieure à 80 | comme la Q8 | aucun |

## 3. Remarques

- **Q2 :** certains genres sont écrits en français et en anglais, comme `Guerre` et `War`. Ils sont comptés séparément.
- **Q4 :** `map` envoie une clé par acteur. Il suffit ensuite de compter les clés.
- **Q11 :** j'utilise un `Set` pour enlever les doublons.
- **Q13 :** 101 films ont plusieurs grades à égalité. Dans ce cas, je garde la meilleure lettre.
- **Q15 :** la meilleure moyenne est 79,25, donc personne ne dépasse 80.

`mapReduce` est déprécié depuis MongoDB 5. Aujourd'hui, on utilise plutôt `aggregate`. Par exemple, pour la Q2 :

```js
db.films.aggregate([{ $group: { _id: "$genre", total: { $sum: 1 } } }])
```
