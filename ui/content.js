// Contenu des écrans : lignes, arrêts, actus, quiz, radio, clips.
// Ce fichier est remplaçable à distance (mise à jour du créateur).
// ATTENTION : les coordonnées ci-dessous sont des valeurs d'exemple à remplacer par les vrais arrêts.
window.AGJ_CONTENT = {
  version: "1.0.0",
  limit: 50,
  lines: [
    { id: "1", name: "Ligne 1", stops: [
      { n: "Étoile Rouge", lat: 6.3586, lon: 2.4086 },
      { n: "Stade de l'Amitié", lat: 6.3769, lon: 2.3858 },
      { n: "Cadjèhoun", lat: 6.3622, lon: 2.3794 },
      { n: "Haie Vive", lat: 6.3548, lon: 2.3975 },
      { n: "Fidjrossè", lat: 6.3547, lon: 2.3485 }
    ] },
    { id: "2", name: "Ligne 2", stops: [
      { n: "Dantokpa", lat: 6.3680, lon: 2.4260 },
      { n: "Jonquet", lat: 6.3700, lon: 2.4130 },
      { n: "Étoile Rouge", lat: 6.3586, lon: 2.4086 }
    ] },
    { id: "3", name: "Ligne 3", stops: [
      { n: "Akpakpa", lat: 6.3560, lon: 2.4380 },
      { n: "Saint-Michel", lat: 6.3650, lon: 2.4200 },
      { n: "Gbégamey", lat: 6.3560, lon: 2.4000 }
    ] },
    { id: "4", name: "Ligne 4", stops: [
      { n: "Aéroport", lat: 6.3573, lon: 2.3844 },
      { n: "Cadjèhoun", lat: 6.3622, lon: 2.3794 },
      { n: "Fidjrossè", lat: 6.3547, lon: 2.3485 }
    ] }
  ],
  radio: { name: "Radio Cotonou", sub: "Afrobeat · en direct", url: "" },
  videos: [
    // { title: "Clip du jour", sub: "Afrobeat · 3:42", src: "media/clip1.mp4" }
  ],
  news: [
    { tag: "MÉTÉO", txt: "Ciel dégagé, 31° cet après-midi", when: "maintenant" },
    { tag: "SPORT", txt: "Le résumé du match du week-end", when: "il y a 1 h" },
    { tag: "CULTURE", txt: "Le festival de la semaine commence ce soir", when: "il y a 3 h" },
    { tag: "TRAFIC", txt: "Circulation fluide sur toute la ligne", when: "maintenant" }
  ],
  quiz: [
    { q: "Quelle est la capitale du Bénin ?", a: ["Cotonou", "Porto-Novo", "Parakou"], ok: 1 },
    { q: "Quel océan borde Cotonou ?", a: ["Atlantique", "Indien", "Pacifique"], ok: 0 },
    { q: "Quelle est la monnaie du Bénin ?", a: ["Naira", "Franc CFA", "Cedi"], ok: 1 },
    { q: "Sur quel lac se trouve Ganvié ?", a: ["Lac Nokoué", "Lac Togo", "Lac Ahémé"], ok: 0 }
  ]
};
