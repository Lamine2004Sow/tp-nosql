// TP4 - Partie 2 : MapReduce sur la base lesfilms
// Lancer : mongosh --quiet mapreduce.js
db = db.getSiblingDB("lesfilms");

// Lance un MapReduce et renvoie les résultats
const mr = (map, reduce, finalize) => {
  const options = { out: { inline: 1 } };
  if (finalize) options.finalize = finalize;
  return db.films.mapReduce(map, reduce, options).results;
};

// Affiche le nombre de résultats et les premiers
const afficher = (question, resultats, n = 5) => {
  print(`\n${question} (${resultats.length} résultats)`);
  resultats.slice(0, n).forEach(r => print(JSON.stringify(r)));
};

const parValeur = (a, b) => b.value - a.value;
const parCle = (a, b) => (a._id < b._id ? -1 : 1);

// Fonctions utilisées dans plusieurs questions
const somme = function (cle, valeurs) { return Array.sum(valeurs); };

const sommeEtNombre = function (cle, valeurs) {
  const r = { somme: 0, nb: 0 };
  valeurs.forEach(v => { r.somme += v.somme; r.nb += v.nb; });
  return r;
};

const moyenne = function (cle, r) { return r.somme / r.nb; };

// 1. Nombre total de films
afficher("Q1 nombre de films", mr(
  function () { emit("total", 1); },
  somme
));

// 2. Nombre de films par genre
afficher("Q2 films par genre", mr(
  function () { emit(this.genre, 1); },
  somme
).sort(parValeur));

// 3. Nombre de films par réalisateur
afficher("Q3 films par réalisateur", mr(
  function () { emit(this.director.first_name + " " + this.director.last_name, 1); },
  somme
).sort(parValeur));

// 4. Nombre d'acteurs uniques : une clé par acteur, puis on compte les clés
const acteurs = mr(
  function () { this.actors.forEach(a => emit((a.first_name + " " + a.last_name).trim(), 1)); },
  somme
);
print("\nQ4 acteurs uniques :", acteurs.length);

// 5. Nombre de films par année
afficher("Q5 films par année", mr(
  function () { emit(this.year, 1); },
  somme
).sort(parCle));

// 6. Note moyenne par film
afficher("Q6 moyenne par film", mr(
  function () { this.grades.forEach(g => emit(this.title, { somme: g.note, nb: 1 })); },
  sommeEtNombre,
  moyenne
).sort(parValeur));

// 7. Note moyenne par genre
afficher("Q7 moyenne par genre", mr(
  function () { this.grades.forEach(g => emit(this.genre, { somme: g.note, nb: 1 })); },
  sommeEtNombre,
  moyenne
).sort(parValeur));

// 8. Note moyenne par réalisateur
const moyennesRealisateurs = mr(
  function () {
    const nom = this.director.first_name + " " + this.director.last_name;
    this.grades.forEach(g => emit(nom, { somme: g.note, nb: 1 }));
  },
  sommeEtNombre,
  moyenne
).sort(parValeur);
afficher("Q8 moyenne par réalisateur", moyennesRealisateurs);

// 9. Film avec la note la plus élevée (on garde les ex aequo)
afficher("Q9 note maximale", mr(
  function () {
    const max = Math.max(...this.grades.map(g => g.note));
    emit("max", { note: max, films: [this.title] });
  },
  function (cle, valeurs) {
    let r = { note: -1, films: [] };
    valeurs.forEach(v => {
      if (v.note > r.note) r = { note: v.note, films: v.films };
      else if (v.note === r.note) r.films = r.films.concat(v.films);
    });
    return r;
  }
));

// 10. Nombre de notes supérieures à 70
afficher("Q10 notes > 70", mr(
  function () { this.grades.forEach(g => { if (g.note > 70) emit("notes > 70", 1); }); },
  somme
));

// 11. Acteurs par genre, sans doublons
const acteursParGenre = mr(
  function () {
    const noms = this.actors.map(a => (a.first_name + " " + a.last_name).trim());
    emit(this.genre, { acteurs: Array.from(new Set(noms)) });
  },
  function (cle, valeurs) {
    const noms = new Set();
    valeurs.forEach(v => v.acteurs.forEach(a => noms.add(a)));
    return { acteurs: Array.from(noms) };
  }
);
print(`\nQ11 acteurs par genre (${acteursParGenre.length} résultats)`);
acteursParGenre.sort((a, b) => b.value.acteurs.length - a.value.acteurs.length).forEach(r =>
  print(`${r._id} : ${r.value.acteurs.length} acteurs, dont ${r.value.acteurs.slice(0, 3).join(", ")}`));

// 12. Acteurs présents dans le plus de films
afficher("Q12 acteurs les plus présents", acteurs.sort(parValeur), 8);

// 13. Films par grade majoritaire (en cas d'égalité, on garde la meilleure lettre)
const parGrade = mr(
  function () {
    const nb = {};
    this.grades.forEach(g => { nb[g.grade] = (nb[g.grade] || 0) + 1; });
    const lettre = Object.keys(nb).sort().reduce((a, b) => (nb[b] > nb[a] ? b : a));
    emit(lettre, { films: [this.title] });
  },
  function (cle, valeurs) {
    let films = [];
    valeurs.forEach(v => { films = films.concat(v.films); });
    return { films: films };
  }
).sort(parCle);
print("\nQ13 films par grade majoritaire");
parGrade.forEach(r => print(`${r._id} : ${r.value.films.length} films, dont ${r.value.films.slice(0, 2).join(", ")}`));

// 14. Note moyenne par année
afficher("Q14 moyenne par année", mr(
  function () { this.grades.forEach(g => emit(this.year, { somme: g.note, nb: 1 })); },
  sommeEtNombre,
  moyenne
).sort(parCle));

// 15. Réalisateurs avec une moyenne supérieure à 80
afficher("Q15 réalisateurs > 80", moyennesRealisateurs.filter(r => r.value > 80));
