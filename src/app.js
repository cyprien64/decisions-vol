// Navigation, sauvegarde et événements. Les écrans (ecrans.js) et les règles (partie.js) sont ailleurs.
import * as ecrans from './ecrans.js';
import { nouvelle, decider, consulter, rejouerDepuis, restaurer, ecranVol, debriefing } from './partie.js';
import { lire, ecrire } from './stockage.js';

const app = document.getElementById('app');
const donnees = lire();
const charges = new Map();
let scenarios = [];
let svg = '';
let ecran = 'accueil';
let scenario = null; // vol affiché
let partie = null;

const json = async (chemin) => {
  const r = await fetch(chemin);
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return r.json();
};
async function charger(id) {
  if (!charges.has(id)) charges.set(id, await json(`scenarios/${encodeURIComponent(id)}.json`));
  return charges.get(id);
}
function garder(enCours) {
  donnees.en_cours = enCours;
  ecrire(donnees);
}

const RENDU = {
  accueil: () => ecrans.accueil({ scenarios, enCours: donnees.en_cours, termines: donnees.termines, svg }),
  briefing: () => ecrans.briefing({
    scenario,
    limites: donnees.limites[scenario.id],
    remplace: scenarios.find((s) => s.id === donnees.en_cours?.scenario)?.titre ?? null,
  }),
  vol: () => {
    const v = ecranVol(scenario, partie);
    return ecrans[v.fini ? 'fin' : 'vol'](v, scenario, { svg });
  },
  debrief: () => ecrans.debrief(debriefing(scenario, partie), scenario),
};

function afficher(nom, focus = true) {
  ecran = nom;
  app.dataset.ecran = nom;
  app.innerHTML = RENDU[nom]();
  if (!focus) return;
  scrollTo(0, 0);
  app.querySelector('h1').focus({ preventScroll: true });
}

// Historique : l'accueil, puis une seule entrée pour tout le vol. « Précédent » ramène donc à l'accueil.
function aller(nom) {
  if (nom === 'accueil') {
    if (history.state?.jeu) history.back(); // l'affichage se fait dans popstate
    else afficher('accueil');
    return;
  }
  if (!history.state?.jeu) history.pushState({ jeu: true }, '');
  afficher(nom);
}
addEventListener('popstate', () => {
  if (!history.state?.jeu) afficher('accueil');
  else if (partie && donnees.en_cours === partie) afficher('vol'); // « Suivant » : reprend le vol
  else history.back();
});

const ACTIONS = {
  accueil: () => aller('accueil'),
  async debut(bouton) {
    scenario = await charger(bouton.dataset.scenario);
    aller('briefing');
  },
  async vol() {
    scenario = await charger(donnees.en_cours.scenario);
    partie = donnees.en_cours;
    aller('vol');
  },
  debrief() {
    donnees.termines[scenario.id] = new Date().toISOString().slice(0, 10);
    garder(null);
    aller('debrief');
  },
};

function echec(erreur) {
  console.error(erreur);
  app.innerHTML = '<h1 tabindex="-1">Chargement impossible</h1><p>Vérifie ta connexion, puis recharge la page.</p>';
}

app.addEventListener('click', (e) => {
  const bouton = e.target.closest('button');
  if (bouton?.dataset.replay) {
    partie = rejouerDepuis(partie, Number(bouton.dataset.replay));
    garder(partie);
    aller('vol');
  } else if (bouton?.dataset.go) {
    Promise.resolve(ACTIONS[bouton.dataset.go](bouton)).catch(echec);
  }
});

app.addEventListener('change', (e) => {
  const { form } = e.target;
  if (form) form.querySelector('.btn-principal').disabled = !form.checkValidity();
});

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const valeurs = new FormData(e.target);
  if (ecran === 'briefing') {
    const limites = Object.fromEntries([...valeurs].map(([champ, v]) => [champ, champ === 'heure' ? v : Number(v)]));
    donnees.limites[scenario.id] = limites;
    partie = nouvelle(scenario, limites);
  } else partie = decider(partie, valeurs.get('choix'));
  garder(partie);
  aller('vol');
});

app.addEventListener('toggle', (e) => {
  if (!e.target.open || e.target.dataset.info === undefined) return;
  partie = consulter(partie, Number(e.target.dataset.info));
  garder(partie);
}, true); // « toggle » ne remonte pas : écoute en capture

try {
  // Le dessin est facultatif : sans lui, le site reste jouable.
  [scenarios, svg] = await Promise.all([
    json('scenarios/index.json'),
    fetch('scenes/vue.svg').then((r) => (r.ok ? r.text() : '')).catch(() => ''),
  ]);
  if (donnees.en_cours) {
    const connu = scenarios.some((s) => s.id === donnees.en_cours.scenario);
    garder(connu ? restaurer(await charger(donnees.en_cours.scenario), donnees.en_cours) : null);
  }
  const demandee = location.hash.slice(1); // lien direct depuis la version 2 : decisions.html#<histoire>
  history.replaceState(null, '', location.pathname);
  afficher('accueil', false);
  if (scenarios.some((s) => s.id === demandee)) await ACTIONS.debut({ dataset: { scenario: demandee } });
} catch (e) { echec(e); }

navigator.serviceWorker?.register('sw.js').catch(() => {}); // sans hors ligne, le site marche quand même
