// TP3 : ajoute les shards et partitionne la collection films
sh.addShard("replicashard1/tp3-shard1:20004");
sh.addShard("replicashard2/tp3-shard2:20005");

// Chunks de 1 Mo pour voir des migrations (128 Mo par défaut)
db.getSiblingDB("config").settings.updateOne(
  { _id: "chunksize" }, { $set: { value: 1 } }, { upsert: true });

sh.enableSharding("mabasefilms");
sh.shardCollection("mabasefilms.films", { titre: 1 });

// Le programme insère les films un par un : w: 1 évite d'attendre le disque à chaque fois
db.adminCommand({ setDefaultRWConcern: 1, defaultWriteConcern: { w: 1 } });
