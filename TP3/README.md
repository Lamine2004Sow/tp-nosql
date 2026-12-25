# TP3 – Le partitionnement sous MongoDB

Sujet : `PartitionnementMongoDB.pdf`. J'ai utilisé Docker avec MongoDB 7.

| Fichier | Rôle |
|---|---|
| `demarrer_cluster.sh` | démarre les serveurs |
| `configurer.js` | ajoute les shards et partitionne la collection |
| `monappunparun.py` | programme du cours : insère 1 million de films |
| `observer.js` | affiche la répartition des films |
| `cle_hachee.js` | teste une autre clé |

## 1. Le cluster

```mermaid
flowchart LR
    C(["programme Python"]) --> M["mongos :27017"]
    M --> S1["shard 1 :20004"]
    M --> S2["shard 2 :20005"]
    M -.-> CF["config server :27019"]
```

- Les **shards** stockent les films.
- Le **config server** sait où se trouvent les données.
- **mongos** envoie les requêtes aux bons shards.

## 2. Mise en place

```bash
./demarrer_cluster.sh
docker cp configurer.js tp3-mongos:/tmp/configurer.js
docker exec tp3-mongos mongosh --quiet /tmp/configurer.js
```

Les commandes principales de `configurer.js` :

```js
sh.addShard("replicashard1/tp3-shard1:20004")
sh.addShard("replicashard2/tp3-shard2:20005")
sh.enableSharding("mabasefilms")
sh.shardCollection("mabasefilms.films", { titre: 1 })
```

J'ai aussi changé deux réglages :

- **chunks de 1 Mo** au lieu de 128 Mo. Le million de films pèse seulement 124 Mo. Avec la taille par défaut, il n'y aurait pas eu de migration ;
- **`w: 1`** pour que l'insertion soit plus rapide.

Au départ, `sh.status()` montre un seul chunk vide.

## 3. Insertion des films

```bash
pip install pymongo
python monappunparun.py
```

Pendant l'insertion, j'ai lancé `observer.js` toutes les 10 secondes :

| Moment | Films shard 1 | Films shard 2 | Chunks | Migrations |
|---|---|---|---|---|
| début | 561 | 0 | 1 et 0 | 0 |
| 122 s | 46 163 | 46 032 | 1 et 3 | 3 |
| 610 s | 228 105 | 227 320 | 1 et 3 | 3 |
| fin | 500 365 | 499 635 | 1 et 3 | 3 |

L'insertion a duré 1 221 secondes, soit environ 20 minutes. C'est long, car les films sont ajoutés un par un. `insertMany` serait plus rapide.

**Ce qui se passe :**

1. Au début, tous les films vont sur le shard 1.
2. Après environ 50 secondes, l'écart est assez grand. Le balancer commence à déplacer des chunks vers le shard 2.
3. Après 3 migrations, chaque shard a 3 titres sur 6. Les deux shards restent équilibrés jusqu'à la fin.

Résultat de `db.films.getShardDistribution()` :

```
replicashard1 : 62.11 MiB, 500365 films, 1 chunk
replicashard2 : 61.86 MiB, 499635 films, 3 chunks
```

## 4. La clé `titre` est-elle bonne ?

La répartition est bonne ici, car il y a 2 shards et 6 titres aussi fréquents. Mais ce n'est pas une bonne clé :

- il y a seulement 6 valeurs, donc 6 shards utiles au maximum ;
- un chunk avec un seul titre ne peut plus être coupé, même s'il devient très grand.

J'ai testé une clé hachée sur `_id` avec les mêmes films (`cle_hachee.js`) :

```js
sh.shardCollection("mabasefilms.films_hash", { _id: "hashed" })
```

| | Clé `titre` | Clé `_id` hachée |
|---|---|---|
| Films shard 1 | 500 365 | 500 556 |
| Films shard 2 | 499 635 | 499 444 |
| Chercher par `titre` | 1 shard interrogé | 2 shards interrogés |
| Chercher par `_id` | non testé | 1 shard interrogé |

La clé hachée a beaucoup de valeurs, donc on peut ajouter des shards facilement. Par contre, une recherche par titre doit interroger tous les shards.

## 5. Questions

**1. Qu'est-ce que le sharding et pourquoi l'utiliser ?**
C'est le partage des données d'une collection entre plusieurs serveurs. On l'utilise quand il y a trop de données ou trop de requêtes pour un seul serveur.

**2. Différence entre sharding et réplication ?**
Avec le sharding, chaque shard garde une partie différente des données. Avec la réplication, chaque serveur garde les mêmes données. Le sharding sert à grandir, la réplication sert à résister aux pannes.

**3. Quels sont les composants ?**
- les **shards** stockent les données ;
- les **config servers** stockent les informations sur le cluster ;
- **mongos** reçoit les requêtes des clients.

**4. Rôle des config servers ?**
Ils savent quel chunk se trouve sur quel shard. Ils gardent aussi la configuration du cluster. Il faut les répliquer, car le cluster en a besoin pour fonctionner.

**5. Rôle de mongos ?**
C'est le routeur. Il envoie chaque requête aux bons shards, puis il rassemble les résultats. Il ne stocke pas de données.

**6. Comment MongoDB choisit-il le shard d'un document ?**
Il regarde la valeur de la clé de sharding. Cette valeur appartient à un chunk, et ce chunk se trouve sur un shard.

**7. Qu'est-ce qu'une clé de sharding ?**
C'est le champ utilisé pour répartir les documents. Elle est essentielle, car un mauvais choix donne une mauvaise répartition et des requêtes lentes.

**8. Comment choisir une bonne clé ?**
- elle a beaucoup de valeurs différentes ;
- aucune valeur n'est trop fréquente ;
- elle n'augmente pas toujours ;
- elle est souvent utilisée dans les requêtes.

Ici, `titre` est une mauvaise clé, car il n'y a que 6 titres différents.

**9. Qu'est-ce qu'un chunk ?**
C'est un groupe de documents dont les clés se suivent. Par défaut, sa taille maximale est de 128 Mo.

**10. Comment fonctionne le splitting ?**
MongoDB coupe un chunk trop grand en plusieurs chunks. Dans les versions récentes, il le fait seulement quand il doit déplacer des données. Il ne peut pas couper un chunk qui contient une seule valeur de clé.

**11. Que fait le balancer ?**
Il équilibre les données entre les shards en déplaçant des chunks.

**12. Quand et comment déplace-t-il des chunks ?**
Il agit quand l'écart entre deux shards atteint 3 fois la taille d'un chunk, donc 384 Mo par défaut. Il copie le chunk sur le nouveau shard, met à jour les config servers, puis supprime l'ancienne copie.

**13. Qu'est-ce qu'un hot shard ?**
C'est un shard qui reçoit beaucoup plus de requêtes que les autres. Pour l'éviter, il faut une clé qui répartit bien les données, par exemple une clé hachée.

**14. Problème d'une clé monotone ?**
Une clé monotone augmente toujours, comme une date. Tous les nouveaux documents vont alors sur le même shard, qui devient un hot shard.

**15. Comment activer le sharding ?**

```js
sh.enableSharding("mabasefilms")
sh.shardCollection("mabasefilms.films", { titre: 1 })
```

**16. Comment ajouter un shard ?**
On démarre un serveur avec `--shardsvr` et on initialise son replica set. Ensuite, sur mongos :

```js
sh.addShard("replicashard3/localhost:20006")
```

**17. Comment vérifier l'état du cluster ?**
- `sh.status()` : les shards et les chunks ;
- `db.films.getShardDistribution()` : la répartition des données ;
- `sh.isBalancerRunning()` : l'état du balancer.

**18. Quand utiliser une clé hachée ?**
Quand la clé augmente toujours, comme `_id`, ou quand on veut une répartition régulière. On cherche alors les documents par valeur exacte.

**19. Quand utiliser une clé par intervalle (ranged) ?**
Quand on cherche souvent des intervalles, par exemple les films de 2000 à 2005. Les valeurs proches sont souvent sur le même shard.

**20. Qu'est-ce que le zone sharding ?**
On choisit sur quels shards vont certaines données. Par exemple, on peut garder les clients européens sur des serveurs en Europe.

**21. Comment sont gérées les requêtes multi-shards ?**
Si la requête contient la clé, mongos interroge seulement les shards utiles. Sinon, il interroge tous les shards et rassemble les résultats.

**22. Comment optimiser les requêtes ?**
Il faut mettre la clé de sharding dans la requête, créer de bons index et limiter les champs renvoyés. On vérifie avec `explain()`.

**23. Que se passe-t-il si un shard est indisponible ?**
Ses données ne sont plus accessibles. Les requêtes qui en ont besoin échouent, les autres fonctionnent encore. Pour l'éviter, chaque shard doit être répliqué sur plusieurs serveurs.

**24. Comment partitionner une collection existante ?**
1. Faire une sauvegarde.
2. Choisir une clé et créer son index : `db.films.createIndex({ titre: 1 })`.
3. Lancer `sh.shardCollection(...)`.
4. Attendre que le balancer répartisse les données.

**25. Quels outils pour diagnostiquer les problèmes ?**
`sh.status()`, `getShardDistribution()`, `explain()`, `mongostat`, les logs et la collection `config.changelog`, qui contient l'historique des migrations.

## Tout arrêter

```bash
docker rm -fv tp3-mongos tp3-shard1 tp3-shard2 tp3-config
docker network rm tp3-net
```
