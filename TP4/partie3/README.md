# Partie 3 – MapReduce avec CouchDB

Les vues sont dans `vues.json` et les commandes dans `mapreduce.sh`.

## 1. Le principe

- **map** lit les documents un par un. Elle envoie une clé et une valeur avec `emit`.
- **reduce** regroupe les valeurs qui ont la même clé et fait un calcul.

C'est comme un `GROUP BY` en SQL. Le plus important est de bien choisir la clé.

Dans CouchDB, `reduce` n'est pas obligatoire. On peut donc voir le résultat de `map` seul. Les fonctions sont enregistrées dans une **vue**.

## 2. Nombre de films par année

La clé est l'année.

```js
// map
function (doc) { emit(doc.year, doc.title); }

// reduce
_count
```

`_count` est une fonction déjà fournie par CouchDB. Elle compte les valeurs.

**Avec `map` seul :**

```bash
curl "$URL/films/_design/stats/_view/par_annee?reduce=false&limit=5"
# {"key":1921,"value":"Le Kid"}
# {"key":1927,"value":"L'Aurore"}
# {"key":1931,"value":"M le maudit"}
# {"key":1936,"value":"Les Temps modernes"}
# {"key":1936,"value":"La Charge de la brigade légère"}
```

Les résultats sont déjà triés par année.

**Avec `map` et `reduce` :**

```bash
curl "$URL/films/_design/stats/_view/par_annee?group=true&limit=5"
# {"key":1921,"value":1}
# {"key":1927,"value":1}
# {"key":1931,"value":1}
# {"key":1936,"value":2}
# {"key":1937,"value":1}
```

Les deux films de 1936 sont regroupés.

## 3. Nombre de films par acteur

La clé est le nom de l'acteur. Un film a plusieurs acteurs, donc il faut une boucle.

```js
// map
function (doc) {
  for (var i = 0; i < doc.actors.length; i++) {
    var a = doc.actors[i];
    emit((a.first_name + ' ' + a.last_name).trim(), doc.title);
  }
}

// reduce
_count
```

Résultat pour Harrison Ford :

```
{"key":"Harrison Ford","value":13}
```

Il joue dans 13 films. C'est le même résultat qu'avec MongoDB dans la partie 2.
