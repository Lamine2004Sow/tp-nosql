# Partie 1 – Redis

Les commandes sont dans `commandes.redis`. Je les ai exécutées sur Redis 7.4.

## 1. Les familles NoSQL

| Famille | Ce qu'on stocke | Exemple |
|---|---|---|
| **Clé-valeur** | une valeur sous une clé | **Redis** |
| Colonnes | des familles de colonnes | Cassandra |
| Documents | des documents JSON | MongoDB |
| Graphes | des nœuds et des liens | Neo4j |

Redis est une base clé-valeur. On retrouve une donnée grâce à sa clé. Les données sont en mémoire, donc Redis est très rapide.

## 2. Installation

```bash
docker run -d --name tp-nosql-redis -p 127.0.0.1:6379:6379 redis:7
docker exec -it tp-nosql-redis redis-cli
```

`PING` répond `PONG` : le serveur fonctionne.

## 3. Commandes de base

| Commande | Rôle | Résultat |
|---|---|---|
| `SET etudiant:1:nom "Sow"` | créer une clé | `OK` |
| `GET etudiant:1:nom` | lire une clé | `"Sow"` |
| `EXISTS etudiant:1:nom` | tester si la clé existe | `1` |
| `DEL compteur` | supprimer une clé | `1` |
| `MGET ville:1 ville:2` | lire plusieurs clés | `Paris`, `Lyon` |

### Compteur

```
SET compteur 10
INCR compteur        -> 11
INCRBY compteur 5    -> 16
DECR compteur        -> 15
```

### Expiration

```
SET session:abc "connecte" EX 60
TTL session:abc         -> 60
PERSIST session:abc
TTL session:abc         -> -1
EXPIRE session:abc 2
```

`TTL` donne le temps restant en secondes. `-1` veut dire que la clé n'expire pas. Après `EXPIRE session:abc 2`, la clé disparaît au bout de 2 secondes. C'est pratique pour une session ou un cache.

## 4. Les types de données

### Hash : un objet avec des champs

```
HSET etudiant:1 nom "Sow" prenom "Lamine" ville "Paris"   -> 3
HGET etudiant:1 prenom                                     -> "Lamine"
HDEL etudiant:1 ville                                      -> 1
```

### List : une liste ordonnée

```
LPUSH taches "lire le cours"
RPUSH taches "faire le TP" "rendre le TP"
LRANGE taches 0 -1     -> lire le cours, faire le TP, rendre le TP
LPOP taches            -> "lire le cours"
```

`LPUSH` ajoute à gauche et `RPUSH` ajoute à droite. `GET` ne marche pas sur une liste : il faut utiliser `LRANGE`.

### Set : un ensemble sans doublon

```
SADD cours:nosql "redis" "mongodb" "neo4j"
SADD cours:bdd "mongodb" "postgresql"
SINTER cours:nosql cours:bdd   -> mongodb
SUNION cours:nosql cours:bdd   -> redis, mongodb, neo4j, postgresql

SADD users "augustin" "ines" "marc"
SREM users "marc"               -> 1
SREM users "marc"               -> 0
```

`SREM` supprime un élément. La deuxième fois, il renvoie `0`, car l'élément n'existe plus.

### Sorted set : un ensemble trié par score

```
ZADD classement 15 "alice" 12 "bob" 18 "chloe"
ZRANGE classement 0 -1 WITHSCORES   -> bob 12, alice 15, chloe 18
ZINCRBY classement 4 "bob"          -> 16
```

C'est utile pour faire un classement.

## 5. Transactions, messages et sauvegarde

**Transaction**

```
MULTI       -> OK
SET a 1     -> QUEUED
INCR a      -> QUEUED
EXEC        -> OK, 2
```

Les commandes attendent, puis `EXEC` les exécute toutes d'un coup. Si une commande échoue, Redis n'annule pas les autres.

**Messages**

```
SUBSCRIBE notifications                 (terminal 1)
PUBLISH notifications "TP1 rendu"       (terminal 2)  -> 1
```

Le terminal 1 reçoit le message. Le message n'est pas gardé.

On peut aussi s'abonner à plusieurs canaux :

```
PSUBSCRIBE mes*                         (terminal 1)
PUBLISH mescours "nouveau cours"        (terminal 2)  -> 1
PUBLISH notes "test"                    (terminal 2)  -> 0
```

Le terminal 1 reçoit seulement les messages des canaux qui commencent par `mes`.

**Plusieurs bases**

Redis a 16 bases par défaut, de 0 à 15. On change de base avec `SELECT` :

```
SELECT 1    -> OK
KEYS *      -> vide
SELECT 0    -> OK
```

**Sauvegarde sur disque**

- RDB (`SAVE` ou `BGSAVE`) : une copie complète des données.
- AOF : un journal de toutes les écritures.

Redis n'écrit pas toujours tout de suite sur le disque. En cas de panne, on peut donc perdre les dernières données.

## 6. Bilan

Redis est rapide et simple. Il convient pour un cache, des sessions, des compteurs ou des classements. Sa limite : on ne peut pas chercher selon le contenu des valeurs. Pour cela, MongoDB est plus adapté.
