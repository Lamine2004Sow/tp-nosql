// TP1 - Partie 3 (sample_mflix) - Section 1 : filtrer et projeter
db = db.getSiblingDB("sample_mflix");

// 1. 5 films sortis depuis 2015
print("Q1");
db.movies.find({ year: { $gte: 2015 } }, { _id: 0, title: 1, year: 1 }).limit(5).forEach(printjson);

// 2. Films de genre "Comedy"
print("\nQ2 comédies :", db.movies.countDocuments({ genres: "Comedy" }));
db.movies.find({ genres: "Comedy" }, { _id: 0, title: 1 }).limit(5).forEach(printjson);

// 3. Films sortis entre 2000 et 2005 (inclus)
print("\nQ3 2000-2005 :", db.movies.countDocuments({ year: { $gte: 2000, $lte: 2005 } }));
db.movies.find({ year: { $gte: 2000, $lte: 2005 } }, { _id: 0, title: 1, year: 1 }).limit(5).forEach(printjson);

// 4. Films à la fois "Drama" ET "Romance"
print("\nQ4 Drama + Romance :", db.movies.countDocuments({ genres: { $all: ["Drama", "Romance"] } }));
db.movies.find({ genres: { $all: ["Drama", "Romance"] } }, { _id: 0, title: 1, genres: 1 }).limit(5).forEach(printjson);

// 5. Films sans champ "rated"
print("\nQ5 sans rated :", db.movies.countDocuments({ rated: { $exists: false } }));
db.movies.find({ rated: { $exists: false } }, { _id: 0, title: 1 }).limit(5).forEach(printjson);
