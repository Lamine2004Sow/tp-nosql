# Partie 1 – La réplication : principe, maître-esclave, MongoDB et Cassandra

Toutes les manipulations ont été faites avec Docker, sur MongoDB 7 et Cassandra 4.1. Les sorties montrées sont celles obtenues.

| Fichier | Rôle |
|---|---|
| `demarrer_replica_set.sh` | lance 3 serveurs MongoDB prêts à former le replica set `rs0` |
| `demarrer_cassandra.sh` | lance un cluster Cassandra de 3 nœuds |
| `cassandra.cql` | crée un keyspace répliqué 3 fois et quelques lignes |

## 1. Le principe de la réplication

**Répliquer**, c'est garder plusieurs copies des mêmes données sur plusieurs serveurs. On le fait pour trois raisons :

- **Tolérance aux pannes / haute disponibilité** : si un serveur tombe, un autre a les données et prend le relais.
- **Pas de perte de données** : la panne d'un disque n'efface pas l'unique copie.
- **Montée en charge des lectures** : plusieurs serveurs peuvent répondre aux lectures, éventuellement près des utilisateurs.

La difficulté est de garder les copies **cohérentes** quand les données changent. Il y a deux grandes architectures :

```mermaid
flowchart LR
    subgraph MS["Maître-esclave (MongoDB)"]
        direction TB
        C1(["client"]) -- "écritures" --> M["maître<br/>(Primary)"]
        M -- "réplication" --> E1["esclave 1<br/>(Secondary)"]
        M -- "réplication" --> E2["esclave 2<br/>(Secondary)"]
    end
    subgraph P2P["Sans maître / pair-à-pair (Cassandra)"]
        direction TB
        C2(["client"]) -- "écritures" --> N1["nœud 1"]
        N1 <--> N2["nœud 2"]
        N2 <--> N3["nœud 3"]
        N3 <--> N1
    end
```

| | Maître-esclave | Sans maître (pair-à-pair) |
|---|---|---|
| Qui accepte les écritures ? | le maître seul | n'importe quel nœud |
| Cohérence | simple : un seul ordre des écritures | réglable à chaque requête (niveau de cohérence) |
| Panne du maître | élection d'un nouveau maître, écritures coupées quelques secondes | pas de maître, donc pas d'interruption |
| Exemple | MongoDB, MySQL, Redis | Cassandra, DynamoDB |

Autre choix important : la réplication **synchrone** (le client attend que toutes les copies aient l'écriture) ou **asynchrone** (le maître confirme tout de suite, les copies suivent). Asynchrone est plus rapide, mais une copie peut être en retard ou perdre les dernières écritures en cas de panne.

## 2. La réplication maître-esclave dans MongoDB : le Replica Set

Un **Replica Set** est un groupe de `mongod` qui ont les mêmes données :

- un **Primary** (le maître) reçoit toutes les écritures et les inscrit dans son **oplog** (`local.oplog.rs`), un journal des opérations ;
- les **Secondaries** (les esclaves) lisent cet oplog et rejouent les opérations dans le même ordre ;
- tous les membres s'envoient des **heartbeats** toutes les 2 s. Si le Primary ne répond plus pendant 10 s, les autres **élisent** un nouveau Primary parmi eux.

```mermaid
sequenceDiagram
    participant C as client
    participant P as Primary (mongo1)
    participant S1 as Secondary (mongo2)
    participant S2 as Secondary (mongo3)
    C->>P: insertOne({nom: "Sow"})
    P->>P: écrit le document + entrée dans l'oplog
    P-->>C: OK (w: 1)
    S1->>P: lit les nouvelles entrées de l'oplog
    S2->>P: lit les nouvelles entrées de l'oplog
    S1->>S1: rejoue l'insert
    S2->>S2: rejoue l'insert
```

### 2.1 Démarrer trois serveurs

```bash
./demarrer_replica_set.sh
```

Le script crée un réseau Docker `tp2-net`, puis lance `mongo1` (port 27017), `mongo2` (27018) et `mongo3` (27019) avec l'option **`--replSet rs0`**. Cette option dit à chaque serveur qu'il fera partie du replica set `rs0`. Le réseau commun permet aux conteneurs de se joindre par leur nom.

Pour ouvrir un shell sur un nœud : `docker exec -it mongo1 mongosh --port 27017`.

Tant que le replica set n'est pas initialisé, les serveurs ne savent pas qui est le Primary :

```
rs.status()
→ NotYetInitialized: no replset config has been received
```

### 2.2 Initialiser le Replica Set

Sur `mongo1`, on déclare les trois membres :

```js
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongo1:27017" },
    { _id: 1, host: "mongo2:27018" },
    { _id: 2, host: "mongo3:27019" }
  ]
})
→ { ok: 1 }
```

Quelques secondes plus tard, une première élection a eu lieu :

```
rs.status().members  →  mongo1:27017 PRIMARY    health=1
                        mongo2:27018 SECONDARY  health=1
                        mongo3:27019 SECONDARY  health=1
```

Sur `mongo2`, `db.hello()` indique son rôle et celui du Primary :

```
isWritablePrimary=false  secondary=true  primary=mongo1:27017  me=mongo2:27018
```

### 2.3 Écrire sur le Primary, lire sur un Secondary

```js
// sur mongo1 (Primary)
db.getSiblingDB("tp2").etudiants.insertMany([{nom: "Sow", prenom: "Lamine"}, {nom: "Diallo", prenom: "Awa"}])
db.getSiblingDB("tp2").etudiants.countDocuments()          → 2

// sur mongo2 (Secondary)
db.getMongo().setReadPref("secondary")
db.getSiblingDB("tp2").etudiants.countDocuments()          → 2   (les documents ont été répliqués)
db.getSiblingDB("tp2").etudiants.insertOne({nom: "X"})     → NotWritablePrimary: not primary
```

Le Secondary a reçu les données, mais il **refuse les écritures** : seul le Primary écrit, ce qui garantit un ordre unique des opérations.

L'oplog montre ce que les Secondaries rejouent : une entrée par opération (`op: "i"` pour insert), avec un horodatage `ts`.

```
{"op":"i","ns":"tp2.etudiants","o":{"_id":"6b00745a…b7","nom":"Diallo","prenom":"Awa"},"ts":{…}}
{"op":"i","ns":"tp2.etudiants","o":{"_id":"6b00745a…b6","nom":"Sow","prenom":"Lamine"},"ts":{…}}
```

### 2.4 Write concern : combien de nœuds doivent confirmer ?

```js
insertOne({nom: "Martin"}, {writeConcern: {w: "majority", wtimeout: 5000}})   → acknowledged: true
insertOne({nom: "W2"},     {writeConcern: {w: 2, wtimeout: 3000}})            → acknowledged: true
// avec mongo3 arrêté, il ne reste que 3 nœuds portant des données :
insertOne({nom: "W4"},     {writeConcern: {w: 4, wtimeout: 3000}})            → MongoWriteConcernError: waiting for replication timed out
countDocuments({nom: "W4"})                                                   → 1
```

- `w: 1` : seul le Primary confirme. C'est rapide, mais l'écriture peut être perdue (voir le rollback en 2.9).
- `w: "majority"` : la majorité des nœuds confirme. L'écriture survit alors à n'importe quelle bascule.
- Le dernier test montre un piège : **le timeout n'annule pas l'écriture**. Le document `W4` est bien sur le Primary, MongoDB signale seulement qu'il n'a pas pu obtenir les 4 confirmations à temps.

### 2.5 Panne du Primary : élection automatique

**Arrêt propre** (`docker stop mongo1`) : le Primary s'arrête proprement et demande lui-même à un Secondary à jour de prendre sa place. Les logs de `mongo2` montrent `Starting an election due to step up request`, puis `Election succeeded, assuming primary role` (term 2).

```
mongo1:27017 (not reachable/healthy)
mongo2:27018 PRIMARY
mongo3:27019 SECONDARY
```

Les écritures reprennent aussitôt, sur `mongo2`. Au redémarrage, `mongo1` revient comme `SECONDARY` et **rattrape** les écritures faites pendant son absence : il a bien le document inséré pendant la panne.

**Panne brutale** (`docker kill mongo2`, sans arrêt propre) : personne ne prévient les autres. `mongo3` attend l'**election timeout** (10 s sans heartbeat du Primary), puis lance l'élection : `Starting an election, since we've seen no PRIMARY in election timeout period`. Panne à 16:25:52, nouveau Primary à 16:26:02 : environ **10 s sans écriture possible**.

```mermaid
sequenceDiagram
    participant P as Primary mongo2
    participant S1 as mongo1
    participant S3 as mongo3
    Note over P: panne (kill)
    S3--xP: heartbeat sans réponse
    Note over S3: 10 s sans Primary → candidat (term 3)
    S3->>S1: demande de vote
    S1-->>S3: vote accordé (mongo3 est à jour)
    Note over S3: 2 votes sur 3 = majorité → PRIMARY
```

### 2.6 Plus de majorité : lecture seule

On arrête deux nœuds sur trois. `mongo1` est seul : 1 vote sur 3, pas de majorité, il ne peut pas devenir Primary.

```
mongo1:27017 SECONDARY
mongo2:27018 (not reachable/healthy)
mongo3:27019 (not reachable/healthy)

insertOne(...)     → NotWritablePrimary: not primary
countDocuments()   → 4          (les lectures locales fonctionnent)
```

C'est voulu : sans majorité, MongoDB préfère **refuser les écritures** plutôt que de risquer deux Primarys qui divergent. Dès que les nœuds reviennent, un Primary est élu.

### 2.7 Basculement manuel, gel et priorité

```js
rs.stepDown(60)        // sur le Primary mongo1 : il se retire et ne se représente pas pendant 60 s
→ mongo1 SECONDARY, mongo2 PRIMARY

rs.freeze(120)         // sur mongo3 : ne se présente à aucune élection pendant 120 s

cfg = rs.conf()
cfg.members[0].priority = 10    // mongo1 devient le Primary préféré
rs.reconfig(cfg)
→ logs de mongo1 : "Starting an election for a priority takeover"
→ mongo1 PRIMARY
```

`stepDown` sert aux maintenances : on libère le Primary sans attendre une panne. La **priorité** (1 par défaut, 0 = jamais Primary) indique où l'on veut le Primary, par exemple sur la machine la plus puissante. Un nœud plus prioritaire et à jour reprend la main tout seul.

### 2.8 Arbitre et membre retardé caché

On lance `mongo4` et `mongo5` de la même façon, puis :

```js
rs.addArb("mongo4:27020")
→ NewReplicaSetConfigurationIncompatible: Reconfig attempted to install a config that would change
  the implicit default write concern. Use the setDefaultRWConcern command …

db.adminCommand({setDefaultRWConcern: 1, defaultWriteConcern: {w: "majority"}})
rs.addArb("mongo4:27020")                                                      → ok
rs.add({host: "mongo5:27021", priority: 0, hidden: true, secondaryDelaySecs: 120})  → ok
```

```
mongo1:27017 PRIMARY
mongo2:27018 SECONDARY
mongo3:27019 SECONDARY
mongo5:27021 SECONDARY     (priority 0, hidden, secondaryDelaySecs 120)
mongo4:27020 ARBITER

db.hello()  →  hosts=mongo1:27017,mongo2:27018,mongo3:27019 | arbiters=mongo4:27020
```

- **Arbitre** (`mongo4`) : il vote mais ne stocke rien. Une lecture sur lui renvoie `NotPrimaryOrSecondary`. MongoDB 7 exige de fixer d'abord le write concern par défaut, car l'arbitre change le calcul de la majorité.
- **Membre caché** (`mongo5`) : il n'apparaît pas dans `hosts`, donc les applications ne lui envoient rien. C'est idéal pour les sauvegardes ou l'analyse.
- **Membre retardé** : il applique l'oplog avec 120 s de retard. Une erreur humaine (`drop` d'une collection) n'y arrive que 2 minutes plus tard, ce qui laisse le temps de récupérer les données.

Vérification du retard, 5 s après une insertion sur le Primary :

```
mongo2 : document présent : 1
mongo5 : document présent : 0

rs.printSecondaryReplicationInfo()
source: mongo2:27018   replLag: '0 secs (0 hrs) behind the primary'
source: mongo3:27019   replLag: '0 secs (0 hrs) behind the primary'
source: mongo5:27021   replLag: '33 secs (0.01 hrs) behind the primary'
```

**Piège observé.** Avec `mongo3` arrêté, il reste comme membres votants `mongo1`, `mongo2`, `mongo5` (retardé) et l'arbitre. Une écriture n'est validée par la majorité qu'une fois arrivée sur 3 votants portant des données, donc aussi sur `mongo5`, soit 120 s plus tard. Résultat : une lecture `readConcern: "majority"` juste après l'écriture ne voyait pas encore le document (0 résultat), et une lecture `"linearizable"` a attendu environ 2 minutes avant de répondre. C'est pourquoi on donne aussi **`votes: 0`** à un membre retardé.

### 2.9 Partition réseau et rollback

On coupe le Primary `mongo1` du réseau (`docker network disconnect tp2-net mongo1`) :

```
vu par mongo1 isolé :            vu par les autres (majorité) :
  mongo1 SECONDARY                 mongo1 (not reachable/healthy)
  les autres (not reachable)       mongo2 PRIMARY
                                   mongo3 SECONDARY, mongo5 SECONDARY, mongo4 ARBITER
```

Le côté majoritaire élit un nouveau Primary. Le côté minoritaire voit qu'il a perdu la majorité, et **`mongo1` se rétrograde de lui-même**. À la reconnexion, `mongo1` (priorité 10) redevient Primary.

**Rollback.** On recommence, mais on écrit sur `mongo1` dans les secondes qui suivent son isolement, avant qu'il se rétrograde, avec `w: 1` :

```
insertOne({nom: "Rollback"}, {writeConcern: {w: 1}})   → acknowledged: true
countDocuments({nom: "Rollback"}) sur mongo1 isolé     → 1
```

Pendant ce temps, la majorité a élu `mongo3`, qui n'a jamais reçu ce document. À la reconnexion, `mongo1` constate que son historique diverge : il **annule** son écriture pour se réaligner.

```
countDocuments({nom: "Rollback"}) sur mongo1           → 0
logs : "c":"ROLLBACK" … "Rollback summary" … "totalEntriesRolledBackIncludingNoops":1
fichier : /data/db/rollback/dc456a03-…/removed.2026-11-20T16-32-52.0.bson
bsondump → {"_id":{"$oid":"6b00761fbb877e1c925ca86a"},"nom":"Rollback"}
```

Le document n'est pas complètement perdu : MongoDB le range dans un fichier BSON, d'où on peut le récupérer à la main. Mais l'application avait reçu « OK ». C'est exactement ce que `w: "majority"` empêche : une écriture confirmée par la majorité ne peut pas être annulée.

## 3. La réplication sans maître : Cassandra

Dans Cassandra, **il n'y a pas de Primary** : tous les nœuds sont égaux et forment un **anneau**. Chaque ligne est placée selon le hash de sa clé de partition (son *token*), puis copiée sur *RF* nœuds, *RF* étant le **facteur de réplication** choisi par keyspace. Le client peut écrire ou lire sur **n'importe quel nœud** : celui-ci devient le **coordinateur** de la requête et la transmet aux nœuds qui ont la donnée.

```mermaid
flowchart LR
    C(["client"]) -- "INSERT id=1" --> N1["cass1<br/>(coordinateur)"]
    N1 -- "copie 1" --> R1["cass1"]
    N1 -- "copie 2" --> R2["cass2"]
    N1 -- "copie 3" --> R3["cass3"]
```

À chaque requête, le client choisit le **niveau de cohérence** : le nombre de copies qui doivent répondre.

| Niveau | Réponses attendues (RF = 3) | Effet |
|---|---|---|
| `ONE` | 1 | très disponible, mais on peut lire une copie en retard |
| `QUORUM` | 2 (⌊3/2⌋ + 1) | si l'écriture et la lecture sont en `QUORUM`, la lecture voit forcément la dernière écriture (2 + 2 > 3) |
| `ALL` | 3 | cohérence maximale, mais la moindre panne bloque la requête |

### 3.1 Démarrer le cluster

```bash
./demarrer_cassandra.sh
```

Le script lance `cass1`, `cass2` et `cass3` dans le même datacenter `dc1`, **un par un** : Cassandra refuse que deux nœuds rejoignent l'anneau en même temps. `cass1` est le **seed**, le nœud que les autres contactent pour découvrir le cluster. Ensuite, les nœuds échangent leur état entre eux par *gossip*.

```
nodetool status
--  Address     Load        Tokens  Owns (effective)  Rack
UN  172.21.0.4  104.24 KiB  16      76.0%             rack1     (cass3)
UN  172.21.0.2  109.39 KiB  16      64.7%             rack1     (cass1)
UN  172.21.0.3  75.17 KiB   16      59.3%             rack1     (cass2)
```

`UN` signifie Up / Normal. Pendant que `cass3` rejoignait l'anneau, il apparaissait `UJ` (Up / Joining).

### 3.2 Un keyspace répliqué 3 fois

```bash
docker exec -i cass1 cqlsh < cassandra.cql
```

```sql
CREATE KEYSPACE tp2 WITH replication = {'class': 'NetworkTopologyStrategy', 'dc1': 3};
```

`NetworkTopologyStrategy` avec `'dc1': 3` place 3 copies de chaque ligne dans le datacenter `dc1`. Avec 3 nœuds, chacun a donc tout :

```
nodetool status tp2       →  Owns (effective) = 100.0 % pour les 3 nœuds
nodetool getendpoints tp2 etudiants 1
172.21.0.2                    (cass1)
172.21.0.4                    (cass3)
172.21.0.3                    (cass2)
```

### 3.3 Une panne : les niveaux de cohérence en pratique

On arrête `cass3` (`DN` = Down / Normal dans `nodetool status`), puis on lit la ligne `id = 1` :

| Niveau | Résultat avec 2 nœuds sur 3 |
|---|---|
| `ONE` | `1 | Sow | Lamine` ✔ |
| `QUORUM` | `1 | Sow | Lamine` ✔ |
| `ALL` | `Unavailable: Cannot achieve consistency level ALL` ✘ |

L'écriture `INSERT … (4, 'Pendant', 'Panne')` en `QUORUM` réussit, puisque 2 copies sur 3 suffisent. On arrête ensuite aussi `cass2`. Seul `cass1` reste :

| Requête | Résultat avec 1 nœud sur 3 |
|---|---|
| lecture `ONE` de `id = 4` | `4 | Pendant | Panne` ✔ |
| lecture `QUORUM` | `Cannot achieve consistency level QUORUM` ✘ |
| écriture `ONE` de `(5, 'Seul', 'Noeud')` | réussie ✔ |

Contrairement à MongoDB, qui passe en lecture seule sans majorité, Cassandra **continue d'accepter les écritures** tant que le niveau de cohérence demandé peut être atteint. C'est le choix « disponibilité d'abord » (AP dans le théorème CAP), alors que MongoDB privilégie la cohérence (CP).

### 3.4 Retour des nœuds : le *hinted handoff*

Pendant la panne, le coordinateur `cass1` a gardé les écritures destinées aux nœuds absents dans des **hints** (des « indices »), un fichier par nœud manquant :

```
ls /var/lib/cassandra/hints/
ac4d965b-…-1795192597540-2.hints     (pour cass3, identifié par son Host ID)
4ddbcee6-…-1795192637541-2.hints     (pour cass2)
```

Quand les nœuds reviennent, `cass1` leur renvoie ces écritures :

```
Finished hinted handoff of file 4ddbcee6-…hints to endpoint /172.21.0.3   (cass2)
Finished hinted handoff of file ac4d965b-…hints to endpoint /172.21.0.4   (cass3)
```

Preuve : on arrête `cass1` et `cass2`, et on lit sur `cass3` seul :

```
CONSISTENCY ONE; SELECT * FROM tp2.etudiants;   (sur cass3)
 id | nom     | prenom
  5 |    Seul |  Noeud      ← écrit pendant que cass3 était arrêté
  1 |     Sow | Lamine
  2 |  Diallo |    Awa
  4 | Pendant |  Panne      ← écrit pendant que cass3 était arrêté
  3 |  Martin |    Leo
```

`cass3` a reçu les deux lignes écrites pendant son absence. Si un nœud reste absent plus longtemps que la durée de conservation des hints (3 h par défaut), on le resynchronise avec `nodetool repair`.

## 4. MongoDB et Cassandra : bilan

| | MongoDB (Replica Set) | Cassandra |
|---|---|---|
| Architecture | maître-esclave : 1 Primary, des Secondaries | sans maître : anneau de nœuds égaux |
| Écritures | sur le Primary uniquement | sur n'importe quel nœud (coordinateur) |
| Panne du maître | élection, environ 10 s sans écriture | pas de maître, pas d'interruption |
| Sans majorité | lecture seule | fonctionne si le niveau de cohérence demandé est atteignable (`ONE`) |
| Réglage de la cohérence | `writeConcern`, `readConcern`, `readPreference` | niveau de cohérence par requête (`ONE`, `QUORUM`, `ALL`…) |
| Rattrapage d'un nœud revenu | il relit l'oplog du Primary ; écritures non répliquées annulées (rollback) | hinted handoff, puis `nodetool repair` |
| Théorème CAP | plutôt CP (cohérence) | plutôt AP (disponibilité), cohérence réglable |
