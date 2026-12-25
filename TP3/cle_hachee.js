// TP3 : même données, mais avec une clé hachée sur _id
const base = db.getSiblingDB("mabasefilms");
sh.shardCollection("mabasefilms.films_hash", { _id: "hashed" });

// Copier les films dans la nouvelle collection
base.films.aggregate([{ $merge: { into: "films_hash" } }]);
printjson(base.films_hash.getShardDistribution());

// Comparer les requêtes : combien de shards sont interrogés ?
const shards = (collection, filtre) => {
  const plan = base[collection].find(filtre).explain().queryPlanner.winningPlan;
  return `${plan.stage}, ${plan.shards.length} shard(s)`;
};
const id = base.films.findOne()._id;
print("films, par titre       :", shards("films", { titre: "La Nuit Rouge" }));
print("films, par genre       :", shards("films", { genre: "Drame" }));
print("films_hash, par _id    :", shards("films_hash", { _id: id }));
print("films_hash, par titre  :", shards("films_hash", { titre: "La Nuit Rouge" }));
