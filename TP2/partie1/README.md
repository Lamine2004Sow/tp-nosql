# Partie 1 – Manipulations sur la réplication

J'ai utilisé Docker avec MongoDB 7 et Cassandra 4.1.

## 1. Le principe

Répliquer, c'est garder les mêmes données sur plusieurs serveurs. Si un serveur tombe en panne, un autre prend le relais.

- **MongoDB** utilise un maître (Primary) et des esclaves (Secondaries). Seul le Primary accepte les écritures.
- **Cassandra** n'a pas de maître. Tous les nœuds acceptent les écritures.

```mermaid
flowchart LR
    C(["client"]) -- "écrit" --> P["Primary"]
    P -- "copie" --> S1["Secondary 1"]
    P -- "copie" --> S2["Secondary 2"]
```

## 2. MongoDB

### 2.1 Créer le Replica Set

`./demarrer_replica_set.sh` lance 3 serveurs : `mongo1`, `mongo2` et `mongo3`. Ensuite, sur `mongo1` :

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

Résultat de `rs.status()` :

```
mongo1:27017 PRIMARY
mongo2:27018 SECONDARY
mongo3:27019 SECONDARY
```

Commandes utiles pour suivre le groupe :

| Commande | Rôle |
|---|---|
| `rs.conf()` | la configuration : membres, priorités, votes |
| `rs.status()` | l'état actuel : qui est Primary, qui est en panne |
| `db.hello()` | le rôle du nœud où on est connecté |

On peut aussi lancer `rs.initiate()` seul, puis ajouter les autres nœuds avec `rs.add()`.

### 2.2 Écrire et lire

```js
// sur mongo1 (Primary)
db.getSiblingDB("tp2").etudiants.insertMany([{nom: "Sow", prenom: "Lamine"}, {nom: "Diallo", prenom: "Awa"}])

// sur mongo2 (Secondary)
db.getMongo().setReadPref("secondary")
db.getSiblingDB("tp2").etudiants.countDocuments()        // 2
db.getSiblingDB("tp2").etudiants.insertOne({nom: "X"})   // erreur : not primary
```

Les données sont bien copiées sur `mongo2`. L'écriture y est refusée, car ce n'est pas le Primary.

### 2.3 Confirmer une écriture

`w` indique combien de nœuds doivent confirmer l'écriture.

| Test | Résultat |
|---|---|
| `w: "majority"` | écriture confirmée |
| `w: 2` | écriture confirmée |
| `w: 4` avec seulement 3 nœuds de données actifs | erreur de délai dépassé |

Dans le dernier cas, le document est quand même écrit sur le Primary. L'erreur dit seulement qu'il manque des confirmations.

### 2.4 Panne du Primary

- **Arrêt normal** (`docker stop mongo1`) : `mongo2` devient Primary tout de suite. Quand `mongo1` revient, il est Secondary et récupère les données manquées.
- **Arrêt brutal** (`docker kill mongo2`) : `mongo3` devient Primary après environ 10 secondes. Pendant ce temps, on ne peut pas écrire.
- **Deux nœuds arrêtés sur trois** : il n'y a plus de majorité, donc plus de Primary. On peut lire, mais pas écrire.

### 2.5 Changer de Primary à la main

```js
rs.stepDown(60)                 // le Primary laisse sa place
rs.freeze(120)                  // ce nœud ne peut pas être élu pendant 120 s

cfg = rs.conf()
cfg.members[0].priority = 10    // mongo1 devient le Primary préféré
rs.reconfig(cfg)
```

Après `stepDown`, `mongo2` est devenu Primary. Après le changement de priorité, `mongo1` a repris sa place.

### 2.6 Arbitre et membre retardé

```js
db.adminCommand({setDefaultRWConcern: 1, defaultWriteConcern: {w: "majority"}})
rs.addArb("mongo4:27020")
rs.add({host: "mongo5:27021", priority: 0, hidden: true, secondaryDelaySecs: 120})
```

- **Arbitre (`mongo4`) :** il vote, mais ne stocke pas de données. MongoDB 7 demande la première commande avant de l'ajouter.
- **Membre retardé (`mongo5`) :** il reçoit les données 120 secondes plus tard. Cela aide à récupérer des données supprimées par erreur.

Test 5 secondes après une insertion : le document est sur `mongo2`, mais pas encore sur `mongo5`.

### 2.7 Coupure réseau

J'ai coupé `mongo1` (Primary) du réseau. Les autres nœuds ont élu un nouveau Primary, et `mongo1` est devenu Secondary.

J'ai refait le test en écrivant un document sur `mongo1` avec `w: 1` juste après la coupure :

- l'écriture a été acceptée ;
- au retour de `mongo1`, le document a été supprimé, car les autres nœuds ne l'avaient pas. C'est un **rollback** ;
- MongoDB a gardé le document dans un fichier du dossier `rollback/`.

Avec `w: "majority"`, une écriture confirmée n'est pas perdue de cette façon.

## 3. Cassandra

### 3.1 Créer le cluster

```bash
./demarrer_cassandra.sh
docker exec -i cass1 cqlsh < cassandra.cql
```

`nodetool status` affiche `UN` pour les 3 nœuds : ils fonctionnent. Les données sont copiées 3 fois, donc chaque nœud a toutes les données.

### 3.2 Tester les pannes

Le niveau de cohérence indique combien de copies doivent répondre.

| Niveau | Copies demandées | 1 nœud arrêté | 2 nœuds arrêtés |
|---|---|---|---|
| `ONE` | 1 | fonctionne | fonctionne |
| `QUORUM` | 2 | fonctionne | erreur |
| `ALL` | 3 | erreur | erreur |

Avec un seul nœud actif, Cassandra accepte encore les écritures en `ONE`.

### 3.3 Retour des nœuds

Pendant la panne, `cass1` a gardé les écritures destinées aux nœuds arrêtés. Il les a envoyées à leur retour. J'ai vérifié en lisant sur `cass3` seul : il avait bien les lignes ajoutées pendant son absence. Ce mécanisme s'appelle le **hinted handoff**.

## 4. Bilan

| | MongoDB | Cassandra |
|---|---|---|
| Architecture | un Primary et des Secondaries | tous les nœuds sont égaux |
| Écriture | sur le Primary | sur n'importe quel nœud |
| Panne | élection d'un nouveau Primary | les autres nœuds continuent |
| Sans majorité | lecture seule | fonctionne en `ONE` |
| Priorité | cohérence (CP) | disponibilité (AP) |
