# Partie 2 – Réplication et tolérance aux pannes avec MongoDB : questions

Sujet : `TPRéplicationMongoDB.pdf`. Les réponses s'appuient sur les manipulations de la [partie 1](../partie1/README.md), faites sur MongoDB 7 avec le replica set `rs0` (`mongo1:27017`, `mongo2:27018`, `mongo3:27019`, puis l'arbitre `mongo4:27020` et le membre retardé `mongo5:27021`). Quand une réponse a été vérifiée en pratique, le résultat observé est indiqué.

> `slaveDelay` a été renommé `secondaryDelaySecs` dans MongoDB 5.0, et `rs.printSlaveReplicationInfo()` est devenu `rs.printSecondaryReplicationInfo()`. Les deux noms sont donnés quand c'est utile.

## Partie 1 — Compréhension de base

**1. Qu'est-ce qu'un Replica Set ?**
Un groupe de serveurs `mongod` qui gardent une copie des mêmes données. Un seul membre, le Primary, reçoit les écritures ; les autres, les Secondaries, les recopient. Si le Primary tombe, les membres restants en élisent un nouveau. Le replica set apporte donc la redondance des données et la haute disponibilité.

**2. Rôle du Primary ?**
C'est le seul membre qui accepte les écritures. Il les applique, puis les inscrit dans son **oplog** (`local.oplog.rs`), le journal des opérations que les Secondaries recopient. Par défaut, c'est aussi lui qui sert les lectures.

**3. Rôle essentiel des Secondaries ?**
Ils maintiennent une copie à jour des données : ils lisent l'oplog du Primary et rejouent ses opérations. Si le Primary tombe, ils votent et l'un d'eux devient le nouveau Primary. Ils peuvent aussi servir des lectures, si le client le demande.

**4. Pourquoi pas d'écriture sur un Secondary ?**
Pour qu'il n'y ait qu'une seule version de la vérité. Si deux nœuds acceptaient des écritures, ils pourraient modifier le même document chacun de leur côté, et il faudrait ensuite résoudre ces conflits. Avec un seul point d'écriture, l'ordre des opérations est celui de l'oplog du Primary, que tous les membres rejouent dans le même ordre.
Testé : `insertOne` sur `mongo2` (Secondary) renvoie `NotWritablePrimary: not primary`.

**5. Cohérence forte dans MongoDB ?**
Une lecture renvoie toujours la dernière écriture validée, quel que soit le nœud qui répond ou une bascule survenue entre-temps. Dans MongoDB, on l'obtient en lisant sur le Primary (`readPreference: "primary"`), en écrivant avec `writeConcern: {w: "majority"}` et en lisant avec `readConcern: "majority"`, ou `"linearizable"` pour un document précis.

**6. `readPreference: "primary"` vs `"secondary"` ?**
- `primary` (valeur par défaut) : toutes les lectures vont au Primary, donc on lit toujours la donnée la plus récente. En revanche, aucune lecture n'est possible tant qu'il n'y a pas de Primary.
- `secondary` : les lectures vont uniquement à un Secondary. La charge est répartie, mais la donnée peut être en retard, puisque la réplication est asynchrone.

Il existe aussi `primaryPreferred`, `secondaryPreferred` et `nearest`.

**7. Quand lire sur un Secondary malgré les risques ?**
- Pour décharger le Primary de requêtes lourdes qui tolèrent un léger retard : rapports, statistiques, exports.
- Pour lire sur un serveur géographiquement proche du client (`nearest`).
- Pour continuer à lire pendant une élection ou une panne du Primary (`primaryPreferred` ou `secondaryPreferred`).

## Partie 2 — Commandes & configuration

**8. Initialiser un Replica Set :**

```js
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongo1:27017" },
    { _id: 1, host: "mongo2:27018" },
    { _id: 2, host: "mongo3:27019" }
  ]
})
```

Chaque `mongod` doit avoir été lancé avec `--replSet rs0`. Avant `rs.initiate`, `rs.status()` renvoie `NotYetInitialized`.

**9. Ajouter un nœud après l'initialisation :** sur le Primary, `rs.add("mongo5:27021")`, ou `rs.add({host: "...", priority: 0, ...})` pour préciser des options.

**10. État actuel du Replica Set :** `rs.status()`, qui donne l'état de chaque membre, son optime et son état de santé. `rs.conf()` affiche la configuration.

**11. Rôle d'un nœud :**
- `rs.status().members[i].stateStr`, qui vaut `PRIMARY`, `SECONDARY`, `ARBITER`, `RECOVERING`… ;
- sur le nœud lui-même, `db.hello()` : `isWritablePrimary`, `secondary`, `arbiterOnly`, et `primary`, qui donne le Primary actuel.

**12. Forcer le basculement du Primary :** sur le Primary, `rs.stepDown(60)`. Il redevient Secondary et ne se représente pas pendant 60 s.
Testé : `mongo1` est passé `SECONDARY` et `mongo2` a été élu Primary.

**13. Désigner un Arbitre, et pourquoi ?**

```js
db.adminCommand({ setDefaultRWConcern: 1, defaultWriteConcern: { w: "majority" } })   // requis ici, voir ci-dessous
rs.addArb("mongo4:27020")
```

Un arbitre vote aux élections mais ne stocke aucune donnée. Il permet d'obtenir un nombre impair de votants, et donc une majorité, sans le coût d'une copie complète des données.
Testé : sans `setDefaultRWConcern`, MongoDB 7 refuse `rs.addArb` avec `NewReplicaSetConfigurationIncompatible: … would change the implicit default write concern`. Ajouter un arbitre change en effet le write concern par défaut implicite, et MongoDB exige qu'on le fixe explicitement.

**14. Secondary avec délai de réplication :**

```js
cfg = rs.conf()
cfg.members[3].priority = 0              // un membre retardé ne doit jamais devenir Primary
cfg.members[3].hidden = true             // invisible pour les clients
cfg.members[3].secondaryDelaySecs = 120  // "slaveDelay: 120" avant MongoDB 5.0
rs.reconfig(cfg)
```

Ou directement à l'ajout : `rs.add({host: "mongo5:27021", priority: 0, hidden: true, secondaryDelaySecs: 120})`.

## Partie 3 — Résilience et tolérance aux pannes

**15. Primary en panne sans majorité ?**
Aucun Primary ne peut être élu : il faut la majorité des votants. Les nœuds restants restent Secondary, le cluster passe en lecture seule et toute écriture échoue.
Testé : avec `mongo2` et `mongo3` arrêtés, `mongo1` reste `SECONDARY`. Une écriture renvoie `NotWritablePrimary`, mais la lecture locale fonctionne. Dès que les nœuds reviennent, un Primary est élu.

**16. Comment est choisi le nouveau Primary ?**
Un Secondary qui ne reçoit plus de heartbeat du Primary pendant `electionTimeoutMillis` (10 s par défaut, 10000 dans notre `rs.conf()`) se porte candidat. Il doit :
- être **éligible** : priorité > 0, ni arbitre, ni caché, ni retardé, ni gelé par `rs.freeze` ;
- avoir des données **au moins aussi récentes** que celles des votants, qui refusent leur voix à un candidat en retard sur eux ;
- obtenir la **majorité des votes** des membres votants.

La **priorité** oriente le choix : un nœud de priorité plus élevée qui est à jour provoque lui-même une élection pour prendre la place (« priority takeover », observé en partie 1).

**17. Qu'est-ce qu'une élection ?**
Le vote par lequel les membres désignent un nouveau Primary. Le protocole (`protocolVersion: 1`, inspiré de Raft) numérote chaque élection par un **term** qui augmente : un Primary d'un term ancien ne peut plus valider d'écriture.
Testé : après la panne de `mongo1`, `rs.status().term` est passé de 1 à 2. Les logs montrent `Starting an election…` puis `Election succeeded, assuming primary role`.

**18. Auto-dégradation du Replica Set ?**
Ce n'est pas un terme de la documentation MongoDB. On l'interprète comme le passage automatique en mode dégradé : quand un Primary ne voit plus la majorité des membres, il **se rétrograde lui-même** en Secondary (step down), et le cluster reste en lecture seule tant qu'aucune majorité ne se reforme. Cela arrive lors d'une panne de plusieurs nœuds ou d'une partition réseau.
Testé : `mongo1`, Primary isolé du réseau, est passé de lui-même `SECONDARY`.

**19. Pourquoi un nombre impair de nœuds ?**
La majorité de *n* votants vaut ⌊n/2⌋ + 1. Avec 3 nœuds, on tolère 1 panne ; avec 4, toujours 1 seule (il en faut 3 sur 4) ; avec 5, 2 pannes. Un nœud de plus en nombre pair ajoute donc du coût sans ajouter de tolérance. De plus, une partition en deux moitiés égales (2 | 2) ne laisse de majorité d'aucun côté, et il n'y a plus de Primary du tout.

**20. Conséquences d'une partition réseau ?**
- Le côté **majoritaire** garde ou élit un Primary et continue de fonctionner.
- Le côté **minoritaire** n'a pas de Primary : son ancien Primary se rétrograde, et il ne reste que des lectures, éventuellement obsolètes.
- Une écriture faite avec `w: 1` sur l'ancien Primary juste avant qu'il se rétrograde n'a pas été répliquée. Elle est **annulée (rollback)** quand il rejoint le groupe (voir la question 43).

Testé : en isolant `mongo1`, `mongo2` a été élu Primary du côté majoritaire. Après reconnexion, `mongo1` (priorité 10) a repris la main par priority takeover.

## Partie 4 — Scénarios pratiques

**21. 27017 Primary, 27018 Secondary, 27019 Arbitre : le Primary devient injoignable ?**
Il reste 2 votants sur 3, la majorité : 27018 est élu Primary grâce à la voix de l'arbitre, et les écritures reprennent. Mais il ne reste qu'**un seul nœud portant des données** : aucune redondance tant que 27017 n'est pas revenu. De plus, une écriture en `w: "majority"` ne peut pas être confirmée, car l'arbitre ne stocke rien : elle attend ou expire. C'est la faiblesse d'une architecture Primary-Secondary-Arbitre, et c'est pourquoi MongoDB y fixe le write concern par défaut implicite à `w: 1`.

**22. Secondary avec un `slaveDelay` de 120 s : utilité ?**
Il garde une image des données « vieille de 2 minutes ». Si quelqu'un supprime une collection ou lance un `updateMany` erroné, l'erreur n'atteint ce nœud que 120 s plus tard : on peut y récupérer les données d'avant l'erreur. Il sert aussi à des sauvegardes ou des analyses sur un état stable.
Testé : un document inséré sur le Primary était présent sur `mongo2` mais absent de `mongo5` (retardé) 5 s plus tard, et `rs.printSecondaryReplicationInfo()` affichait `mongo5` en retard.
Précautions : `priority: 0` (il ne doit jamais devenir Primary) et `hidden: true`. Il vaut mieux aussi lui donner `votes: 0` ; voir le piège observé en partie 1 : un membre retardé qui vote peut retarder les écritures et lectures `majority`.

**23. Lecture toujours à jour, même en cas de bascule ?**
- Écriture : `writeConcern: { w: "majority", j: true }`. L'écriture est confirmée seulement quand une majorité l'a journalisée, donc elle survit à une bascule et ne peut pas être annulée.
- Lecture : `readConcern: "majority"`, avec `readPreference: "primary"`. Pour la garantie la plus forte sur un document, `readConcern: "linearizable"`, sur le Primary.
- Avec une **session causalement cohérente**, un client relit à coup sûr ses propres écritures.

**24. Écriture confirmée par au moins deux nœuds :** `writeConcern: { w: 2 }`, ou `w: "majority"`, qui vaut 2 sur un replica set de 3 membres. Ajouter `wtimeout` pour ne pas attendre indéfiniment.
Testé : `w: 2` → `acknowledged: true`. En revanche, `w: 4` avec un nœud arrêté → `MongoWriteConcernError: waiting for replication timed out`, alors que **l'écriture a bien été faite sur le Primary** : le timeout ne l'annule pas.

**25. Donnée obsolète lue sur un Secondary : pourquoi, comment l'éviter ?**
La réplication est **asynchrone** : le Secondary rejoue l'oplog avec un retard, faible mais réel. L'étudiant a lu avant que la dernière écriture lui parvienne. Pour l'éviter :
- lire sur le Primary (`readPreference: "primary"`) ;
- utiliser une session causalement cohérente, avec `readConcern` et `writeConcern` `"majority"` ;
- limiter le retard accepté avec `maxStalenessSeconds`.

**26. Quel nœud est Primary ?**

```js
db.hello().primary                                              // "mongo1:27017"
rs.status().members.filter(m => m.stateStr === "PRIMARY")[0].name
```

**27. Bascule manuelle sans interruption majeure :**
1. Vérifier qu'un Secondary est à jour (`rs.printSecondaryReplicationInfo()`).
2. Sur le Primary : `rs.stepDown(60, 10)`. Le Primary attend jusqu'à 10 s qu'un Secondary l'ait rattrapé avant de se retirer, puis une élection a lieu en quelques secondes.
3. Côté application, les **retryable writes** (`retryWrites=true`, actif par défaut dans les drivers) rejouent automatiquement une écriture interrompue.

Pour choisir le futur Primary, on peut geler les autres nœuds avec `rs.freeze()` ou augmenter sa priorité. Mieux vaut le faire en période creuse.

**28. Ajouter un Secondary à un Replica Set en fonctionnement :**
1. Démarrer le nouveau `mongod` avec le même `--replSet rs0`, et un dossier de données vide.
2. Sur le Primary : `rs.add({host: "mongo5:27021"})`.
3. Le nœud fait une **synchronisation initiale** (copie complète, puis rattrapage de l'oplog) : il passe par `STARTUP2`, puis `SECONDARY`.
4. Vérifier avec `rs.status()`.

**29. Retirer un nœud défectueux :** sur le Primary, `rs.remove("mongo5:27021")`. Arrêter ensuite le `mongod` retiré.

**30. Secondary caché :**

```js
cfg = rs.conf()
cfg.members[3].priority = 0
cfg.members[3].hidden = true
rs.reconfig(cfg)
```

Un membre caché n'apparaît pas dans `db.hello().hosts`, donc les drivers ne lui envoient aucune lecture. Il ne peut pas devenir Primary, mais il continue de répliquer et peut voter. On l'utilise pour les sauvegardes, les traitements analytiques ou le reporting, sans gêner le trafic de production.
Testé : `db.hello().hosts` ne listait que `mongo1`, `mongo2` et `mongo3`, pas `mongo5`.

**31. Rendre un nœud Primary préféré :**

```js
cfg = rs.conf()
cfg.members[0].priority = 10
rs.reconfig(cfg)
```

Testé : avec `mongo1` en priorité 10, les logs montrent `Starting an election for a priority takeover`, et `mongo1` est redevenu Primary.

**32. Délai de réplication d'un Secondary :** `rs.printSecondaryReplicationInfo()` donne pour chaque Secondary `syncedTo` et `replLag` (« N secs behind the primary »). On peut aussi comparer les `optimeDate` dans `rs.status().members`.
Testé : `mongo2` et `mongo3` étaient à `0 secs`, `mongo5` à `33 secs`.

**33. `rs.freeze()` ?**
`rs.freeze(120)`, exécuté sur un Secondary, l'empêche de se présenter à une élection pendant 120 s ; `rs.freeze(0)` lève le gel. C'est utile pendant une maintenance, pour qu'un nœud qu'on va redémarrer ne devienne pas Primary. C'est utile aussi lors d'un `rs.stepDown()`, pour décider quel nœud prendra la place.

**34. Redémarrer un Replica Set sans perdre la configuration ?**
La configuration est stockée sur chaque membre, dans `local.system.replset`, et survit au redémarrage. Il suffit de relancer chaque `mongod` avec **le même `--replSet` et le même dossier de données**, sans refaire `rs.initiate()`.
Pour éviter toute interruption, on fait un **redémarrage roulant** : les Secondaries un par un, en attendant à chaque fois qu'ils redeviennent `SECONDARY`, puis `rs.stepDown()` sur le Primary, que l'on redémarre en dernier.
Testé : après `docker stop` puis `docker start`, `mongo1` est revenu `SECONDARY` dans `rs0`, avec les écritures faites pendant son absence.

**35. Surveiller la réplication en temps réel :**
- Shell : `rs.status()` (états, optimes, santé), `rs.printSecondaryReplicationInfo()` (retard), `rs.printReplicationInfo()` (taille et fenêtre de l'oplog), `db.serverStatus().repl`.
- Logs : `docker logs -f mongo1 | grep -E '"c":"(REPL|ELECTION)"'` pour suivre élections, changements d'état et rollbacks. On peut augmenter le niveau de détail avec `db.setLogLevel(1, "replication")`.
- Outils : `mongostat --discover` ou MongoDB Compass.

## Questions complémentaires

*(Le sujet passe de la question 35 à la question 37 : il n'y a pas de question 36.)*

**37. Arbitre : qu'est-ce, et pourquoi ne stocke-t-il pas de données ?**
Un membre qui ne fait que **voter**. Il ne stocke pas de données, car son seul rôle est de départager les élections : on obtient une majorité sans payer le disque, la mémoire et la réplication d'une copie supplémentaire. En contrepartie, il ne peut jamais devenir Primary et n'apporte aucune redondance.
Testé : `mongo4` est `ARBITER`, et une lecture sur lui renvoie `NotPrimaryOrSecondary`.

**38. Vérifier la latence de réplication :** `rs.printSecondaryReplicationInfo()`, ou la différence entre l'`optimeDate` du Primary et celle de chaque Secondary dans `rs.status()`. `rs.status().members[i].pingMs` donne en plus la latence réseau entre les nœuds.

**39. Commande qui affiche le retard des Secondaries :** `rs.printSecondaryReplicationInfo()`, anciennement `rs.printSlaveReplicationInfo()`.

**40. Réplication synchrone vs asynchrone ; laquelle pour MongoDB ?**
- **Synchrone** : l'écriture n'est confirmée qu'une fois appliquée sur toutes les copies. Les copies sont toujours identiques, mais l'écriture est plus lente et bloquée si une copie est indisponible.
- **Asynchrone** : l'écriture est confirmée par le Primary, et les copies suivent ensuite. C'est rapide, mais une copie peut être en retard.

MongoDB réplique de façon **asynchrone** : les Secondaries tirent l'oplog du Primary. Le `writeConcern` permet toutefois au client d'**attendre** l'accusé de réception de *w* nœuds, ce qui donne un comportement proche du synchrone pour les écritures qui l'exigent.

**41. Modifier la configuration sans redémarrer ?**
Oui : `rs.reconfig(cfg)`, `rs.add()`, `rs.remove()` et `rs.addArb()` s'appliquent à chaud, depuis le Primary.
Testé : changements de priorité, ajout d'un arbitre et d'un membre retardé, sans aucun redémarrage. Depuis la 4.4, une reconfiguration ne peut ajouter ou retirer qu'**un seul membre votant à la fois**.

**42. Secondary en retard de plusieurs minutes ?**
- Ses lectures renvoient des données anciennes.
- S'il compte dans la majorité nécessaire, les écritures et lectures `majority` attendent (piège observé en partie 1).
- S'il prend plus de retard que la **fenêtre de l'oplog** (les opérations les plus anciennes ont été effacées de l'oplog, qui a une taille fixe), il ne peut plus rattraper son retard. Il passe en état `RECOVERING` (« too stale ») et doit refaire une synchronisation initiale.

**43. Gestion des conflits de données ?**
Comme il n'y a qu'un seul Primary, deux nœuds n'écrivent jamais le même document en parallèle : il n'y a pas de conflit au sens « multi-maître ». Le seul cas de divergence est l'ancien Primary qui a accepté des écritures non répliquées avant de perdre son rôle. Quand il revient, il fait un **rollback** : il annule ces écritures pour se réaligner sur le nouveau Primary, et les enregistre dans des fichiers BSON du dossier `rollback/`, pour une éventuelle récupération manuelle. Une écriture en `w: "majority"` ne peut pas être annulée de cette façon.
Testé (partie 1, section 2.9) : un document écrit en `w: 1` sur `mongo1` isolé a disparu à la reconnexion. Il a été retrouvé dans `/data/db/rollback/…/removed….bson`, et les logs indiquent `Rollback summary … totalEntriesRolledBackIncludingNoops: 1`.

**44. Plusieurs Primarys en même temps ?**
Non, pas dans un même term : être élu demande la majorité des votes, et deux majorités ont forcément un membre en commun. Lors d'une partition, un ancien Primary isolé peut se croire Primary quelques secondes, jusqu'à ce qu'il constate qu'il a perdu la majorité. Il n'a alors plus la majorité pour confirmer une écriture `majority`, et ses écritures `w: 1` seront annulées par rollback. Le numéro de term permet aux nœuds de savoir quel Primary est le plus récent.

**45. Pourquoi ne pas écrire sur un Secondary, même en lecture préférée secondaire ?**
`readPreference` ne concerne **que les lectures** : les écritures vont toujours au Primary, et un Secondary les refuse (`NotWritablePrimary`). Même si c'était possible, une écriture locale sur un Secondary ne serait inscrite dans aucun oplog. Elle ne serait donc répliquée nulle part, et elle serait écrasée ou créerait une divergence.

**46. Conséquences d'un réseau instable ?**
- Des **élections à répétition** : le Primary change souvent, et chaque élection coupe les écritures quelques secondes.
- Des écritures en erreur, à rejouer côté application.
- Des **rollbacks** pour les écritures `w: 1`.
- Un retard de réplication qui augmente, donc des lectures obsolètes sur les Secondaries, voire des nœuds qui décrochent de l'oplog.

On limite les dégâts avec `w: "majority"`, les retryable writes, un `electionTimeoutMillis` adapté et des membres bien répartis.
