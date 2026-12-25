# Partie 3 – MongoDB N°2 (base `sample_mflix`)

Sujet : `TPMongoDB.pdf`. Il y a un script par section. La collection `movies` contient 21 349 films.

## Section 1 – Filtrer (`1_filtrer.js`)

| # | Question | Résultat |
|---|---|---|
| 1 | 5 films depuis 2015 | Jurassic World, The Stanford Prison Experiment, Ex Machina, Ant-Man, The Danish Girl |
| 2 | Comédies | 6 532 films |
| 3 | Films de 2000 à 2005 | 3 809 films |
| 4 | Drama et Romance | 2 297 films |
| 5 | Films sans champ `rated` | 9 894 films |

`$all` (Q4) demande que les deux genres soient présents.

## Section 2 – Agrégation (`2_agregation.js`)

| # | Question | Résultat |
|---|---|---|
| 6 | Films par année | 1896 : 2, 1903 : 1, 1909 : 1… |
| 7 | Note moyenne par genre | Film-Noir 7,40 ; Short 7,38 ; Documentary 7,37… |
| 8 | Films par pays | USA 10 921 ; UK 2 652 ; France 2 647… |
| 9 | Top 5 des réalisateurs | Woody Allen 40 ; Martin Scorsese 32 ; Takashi Miike 31 ; Sidney Lumet 29 ; John Ford 29 |
| 10 | Films triés par note | Band of Brothers 9,6 ; Planet Earth 9,5 ; The Civil War 9,4… |

- `$group` regroupe les films. `$unwind` sépare les éléments d'un tableau : un film avec 3 genres compte dans les 3 genres.
- **Q10 :** certains films ont une note vide et sortent en premier. Je les ai enlevés avec `$match`.

## Section 3 – Mises à jour (`3_mises_a_jour.js`)

| # | Question | Résultat |
|---|---|---|
| 11 | Ajouter `etat: "culte"` à Jaws | 1 film modifié |
| 12 | Ajouter 100 votes à Inception | 1 294 646 → 1 294 746 |
| 13 | Supprimer `poster` partout | 18 044 films modifiés |
| 14 | Changer le réalisateur de Titanic | 1 film trouvé, 0 modifié |

- **Q13 :** les autres films n'avaient pas de `poster`.
- **Q14 :** il y a deux films Titanic, donc j'ai ajouté l'année 1997. Le réalisateur était déjà James Cameron, donc rien n'a changé.

## Section 4 – Requêtes complexes (`4_requetes_complexes.js`)

**Q15 – Meilleur film par décennie**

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

La requête du sujet donne seulement la note. J'ai ajouté le titre du film.

| # | Question | Résultat |
|---|---|---|
| 16 | Titres qui commencent par « Star » | 51 films |
| 17 | Films avec plus de 2 genres | 8 696 films |
| 18 | Films de Christopher Nolan | 9 films, le mieux noté est The Dark Knight (9,0) |

**Q17 :** certains films n'ont pas de `genres`. J'ai donc ajouté une vérification pour éviter une erreur. J'ai aussi testé `$expr`, qui donne le même résultat sans JavaScript.

## Section 5 – Index (`5_indexation.js`)

Requête testée : `find({year: 1995})`, qui renvoie 372 films.

| Situation | Documents lus | Temps |
|---|---|---|
| Sans index | 21 349 | 12 ms |
| Index sur `year` | 372 | 1 ms |
| Index sur `year` et `imdb.rating` | 372 | 1 ms |

Sans index, MongoDB lit toute la collection. Avec l'index, il lit seulement les films de 1995. L'index composé marche aussi, car `year` est son premier champ.
