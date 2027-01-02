import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Edition, Etat, Fait, ModeTest, Qcm, Zone } from '../domain/types';
import { AUCUNE_INDEX, ZONE_LABEL, libelleBonneReponse, selectionJuste, verdictQcm } from '../domain/types';
import {
  ajouterHistorique, appliquerReponse, appliquerResultatCarte, appliquerSerieQcm, bilanSession, cartesDues,
  construireSession, construireSessionCartes, construireSessionDimanche, correctionComplete, dateJour, editionSemaine,
  faiblesses, faitEssentiel, filtrerFaits, fmtDate, fmtDateCourt,
  editionsPeriodes, espacesFaitsMajeurs, grouperParTheme, moisLabel, notificationsNonLues,
  planDuJour, progressionLecture, questionsDues,
  construireSessionTheme,
  questionsRatees, themeFait,
  type EtapePlan, type IndexCartes, type ModeCartes,
} from '../domain/logic';
import { loadEditions, loadEtat, saveEtat } from '../data/load';
import { Chev, Icon } from '../components/icons';
import QuestionCard, { Ring } from '../components/QuestionCard';
import {
  demanderNotifications, notifierNouveauFait, permissionNotifications,
  registerPwa, type PermissionNotifications,
} from '../pwa';
import type { HumeurCoach } from '../components/Coach3D';
import { COACHS, appel, nettoyerNom, personnageCoach, salutation } from '../domain/coach';
import Protection from '../sync/Protection';
import Statistiques from './Statistiques';
import {
  installSyncListeners, onProtectionChange, protectionStatus,
  scheduleSync, syncNow,
} from '../sync/client';
import { jourOuaga } from '../sync/merge';

// Le coach 3D (Three.js + modèle) ne se charge que lorsqu'il apparaît.
const Coach3D = lazy(() => import('../components/Coach3D'));

type View = 'home' | 'actus' | 'majeurs' | 'reviser' | 'qcm' | 'stats' | 'fait' | 'test' | 'bilan' | 'coach-choix' | 'protection';
const NAV: [View, string, string][] = [
  ['home', 'Accueil', 'home'],
  ['actus', 'Actualités', 'newspaper'],
  ['reviser', 'Réviser', 'zap'],
  ['qcm', 'QCM', 'layers'],
  ['stats', 'Statistiques', 'chart'],
];
const ZONES: Zone[] = ['burkina', 'region', 'international'];
const ZONE_ICON: Record<Zone, string> = {
  burkina: 'flag', region: 'layers', international: 'target',
};
const MODE_LABEL: Record<ModeTest, string> = {
  semaine: 'Test de la semaine',
  periode: 'Test de la période',
  cumulatif: 'Test cumulatif',
  ratees: 'Questions ratées',
  rappel: 'Rappel espacé',
  thematique: 'Par thématique',
};

/* Navigation : chaque écran est une route complète (onglet, période,
   domaine, fiche, session, défilement). Les routes vivent dans
   l'historique du téléphone : le bouton retour recule d'un niveau à
   la fois et ne sort que depuis l'accueil. Chaque onglet garde sa
   dernière route, et la route courante est sauvée en session pour
   rouvrir exactement à la même place après une mise à jour. */
type EcranReviser = 'accueil' | 'session' | 'bilan';
type EcranQcm = 'accueil' | 'themes' | 'theme';
interface Route {
  view: View;
  editionId: string | null;
  faitId: string | null;
  faitBack: View;
  domaine: Zone | null;
  recherche: string;
  choixRetour: View;
  essentielPos: number;
  reviserEcran: EcranReviser;
  qcmEcran: EcranQcm;
  qcmTheme: string | null;
  carteRevelee: boolean;
  coachApercuId: string | null;
  scrollY: number;
}
const ROUTE_DEFAUT: Route = {
  view: 'home', editionId: null, faitId: null, faitBack: 'actus',
  domaine: null, recherche: '', choixRetour: 'home', essentielPos: 0,
  reviserEcran: 'accueil', qcmEcran: 'accueil', qcmTheme: null,
  carteRevelee: false, coachApercuId: null, scrollY: 0,
};
const CLE_ROUTE = 'actualite-route-en-cours';
const CLE_MAJ = 'actualite-mise-a-jour-en-cours';
function ongletDe(r: Route): View {
  return r.view === 'fait' ? (r.faitBack === 'majeurs' ? 'actus' : r.faitBack)
    : r.view === 'majeurs' ? 'actus'
    : r.view === 'test' || r.view === 'bilan' ? 'qcm'
    : r.view === 'coach-choix' ? r.choixRetour
    : r.view === 'protection' ? 'home' : r.view;
}
function routeSauvee(): Route | null {
  try {
    // Restauration seulement après une mise à jour demandée : une
    // réouverture ordinaire repart de l'accueil, comme avant.
    if (sessionStorage.getItem(CLE_MAJ) !== '1') return null;
    sessionStorage.removeItem(CLE_MAJ);
    const brut = sessionStorage.getItem(CLE_ROUTE);
    if (!brut) return null;
    const r = JSON.parse(brut) as Partial<Route>;
    if (!r || typeof r.view !== 'string') return null;
    return { ...ROUTE_DEFAUT, ...r };
  } catch { return null; }
}

export default function App() {
  const [editions, setEditions] = useState<Edition[] | null>(null);
  const [indexCartes, setIndexCartes] = useState<IndexCartes | null>(null);
  const [etat, setEtat] = useState<Etat>(() => loadEtat());
  const [routeInitiale] = useState<Route>(() => routeSauvee() ?? ROUTE_DEFAUT);
  const [view, setView] = useState<View>(routeInitiale.view);
  const [editionId, setEditionId] = useState<string | null>(routeInitiale.editionId);
  const [faitId, setFaitId] = useState<string | null>(routeInitiale.faitId);
  const [faitBack, setFaitBack] = useState<View>(routeInitiale.faitBack);
  const [domaine, setDomaine] = useState<Zone | null>(routeInitiale.domaine);
  const [recherche, setRecherche] = useState(routeInitiale.recherche);
  const [essentielPos, setEssentielPos] = useState(routeInitiale.essentielPos);
  const [reviserEcran, setReviserEcran] = useState<EcranReviser>(routeInitiale.reviserEcran);
  const [qcmEcran, setQcmEcran] = useState<EcranQcm>(routeInitiale.qcmEcran);
  const [qcmTheme, setQcmTheme] = useState<string | null>(routeInitiale.qcmTheme);
  const [carteRevelee, setCarteRevelee] = useState(routeInitiale.carteRevelee);
  const [choixRetour, setChoixRetour] = useState<View>(routeInitiale.choixRetour);
  const [coachApercuId, setCoachApercuId] = useState<string | null>(routeInitiale.coachApercuId);
  const [error, setError] = useState<string | null>(null);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  const [installApp, setInstallApp] = useState<(() => Promise<boolean>) | null>(null);
  const routeRef = useRef<Route>(routeInitiale);
  const profondeurRef = useRef(0);
  const pileRef = useRef<Route[]>([routeInitiale]);
  const routesOnglets = useRef<Partial<Record<View, Route>>>({ [ongletDe(routeInitiale)]: routeInitiale });
  const [permissionNotif, setPermissionNotif] = useState<PermissionNotifications>(
    () => permissionNotifications());

  useEffect(() => {
    registerPwa({
      onUpdateAvailable: (apply) => setApplyUpdate(() => apply),
      onInstallAvailable: (install) => setInstallApp(() => install),
    });
    loadEditions()
      .then(({ editions: eds, indexCartes: idx }) => {
        setIndexCartes(idx);
        setEditions(eds);
        // Période affichée par défaut : la dernière semaine complète.
        // L'espace Faits majeurs de la semaine en cours ne l'écrase pas.
        setEditionId((cur) => cur ?? editionSemaine(eds)?.id ?? null);
        // Clic sur une notification du téléphone : ouvrir la fiche.
        const faitDemande = new URLSearchParams(window.location.search).get('fait');
        const editionDemandee = faitDemande
          ? eds.find((e) => e.faits.some((f) => f.id === faitDemande)) : null;
        if (faitDemande && editionDemandee) {
          if ((editionDemandee.type ?? 'semaine') === 'majeurs') {
            naviguer({ view: 'majeurs' }, { remplacer: true });
          } else {
            naviguer({ view: 'fait', faitId: faitDemande, faitBack: 'home' }, { remplacer: true });
          }
          window.history.replaceState(null, '', window.location.pathname);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const etatRef = useRef(etat);
  etatRef.current = etat;
  const [, setProtectionTick] = useState(0);
  useEffect(() => onProtectionChange(() => setProtectionTick((t) => t + 1)), []);
  const applyMerged = useCallback((next: Etat) => {
    saveEtat(next);
    setEtat(next);
  }, []);
  const update = useCallback((mutate: (s: Etat) => void) => {
    setEtat((prev) => {
      const next = structuredClone(prev);
      mutate(next);
      const jour = jourOuaga();
      next.joursActivite = [...new Set([...(next.joursActivite ?? []), jour])].sort();
      saveEtat(next);
      scheduleSync(next, applyMerged);
      return next;
    });
  }, [applyMerged]);
  // Copie de secours : lecture-fusion au démarrage et au retour du
  // réseau, seulement si elle a été activée. Hors ligne, l'app vit.
  useEffect(() => {
    void syncNow(etatRef.current, applyMerged, true);
    installSyncListeners(() => etatRef.current, applyMerged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const appliquerRoute = useCallback((r: Route) => {
    routeRef.current = r;
    routesOnglets.current[ongletDe(r)] = r;
    try { sessionStorage.setItem(CLE_ROUTE, JSON.stringify(r)); } catch { /* session pleine */ }
    setView(r.view); setEditionId(r.editionId); setFaitId(r.faitId);
    setFaitBack(r.faitBack); setDomaine(r.domaine); setRecherche(r.recherche);
    setChoixRetour(r.choixRetour); setEssentielPos(r.essentielPos);
    setReviserEcran(r.reviserEcran); setQcmEcran(r.qcmEcran);
    setQcmTheme(r.qcmTheme); setCarteRevelee(r.carteRevelee);
    setCoachApercuId(r.coachApercuId);
    window.scrollTo(0, r.scrollY);
    requestAnimationFrame(() => requestAnimationFrame(
      () => window.scrollTo(0, r.scrollY)));
  }, []);
  const naviguer = useCallback((patch: Partial<Route>, opts?: { remplacer?: boolean; garderScroll?: boolean }) => {
    const courante: Route = { ...routeRef.current, scrollY: window.scrollY };
    routesOnglets.current[ongletDe(courante)] = courante;
    const suivante: Route = {
      ...courante, ...patch,
      scrollY: patch.scrollY ?? (opts?.garderScroll ? courante.scrollY : 0),
    };
    if (opts?.remplacer) {
      pileRef.current[profondeurRef.current] = suivante;
      window.history.replaceState({ route: suivante, profondeur: profondeurRef.current }, '');
    } else {
      pileRef.current[profondeurRef.current] = courante;
      window.history.replaceState({ route: courante, profondeur: profondeurRef.current }, '');
      profondeurRef.current += 1;
      pileRef.current = pileRef.current.slice(0, profondeurRef.current);
      pileRef.current.push(suivante);
      window.history.pushState({ route: suivante, profondeur: profondeurRef.current }, '');
    }
    appliquerRoute(suivante);
  }, [appliquerRoute]);
  // Bouton retour dans l'app : même chemin que le bouton du téléphone.
  const retour = useCallback((repli: Partial<Route>) => {
    // Reculer dans l'historique seulement si l'écran précédent est
    // bien le parent visé ; sinon aller directement au parent
    // (ex. fiche suivante, puis Retour : on revient à la liste,
    // pas à la fiche précédente).
    const precedente = pileRef.current[profondeurRef.current - 1];
    const parentJuste = precedente
      && (!repli.view || precedente.view === repli.view)
      && (!repli.reviserEcran || precedente.reviserEcran === repli.reviserEcran)
      && (!repli.qcmEcran || precedente.qcmEcran === repli.qcmEcran);
    if (profondeurRef.current > 0 && parentJuste) window.history.back();
    else naviguer(repli);
  }, [naviguer]);
  // Historique interne : entrée initiale + bouton retour du téléphone.
  useEffect(() => {
    if (routeRef.current.view !== 'home') {
      // Après une mise à jour, l'historique repart de zéro : on repose
      // l'accueil dessous pour que retour recule au lieu de sortir.
      window.history.replaceState({ route: ROUTE_DEFAUT, profondeur: 0 }, '');
      pileRef.current = [ROUTE_DEFAUT, routeRef.current];
      profondeurRef.current = 1;
      window.history.pushState({ route: routeRef.current, profondeur: 1 }, '');
    } else {
      window.history.replaceState(
        { route: routeRef.current, profondeur: profondeurRef.current }, '');
    }
    const surRetour = (e: PopStateEvent) => {
      const etatHist = e.state as { route?: Route; profondeur?: number } | null;
      profondeurRef.current = etatHist?.profondeur ?? 0;
      const r = etatHist?.route ? { ...ROUTE_DEFAUT, ...etatHist.route } : ROUTE_DEFAUT;
      pileRef.current[profondeurRef.current] = r;
      appliquerRoute(r);
    };
    window.addEventListener('popstate', surRetour);
    const sauverPlace = () => {
      const r: Route = { ...routeRef.current, scrollY: window.scrollY };
      try { sessionStorage.setItem(CLE_ROUTE, JSON.stringify(r)); } catch { /* ignore */ }
    };
    window.addEventListener('beforeunload', sauverPlace);
    return () => {
      window.removeEventListener('popstate', surRetour);
      window.removeEventListener('beforeunload', sauverPlace);
    };
  }, [appliquerRoute]);
  // Restauration après mise à jour : retrouver le défilement exact.
  useEffect(() => {
    if (routeInitiale.scrollY > 0) {
      const t = window.setTimeout(() => window.scrollTo(0, routeInitiale.scrollY), 60);
      return () => window.clearTimeout(t);
    }
  }, [routeInitiale.scrollY, editions != null]);

  const go = useCallback((v: View) => { naviguer({ view: v }); }, [naviguer]);
  const changerEdition = useCallback((id: string) => {
    // Nouvelle période = nouvelle page : on arrive en haut, sur son titre.
    naviguer({ editionId: id, domaine: null, recherche: '' });
  }, [naviguer]);
  const choisirDomaine = useCallback((z: Zone | null) => {
    naviguer({ domaine: z });
  }, [naviguer]);
  const changerRecherche = useCallback((r: string) => {
    naviguer({ recherche: r }, { remplacer: true, garderScroll: true });
  }, [naviguer]);
  const edition = useMemo(
    () => editions?.find((e) => e.id === editionId && (e.type ?? 'semaine') !== 'majeurs')
      ?? (editions ? editionSemaine(editions) : null),
    [editions, editionId],
  );
  const majeurs = useMemo(
    () => (editions ? espacesFaitsMajeurs(editions) : []), [editions]);
  const semaine = useMemo(
    () => (editions ? editionSemaine(editions) : null), [editions]);
  const notifications = useMemo(
    () => (editions ? notificationsNonLues(editions, etat) : []),
    [editions, etat]);
  // Notification du téléphone, une seule fois par fait majeur, quand
  // l'app ouverte détecte la nouveauté et que l'autorisation est là.
  const notifEnCours = useRef(false);
  useEffect(() => {
    if (permissionNotif !== 'granted' || notifEnCours.current) return;
    const aNotifier = notifications.filter(
      (n) => !etat.notificationsTelephone.includes(n.fait.id));
    if (aNotifier.length === 0) return;
    notifEnCours.current = true;
    void (async () => {
      const envoyees: string[] = [];
      for (const n of aNotifier) {
        if (await notifierNouveauFait(n.fait.id, n.fait.titre, fmtDate(n.fait.date))) {
          envoyees.push(n.fait.id);
        }
      }
      if (envoyees.length) {
        update((s) => {
          for (const id of envoyees) {
            if (!s.notificationsTelephone.includes(id)) s.notificationsTelephone.push(id);
          }
        });
      }
      notifEnCours.current = false;
    })();
  }, [notifications, permissionNotif, etat.notificationsTelephone, update]);
  const fait = useMemo(() => {
    if (!editions || !faitId) return null;
    for (const e of editions) {
      const f = e.faits.find((x) => x.id === faitId);
      if (f) return { fait: f, edition: e };
    }
    return null;
  }, [editions, faitId]);

  const openFait = useCallback((id: string, back: View) => {
    // Ouvrir la fiche marque sa notification comme vue.
    update((s) => {
      if (!s.notificationsVues.includes(id)) s.notificationsVues.push(id);
    });
    naviguer({ view: 'fait', faitId: id, faitBack: back });
  }, [update, naviguer]);
  const retourFiche = useCallback(() => {
    retour({ view: faitBack });
  }, [retour, faitBack]);

  const startTest = useCallback((mode: ModeTest, cibleId?: string) => {
    if (!editions) return;
    const session = construireSession(mode, editions, etat,
      cibleId ?? edition?.id ?? null, Math.random, indexCartes ?? undefined);
    if (!session) return;
    update((s) => { s.session = session; });
    naviguer({ view: 'test' });
  }, [editions, etat, edition, indexCartes, update, naviguer]);

  const startTestTheme = useCallback((theme: string, taille?: number) => {
    if (!editions) return;
    const session = construireSessionTheme(
      theme, editions, etat, taille, Math.random, indexCartes ?? undefined);
    if (!session) return;
    update((s) => { s.session = session; });
    naviguer({ view: 'test' });
  }, [editions, etat, indexCartes, update, naviguer]);

  const startDimancheQcm = useCallback(() => {
    if (!editions) return;
    const session = construireSessionDimanche(editions, etat, indexCartes ?? undefined);
    if (!session) return;
    update((s) => { s.session = session; });
    naviguer({ view: 'test' });
  }, [editions, etat, indexCartes, update, naviguer]);
  const demarrerCartes = useCallback((
    mode: ModeCartes, opts?: { type?: string; ids?: string[]; titre?: string },
  ) => {
    if (!editions) return;
    const session = construireSessionCartes(editions, etat, {
      mode, editionId: edition?.id ?? null,
      type: opts?.type ?? null, ids: opts?.ids, titre: opts?.titre,
      index: indexCartes ?? undefined,
    });
    if (!session) return;
    update((s) => { s.sessionCartes = session; });
    naviguer({ view: 'reviser', reviserEcran: 'session', carteRevelee: false });
  }, [editions, etat, edition, indexCartes, update, naviguer]);
  const ouvrirPeriode = useCallback((id: string) => {
    naviguer({ view: 'actus', editionId: id, domaine: null, recherche: '' });
  }, [naviguer]);

  const active: View = ongletDe(routeRef.current.view === view ? routeRef.current : { ...routeRef.current, view, faitBack, choixRetour });
  const ouvrirChoixCoach = useCallback((retourVue: View) => {
    naviguer({ view: 'coach-choix', choixRetour: retourVue, coachApercuId: null });
  }, [naviguer]);
  // Onglets : chacun garde sa place. Retoucher l'onglet courant depuis
  // une sous-page ramène à sa page principale ; déjà dessus, en haut.
  const allerOnglet = useCallback((v: View) => {
    const courante = routeRef.current;
    if (ongletDe(courante) === v) {
      const racine: Partial<Route> = v === 'actus'
        ? { view: 'actus', domaine: null, recherche: '' }
        : v === 'reviser' ? { view: 'reviser', reviserEcran: 'accueil' }
        : v === 'qcm' ? { view: 'qcm', qcmEcran: 'accueil' as EcranQcm }
        : { view: v };
      if (courante.view === v && (v !== 'actus' || courante.domaine == null)
        && (v !== 'reviser' || courante.reviserEcran === 'accueil')
        && (v !== 'qcm' || courante.qcmEcran === 'accueil')) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      naviguer(racine);
      return;
    }
    const gardee = routesOnglets.current[v];
    if (gardee) naviguer({ ...gardee });
    else naviguer({ view: v, ...(v === 'reviser' ? { reviserEcran: 'accueil' as EcranReviser } : {}) });
  }, [naviguer]);

  return (
    <>
      <header className="top">
        <div className="brand-row">
          <div className="brand-mark">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 5h13v14H6.5A2.5 2.5 0 0 1 4 16.5z" />
              <path d="M17 8h2.5a1.5 1.5 0 0 1 1.5 1.5V17a2 2 0 0 1-2 2h-2" />
              <path d="M7.5 9h6M7.5 12.5h6M7.5 16h4" />
            </svg>
          </div>
          <div className="brand-text">
            <h1>Actualité</h1>
            <p>Burkina Faso · Région · International</p>
          </div>
        </div>
      </header>

      <main className={`view-${view}`}>
        {error && (
          <section className="card">
            <h2>Quelque chose a bloqué</h2>
            <p className="muted">{error}</p>
            <button className="btn primary" onClick={() => window.location.reload()}>Réessayer</button>
          </section>
        )}
        {!error && !editions && (
          <section className="card"><p className="muted" style={{ margin: 0 }}>Chargement des actualités…</p></section>
        )}
        {applyUpdate && (
          <section className="notice">
            <p><b>Nouvelles actualités disponibles.</b> Ta progression est conservée.</p>
            <button className="btn primary" onClick={() => {
              // Mémoriser la place exacte avant le rechargement.
              const r: Route = { ...routeRef.current, scrollY: window.scrollY };
              try {
                sessionStorage.setItem(CLE_ROUTE, JSON.stringify(r));
                sessionStorage.setItem(CLE_MAJ, '1');
              } catch { /* ignore */ }
              applyUpdate();
            }}>Mettre à jour</button>
          </section>
        )}
        {installApp && (
          <section className="notice">
            <p><b>Installe Actualité sur ton téléphone</b> pour réviser hors ligne.</p>
            <div className="notice-actions">
              <button className="btn primary" onClick={() => {
                void installApp().then(() => setInstallApp(null));
              }}>Installer</button>
              <button className="btn ghost" onClick={() => {
                localStorage.setItem('actualite_install_dismissed', '1');
                setInstallApp(null);
              }}>Plus tard</button>
            </div>
          </section>
        )}

        {notifications.length > 0 && view !== 'fait' && view !== 'majeurs' && (
          <section className="notif-majeur" aria-label="Nouveaux faits majeurs">
            {notifications.map(({ fait: f }) => (
              <button key={f.id} className="notif-majeur-item"
                onClick={() => go('majeurs')}>
                <span className="notif-majeur-ic"><Icon name="bell" /></span>
                <span className="notif-majeur-main">
                  <span className="notif-majeur-kicker">
                    Nouveau fait majeur · {fmtDate(f.date)}
                  </span>
                  <span className="notif-majeur-title">{f.titre}</span>
                  <span className="notif-majeur-open">Voir les faits majeurs <Chev /></span>
                </span>
                <span className="notif-majeur-dot" aria-label="Non lu" />
              </button>
            ))}
          </section>
        )}

        {editions && semaine && indexCartes && view === 'home' && (
          <Home editions={editions} indexCartes={indexCartes} edition={semaine} etat={etat} update={update}
            pos={essentielPos} setPos={(n) => naviguer({ essentielPos: n }, { remplacer: true, garderScroll: true })}
            go={go} openFait={openFait} startTest={startTest} startDimancheQcm={startDimancheQcm}
            demarrerCartes={demarrerCartes} ouvrirPeriode={ouvrirPeriode}
            ouvrirChoixCoach={() => ouvrirChoixCoach('home')}
            ouvrirProtection={() => go('protection')} />
        )}
        {editions && edition && view === 'actus' && (
          <Actus editions={editionsPeriodes(editions)} majeurs={majeurs}
            edition={edition} etat={etat}
            changerEdition={changerEdition} openFait={openFait}
            ouvrirMajeurs={() => go('majeurs')}
            domaine={domaine} setDomaine={choisirDomaine}
            recherche={recherche} setRecherche={changerRecherche} />
        )}
        {editions && view === 'majeurs' && (
          <FaitsMajeurs espaces={majeurs} etat={etat} openFait={openFait}
            startTest={startTest} goBack={() => retour({ view: 'actus' })} />
        )}
        {editions && edition && view === 'fait' && fait && (
          <FicheFait fait={fait.fait} edition={fait.edition} etat={etat} update={update}
            goBack={retourFiche}
            openFait={(id) => openFait(id, faitBack)} />
        )}
        {editions && edition && indexCartes && view === 'reviser' && (
          <Reviser editions={editions} indexCartes={indexCartes} periodes={editionsPeriodes(editions)}
            edition={edition} etat={etat} update={update}
            changerEdition={changerEdition} openFait={openFait}
            ecran={reviserEcran}
            setEcran={(e) => naviguer({ reviserEcran: e, carteRevelee: false })}
            retourAccueil={() => retour({ view: 'reviser', reviserEcran: 'accueil' })}
            revele={carteRevelee}
            setRevele={(b) => naviguer({ carteRevelee: b }, { remplacer: true, garderScroll: true })}
            ouvrirChoixCoach={() => ouvrirChoixCoach('reviser')} />
        )}
        {editions && edition && indexCartes && view === 'qcm' && (
          <QcmHome editions={editions} indexCartes={indexCartes} periodes={editionsPeriodes(editions)}
            edition={edition} etat={etat}
            changerEdition={changerEdition} startTest={startTest}
            startTestTheme={startTestTheme}
            ecran={qcmEcran} themeChoisi={qcmTheme}
            ouvrirThemes={() => naviguer({ qcmEcran: 'themes' })}
            ouvrirTheme={(t) => naviguer({ qcmEcran: 'theme', qcmTheme: t })}
            retourThemes={() => retour({ view: 'qcm', qcmEcran: 'themes' })}
            retourAccueil={() => retour({ view: 'qcm', qcmEcran: 'accueil' })}
            reprendre={() => naviguer({ view: etat.session?.terminee ? 'bilan' : 'test' })} />
        )}
        {editions && indexCartes && view === 'test' && etat.session && (
          <Test indexCartes={indexCartes} etat={etat} update={update}
            onFinish={() => naviguer({ view: 'bilan' })}
            goQcm={() => retour({ view: 'qcm' })} />
        )}
        {view === 'coach-choix' && (
          <ChoixCoach etat={etat} update={update}
            apercuId={coachApercuId ?? etat.coachId}
            setApercuId={(id) => naviguer({ coachApercuId: id }, { remplacer: true })}
            permissionNotif={permissionNotif}
            demanderNotif={() => { void demanderNotifications().then(setPermissionNotif); }}
            goBack={() => retour({ view: choixRetour })} />
        )}
        {view === 'protection' && (
          <Protection state={etat} applyState={applyMerged}
            onExport={() => {
              const blob = new Blob([JSON.stringify(etat, null, 2)],
                { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'actualite-ma-progression.json';
              a.click();
              URL.revokeObjectURL(a.href);
            }}
            goBack={() => retour({ view: 'home' })} />
        )}
        {editions && indexCartes && view === 'stats' && (
          <Statistiques editions={editions} indexCartes={indexCartes} etat={etat}
            demarrerCartes={demarrerCartes} startTest={startTest}
            startTestTheme={startTestTheme}
            openFait={(id) => openFait(id, 'stats')} />
        )}
        {editions && indexCartes && view === 'bilan' && etat.session && (
          <Bilan editions={editions} indexCartes={indexCartes} etat={etat} go={go} startTest={startTest} startTestTheme={startTestTheme} />
        )}
      </main>

      <nav className="bottom" aria-label="Navigation principale">
        <div className="nav-brand" aria-hidden="true">
          <span className="nav-brand-title">Actualité</span>
          <span className="nav-brand-sub">Concours · Burkina Faso</span>
        </div>
        {NAV.map(([v, label, ic]) => (
          <button key={v} className={active === v ? 'on' : ''} aria-label={label}
            onClick={() => allerOnglet(v)}>
            <span className="nav-ic">
              <Icon name={ic} />
              {v === 'actus' && notifications.length > 0 && (
                <span className="nav-badge" aria-label={`${notifications.length} nouveau fait majeur`}>
                  {notifications.length}
                </span>
              )}
            </span><span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

/* ================= Éléments partagés ================= */

function ActionRow({ icon, titre, sub, onClick }: {
  icon: string; titre: string; sub: string; onClick: () => void;
}) {
  return (
    <button className="action-row" onClick={onClick}>
      <span className="action-ic"><Icon name={icon} /></span>
      <span className="action-main">
        <span className="action-title">{titre}</span>
        <span className="action-sub">{sub}</span>
      </span>
      <Chev />
    </button>
  );
}

function FaitRow({ fait, etat, onClick, meta }: {
  fait: Fait; etat: Etat; onClick: () => void; meta?: string;
}) {
  const lu = etat.lus.includes(fait.id);
  return (
    <button className={`fait-row${lu ? ' lu' : ''}`} onClick={onClick}>
      <span className={`read-check${lu ? ' done' : ''}`} aria-hidden="true">
        {lu && <Icon name="check" />}
      </span>
      <span className="fait-main">
        <span className="fait-title">{fait.titre}</span>
        <span className="fait-meta">{meta ?? fmtDateCourt(fait.date)}</span>
      </span>
      {(etat.favoris.includes(fait.id) || etat.aRevoir.includes(fait.id)) && (
        <span className="fait-flags">
          {etat.favoris.includes(fait.id) && <Icon name="star" />}
          {etat.aRevoir.includes(fait.id) && <Icon name="bookmark" />}
        </span>
      )}
      <Chev />
    </button>
  );
}

function PeriodePicker({ editions, edition, changerEdition, collant = false }: {
  editions: Edition[]; edition: Edition; changerEdition: (id: string) => void;
  collant?: boolean;
}) {
  const idx = editions.findIndex((e) => e.id === edition.id);
  return (
    <div className={`periode-head${collant ? ' periode-head-collant' : ''}`}>
      <div className="periode-text">
        <div className="kicker">{(edition.type ?? 'semaine') === 'mois' ? 'Période précédente' : moisLabel(edition.debut)}</div>
        <div className="periode-title">{edition.titre}</div>
      </div>
      {editions.length > 1 && (
        <div className="periode-nav">
          <button className="round-btn" disabled={idx >= editions.length - 1}
            aria-label="Période précédente"
            onClick={() => changerEdition(editions[idx + 1].id)}>
            <Icon name="back" />
          </button>
          <button className="round-btn" disabled={idx <= 0}
            aria-label="Période suivante"
            onClick={() => changerEdition(editions[idx - 1].id)}>
            <Icon name="chev" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ================= Accueil ================= */

function Home({ editions, indexCartes, edition, etat, update, pos, setPos, go, openFait, startTest, startDimancheQcm, demarrerCartes, ouvrirPeriode, ouvrirChoixCoach, ouvrirProtection }: {
  editions: Edition[]; indexCartes: IndexCartes; edition: Edition; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  pos: number; setPos: (n: number) => void;
  go: (v: View) => void;
  openFait: (id: string, back: View) => void; startTest: (m: ModeTest) => void;
  startDimancheQcm: () => void;
  demarrerCartes: (mode: ModeCartes) => void;
  ouvrirPeriode: (id: string) => void;
  ouvrirChoixCoach: () => void;
  ouvrirProtection: () => void;
}) {
  const prog = progressionLecture(edition, etat);
  const session = etat.session;
  const prochain = edition.faits.find((f) => !etat.lus.includes(f.id));
  const essentiel = useMemo(
    () => edition.essentiel
      .map((e) => faitEssentiel(e.texte, edition.faits))
      .filter((f): f is Fait => f != null),
    [edition],
  );
  const faitEss = essentiel[Math.min(pos, Math.max(essentiel.length - 1, 0))];
  const marques = editions.flatMap((e) => e.faits)
    .filter((f) => etat.favoris.includes(f.id) || etat.aRevoir.includes(f.id));

  return (
    <>
      <div className="home-col-essentiel">
      <div className="semaine-head">
        <div className="kicker">Cette semaine</div>
        <h2 className="semaine-title">
          {edition.titre.replace(/^Semaine du /, '')}
        </h2>
        <div className="progress-line">
          <span>
            {prog.lus === 0
              ? `${prog.total} faits à découvrir`
              : prog.lus >= prog.total
                ? 'Tous les faits sont lus'
                : `${prog.lus} fait${prog.lus > 1 ? 's' : ''} lu${prog.lus > 1 ? 's' : ''} sur ${prog.total}`}
          </span>
          <span className="progress-count">{prog.lus}/{prog.total}</span>
        </div>
        <div className="bar" role="progressbar" aria-valuenow={prog.pct}
          aria-valuemin={0} aria-valuemax={100} aria-label="Lecture de la semaine">
          <i style={{ width: `${prog.pct}%` }} />
        </div>
      </div>

      {session && !session.terminee ? (
        <button className="btn primary primary-action" onClick={() => go('test')}>
          Reprendre le test · question {session.index + 1}/{session.ids.length}
        </button>
      ) : prochain ? (
        <button className="btn primary primary-action"
          onClick={() => openFait(prochain.id, 'home')}>
          {prog.lus === 0 ? 'Commencer la lecture' : 'Continuer la lecture'}
        </button>
      ) : (
        <button className="btn primary primary-action" onClick={() => startTest('semaine')}>
          Tester la semaine en QCM
        </button>
      )}

      {faitEss && (
        <section className="essentiel" aria-label="L’essentiel de la semaine">
          <div className="essentiel-head">
            <h3>L’essentiel</h3>
            <span className="essentiel-count">{pos + 1}/{essentiel.length}</span>
          </div>
          <button className="essentiel-card" onClick={() => openFait(faitEss.id, 'home')}>
            <span className="essentiel-domaine">{ZONE_LABEL[faitEss.zone]}</span>
            <span className="essentiel-title">{faitEss.titre}</span>
            <span className="essentiel-retenir">{faitEss.aRetenir}</span>
            <span className="essentiel-open">Lire la fiche <Chev /></span>
          </button>
          <div className="essentiel-nav">
            <button className="step-btn" disabled={pos <= 0}
              onClick={() => setPos(pos - 1)}>
              <Icon name="back" /> Précédent
            </button>
            <span className="essentiel-dots" aria-hidden="true">
              {essentiel.map((f, i) => (
                <i key={f.id} className={i === pos ? 'on' : ''} />
              ))}
            </span>
            <button className="step-btn" disabled={pos >= essentiel.length - 1}
              onClick={() => setPos(pos + 1)}>
              Suivant <Icon name="chev" />
            </button>
          </div>
        </section>
      )}

      </div>

      <Coach editions={editions} indexCartes={indexCartes} etat={etat} update={update}
        openFait={openFait} startTest={startTest} startDimancheQcm={startDimancheQcm}
        demarrerCartes={demarrerCartes} ouvrirPeriode={ouvrirPeriode}
        ouvrirChoixCoach={ouvrirChoixCoach} />

      <div className="home-protection">
      <div className="section-label">Protéger ma série</div>
      <section className="card">
        <ActionRow icon="lock" titre="Protéger ma série"
          sub={protectionStatus().kind === 'off'
            ? 'Copie de secours non activée · même clé que Nebila'
            : 'Copie de secours activée'}
          onClick={ouvrirProtection} />
      </section>
      </div>

      {marques.length > 0 && (
        <div className="home-marques">
          <div className="section-label">Tes faits marqués</div>
          <section className="card list-card">
            {marques.map((f) => (
              <FaitRow key={f.id} fait={f} etat={etat}
                meta={`${ZONE_LABEL[f.zone]} · ${fmtDateCourt(f.date)}`}
                onClick={() => openFait(f.id, 'home')} />
            ))}
          </section>
        </div>
      )}
    </>
  );
}


/* ================= Coach local : Aujourd'hui =================
   Pas d'IA : un plan calculé des données réelles locales, sur l'accueil
   à la place de l'ancienne section « Continuer » qui doublait la
   navigation basse. Les faiblesses vivent dans Réviser, là où la
   session ciblée se lance. */

function Coach({ editions, indexCartes, etat, update, openFait, startTest, startDimancheQcm, demarrerCartes, ouvrirPeriode, ouvrirChoixCoach }: {
  editions: Edition[]; indexCartes: IndexCartes; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  openFait: (id: string, back: View) => void;
  startTest: (m: ModeTest) => void; startDimancheQcm: () => void;
  demarrerCartes: (mode: ModeCartes) => void;
  ouvrirPeriode: (id: string) => void;
  ouvrirChoixCoach: () => void;
}) {
  const perso = personnageCoach(etat.coachId);
  const nom = etat.nomUtilisateur;
  const etapes = useMemo(
    () => planDuJour(editions, etat, new Date(), indexCartes),
    [editions, etat, indexCartes],
  );
  const jour = dateJour();
  const dimanche = etapes.some((e) => e.id.startsWith('dimanche-'));
  const editionDimanche = etapes.find((e) => e.id.startsWith('dimanche-'))?.editionId;
  const faites = dimanche
    ? (etat.rendezVousDimanche?.editionId === editionDimanche
      ? etat.rendezVousDimanche!.faites : [])
    : (etat.planJour?.date === jour ? etat.planJour.faites : []);

  // Plan du jour persisté : nouvelle date = nouveau plan, coches du jour
  // conservées ; une étape se coche seule quand son travail est fait
  // (session de cartes ou de QCM terminée aujourd'hui, essentiel lu).
  useEffect(() => {
    const auto = new Set<string>();
    const memeJour = (iso: string) => dateJour(new Date(iso)) === jour;
    if (etat.sessionCartes?.terminee && memeJour(etat.sessionCartes.demarreeLe)) auto.add('cartes');
    if (etat.session?.terminee && !etat.session.consultation && memeJour(etat.session.demarreeLe)) auto.add('qcm');
    if (!etapes.some((e) => e.id === 'essentiel')) auto.add('essentiel');
    if (dimanche) {
      const semaine = editions.find((e) => e.id === editionDimanche);
      if (semaine && semaine.faits.every((f) => etat.lus.includes(f.id))) auto.add('dimanche-faits');
      if (etat.sessionCartes?.terminee) auto.add('dimanche-cartes');
      if (etat.session?.terminee && !etat.session.consultation
        && etat.session.titre.startsWith('Rendez-vous du dimanche')) auto.add('dimanche-qcm');
    }
    const voulues = [...new Set([...faites, ...auto])]
      .filter((id) => etapes.some((e) => e.id === id) || id === 'essentiel');
    if (dimanche && editionDimanche) {
      const actuel = etat.rendezVousDimanche?.editionId === editionDimanche
        ? etat.rendezVousDimanche.faites : [];
      const retenues = voulues.filter((id) => id.startsWith('dimanche-'));
      if (etat.rendezVousDimanche?.editionId !== editionDimanche
        || retenues.length !== actuel.length
        || retenues.some((id) => !actuel.includes(id))) {
        update((s) => {
          s.rendezVousDimanche = {
            editionId: editionDimanche, faites: retenues,
            commenceLe: s.rendezVousDimanche?.editionId === editionDimanche
              ? s.rendezVousDimanche.commenceLe : new Date().toISOString(),
          };
        });
      }
    } else if (etat.planJour?.date !== jour
      || voulues.length !== faites.length
      || voulues.some((id) => !faites.includes(id))) {
      update((s) => { s.planJour = { date: jour, faites: voulues }; });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jour, etapes.map((e) => e.id).join(','), etat.sessionCartes?.terminee,
    etat.session?.terminee]);

  const lancer = (etape: EtapePlan) => {
    if (etape.type === 'dimanche-faits' && etape.faitId) openFait(etape.faitId, 'home');
    else if (etape.type === 'dimanche-cartes') demarrerCartes('jour');
    else if (etape.type === 'dimanche-qcm') startDimancheQcm();
    else if (etape.type === 'cartes') demarrerCartes('jour');
    else if (etape.type === 'qcm') {
      startTest(questionsRatees(editions, etat, indexCartes).length > 0 ? 'ratees' : 'rappel');
    } else if (etape.type === 'essentiel' && etape.faitId) {
      openFait(etape.faitId, 'home');
    } else if (etape.type === 'periode' && etape.editionId) {
      ouvrirPeriode(etape.editionId);
    }
  };
  const basculer = (id: string) => update((s) => {
    if (dimanche && editionDimanche) {
      const actuel = s.rendezVousDimanche?.editionId === editionDimanche
        ? s.rendezVousDimanche.faites : [];
      s.rendezVousDimanche = {
        editionId: editionDimanche,
        faites: actuel.includes(id) ? actuel.filter((x) => x !== id) : [...actuel, id],
        commenceLe: s.rendezVousDimanche?.editionId === editionDimanche
          ? s.rendezVousDimanche.commenceLe : new Date().toISOString(),
      };
      return;
    }
    const actuel = s.planJour?.date === jour ? s.planJour.faites : [];
    s.planJour = {
      date: jour,
      faites: actuel.includes(id) ? actuel.filter((x) => x !== id) : [...actuel, id],
    };
  });
  const prochaine = etapes.find((e) => !faites.includes(e.id));
  const phrases = [
    prochaine
      ? `${salutation(nom)} Aujourd’hui : ${prochaine.titre.toLowerCase()}. On y va pas à pas.`
      : `Plan du jour terminé. Beau travail${appel(nom)}.`, 
    ...etapes.filter((e) => !faites.includes(e.id)).slice(1)
      .map((e) => `Ensuite : ${e.titre.toLowerCase()}. ${e.detail}`),
    'Touche-moi quand tu veux un conseil. Je ne devine pas, je lis ta progression.',
  ];
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [tapSignal, setTapSignal] = useState(0);

  return (
    <section className="coach" aria-label="Aujourd’hui">
      <Suspense fallback={<div className="coach3d coach3d-grand" aria-hidden="true" />}>
        <Coach3D personnage={perso} humeur={tapSignal > 0 ? 'point' : 'arrive'} signal={tapSignal}
          phrase={phrases[phraseIdx % phrases.length]}
          onTap={() => {
            setPhraseIdx((i) => i + 1);
            setTapSignal((n) => n + 1);
          }} />
      </Suspense>
      <div className="coach-head">
        <h3>{dimanche ? 'Rendez-vous du dimanche' : 'Aujourd’hui'} avec {perso.nom}</h3>
        <span className="coach-count">
          {etapes.filter((e) => faites.includes(e.id)).length}/{etapes.length}
        </span>
      </div>
      <div className="card list-card coach-card">
        {etapes.map((etape) => {
          const fait = faites.includes(etape.id);
          return (
            <div key={etape.id} className={`coach-etape${fait ? ' fait' : ''}`}>
              <button className={`read-check coach-check${fait ? ' done' : ''}`}
                aria-pressed={fait}
                aria-label={fait ? `Marquer « ${etape.titre} » comme à faire` : `Marquer « ${etape.titre} » comme fait`}
                onClick={() => basculer(etape.id)}>
                {fait && <Icon name="check" />}
              </button>
              <button className="coach-main" onClick={() => lancer(etape)}>
                <span className="action-title">{etape.titre}</span>
                <span className="action-sub">{etape.detail}</span>
              </button>
              <Chev />
            </div>
          );
        })}
      </div>
      {prochaine ? (
        <button className="btn primary coach-action" onClick={() => lancer(prochaine)}>
          {dimanche ? 'Commencer le rendez-vous' : 'Commencer le plan'}
        </button>
      ) : (
        <p className="coach-termine">{dimanche ? 'Rendez-vous terminé. Beau travail' : 'Plan du jour terminé. Beau travail'}{appel(nom)}.</p>
      )}
      <div className="coach-choix-liens">
        <button className="coach-choix-lien" onClick={ouvrirChoixCoach}>
          Changer de coach · {perso.nom} ({perso.typeLabel.toLowerCase()})
        </button>
        {!nom && (
          <button className="coach-choix-lien" onClick={ouvrirChoixCoach}>
            Dis-moi ton prénom, je l’utiliserai
          </button>
        )}
      </div>
    </section>
  );
}


/* ================= Choix du coach et prénom =================
   Plusieurs personnages 3D, aperçu vivant un à la fois, état actif
   impossible à manquer, prénom persisté local, jamais bloquant. */

function ChoixCoach({ etat, update, apercuId, setApercuId, permissionNotif, demanderNotif, goBack }: {
  etat: Etat;
  update: (m: (s: Etat) => void) => void;
  apercuId: string; setApercuId: (id: string) => void;
  permissionNotif: PermissionNotifications;
  demanderNotif: () => void;
  goBack: () => void;
}) {
  const [nomSaisi, setNomSaisi] = useState(etat.nomUtilisateur);
  const [message, setMessage] = useState('');
  const apercu = personnageCoach(apercuId);
  const actif = apercu.id === etat.coachId;
  const nomPropre = nettoyerNom(nomSaisi);

  const enregistrerNom = () => {
    update((s) => { s.nomUtilisateur = nomPropre; });
    setNomSaisi(nomPropre);
    setMessage(nomPropre
      ? `C’est noté. ${apercu.nom} t’appellera ${nomPropre}.`
      : 'Prénom effacé. Le coach te parlera sans prénom.');
  };
  const choisir = () => {
    update((s) => { s.coachId = apercu.id; });
    setMessage(`${apercu.nom} est ton coach. Tu pourras changer quand tu veux.`);
  };

  return (
    <>
      <button className="back-link" onClick={goBack}>
        <Icon name="back" /> Retour
      </button>
      <div className="semaine-head">
        <div className="kicker">Ton coach</div>
        <h2 className="semaine-title">Choisir ton coach</h2>
        <p className="reviser-intro">
          Touche un personnage pour le voir bouger, puis choisis-le.
          Tu pourras changer à tout moment, ta progression ne bouge pas.
        </p>
      </div>

      <Suspense fallback={<div className="coach3d coach3d-grand" aria-hidden="true" />}>
        <Coach3D key={apercu.id} personnage={apercu} humeur="arrive"
          phrase={`${salutation(etat.nomUtilisateur)} Moi, c’est ${apercu.nom}. ${actif ? 'Je suis ton coach.' : 'Tu veux réviser avec moi ?'}`} />
      </Suspense>

      {actif ? (
        <p className="coach-actif-note">
          <span className="periode-check" aria-hidden="true"><Icon name="check" /></span>
          {apercu.nom} est ton coach actuel.
        </p>
      ) : (
        <button className="btn primary primary-action" onClick={choisir}>
          Choisir {apercu.nom} comme coach
        </button>
      )}
      {message && <p className="coach-message" role="status">{message}</p>}

      <div className="section-label">Les personnages</div>
      <section className="card list-card" aria-label="Choisir un personnage">
        {COACHS.map((c) => {
          const estActif = c.id === etat.coachId;
          const estApercu = c.id === apercu.id;
          return (
            <button key={c.id}
              className={`action-row periode-row coach-row${estActif ? ' on' : ''}${estApercu && !estActif ? ' apercu' : ''}`}
              aria-pressed={estApercu}
              aria-current={estActif ? 'true' : undefined}
              onClick={() => { setApercuId(c.id); setMessage(''); }}>
              <span className="action-ic"><Icon name="star" /></span>
              <span className="action-main">
                <span className="action-title">{c.nom}</span>
                <span className="action-sub">
                  {c.typeLabel}
                  {estActif ? ' · Coach actuel' : estApercu ? ' · En aperçu' : ''}
                </span>
              </span>
              {estActif
                ? <span className="periode-check" aria-hidden="true"><Icon name="check" /></span>
                : <Chev />}
            </button>
          );
        })}
      </section>

      <div className="section-label">Ton prénom</div>
      <section className="card coach-nom-card">
        <label className="coach-nom-label" htmlFor="coach-nom">
          Comment le coach doit t’appeler ?
        </label>
        <div className="coach-nom-row">
          <input id="coach-nom" value={nomSaisi} maxLength={30}
            autoComplete="given-name" placeholder="Ton prénom"
            onChange={(e) => setNomSaisi(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') enregistrerNom(); }} />
          <button className="btn primary coach-nom-btn" onClick={enregistrerNom}>
            Enregistrer
          </button>
        </div>
        <p className="qcm-note coach-nom-note">
          {etat.nomUtilisateur
            ? `${apercu.nom} t’appelle ${etat.nomUtilisateur}. Tu peux changer ou effacer.`
            : 'Sans prénom, le coach te parle simplement, sans inventer de nom.'}
          {' '}Il reste sur ton téléphone, rien n’est envoyé.
        </p>
      </section>

      <div className="section-label">Notifications du téléphone</div>
      <section className="card coach-nom-card" aria-label="Notifications du téléphone">
        {permissionNotif === 'granted' ? (
          <>
            <p className="coach-actif-note notif-etat">
              <span className="periode-check" aria-hidden="true"><Icon name="check" /></span>
              Notifications activées sur ce téléphone.
            </p>
            <p className="qcm-note coach-nom-note">
              Quand un fait majeur tombe, l’application te le signale
              aussi sur le téléphone, en plus du bandeau dans l’application.
            </p>
          </>
        ) : permissionNotif === 'denied' ? (
          <>
            <p className="notif-etat-titre">Notifications refusées sur ce téléphone.</p>
            <p className="qcm-note coach-nom-note">
              Le bandeau dans l’application continue de t’attendre à
              l’ouverture. Pour recevoir aussi l’alerte sur le téléphone,
              autorise les notifications dans les réglages du téléphone
              ou du navigateur, puis reviens ici.
            </p>
          </>
        ) : permissionNotif === 'unsupported' ? (
          <>
            <p className="notif-etat-titre">Notifications non disponibles ici.</p>
            <p className="qcm-note coach-nom-note">
              Ce téléphone ou ce navigateur ne permet pas les
              notifications. Le bandeau dans l’application continue de
              t’attendre à l’ouverture.
            </p>
          </>
        ) : (
          <>
            <p className="qcm-note coach-nom-note notif-intro">
              Être prévenu sur le téléphone quand un fait majeur tombe,
              en plus du bandeau dans l’application. Rien n’est forcé :
              tu choisis.
            </p>
            <button className="btn primary primary-action notif-activer"
              onClick={demanderNotif}>
              <Icon name="bell" /> Activer les notifications
            </button>
          </>
        )}
      </section>
    </>
  );
}

/* ================= Actualités : domaines, puis thèmes ================= */

function Actus({ editions, majeurs, edition, etat, changerEdition, openFait, ouvrirMajeurs, domaine, setDomaine, recherche, setRecherche }: {
  editions: Edition[]; majeurs: Edition[]; edition: Edition; etat: Etat;
  changerEdition: (id: string) => void;
  openFait: (id: string, back: View) => void;
  ouvrirMajeurs: () => void;
  domaine: Zone | null; setDomaine: (z: Zone | null) => void;
  recherche: string; setRecherche: (r: string) => void;
}) {
  const enRecherche = recherche.trim().length > 0;
  const resultats = enRecherche ? filtrerFaits(edition.faits, 'toutes', recherche) : [];
  const faitsDomaine = domaine ? edition.faits.filter((f) => f.zone === domaine) : [];
  const groupes = grouperParTheme(faitsDomaine);
  const lusDomaine = faitsDomaine.filter((f) => etat.lus.includes(f.id)).length;
  // Changer de domaine = changer de page : on arrive en haut, période visible.
  const choisirDomaine = (z: Zone | null) => { setDomaine(z); };

  return (
    <>
      {/* La période reste affichée et collante : on sait toujours où on est,
          dans les domaines comme au milieu des thèmes et des faits. */}
      <PeriodePicker editions={editions} edition={edition}
        changerEdition={changerEdition} collant />
      {(domaine == null || enRecherche) && (
      <div className="search-row">
        <span className="search-ic"><Icon name="search" /></span>
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher un fait"
          aria-label="Rechercher dans les faits de la semaine" />
        {enRecherche && (
          <button className="search-clear" aria-label="Effacer la recherche"
            onClick={() => setRecherche('')}>
            <Icon name="x" />
          </button>
        )}
      </div>
      )}

      {enRecherche ? (
        <>
          <div className="section-label">
            {resultats.length} résultat{resultats.length > 1 ? 's' : ''}
          </div>
          <section className="card list-card">
            {resultats.length === 0 && (
              <p className="empty-note">Aucun fait ne correspond. Essaie un autre mot.</p>
            )}
            {resultats.map((f) => (
              <FaitRow key={f.id} fait={f} etat={etat}
                meta={`${ZONE_LABEL[f.zone]} · ${themeFait(f.categorie)} · ${fmtDateCourt(f.date)}`}
                onClick={() => openFait(f.id, 'actus')} />
            ))}
          </section>
        </>
      ) : domaine == null ? (
        <>
        {majeurs.map((m) => (
          <section key={m.id} className="card list-card majeurs-entree">
            <ActionRow icon="bell" titre={m.titre}
              sub={`${m.faits.length} fait${m.faits.length > 1 ? 's' : ''} · ${m.qcm.length} QCM · avant l’édition de dimanche`}
              onClick={ouvrirMajeurs} />
          </section>
        ))}
        <section className="domaines" aria-label="Choisir un domaine">
          {ZONES.map((z) => {
            const faits = edition.faits.filter((f) => f.zone === z);
            const lus = faits.filter((f) => etat.lus.includes(f.id)).length;
            const themesList = grouperParTheme(faits).map((g) => g.theme);
            const themes = themesList.length > 4
              ? `${themesList.slice(0, 4).join(' · ')} · +${themesList.length - 4} thèmes`
              : themesList.join(' · ');
            return (
              <button key={z} className="domaine-card" onClick={() => choisirDomaine(z)}>
                <span className={`zone-ic zone-${z}`}><Icon name={ZONE_ICON[z]} /></span>
                <span className="domaine-main">
                  <span className="domaine-name">{ZONE_LABEL[z]}</span>
                  <span className="domaine-themes">{themes}</span>
                  <span className="domaine-progress">
                    <span className="bar thin" aria-hidden="true">
                      <i style={{ width: `${faits.length ? (lus / faits.length) * 100 : 0}%` }} />
                    </span>
                    <span>{lus}/{faits.length} lus</span>
                  </span>
                </span>
                <Chev />
              </button>
            );
          })}
        </section>
        {editions.length > 1 && (
          <>
            <div className="section-label">Choisir une période</div>
            {/* Toutes les périodes restent dans la liste, y compris celle
                affichée : le bouton cliqué ne disparaît plus en silence,
                il devient visiblement actif (retour d'Albert, 21/12/2026). */}
            <section className="card list-card periode-list"
              aria-label="Choisir une période">
              {editions.map((e) => {
                const lus = e.faits.filter((f) => etat.lus.includes(f.id)).length;
                const actif = e.id === edition.id;
                return (
                  <button key={e.id}
                    className={`action-row periode-row${actif ? ' on' : ''}`}
                    aria-pressed={actif}
                    aria-current={actif ? 'true' : undefined}
                    onClick={() => changerEdition(e.id)}>
                    <span className="action-ic"><Icon name="calendar" /></span>
                    <span className="action-main">
                      <span className="action-title">{e.titre}</span>
                      <span className="action-sub">
                        {actif ? 'Période affichée · ' : ''}
                        {e.faits.length} faits · {e.qcm.length} QCM · {lus}/{e.faits.length} lus
                      </span>
                    </span>
                    {actif
                      ? <span className="periode-check" aria-hidden="true"><Icon name="check" /></span>
                      : <Chev />}
                  </button>
                );
              })}
            </section>
          </>
        )}
        </>
      ) : (
        <>
          <button className="back-link" onClick={() => choisirDomaine(null)}>
            <Icon name="back" /> Tous les domaines
          </button>
          <div className="domaine-head">
            <h2>{ZONE_LABEL[domaine]}</h2>
            <span>{lusDomaine}/{faitsDomaine.length} lus</span>
          </div>
          <div className="actus-themes">
          {groupes.map((g) => (
            <section key={g.theme} className="theme-block">
              <div className="theme-label">
                <h3>{g.theme}</h3>
                <span>{g.faits.length} fait{g.faits.length > 1 ? 's' : ''}</span>
              </div>
              <div className="card list-card">
                {g.faits.map((f) => (
                  <FaitRow key={f.id} fait={f} etat={etat}
                    onClick={() => openFait(f.id, 'actus')} />
                ))}
              </div>
            </section>
          ))}
          </div>
        </>
      )}
    </>
  );
}

/* ================= Faits majeurs de la semaine en cours =================
   Endroit séparé, validé par Albert le 21/12/2026 : un fait majeur
   existe dès maintenant ici, la notification y conduit, et il ne
   remplace pas la semaine affichée. Dimanche, il prend sa place dans
   l'édition complète de sa semaine, sans doublon. */

function FaitsMajeurs({ espaces, etat, openFait, startTest, goBack }: {
  espaces: Edition[]; etat: Etat;
  openFait: (id: string, back: View) => void;
  startTest: (mode: ModeTest, cibleId?: string) => void;
  goBack: () => void;
}) {
  return (
    <>
      <button className="back-link" onClick={goBack}>
        <Icon name="back" /> Actualités
      </button>
      {espaces.length === 0 && (
        <section className="card">
          <p className="empty-note">Aucun fait majeur pour le moment.</p>
        </section>
      )}
      {espaces.map((m) => (
        <div key={m.id}>
          <div className="semaine-head">
            <div className="kicker">Semaine en cours</div>
            <h2 className="semaine-title">{m.titre}</h2>
            <p className="reviser-intro">
              Ces faits sont déjà là, avec leurs QCM. Dimanche, ils
              prendront leur place dans l’édition complète de la semaine.
            </p>
          </div>
          <section className="card list-card" aria-label={m.titre}>
            {m.faits.map((f) => (
              <FaitRow key={f.id} fait={f} etat={etat}
                meta={`${ZONE_LABEL[f.zone]} · ${themeFait(f.categorie)} · ${fmtDateCourt(f.date)}`}
                onClick={() => openFait(f.id, 'majeurs')} />
            ))}
          </section>
          {m.qcm.length > 0 && (
            <button className="btn primary primary-action"
              onClick={() => startTest('periode', m.id)}>
              Tester ces faits en QCM · {m.qcm.length} questions
            </button>
          )}
        </div>
      ))}
    </>
  );
}

/* ================= Fiche fait ================= */

/* Gras **…** des fiches, rendu en vrai gras, jamais en astérisques. */
function texteRiche(texte: string) {
  return texte.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : part);
}


/* Aide locale sur une fiche : trois boutons discrets qui montrent
   uniquement les champs vérifiés de la fiche. Aucun texte généré. */
function AideFait({ fait, edition, openFait }: {
  fait: Fait; edition: Edition; openFait?: (id: string) => void;
}) {
  const [ouvert, setOuvert] = useState<'explique' | 'piege' | 'retenir' | null>(null);
  const lies = edition.faits
    .filter((f) => f.id !== fait.id
      && themeFait(f.categorie) === themeFait(fait.categorie))
    .slice(0, 3);
  const boutons: [('explique' | 'piege' | 'retenir'), string][] = [
    ['explique', 'Explique simplement'],
    ['piege', 'Le piège'],
    ['retenir', 'À retenir'],
  ];
  return (
    <div className="aide">
      <div className="aide-boutons" role="group" aria-label="Aide sur ce fait">
        {boutons.map(([cle, label]) => (
          <button key={cle} className={`aide-btn${ouvert === cle ? ' on' : ''}`}
            aria-pressed={ouvert === cle}
            onClick={() => setOuvert(ouvert === cle ? null : cle)}>
            {label}
          </button>
        ))}
      </div>
      {ouvert && (
        <div className="aide-panneau">
          {ouvert === 'explique' && <p>{texteRiche(fait.pourquoi)}</p>}
          {ouvert === 'piege' && <p>{texteRiche(fait.piege)}</p>}
          {ouvert === 'retenir' && <p>{texteRiche(fait.aRetenir)}</p>}
          {lies.length > 0 && openFait && (
            <div className="aide-lies">
              <span className="aide-lies-titre">Faits liés · {themeFait(fait.categorie)}</span>
              {lies.map((f) => (
                <button key={f.id} className="aide-lie" onClick={() => openFait(f.id)}>
                  {f.titre} <Chev />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FicheFait({ fait, edition, etat, update, goBack, openFait }: {
  fait: Fait; edition: Edition; etat: Etat;
  update: (m: (s: Etat) => void) => void; goBack: () => void;
  openFait: (id: string) => void;
}) {
  useEffect(() => {
    update((s) => {
      if (!s.lus.includes(fait.id)) s.lus.push(fait.id);
      s.derniereEditionVue = edition.id;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fait.id]);
  const favori = etat.favoris.includes(fait.id);
  const aRevoir = etat.aRevoir.includes(fait.id);
  const bascule = (cle: 'favoris' | 'aRevoir') => update((s) => {
    s[cle] = s[cle].includes(fait.id)
      ? s[cle].filter((x) => x !== fait.id) : [...s[cle], fait.id];
  });
  const ordonnes = grouperParTheme(
    edition.faits.filter((f) => f.zone === fait.zone),
  ).flatMap((g) => g.faits);
  const idx = ordonnes.findIndex((f) => f.id === fait.id);
  const precedent = idx > 0 ? ordonnes[idx - 1] : null;
  const suivant = idx >= 0 && idx < ordonnes.length - 1 ? ordonnes[idx + 1] : null;

  return (
    <>
      <button className="back-link" onClick={goBack}>
        <Icon name="back" /> Retour
      </button>
      <article className="fiche">
        <div className="kicker">{ZONE_LABEL[fait.zone]} · {themeFait(fait.categorie)}</div>
        <h2 className="fiche-title">{fait.titre}</h2>
        <p className="fiche-meta">{fmtDate(fait.date)} · {fait.lieu}</p>

        <div className="fiche-actions">
          <button className={`mark-btn${favori ? ' on' : ''}`} aria-pressed={favori}
            onClick={() => bascule('favoris')}>
            <Icon name="star" /> Favori
          </button>
          <button className={`mark-btn${aRevoir ? ' on' : ''}`} aria-pressed={aRevoir}
            onClick={() => bascule('aRevoir')}>
            <Icon name="bookmark" /> À revoir
          </button>
        </div>

        <AideFait fait={fait} edition={edition} openFait={openFait} />

        <div className="fait-body">
          <h3>Ce qui s’est passé</h3>
          <p>{texteRiche(fait.quoi)}</p>
          <h3>Pourquoi c’est important</h3>
          <p>{texteRiche(fait.pourquoi)}</p>
          <div className="retenir-box">
            <h3>À retenir</h3>
            <p>{texteRiche(fait.aRetenir)}</p>
          </div>
          <h3>Piège possible</h3>
          <p>{texteRiche(fait.piege)}</p>
          <p className="source-line">
            Source : {fait.source.url
              ? <a href={fait.source.url} target="_blank" rel="noreferrer">{fait.source.nom}</a>
              : fait.source.nom}
          </p>
        </div>
      </article>

      <div className="fiche-position">
        Fait {idx + 1} sur {ordonnes.length} · {ZONE_LABEL[fait.zone]}
      </div>
      <div className="fiche-nav">
        <button className="fiche-nav-btn" disabled={!precedent}
          onClick={() => precedent && openFait(precedent.id)}>
          <Icon name="back" /> Précédent
        </button>
        <button className="fiche-nav-btn next" disabled={!suivant}
          onClick={() => suivant && openFait(suivant.id)}>
          {suivant ? 'Fait suivant' : 'Dernier fait'} <Chev />
        </button>
      </div>
    </>
  );
}

/* ================= Réviser : 10 cartes choisies pour toi ================= */

const TYPES_CARTES = [
  'Dates à retenir', 'Noms et fonctions', 'Chiffres à retenir', 'Pièges et confusions',
];

function Reviser({ editions, indexCartes, periodes, edition, etat, update, changerEdition, openFait, ecran, setEcran, retourAccueil, revele, setRevele, ouvrirChoixCoach }: {
  editions: Edition[]; indexCartes: IndexCartes; periodes: Edition[]; edition: Edition; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  changerEdition: (id: string) => void;
  openFait: (id: string, back: View) => void;
  ecran: EcranReviser; setEcran: (e: EcranReviser) => void;
  retourAccueil: () => void;
  revele: boolean; setRevele: (b: boolean) => void;
  ouvrirChoixCoach: () => void;
}) {
  const perso = personnageCoach(etat.coachId);
  const nom = etat.nomUtilisateur;
  const [reaction, setReaction] = useState<{ humeur: HumeurCoach; phrase: string; signal: number } | null>(null);
  const session = etat.sessionCartes;
  // Session lancée depuis le plan du jour sur l'accueil : on l'ouvre ici.
  const toutes = indexCartes.cartes;
  const pointsFaibles = useMemo(
    () => faiblesses(editions, etat, indexCartes),
    [editions, etat, indexCartes],
  );
  const vues = Object.keys(etat.qcm).length + Object.keys(etat.cartes).length;
  const parId = indexCartes.parId;
  const dues = useMemo(
    () => cartesDues(editions, etat, new Date(), indexCartes).length,
    [editions, etat, indexCartes],
  );
  const marques = editions.flatMap((e) => e.faits)
    .filter((f) => etat.aRevoir.includes(f.id) || etat.favoris.includes(f.id));
  const cartesMarques = useMemo(() => {
    const ids = new Set(marques.map((f) => f.id));
    return toutes.filter((c) => c.faitId != null && ids.has(c.faitId)).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toutes, etat.aRevoir, etat.favoris]);

  const demarrer = (mode: ModeCartes, opts?: { type?: string; ids?: string[]; titre?: string }) => {
    const nouvelle = construireSessionCartes(editions, etat, {
      mode, editionId: edition.id, type: opts?.type ?? null, ids: opts?.ids,
      titre: opts?.titre, index: indexCartes,
    });
    if (!nouvelle) return;
    update((s) => { s.sessionCartes = nouvelle; });
    setEcran('session');
  };

  const carteCourante = session && !session.terminee
    ? parId.get(session.ids[session.index]) : undefined;
  const noter = (su: boolean) => {
    if (reaction || !session || !carteCourante) return;
    const carte = carteCourante;
    const derniere = session.index >= session.ids.length - 1;
    setReaction({
      humeur: su ? 'cheer' : 'think',
      phrase: su
        ? `Oui${appel(nom)}, c’est su. Cette carte va s’espacer.`
        : `Pas grave${appel(nom)}. Elle reviendra demain, on la retravaillera.`,
      signal: Date.now(),
    });
    window.setTimeout(() => {
      setReaction(null);
      update((s) => {
        s.cartes[carte.id] = appliquerResultatCarte(s.cartes[carte.id], su);
        ajouterHistorique(s, 'carte', carte.id, su);
        if (s.sessionCartes) {
          s.sessionCartes.resultats[carte.id] = su;
          if (derniere) s.sessionCartes.terminee = true;
          else s.sessionCartes.index += 1;
        }
      });
      if (derniere) setEcran('bilan');
      else { setRevele(false); window.scrollTo(0, 0); }
    }, 1150);
  };
  // Clavier (desktop) : Espace révèle, flèches notent. Aucun effet
  // sur téléphone, où ces touches n'existent pas.
  useEffect(() => {
    if (ecran !== 'session' || !carteCourante) return;
    const surTouche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space' && !revele) {
        e.preventDefault();
        setRevele(true);
      } else if (revele && e.key === 'ArrowRight') {
        e.preventDefault();
        noter(true);
      } else if (revele && e.key === 'ArrowLeft') {
        e.preventDefault();
        noter(false);
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ecran, carteCourante?.id, revele, reaction]);

  if (ecran === 'session' && session && !session.terminee) {
    const carte = carteCourante;
    if (carte) {
      return (
        <div className="reviser-session">
          <button className="back-link" onClick={retourAccueil}>
            <Icon name="back" /> Mettre en pause
          </button>
          <div className="q-head">
            <span className="q-count">Carte {session.index + 1}/{session.ids.length}</span>
            <span className="q-context">{session.titre}</span>
          </div>
          <div className="q-progress" aria-hidden="true">
            <i style={{ width: `${(session.index / session.ids.length) * 100}%` }} />
          </div>
          <Suspense fallback={<div className="coach3d coach3d-petit" aria-hidden="true" />}>
            <Coach3D personnage={perso} taille="petit"
              humeur={reaction?.humeur ?? 'encourage'}
              signal={reaction?.signal ?? session.index}
              phrase={reaction?.phrase
                ?? (revele ? `Alors${appel(nom)}, tu la savais ? Sois honnête, c’est comme ça qu’on retient.`
                  : `Réponds dans ta tête${appel(nom)}. Je te laisse réfléchir.`)} />
          </Suspense>
          <button className="card flash-card" disabled={!!reaction}
            onClick={() => setRevele(!revele)}
            aria-label={revele ? 'Masquer la réponse' : 'Révéler la réponse'}>
            <span className="flash-type">{carte.type} · {carte.editionTitre}</span>
            <span className="flash-recto">{carte.recto}</span>
            {revele
              ? <span className="flash-verso">{carte.verso}</span>
              : <span className="flash-hint">Réponds dans ta tête, puis touche la carte</span>}
          </button>
          {revele ? (
            <>
              <div className="carte-actions">
                <button className="btn carte-pas-encore" disabled={!!reaction} onClick={() => noter(false)}>
                  Pas encore
                </button>
                <button className="btn primary carte-su" disabled={!!reaction} onClick={() => noter(true)}>
                  Je sais
                </button>
              </div>
              {carte.faitId && (
                <button className="pause-btn" onClick={() => openFait(carte.faitId!, 'reviser')}>
                  Lire le fait complet
                </button>
              )}
            </>
          ) : (
            <p className="qcm-note">Touche la carte quand tu as ta réponse.</p>
          )}
          <p className="clavier-aide">Clavier : Espace révèle la réponse · ← Pas encore · → Je sais</p>
        </div>
      );
    }
  }

  if (ecran === 'bilan' && session?.terminee) {
    const resultats = session.ids.map((id) => session.resultats[id]);
    const sues = resultats.filter(Boolean).length;
    const pasEncore = session.ids.filter((id) => session.resultats[id] === false);
    return (
      <>
        <Suspense fallback={<div className="coach3d coach3d-grand" aria-hidden="true" />}>
          <Coach3D personnage={perso} humeur="celebrate"
            phrase={pasEncore.length === 0
              ? `Tout est su. On fête ça${appel(nom)}.`
              : `${sues} sues sur ${session.ids.length}${appel(nom)}. Les autres reviendront, on ne les lâche pas.`} />
        </Suspense>
        <section className="card bilan-hero">
          <div className="bilan-kicker">{session.titre}</div>
          <p className="bilan-mention">
            {pasEncore.length === 0
              ? 'Tout est su. Beau travail.'
              : sues >= pasEncore.length
                ? 'Bien, la plupart est retenue.'
                : 'C’est en cours, ces cartes vont revenir.'}
          </p>
          <div className="bilan-split">
            <div className="bilan-bar">
              <span className="seg-ok" style={{ width: `${session.ids.length ? (sues / session.ids.length) * 100 : 0}%` }} />
              <span className="seg-ko" style={{ width: `${session.ids.length ? (pasEncore.length / session.ids.length) * 100 : 0}%` }} />
            </div>
            <div className="bilan-legend">
              <span><span className="dot ok" />Je sais : {sues}</span>
              <span><span className="dot ko" />Pas encore : {pasEncore.length}</span>
            </div>
          </div>
          <p className="bilan-next">
            Les cartes sues s’espacent. Les « pas encore » reviennent demain,
            ou tout de suite si tu les refais.
          </p>
        </section>
        {pasEncore.length > 0 && (
          <>
            <div className="section-label">À retravailler</div>
            <section className="card list-card">
              {pasEncore.map((id) => {
                const c = parId.get(id);
                if (!c) return null;
                return (
                  <div className="wrong-item" key={id}>
                    <div className="w-statement">{c.recto}</div>
                    <div className="w-answer">{c.verso}</div>
                    <div className="w-theme">{c.type} · {c.editionTitre}</div>
                  </div>
                );
              })}
            </section>
            <button className="btn primary primary-action"
              onClick={() => demarrer('refaire', { ids: pasEncore })}>
              Refaire les {pasEncore.length} pas encore
            </button>
          </>
        )}
        <button className="btn primary primary-action" onClick={() => demarrer('jour')}>
          Réviser 10 autres cartes
        </button>
        <button className="btn ghost" onClick={retourAccueil}>
          Retour à Réviser
        </button>
      </>
    );
  }

  return (
    <>
      <div className="semaine-head">
        <div className="kicker">Révision éclair</div>
        <h2 className="semaine-title">Réviser</h2>
        <p className="reviser-intro">
          10 cartes choisies pour toi, dates, noms, chiffres et pièges
          mélangés : tes ratées, tes faits à revoir et les cartes dues
          d’abord.
        </p>
        {dues > 0 && (
          <p className="reviser-dues">
            {dues} carte{dues > 1 ? 's' : ''} due{dues > 1 ? 's' : ''} aujourd’hui.
          </p>
        )}
      </div>

      {session && !session.terminee ? (
        <button className="btn primary primary-action"
          onClick={() => setEcran('session')}>
          Reprendre la session · carte {session.index + 1}/{session.ids.length}
        </button>
      ) : (
        <button className="btn primary primary-action" onClick={() => demarrer('jour')}>
          Réviser 10 cartes
        </button>
      )}

      <div className="coach-choix-liens">
        <button className="coach-choix-lien" onClick={ouvrirChoixCoach}>
          Ton coach : {perso.nom} ({perso.typeLabel.toLowerCase()}) · Changer
        </button>
        {!nom && (
          <button className="coach-choix-lien" onClick={ouvrirChoixCoach}>
            Dis à {perso.nom} ton prénom
          </button>
        )}
      </div>

      {pointsFaibles.length > 0 ? (
        <>
          <div className="section-label">Tes points à retravailler</div>
          <section className="card list-card">
            {pointsFaibles.map((f) => (
              <div key={f.id} className="faiblesse">
                <p className="faiblesse-phrase">{f.phrase}</p>
                <button className="btn faiblesse-btn"
                  onClick={() => demarrer('cible', {
                    ids: f.carteIds, titre: `Retravailler · ${f.cle}`,
                  })}>
                  Session ciblée · {f.carteIds.length} carte{f.carteIds.length > 1 ? 's' : ''}
                </button>
              </div>
            ))}
          </section>
        </>
      ) : vues > 0 && (
        <p className="qcm-note">
          Pas encore assez de résultats pour repérer un point faible.
          Continue, le coach ne devine pas.
        </p>
      )}

      <div className="section-label">Choisir autrement</div>
      <section className="card list-card">
        {TYPES_CARTES.map((t) => {
          const n = toutes.filter((c) => c.type === t).length;
          return (
            <ActionRow key={t} icon="zap" titre={t}
              sub={`${n} cartes, toutes périodes`}
              onClick={() => demarrer('type', { type: t })} />
          );
        })}
        {cartesMarques > 0 && (
          <ActionRow icon="bookmark" titre="Tes faits marqués"
            sub={`${cartesMarques} carte${cartesMarques > 1 ? 's' : ''} de tes faits à revoir et favoris`}
            onClick={() => demarrer('marques')} />
        )}
      </section>

      <div className="section-label">Réviser une période</div>
      <PeriodePicker editions={periodes} edition={edition}
        changerEdition={changerEdition} />
      <button className="btn primary primary-action" onClick={() => demarrer('periode')}>
        Réviser 10 cartes · {edition.titre}
      </button>

      {marques.length > 0 && (
        <>
          <div className="section-label">Tes faits marqués</div>
          <section className="card list-card">
            {marques.map((f) => (
              <FaitRow key={f.id} fait={f} etat={etat}
                meta={`${ZONE_LABEL[f.zone]} · ${fmtDateCourt(f.date)}`}
                onClick={() => openFait(f.id, 'reviser')} />
            ))}
          </section>
        </>
      )}
    </>
  );
}

/* ================= QCM : accueil, test, bilan ================= */

/** Série et record personnels, en une ligne sobre. Rien tant que la
    première bonne réponse n'a pas lancé la série ; pas de « Série 0 »
    quand elle se casse, seul le record reste visible. */
function LigneSerie({ etat, compacte = false }: { etat: Etat; compacte?: boolean }) {
  const serie = etat.serieQcm ?? { actuelle: 0, record: 0 };
  if (serie.actuelle === 0 && serie.record === 0) return null;
  const texte = compacte
    ? (serie.actuelle > 0
      ? `Série ${serie.actuelle} · Record ${serie.record}`
      : `Record ${serie.record}`)
    : (serie.actuelle > 0
      ? `Série en cours : ${serie.actuelle} bonne${serie.actuelle > 1 ? 's' : ''} réponse${serie.actuelle > 1 ? 's' : ''} d’affilée · Ton record : ${serie.record}`
      : `Ton record : ${serie.record} bonne${serie.record > 1 ? 's' : ''} réponse${serie.record > 1 ? 's' : ''} d’affilée`);
  return (
    <p className={compacte ? 'serie-line' : 'serie-home'} aria-live="polite">
      {texte}
    </p>
  );
}

/** Ligne série du bilan : maximum de la session et record personnel,
    avec la mention du record battu quand il l'a été dans la session. */
function BilanSerie({ etat }: { etat: Etat }) {
  const session = etat.session;
  const record = etat.serieQcm?.record ?? 0;
  const serieMax = session?.serieMax ?? 0;
  if (serieMax === 0 && record === 0) return null;
  const battu = Boolean(session?.recordBattuId);
  return (
    <p className="bilan-serie">
      {serieMax > 0 && <>Série la plus longue de la session : {serieMax}</>}
      {serieMax > 0 && record > 0 && ' · '}
      {record > 0 && <>Ton record : {record} bonne{record > 1 ? 's' : ''} réponse{record > 1 ? 's' : ''} d’affilée</>}
      {battu && <><br /><b>Nouveau record battu pendant cette session.</b></>}
    </p>
  );
}

function QcmHome({ editions, indexCartes, periodes, edition, etat, changerEdition, startTest, startTestTheme, ecran, themeChoisi, ouvrirThemes, ouvrirTheme, retourThemes, retourAccueil, reprendre }: {
  editions: Edition[]; indexCartes: IndexCartes; periodes: Edition[]; edition: Edition; etat: Etat;
  changerEdition: (id: string) => void; startTest: (m: ModeTest) => void;
  startTestTheme: (theme: string, taille?: number) => void;
  ecran: EcranQcm; themeChoisi: string | null;
  ouvrirThemes: () => void; ouvrirTheme: (t: string) => void;
  retourThemes: () => void; retourAccueil: () => void;
  reprendre: () => void;
}) {
  const dues = questionsDues(editions, etat, new Date(), indexCartes).length;
  const ratees = questionsRatees(editions, etat, indexCartes).length;
  const session = etat.session;
  // Groupes préparés au chargement des données : aucun appariement
  // QCM/fait recalculé au clic sur l'onglet.
  const groupes = indexCartes.qcmParTheme;
  const totalThemes = groupes.reduce((n, g) => n + g.questions.length, 0);

  if (ecran === 'themes') {
    return (
      <>
        <button className="back-link" onClick={retourAccueil}>
          <Icon name="back" /> QCM
        </button>
        <div className="theme-head">
          <div className="kicker">Par thématique</div>
          <div className="periode-title">Choisis un thème</div>
          <p className="theme-note">
            {totalThemes} questions, tous les mois mélangés. Tes ratées
            et tes questions dues du thème passent d’abord.
          </p>
        </div>
        <section className="card list-card themes-list" aria-label="Thèmes de QCM">
          {groupes.map((g) => (
            <ActionRow key={g.theme} icon="layers" titre={g.theme}
              sub={`${g.questions.length} questions`}
              onClick={() => ouvrirTheme(g.theme)} />
          ))}
        </section>
      </>
    );
  }

  if (ecran === 'theme' && themeChoisi) {
    const groupe = groupes.find((g) => g.theme === themeChoisi);
    const total = groupe?.questions.length ?? 0;
    const rateesTheme = groupe?.questions.filter(
      (q) => etat.qcm[q.id]?.dernierResultat === 'ko').length ?? 0;
    return (
      <>
        <button className="back-link" onClick={retourThemes}>
          <Icon name="back" /> Thèmes
        </button>
        <div className="theme-head">
          <div className="kicker">Par thématique</div>
          <div className="periode-title">{themeChoisi}</div>
          <p className="theme-note">
            {total} questions, tous les mois mélangés, sans doublon.
            {rateesTheme > 0
              ? ` Tes ${rateesTheme} ratée${rateesTheme > 1 ? 's' : ''} de ce thème passe${rateesTheme > 1 ? 'nt' : ''} d’abord.`
              : ''}
          </p>
        </div>
        <section className="card list-card" aria-label="Choisir la session">
          <ActionRow icon="zap" titre="10 questions"
            sub="Session courte"
            onClick={() => startTestTheme(themeChoisi, 10)} />
          <ActionRow icon="layers" titre="20 questions"
            sub="Session complète"
            onClick={() => startTestTheme(themeChoisi, 20)} />
          <ActionRow icon="target" titre={`Tout le thème · ${total} questions`}
            sub="À ton rythme, pause possible"
            onClick={() => startTestTheme(themeChoisi)} />
        </section>
        <p className="qcm-note">
          Ta série de bonnes réponses d’affilée suit toutes tes sessions.
          Le bilan arrive à la fin, et les questions ratées reviennent le lendemain.
        </p>
      </>
    );
  }

  return (
    <>
      <PeriodePicker editions={periodes} edition={edition} changerEdition={changerEdition} />
      <LigneSerie etat={etat} />
      {session && !session.terminee && (
        <button className="btn primary primary-action" onClick={reprendre}>
          Reprendre le test · question {session.index + 1}/{session.ids.length}
        </button>
      )}
      <section className="card list-card">
        {(edition.type ?? 'semaine') === 'semaine' ? (
          <ActionRow icon="calendar" titre="Test de la semaine"
            sub={`${edition.qcm.length} questions`}
            onClick={() => startTest('semaine')} />
        ) : (
          <ActionRow icon="calendar" titre={`Test · ${edition.titre}`}
            sub={`${edition.qcm.length} questions`}
            onClick={() => startTest('periode')} />
        )}
        <ActionRow icon="layers" titre="Par thématique"
          sub={`${totalThemes} questions · ${groupes.length} thèmes`}
          onClick={ouvrirThemes} />
        <ActionRow icon="layers" titre="Test cumulatif"
          sub="Semaine et périodes précédentes, 20 questions"
          onClick={() => startTest('cumulatif')} />
        {ratees > 0 && (
          <ActionRow icon="target" titre="Retravailler les ratées"
            sub={`${ratees} question${ratees > 1 ? 's' : ''}`}
            onClick={() => startTest('ratees')} />
        )}
        {dues > 0 && (
          <ActionRow icon="refresh" titre="Rappel espacé"
            sub={`${dues} question${dues > 1 ? 's' : ''} à revoir aujourd’hui`}
            onClick={() => startTest('rappel')} />
        )}
      </section>
      <p className="qcm-note">
        Ta série de bonnes réponses d’affilée suit toutes tes sessions.
        Le bilan arrive à la fin, et les questions ratées reviennent le lendemain.
      </p>
    </>
  );
}

function Test({ indexCartes, etat, update, onFinish, goQcm }: {
  indexCartes: IndexCartes; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  onFinish: () => void; goQcm: () => void;
}) {
  const session = etat.session!;
  const id = session.ids[session.index];
  const entree = indexCartes.qcmParId.get(id);
  if (!entree) {
    return (
      <section className="card">
        <p className="empty-note">Cette question n’existe plus dans les éditions.</p>
        <button className="btn primary" onClick={goQcm}>Retour aux QCM</button>
      </section>
    );
  }
  const [confirmerCorrection, setConfirmerCorrection] = useState(false);
  const q: Qcm = entree.q;
  const selected = session.reponses[id] ?? [];
  const revealed = session.validees.includes(id);
  const bonne = selectionJuste(selected, q);
  const derniere = session.index >= session.ids.length - 1;

  const choisir = (i: number) => update((s) => {
    if (!s.session) return;
    const actuel = s.session.reponses[id] ?? [];
    if (i === AUCUNE_INDEX) {
      // « Aucune » est exclusive : elle déselectionne A-D.
      s.session.reponses[id] = actuel.includes(AUCUNE_INDEX) ? [] : [AUCUNE_INDEX];
    } else {
      // Cocher une proposition déselectionne « aucune ».
      const sansAucune = actuel.filter((v) => v !== AUCUNE_INDEX);
      s.session.reponses[id] = sansAucune.includes(i)
        ? sansAucune.filter((v) => v !== i)
        : [...sansAucune, i].sort((a, b) => a - b);
    }
  });
  const valider = () => update((s) => {
    if (!s.session || s.session.validees.includes(id)) return;
    s.session.validees.push(id);
    const bonneReponse = selectionJuste(s.session.reponses[id], q);
    s.qcm[id] = appliquerReponse(s.qcm[id], bonneReponse);
    ajouterHistorique(s, 'qcm', id, bonneReponse);
    // Série personnelle : toutes les sessions QCM passent ici.
    // La correction complète ne valide rien, elle ne touche donc
    // ni la série ni le record pour les questions consultées.
    appliquerSerieQcm(s, id, bonneReponse);
  });
  const suivant = () => {
    if (derniere) {
      update((s) => {
        if (s.session && !s.session.terminee) {
          s.session.terminee = true;
          s.testsTermines += 1;
        }
      });
      onFinish();
    } else {
      update((s) => { if (s.session) s.session.index += 1; });
      window.scrollTo(0, 0);
    }
  };
  const voirCorrectionComplete = () => {
    update((s) => {
      if (s.session && !s.session.terminee) {
        s.session.terminee = true;
        s.session.consultation = true;
      }
    });
    onFinish();
  };
  const precedent = () => {
    update((s) => { if (s.session && s.session.index > 0) s.session.index -= 1; });
    window.scrollTo(0, 0);
  };

  return (
    <>
      <div className="q-head">
        <span className="q-count">Question {session.index + 1}/{session.ids.length}</span>
        <span className="q-context">{session.mode === 'thematique' && session.theme ? session.theme : MODE_LABEL[session.mode]}</span>
      </div>
      <div className="q-progress" aria-hidden="true">
        <i style={{ width: `${((session.index + (revealed ? 1 : 0)) / session.ids.length) * 100}%` }} />
      </div>
      <LigneSerie etat={etat} compacte />
      <section className="card">
        <QuestionCard q={q} contexte=""
          selected={selected} revealed={revealed}
          onSelect={revealed ? undefined : choisir} />
        {revealed && (
          <>
            <div className={`verdict ${bonne ? 'ok' : 'ko'}`}>
              <span className="v-ic"><Icon name={bonne ? 'check' : 'x'} /></span>
              {verdictQcm(selected, q)}
            </div>
            {bonne && session.recordBattuId === id && (
              <p className="record-battu" role="status">
                Nouveau record : {(session.recordAvant ?? 0) + 1} bonnes
                réponses d’affilée. Continue comme ça{appel(etat.nomUtilisateur)}.
              </p>
            )}
            <div className="expl">
              <h3>Explication</h3>
              {q.explication}
            </div>
            {(() => {
              const faitId = indexCartes.faitParQcm.get(`${entree.edition.id}|${q.id}`);
              const faitLie = faitId ? indexCartes.faitParId.get(faitId) : undefined;
              return faitLie
                ? <AideFait fait={faitLie.fait} edition={faitLie.edition} />
                : null;
            })()}
          </>
        )}
      </section>
      <div className="q-nav">
        <button className="btn prev" disabled={session.index <= 0} onClick={precedent}>
          Précédente
        </button>
        {!revealed
          ? (
            <button className="btn primary next" disabled={selected.length === 0} onClick={valider}>
              Valider
            </button>
          )
          : (
            <button className="btn primary next" onClick={suivant}>
              {derniere ? 'Voir le bilan' : 'Question suivante'}
            </button>
          )}
      </div>
      <button className="pause-btn" onClick={goQcm}>
        Mettre en pause, reprendre plus tard
      </button>
      {!confirmerCorrection ? (
        <button className="pause-btn" onClick={() => setConfirmerCorrection(true)}
          aria-label="Correction complète de toutes les questions">
          Correction
        </button>
      ) : (
        <section className="notice correction-confirm">
          <p><b>Voir toutes les corrections maintenant ?</b> Les questions
            sans réponse ne compteront ni juste ni fausse.</p>
          <div className="notice-actions">
            <button className="btn primary" onClick={voirCorrectionComplete}>
              Voir la correction
            </button>
            <button className="btn ghost" onClick={() => setConfirmerCorrection(false)}>
              Continuer le test
            </button>
          </div>
        </section>
      )}
    </>
  );
}

function Bilan({ editions, indexCartes, etat, go, startTest, startTestTheme }: {
  editions: Edition[]; indexCartes: IndexCartes; etat: Etat; go: (v: View) => void;
  startTest: (m: ModeTest) => void;
  startTestTheme: (theme: string, taille?: number) => void;
}) {
  const session = etat.session!;
  const b = bilanSession(session, editions, indexCartes);
  const ratees = questionsRatees(editions, etat, indexCartes).length;
  const [toutVoir, setToutVoir] = useState(false);
  const perso = personnageCoach(etat.coachId);
  // Réaction du coach réservée au record battu : sobre, une fois,
  // au bilan. Pendant la session, seule la ligne série parle.
  const coachRecord = session.recordBattuId ? (
    <Suspense fallback={<div className="coach3d coach3d-petit" aria-hidden="true" />}>
      <Coach3D personnage={perso} taille="petit" humeur="celebrate"
        phrase={`Nouveau record${appel(etat.nomUtilisateur)} : ${etat.serieQcm?.record ?? session.serieMax} bonnes réponses d’affilée. C’est ton meilleur enchaînement.`} />
    </Suspense>
  ) : null;
  if (session.consultation || toutVoir) {
    const lignes = correctionComplete(session, editions, indexCartes);
    const repondues = lignes.filter((l) => l.repondue).length;
    return (
      <>
        {coachRecord}
        <section className="card bilan-hero">
          <div className="bilan-kicker">{session.titre}</div>
          <p className="bilan-mention">Correction complète</p>
          <p className="bilan-next">
            {repondues} question{repondues > 1 ? 's' : ''} répondue{repondues > 1 ? 's' : ''} sur {lignes.length}.
            Les autres sont consultées : elles ne comptent ni juste ni fausse,
            et elles ne touchent pas ta série.
          </p>
          <BilanSerie etat={etat} />
        </section>
        <section className="card bilan-liste" aria-label="Correction complète">
          {lignes.map(({ q, repondue, juste }, i) => (
            <div className="wrong-item" key={q.id}>
              <div className="w-statement">{i + 1}. {q.question}</div>
              <div className="w-answer">Réponses justes : {libelleBonneReponse(q)}</div>
              <p className="w-expl">{q.explication}</p>
              <div className="w-theme">
                {ZONE_LABEL[q.zone]} · {repondue ? (juste ? 'Répondue juste' : 'Répondue, à retravailler') : 'Consultée sans réponse'}
              </div>
            </div>
          ))}
        </section>
        {ratees > 0 && (
          <button className="btn primary" onClick={() => startTest('ratees')}>
            Retravailler les ratées maintenant
          </button>
        )}
        {session.mode === 'thematique' && session.theme && (
          <button className="btn ghost" onClick={() => startTestTheme(session.theme!, 10)}>
            Refaire ce thème · 10 questions
          </button>
        )}
        <button className="btn ghost" onClick={() => go('home')}>Retour à l’accueil</button>
      </>
    );
  }
  return (
    <>
      {coachRecord}
      <section className="card bilan-hero">
        <div className="bilan-kicker">{session.titre}</div>
        <Ring pctVal={b.pct} size={150} label={`${b.pct} %`} sub={`${b.ok} sur ${b.total}`} tone={b.tone} />
        <p className="bilan-mention">{b.mention}</p>
        <p className="bilan-next">{b.suite}</p>
        <BilanSerie etat={etat} />
        <div className="bilan-split">
          <div className="bilan-bar">
            <span className="seg-ok" style={{ width: `${b.pct}%` }} />
            <span className="seg-ko" style={{ width: `${100 - b.pct}%` }} />
          </div>
          <div className="bilan-legend">
            <span><span className="dot ok" />Réussies : {b.ok}</span>
            <span><span className="dot ko" />À retravailler : {b.ko}</span>
          </div>
        </div>
      </section>

      {b.ratees.length > 0 && (
        <section className="card bilan-liste">
          <h2>Questions ratées</h2>
          {b.ratees.map((q) => (
            <div className="wrong-item" key={q.id}>
              <div className="w-statement">{q.question}</div>
              <div className="w-answer">
                Réponses justes : {libelleBonneReponse(q)}
              </div>
              <div className="w-theme">{ZONE_LABEL[q.zone]}</div>
            </div>
          ))}
        </section>
      )}

      {ratees > 0 && (
        <button className="btn primary" onClick={() => startTest('ratees')}>
          Retravailler les ratées maintenant
        </button>
      )}
      {session.mode === 'thematique' && session.theme && (
        <button className="btn ghost" onClick={() => startTestTheme(session.theme!, 10)}>
          Refaire ce thème · 10 questions
        </button>
      )}
      <button className="pause-btn" onClick={() => setToutVoir(true)}
        aria-label="Correction complète de toutes les questions">
        Correction
      </button>
      <section className="card list-card">
        <ActionRow icon="zap" titre="Révision éclair"
          sub="Dates, noms, chiffres et pièges"
          onClick={() => go('reviser')} />
      </section>
      <button className="btn ghost" onClick={() => go('home')}>Retour à l’accueil</button>
    </>
  );
}

