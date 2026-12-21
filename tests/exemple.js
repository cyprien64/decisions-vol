// Scénario de test, volontairement sans contenu aéronautique réel : il sert au moteur, pas aux pilotes.
export const exemple = () => ({
  format: 1, id: 'exemple', titre: 'Exemple', resume: 'Test du moteur', objectif: 'Tester', theme: 'Test', difficulte: 1, duree_jeu_min: 1,
  briefing: { texte: 'Lire', limites: [
    { champ: 'plafond_ft', texte: 'Plafond', unite: 'ft', sens: 'min', valeurs: [1500, 2000, 3000] },
    { champ: 'autonomie_min', texte: 'Autonomie', unite: 'min', sens: 'min', valeurs: [30, 45, 60] },
    { champ: 'heure', texte: 'Heure', sens: 'max', valeurs: ['23:00', '23:30', '23:45'] },
  ] },
  route: { points: [{ nom: 'Un', type: 'depart', position: [5, 50] }, { nom: 'Deux', type: 'destination', position: [95, 50] }] },
  avion: { nom: 'Avion de test', fictif: true, conso_l_h: 30 },
  etat_initial: { heure: '23:30', carburant_l: 30, faits: { prevenu: false } },
  sources: { s1: { titre: 'Source de test', url: 'https://example.org/', consulte: '2026-12-22', statut: 'verifie' } },
  alertes: [{ si: [['carburant_l', '<', 16]], texte: 'Carburant bas', sources: ['s1'] }],
  depart: 'a',
  etapes: {
    a: {
      titre: 'A', position: [50, 50], texte: 'Départ', meteo: { plafond_ft: 2500, visibilite_m: 8000 }, infos: [{ demande: 'Météo ?', reponse: 'Stable' }], observations: [{ type: 'visuel', texte: 'Repère' }],
      choix: [
        { id: 'attendre', texte: 'Attendre', poursuit: true, marge: 'reduite', duree_min: 40, vers: 'b', conseil: 'Consomme', regles: [{ texte: 'Une règle', sources: ['s1'] }] },
        { id: 'appeler', texte: 'Appeler', poursuit: false, marge: 'conservee', duree_min: 2, faits: { prevenu: true }, vers: 'b', conseil: 'Informe' },
      ],
    },
    b: {
      titre: 'B', position: [50, 50], texte: 'Suite', bascules: [{ si: [['heure', '<', '23:40'], ['prevenu', '=', true]], vers: 'fin_ok' }],
      choix: [
        { id: 'poser', texte: 'Poser', poursuit: true, marge: 'conservee', duree_min: 5, vers: 'fin_ok', conseil: 'Termine' },
        { id: 'insister', texte: 'Insister', poursuit: true, marge: 'perdue', duree_min: 60, vers: 'fin_ko', conseil: 'Panne' },
      ],
    },
    fin_ok: { titre: 'Posé', position: [50, 50], texte: 'Fin', fin: { issue: 'bonne', lecons: ['Une leçon'] } },
    fin_ko: { titre: 'Panne', position: [50, 50], texte: 'Fin', fin: { issue: 'mauvaise', lecons: ['Une leçon'] } },
  },
});
