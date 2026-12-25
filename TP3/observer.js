// TP3 : affiche la répartition des films et des chunks
const config = db.getSiblingDB("config");
const uuid = config.collections.findOne({ _id: "mabasefilms.films" }).uuid;
const stats = db.getSiblingDB("admin").aggregate([
  { $shardedDataDistribution: {} },
  { $match: { ns: "mabasefilms.films" } }
]).toArray()[0];
// numOwnedDocuments ne compte pas les copies laissées par une migration
const films = stats.shards.map(s => `${s.shardName} : ${s.numOwnedDocuments} films`).sort().join(" | ");
const chunks = config.chunks.aggregate([
  { $match: { uuid: uuid } },
  { $group: { _id: "$shard", nb: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).toArray().map(c => `${c._id} : ${c.nb} chunks`).join(" | ");
const migrations = config.changelog.countDocuments({ what: "moveChunk.commit", ns: "mabasefilms.films" });
print(`${films} || ${chunks} || ${migrations} migrations`);
