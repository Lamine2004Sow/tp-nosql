# Partie 1 – Redis, une base clé-valeur

Toutes les commandes de ce document sont dans `commandes.redis` et ont été exécutées sur Redis 7.4 :

```bash
docker exec -i tp-nosql-redis redis-cli < commandes.redis
```

## 1. Redis parmi les quatre familles NoSQL

Le cours distingue quatre familles de bases NoSQL, selon la façon dont elles organisent les données :

| Famille | Unité stockée | On interroge par… | Exemples |
|---|---|---|---|
| **Clé-valeur** | une valeur opaque rangée sous une clé | la clé uniquement | **Redis**, Riak, Amazon DynamoDB |
| Colonnes | des familles de colonnes, stockées colonne par colonne | clé de ligne + colonnes | Cassandra, HBase |
| Documents | un document structuré (JSON / BSON) | n'importe quel champ du document | MongoDB, CouchDB |
| Graphes | des nœuds reliés par des arcs | les relations (parcours) | Neo4j |

```mermaid
flowchart LR
    subgraph KV["Clé-valeur (Redis)"]
        k1["etudiant:1:nom"] --> v1["&quot;Sow&quot;"]
        k2["etudiant:1"] --> v2["hash {nom, prenom, ville}"]
        k3["taches"] --> v3["liste [..., ...]"]
    end
```

Redis est une base **clé-valeur** : chaque donnée est rangée sous une clé unique, et c'est par cette clé qu'on y accède. Redis ne sait pas chercher « tous les étudiants qui habitent Paris », comme le ferait MongoDB avec `find({ville: "Paris"})`. Il faut connaître la clé, ou construire soi-même des structures d'accès, par exemple un ensemble `ville:Paris` qui contient les identifiants.

Ce qui distingue Redis des autres bases clé-valeur :

- **En mémoire.** Les données sont en RAM, ce qui donne des temps de réponse de l'ordre de la microseconde. La persistance sur disque est une option (voir la section 5).
- **Des valeurs typées.** Une valeur n'est pas qu'une chaîne : ce peut être une liste, un ensemble, un hash ou un ensemble trié. Chaque type a ses propres commandes.
- **Des commandes atomiques.** Le serveur exécute les commandes une par une. Un `INCR` lancé par deux clients en même temps ne perd donc jamais d'incrément.

Ce qu'on en fait : cache, sessions utilisateur avec expiration, compteurs, classements, files de messages, messagerie publish/subscribe.

## 2. Installation

### Avec Docker (méthode utilisée ici, et celle du cours)

```bash
docker run -d --name tp-nosql-redis -p 127.0.0.1:6379:6379 redis:7   # démarre le serveur
docker exec -it tp-nosql-redis redis-cli                              # ouvre le client
```

- `-d` lance le conteneur en arrière-plan.
- `-p 127.0.0.1:6379:6379` publie le port par défaut de Redis, 6379, sur la machine locale seulement.
- `redis-cli` est le client en ligne de commande fourni avec Redis.

### Sans Docker (Ubuntu / Debian)

```bash
sudo apt install redis-server
sudo systemctl start redis-server
redis-cli
```

### Architecture

```mermaid
flowchart LR
    C1["redis-cli"] -- "commande (TCP 6379)" --> S["serveur Redis<br/>données en RAM"]
    C2["application<br/>(Python, Node…)"] -- "commande (TCP 6379)" --> S
    S -- "SAVE / BGSAVE" --> D[("dump.rdb<br/>sur disque")]
    S -. "option AOF" .-> A[("appendonly.aof")]
```

Redis fonctionne en client-serveur : le serveur garde les données en mémoire, et les clients (`redis-cli`, une application) lui envoient des commandes par TCP.

Vérifier que le serveur répond :

```
127.0.0.1:6379> PING
PONG
```

## 3. Commandes de base sur les clés

| Commande | Rôle | Résultat obtenu |
|---|---|---|
| `SET etudiant:1:nom "Sow"` | crée ou remplace la clé | `OK` |
| `GET etudiant:1:nom` | lit la valeur | `"Sow"` |
| `EXISTS etudiant:1:nom` | la clé existe-t-elle ? | `1` (oui) |
| `TYPE compteur` | type de la valeur | `string` |
| `KEYS *` | liste les clés qui suivent un motif | `session:abc`, `compteur`, `etudiant:1:nom` |
| `DEL compteur` puis `EXISTS compteur` | supprime la clé | `1`, puis `0` |
| `MSET ville:1 "Paris" ville:2 "Lyon"` / `MGET ville:1 ville:2` | plusieurs clés en une commande | `Paris`, `Lyon` |
| `DBSIZE` | nombre de clés de la base | `10` |

**Nommage.** Les clés de la forme `objet:id:champ` sont une convention, pas une obligation : pour Redis, `etudiant:1:nom` n'est qu'une chaîne. Le `:` sert à s'y retrouver.

**`KEYS` en production.** `KEYS` parcourt toutes les clés et bloque le serveur pendant ce temps. Il convient au TP ; en production, on utilise `SCAN`, qui parcourt les clés par petits lots.

### Compteurs

```
SET compteur 10
INCR compteur        -> 11
INCRBY compteur 5    -> 16
DECR compteur        -> 15
```

`INCR` lit, incrémente et réécrit la valeur en une seule opération atomique : c'est l'outil idéal pour un compteur de visites.

### Expiration (TTL)

```
SET session:abc "connecte" EX 60   -> la clé expire dans 60 s
TTL session:abc                    -> 60   (secondes restantes)
PERSIST session:abc                -> retire l'expiration
TTL session:abc                    -> -1   (pas d'expiration)
EXPIRE session:abc 2               -> expire dans 2 s
```

Trois secondes plus tard, `EXISTS session:abc` renvoie `0` : Redis a supprimé la clé tout seul. C'est ce qui sert à gérer des sessions ou un cache qui se vide d'eux-mêmes. `TTL` renvoie `-1` pour une clé sans expiration et `-2` pour une clé qui n'existe pas.

## 4. Les types de valeurs

```mermaid
flowchart TB
    S["String<br/>etudiant:1:nom → &quot;Sow&quot;"]
    H["Hash<br/>etudiant:1 → {nom: Sow, prenom: Lamine, age: 1}"]
    L["List<br/>taches → [faire le TP, rendre le TP]"]
    E["Set<br/>cours:nosql → {redis, mongodb, neo4j}"]
    Z["Sorted set<br/>classement → bob:12, alice:15, chloe:18"]
```

### Hash : un objet avec des champs

```
HSET etudiant:1 nom "Sow" prenom "Lamine" ville "Paris"   -> 3 (champs créés)
HGET etudiant:1 prenom                                     -> "Lamine"
HGETALL etudiant:1                                         -> nom Sow prenom Lamine ville Paris
HINCRBY etudiant:1 age 1                                   -> 1
HDEL etudiant:1 ville                                      -> 1
```

Un hash regroupe les champs d'un même objet sous une seule clé, au lieu d'une clé par champ (`etudiant:1:nom`, `etudiant:1:prenom`…). Il ressemble à un document MongoDB, mais à un seul niveau : pas d'objet ni de tableau imbriqué, et pas de recherche sur la valeur d'un champ.

### List : une liste ordonnée, utilisable comme file ou pile

```
LPUSH taches "lire le cours"                    -> ajoute à gauche
RPUSH taches "faire le TP" "rendre le TP"       -> ajoute à droite
LRANGE taches 0 -1                              -> lire le cours, faire le TP, rendre le TP
LPOP taches                                     -> "lire le cours" (retiré à gauche)
LLEN taches                                     -> 2
```

```
LPUSH →  [ lire le cours | faire le TP | rendre le TP ]  ← RPUSH
LPOP  ←
```

`RPUSH` + `LPOP` donne une file (premier entré, premier sorti) ; `LPUSH` + `LPOP` donne une pile. `LRANGE 0 -1` lit toute la liste (`-1` désigne le dernier élément).

### Set : un ensemble sans doublon ni ordre

```
SADD cours:nosql "redis" "mongodb" "neo4j"
SADD cours:bdd "mongodb" "postgresql"
SISMEMBER cours:nosql "redis"     -> 1
SINTER cours:nosql cours:bdd      -> mongodb
SUNION cours:nosql cours:bdd      -> redis, mongodb, neo4j, postgresql
```

Le serveur calcule lui-même l'intersection et l'union. Un ensemble sert par exemple à stocker des tags ou des visiteurs uniques.

### Sorted set : un ensemble trié par score

```
ZADD classement 15 "alice" 12 "bob" 18 "chloe"
ZRANGE classement 0 -1 WITHSCORES      -> bob 12, alice 15, chloe 18
ZREVRANGE classement 0 0 WITHSCORES    -> chloe 18   (le premier du classement)
ZINCRBY classement 4 "bob"             -> 16
ZRANK classement "bob"                 -> 1   (rang à partir de 0, par score croissant)
```

Chaque élément a un score, et Redis garde l'ensemble trié en permanence. C'est la structure d'un classement de jeu ou d'un « top 10 ».

## 5. Transactions, messagerie et persistance

### Transaction

```
MULTI          -> OK
SET a 1        -> QUEUED
INCR a         -> QUEUED
EXEC           -> OK, 2
```

Entre `MULTI` et `EXEC`, les commandes sont mises en file (`QUEUED`) puis exécutées d'un bloc, sans qu'un autre client puisse s'intercaler. En revanche, contrairement à une base relationnelle, Redis n'annule pas les autres commandes si l'une d'elles échoue à l'exécution : il n'y a pas de rollback.

### Publish / subscribe

Dans un premier terminal :

```
SUBSCRIBE notifications
```

Dans un second :

```
PUBLISH notifications "TP1 rendu"    -> 1 (nombre d'abonnés qui ont reçu le message)
```

Le premier terminal affiche aussitôt `message notifications "TP1 rendu"`. Le message n'est pas stocké : un client qui s'abonne plus tard ne le reçoit pas.

```mermaid
flowchart LR
    P["client A<br/>PUBLISH"] --> R["Redis<br/>canal notifications"]
    R --> S1["client B<br/>SUBSCRIBE"]
    R --> S2["client C<br/>SUBSCRIBE"]
```

### Persistance

Les données vivent en RAM ; sans persistance, un redémarrage du serveur les effacerait. Redis propose deux mécanismes :

| Mécanisme | Principe | Compromis |
|---|---|---|
| **RDB** (snapshot) | photo complète des données dans `dump.rdb`, avec `SAVE`, `BGSAVE` ou à intervalles réguliers | fichier compact, mais on perd ce qui a été écrit depuis le dernier snapshot |
| **AOF** (append-only file) | chaque écriture est ajoutée à `appendonly.aof`, puis rejouée au démarrage | perte minimale, mais fichier plus gros |

```
SAVE              -> OK  (snapshot écrit)
CONFIG GET dir    -> /data  (dossier où se trouve dump.rdb dans le conteneur)
```

`SAVE` bloque le serveur pendant l'écriture ; `BGSAVE` fait la même chose en arrière-plan.

## 6. Bilan : quand choisir Redis ?

| Points forts | Limites |
|---|---|
| très rapide (données en RAM) | volume limité par la mémoire disponible |
| structures de données riches (listes, ensembles, classements) | aucune requête sur le contenu des valeurs : il faut connaître la clé |
| commandes atomiques, expiration automatique | pas de jointure ni de schéma ; transactions sans rollback |
| simple à installer et à utiliser | la durabilité dépend de la configuration RDB / AOF |

Redis convient quand on accède aux données par une clé connue et qu'on veut répondre très vite : cache devant une autre base, sessions, compteurs, classements, files de messages. Dès qu'il faut interroger les données sur leurs champs, une base documents comme MongoDB (parties 2 et 3) est plus adaptée.
