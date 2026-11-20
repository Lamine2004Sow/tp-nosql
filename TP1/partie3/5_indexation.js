// TP1 - Partie 3 (sample_mflix) - Section 5 : indexation
db = db.getSiblingDB("sample_mflix");
const stats = (label) => {
  const e = db.movies.find({ year: 1995 }).explain("executionStats");
  const s = e.executionStats;
  let st = e.queryPlanner.winningPlan;
  while (st.inputStage) st = st.inputStage;
  print(`${label} : étape=${st.stage}, nReturned=${s.nReturned}, totalKeysExamined=${s.totalKeysExamined}, totalDocsExamined=${s.totalDocsExamined}, executionTimeMillis=${s.executionTimeMillis}`);
};

// Repartir d'un état propre
try { db.movies.dropIndex({ year: 1 }); } catch (e) {}
try { db.movies.dropIndex({ year: 1, "imdb.rating": -1 }); } catch (e) {}

// 21 (avant). Requête sans index
stats("Sans index");

// 19. Index sur year
print(db.movies.createIndex({ year: 1 }));

// 20. Index existants
db.movies.getIndexes().forEach(i => print(JSON.stringify(i.key), i.name));

// 21 (après). Même requête avec index
stats("Avec index");

// 22. Supprimer l'index sur year
printjson(db.movies.dropIndex({ year: 1 }));

// 23. Index composé year + imdb.rating
print(db.movies.createIndex({ year: 1, "imdb.rating": -1 }));
db.movies.getIndexes().forEach(i => print(JSON.stringify(i.key), i.name));
stats("Avec index composé");
