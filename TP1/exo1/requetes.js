// TP1 - Exercice 1 : base lesfilms
// Lancer : mongosh lesfilms requetes.js
db = db.getSiblingDB("lesfilms");
const show = (label, cursor) => {
  print(`\n--- ${label}`);
  cursor.forEach(d => printjson(d));
};

// 1. Vérifier l'import
print("Q1 nombre de films :", db.films.countDocuments());

// 2. Structure d'un document
print("\nQ2 un document :");
printjson(db.films.findOne());

// 3. Films d'action
show("Q3 films d'action (titres)", db.films.find({ genre: "Action" }, { _id: 0, title: 1 }));

// 4. Nombre de films d'action
print("\nQ4 nombre de films d'action :", db.films.countDocuments({ genre: "Action" }));

// 5. Films d'action produits en France
show("Q5 action + France", db.films.find({ genre: "Action", country: "FR" }, { _id: 0, title: 1, year: 1 }));

// 6. Films d'action produits en France en 1963
show("Q6 action + France + 1963", db.films.find({ genre: "Action", country: "FR", year: 1963 }, { _id: 0, title: 1, year: 1 }));

// 7. Films d'action en France sans les grades
show("Q7 sans grades", db.films.find({ genre: "Action", country: "FR" }, { grades: 0 }));

// 8. Idem sans les identifiants
show("Q8 sans grades ni _id", db.films.find({ genre: "Action", country: "FR" }, { grades: 0, _id: 0 }));

// 9. Titres et grades, sans _id
show("Q9 titre + grades", db.films.find({ genre: "Action", country: "FR" }, { _id: 0, title: 1, grades: 1 }));

// 10. Au moins une note > 10
show("Q10 au moins une note > 10", db.films.find(
  { genre: "Action", country: "FR", "grades.note": { $gt: 10 } },
  { _id: 0, title: 1, "grades.note": 1 }
));

// 11. Toutes les notes > 10 (aucune note <= 10)
show("Q11 toutes les notes > 10", db.films.find(
  { genre: "Action", country: "FR", grades: { $not: { $elemMatch: { note: { $lte: 10 } } } } },
  { _id: 0, title: 1, "grades.note": 1 }
));

// 12. Genres distincts
print("\nQ12 genres :", db.films.distinct("genre"));

// 13. Grades distincts
print("\nQ13 grades :", db.films.distinct("grades.grade"));

// 14. Films avec au moins un de ces artistes
show("Q14 artistes 4, 18, 11", db.films.find(
  { "actors._id": { $in: ["artist:4", "artist:18", "artist:11"] } },
  { _id: 0, title: 1 }
));

// 15. Films sans résumé (champ absent ou vide)
show("Q15 sans résumé", db.films.find(
  { $or: [{ summary: { $exists: false } }, { summary: "" }, { summary: null }] },
  { _id: 0, title: 1 }
));

// 16. Leonardo DiCaprio en 1997
show("Q16 DiCaprio ET 1997", db.films.find(
  { actors: { $elemMatch: { first_name: "Leonardo", last_name: "DiCaprio" } }, year: 1997 },
  { _id: 0, title: 1, year: 1 }
));

// 17. Leonardo DiCaprio OU 1997
show("Q17 DiCaprio OU 1997", db.films.find(
  { $or: [
    { actors: { $elemMatch: { first_name: "Leonardo", last_name: "DiCaprio" } } },
    { year: 1997 }
  ] },
  { _id: 0, title: 1, year: 1 }
));
