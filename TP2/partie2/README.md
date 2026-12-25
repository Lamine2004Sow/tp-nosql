# Partie 2 – Questions sur la réplication MongoDB

Sujet : `TPRéplicationMongoDB.pdf`. Les tests cités sont dans la [partie 1](../partie1/README.md).

## Partie 1 — Compréhension de base

**1. Qu'est-ce qu'un Replica Set ?**
C'est un groupe de serveurs MongoDB qui gardent les mêmes données. Si un serveur tombe, un autre prend le relais.

**2. Rôle du Primary ?**
Il reçoit toutes les écritures. Il les note dans un journal appelé **oplog**.

**3. Rôle des Secondaries ?**
Ils copient les données du Primary grâce à l'oplog. L'un d'eux peut devenir Primary en cas de panne.

**4. Pourquoi ne peut-on pas écrire sur un Secondary ?**
Pour éviter que deux serveurs modifient la même donnée en même temps. Test : l'écriture sur `mongo2` donne l'erreur `not primary`.

**5. Qu'est-ce que la cohérence forte ?**
Une lecture renvoie toujours la dernière écriture validée. Pour cela, on lit sur le Primary avec `readConcern: "linearizable"` et on écrit avec `w: "majority"`.

**6. Différence entre `primary` et `secondary` ?**
Avec `primary`, on lit sur le Primary, donc des données à jour. Avec `secondary`, on lit sur un Secondary, et les données peuvent être en retard.

**7. Pourquoi lire sur un Secondary ?**
Pour soulager le Primary, par exemple pour des statistiques. Cela permet aussi de lire quand le Primary est en panne.

## Partie 2 — Commandes et configuration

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

**9. Ajouter un nœud :** `rs.add("mongo5:27021")`, sur le Primary.

**10. Afficher l'état :** `rs.status()`.

**11. Connaître le rôle d'un nœud :** `rs.status()` affiche `PRIMARY`, `SECONDARY` ou `ARBITER` pour chaque nœud. On peut aussi utiliser `db.hello()`.

**12. Forcer le basculement :** `rs.stepDown(60)`, sur le Primary. Test : `mongo2` a remplacé `mongo1`.

**13. Ajouter un arbitre, et pourquoi ?**

```js
db.adminCommand({ setDefaultRWConcern: 1, defaultWriteConcern: { w: "majority" } })
rs.addArb("mongo4:27020")
```

Il aide à obtenir une majorité lors du vote, sans stocker de données. Dans mon test, MongoDB 7 a demandé la première commande avant l'ajout.

**14. Configurer un Secondary retardé :**

```js
cfg = rs.conf()
cfg.members[3].priority = 0
cfg.members[3].hidden = true
cfg.members[3].secondaryDelaySecs = 120
rs.reconfig(cfg)
```

Avant MongoDB 5, l'option s'appelait `slaveDelay`.

## Partie 3 — Résilience et pannes

**15. Primary en panne sans majorité ?**
Aucun nouveau Primary n'est élu. On peut encore lire, mais pas écrire. Je l'ai vérifié en arrêtant 2 nœuds sur 3.

**16. Comment est choisi le nouveau Primary ?**
Le candidat doit avoir une priorité supérieure à 0, des données assez récentes et la majorité des votes. À données égales, le nœud avec la plus haute priorité finit par devenir Primary.

**17. Qu'est-ce qu'une élection ?**
C'est le vote des nœuds pour choisir un nouveau Primary.

**18. Qu'est-ce que l'auto-dégradation ?**
Un Primary qui ne voit plus la majorité des nœuds redevient Secondary tout seul. Cela arrive lors d'une coupure réseau. Test : `mongo1` isolé est passé Secondary.

**19. Pourquoi un nombre impair de nœuds ?**
Avec 3 nœuds, on supporte 1 panne. Avec 4 nœuds, on en supporte toujours 1 seule. Le quatrième n'apporte donc rien de plus pour le vote.

**20. Conséquences d'une partition réseau ?**
Le côté qui a la majorité garde ou élit un Primary. L'autre côté ne peut plus écrire.

## Partie 4 — Scénarios pratiques

**21. Primary, Secondary et Arbitre : le Primary tombe ?**
Le Secondary devient Primary grâce au vote de l'arbitre. Mais il ne reste qu'une seule copie active des données.

**22. À quoi sert un délai de 120 secondes ?**
À récupérer des données après une erreur, comme une suppression. On a 2 minutes avant que l'erreur arrive sur ce nœud.

**23. Avoir une lecture toujours à jour, même après une bascule ?**
Écrire avec `writeConcern: {w: "majority"}`. Lire sur le Primary avec `readConcern: "linearizable"`.

**24. Confirmer une écriture par au moins deux nœuds :** `writeConcern: { w: 2 }`.

**25. Pourquoi l'étudiant a-t-il lu une donnée obsolète ?**
Le Secondary n'avait pas encore reçu la dernière écriture. Pour l'éviter, il faut lire sur le Primary.

**26. Trouver le Primary :** `db.hello().primary`.

**27. Faire une bascule manuelle sans grosse interruption :**
1. Vérifier que les Secondaries sont à jour avec `rs.printSecondaryReplicationInfo()`.
2. Lancer `rs.stepDown(60)` sur le Primary.
3. Vérifier le nouveau Primary avec `rs.status()`.

**28. Ajouter un Secondary à un Replica Set actif :**
1. Démarrer un serveur avec `--replSet rs0`.
2. Lancer `rs.add("mongo5:27021")` sur le Primary.
3. Attendre qu'il passe `SECONDARY` dans `rs.status()`.

**29. Retirer un nœud :** `rs.remove("mongo5:27021")`.

**30. Cacher un Secondary :**

```js
cfg = rs.conf()
cfg.members[3].priority = 0
cfg.members[3].hidden = true
rs.reconfig(cfg)
```

**31. Choisir le Primary préféré :**

```js
cfg = rs.conf()
cfg.members[0].priority = 10
rs.reconfig(cfg)
```

**32. Vérifier le retard d'un Secondary :** `rs.printSecondaryReplicationInfo()`. Test : `mongo2` avait 0 seconde de retard et `mongo5` 33 secondes.

**33. À quoi sert `rs.freeze()` ?**
À empêcher un Secondary de devenir Primary pendant un certain temps. Exemple : `rs.freeze(120)`.

**34. Redémarrer sans perdre la configuration ?**
Il faut relancer chaque serveur avec le même `--replSet` et le même dossier de données. La configuration est déjà enregistrée dedans.

**35. Surveiller la réplication en temps réel ?**
Avec les logs (`docker logs -f mongo1`), `rs.status()` et `rs.printSecondaryReplicationInfo()`.

## Questions complémentaires

*(Le sujet n'a pas de question 36.)*

**37. Pourquoi un arbitre ne stocke-t-il pas de données ?**
Son seul rôle est de voter. Il demande donc très peu de ressources.

**38. Vérifier la latence de réplication ?**
Avec `rs.printSecondaryReplicationInfo()`, ou en comparant les `optimeDate` dans `rs.status()`.

**39. Commande pour afficher le retard :** `rs.printSecondaryReplicationInfo()`.

**40. Réplication synchrone ou asynchrone ?**
- Synchrone : on attend que toutes les copies soient faites.
- Asynchrone : on n'attend pas les copies.

MongoDB est asynchrone. Avec `w`, on peut demander d'attendre plusieurs nœuds.

**41. Modifier la configuration sans redémarrer ?**
Oui, avec `rs.reconfig(cfg)`.

**42. Un Secondary a plusieurs minutes de retard ?**
Il renvoie d'anciennes données. Si le retard devient trop grand, il doit recopier toutes les données.

**43. Comment MongoDB gère-t-il les conflits ?**
Il n'y a qu'un seul Primary, donc presque jamais de conflit. Si un ancien Primary a des écritures que les autres n'ont pas, elles sont annulées : c'est le rollback.

**44. Peut-on avoir plusieurs Primarys ?**
Non, car il faut la majorité des votes. Lors d'une coupure réseau, l'ancien Primary peut se croire Primary quelques secondes, puis il redevient Secondary.

**45. Pourquoi ne pas écrire sur un Secondary ?**
MongoDB le refuse. `readPreference` change seulement les lectures, pas les écritures.

**46. Conséquences d'un réseau instable ?**
Il y a plus d'élections, des coupures d'écriture et du retard sur les Secondaries. Des écritures en `w: 1` peuvent aussi être perdues.
