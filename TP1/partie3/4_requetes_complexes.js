// TP1 - Partie 3 (sample_mflix) - Section 4 : requêtes complexes
db = db.getSiblingDB("sample_mflix");

// 15. Meilleure note IMDb par décennie, avec le titre du film
print("Q15");
db.movies.aggregate([
  { $match: { "imdb.rating": { $type: "number" }, year: { $type: "number" } } },
  { $sort: { "imdb.rating": -1 } },
  { $group: {
    _id: { $subtract: ["$year", { $mod: ["$year", 10] }] },
    maxRating: { $first: "$imdb.rating" },
    title: { $first: "$title" }
  } },
  { $sort: { _id: 1 } }
]).forEach(d => print(JSON.stringify(d)));

// 16. Titres commençant par "Star"
print("\nQ16 :", db.movies.countDocuments({ title: /^Star/ }));
db.movies.find({ title: /^Star/ }, { _id: 0, title: 1 }).limit(5).forEach(printjson);

// 17. Films avec plus de 2 genres
// Version du sujet ($where exécute du JavaScript sur chaque document, lent)
// countDocuments refuse $where (il passe par une agrégation), on compte donc le curseur de find()
print("\nQ17 $where :", db.movies.find({ $where: "this.genres && this.genres.length > 2" }, { _id: 1 }).toArray().length);
// Version recommandée : $expr + $size, évaluée par le moteur
print("Q17 $expr  :", db.movies.countDocuments({ $expr: { $gt: [{ $size: { $ifNull: ["$genres", []] } }, 2] } }));
// Autre écriture : un 3e genre existe
print("Q17 genres.2 :", db.movies.countDocuments({ "genres.2": { $exists: true } }));

// 18. Films de Christopher Nolan
print("\nQ18");
db.movies.find({ directors: "Christopher Nolan" }, { _id: 0, title: 1, year: 1, "imdb.rating": 1 })
  .sort({ year: 1 }).forEach(d => print(JSON.stringify(d)));
