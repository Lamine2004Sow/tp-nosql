// TP1 - Partie 3 (sample_mflix) - Section 3 : mises à jour
db = db.getSiblingDB("sample_mflix");
const voir = (filtre, proj) => printjson(db.movies.findOne(filtre, { _id: 0, title: 1, ...proj }));

// 11. Ajouter un champ "etat"
printjson(db.movies.updateOne({ title: "Jaws" }, { $set: { etat: "culte" } }));
voir({ title: "Jaws" }, { etat: 1 });

// 12. Incrémenter les votes IMDb de 100
voir({ title: "Inception" }, { "imdb.votes": 1 });
printjson(db.movies.updateOne({ title: "Inception" }, { $inc: { "imdb.votes": 100 } }));
voir({ title: "Inception" }, { "imdb.votes": 1 });

// 13. Supprimer le champ "poster" de tous les films
print("films avec poster avant :", db.movies.countDocuments({ poster: { $exists: true } }));
printjson(db.movies.updateMany({}, { $unset: { poster: "" } }));
print("films avec poster après :", db.movies.countDocuments({ poster: { $exists: true } }));

// 14. Modifier le réalisateur
// Il y a deux "Titanic" (1996 et 1997) : on filtre aussi sur l'année
voir({ title: "Titanic", year: 1997 }, { year: 1, directors: 1 });
printjson(db.movies.updateOne({ title: "Titanic", year: 1997 }, { $set: { directors: ["James Cameron"] } }));
voir({ title: "Titanic", year: 1997 }, { year: 1, directors: 1 });
