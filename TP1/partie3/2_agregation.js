// TP1 - Partie 3 (sample_mflix) - Section 2 : agrégation
db = db.getSiblingDB("sample_mflix");
const run = (label, pipeline, n = 10) => {
  print(`\n${label}`);
  db.movies.aggregate([...pipeline, { $limit: n }]).forEach(d => print(JSON.stringify(d)));
};

// 6. Nombre de films par année
run("Q6 films par année (10 premières)", [
  { $group: { _id: "$year", total: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]);

// 7. Moyenne des notes IMDb par genre
run("Q7 moyenne IMDb par genre", [
  { $unwind: "$genres" },
  { $group: { _id: "$genres", moyenne: { $avg: "$imdb.rating" } } },
  { $sort: { moyenne: -1 } }
]);

// 8. Nombre de films par pays
run("Q8 films par pays", [
  { $unwind: "$countries" },
  { $group: { _id: "$countries", total: { $sum: 1 } } },
  { $sort: { total: -1 } }
]);

// 9. Top 5 des réalisateurs (nombre de films)
run("Q9 top 5 réalisateurs", [
  { $unwind: "$directors" },
  { $group: { _id: "$directors", total: { $sum: 1 } } },
  { $sort: { total: -1 } }
], 5);

// 10. Films triés par note IMDb (on écarte les notes absentes ou vides)
run("Q10 films par note IMDb", [
  { $match: { "imdb.rating": { $type: "number" } } },
  { $sort: { "imdb.rating": -1 } },
  { $project: { _id: 0, title: 1, "imdb.rating": 1 } }
]);
