import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Edition, Etat, Fait, ModeTest, Qcm, Zone } from '../domain/types';
import { AUCUNE_INDEX, ZONE_LABEL, libelleBonneReponse, selectionJuste } from '../domain/types';
import {
  appliquerReponse, appliquerResultatCarte, bilanSession, cartesDues,
  construireSession, construireSessionCartes, editionSemaine, faitEssentiel,
  filtrerFaits, fmtDate, fmtDateCourt, grouperParTheme,
  moisLabel, progressionLecture, questionsDues, questionsRatees, themeFait,
  toutesCartes, type ModeCartes,
} from '../domain/logic';
import { loadEditions, loadEtat, saveEtat } from '../data/load';
import { Chev, Icon } from '../components/icons';
import QuestionCard, { Ring } from '../components/QuestionCard';
import { registerPwa } from '../pwa';

type View = 'home' | 'actus' | 'reviser' | 'qcm' | 'fait' | 'test' | 'bilan';
const NAV: [View, string, string][] = [
  ['home', 'Accueil', 'home'],
  ['actus', 'Actualités', 'newspaper'],
  ['reviser', 'Réviser', 'zap'],
  ['qcm', 'QCM', 'layers'],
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
};

export default function App() {
  const [editions, setEditions] = useState<Edition[] | null>(null);
  const [etat, setEtat] = useState<Etat>(() => loadEtat());
  const [view, setView] = useState<View>('home');
  const [editionId, setEditionId] = useState<string | null>(null);
  const [faitId, setFaitId] = useState<string | null>(null);
  const [faitBack, setFaitBack] = useState<View>('actus');
  const [domaine, setDomaine] = useState<Zone | null>(null);
  const [recherche, setRecherche] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  const [installApp, setInstallApp] = useState<(() => Promise<boolean>) | null>(null);

  useEffect(() => {
    registerPwa({
      onUpdateAvailable: (apply) => setApplyUpdate(() => apply),
      onInstallAvailable: (install) => setInstallApp(() => install),
    });
    loadEditions()
      .then(({ editions: eds }) => {
        setEditions(eds);
        setEditionId((cur) => cur ?? eds[0]?.id ?? null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const update = useCallback((mutate: (s: Etat) => void) => {
    setEtat((prev) => {
      const next = structuredClone(prev);
      mutate(next);
      saveEtat(next);
      return next;
    });
  }, []);

  const go = useCallback((v: View) => { setView(v); window.scrollTo(0, 0); }, []);
  const goDomaines = useCallback((retourSemaine = false) => {
    setDomaine(null); setRecherche('');
    if (retourSemaine && editions) {
      const sem = editionSemaine(editions);
      if (sem) setEditionId(sem.id);
    }
    go('actus');
  }, [go, editions]);
  const changerEdition = useCallback((id: string) => {
    setEditionId(id); setDomaine(null); setRecherche('');
    // Nouvelle période = nouvelle page : on arrive en haut, sur son titre,
    // jamais au milieu de la liste là où le doigt a cliqué.
    window.scrollTo(0, 0);
  }, []);
  // Position dans Actualités, pour retrouver sa place au retour d'une fiche.
  const scrollActus = useRef(0);

  const edition = useMemo(
    () => editions?.find((e) => e.id === editionId) ?? editions?.[0] ?? null,
    [editions, editionId],
  );
  const semaine = useMemo(
    () => (editions ? editionSemaine(editions) : null), [editions]);
  const fait = useMemo(() => {
    if (!editions || !faitId) return null;
    for (const e of editions) {
      const f = e.faits.find((x) => x.id === faitId);
      if (f) return { fait: f, edition: e };
    }
    return null;
  }, [editions, faitId]);

  const openFait = useCallback((id: string, back: View) => {
    if (back === 'actus') scrollActus.current = window.scrollY;
    setFaitId(id); setFaitBack(back); setView('fait'); window.scrollTo(0, 0);
  }, []);
  const retourFiche = useCallback(() => {
    setView(faitBack);
    if (faitBack === 'actus') {
      // Retrouver la ligne du fait qu'on vient de lire, pas le haut de page.
      requestAnimationFrame(() => window.scrollTo(0, scrollActus.current));
    } else {
      window.scrollTo(0, 0);
    }
  }, [faitBack]);

  const startTest = useCallback((mode: ModeTest, cibleId?: string) => {
    if (!editions) return;
    const session = construireSession(mode, editions, etat,
      cibleId ?? edition?.id ?? null);
    if (!session) return;
    update((s) => { s.session = session; });
    go('test');
  }, [editions, etat, edition, update, go]);

  const active: View = view === 'fait' ? faitBack
    : view === 'test' || view === 'bilan' ? 'qcm' : view;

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

      <main>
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
            <button className="btn primary" onClick={applyUpdate}>Mettre à jour</button>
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

        {editions && semaine && view === 'home' && (
          <Home editions={editions} edition={semaine} etat={etat}
            go={go} goDomaines={() => goDomaines(true)}
            openFait={openFait} startTest={startTest} />
        )}
        {editions && edition && view === 'actus' && (
          <Actus editions={editions} edition={edition} etat={etat}
            changerEdition={changerEdition} openFait={openFait}
            domaine={domaine} setDomaine={setDomaine}
            recherche={recherche} setRecherche={setRecherche} />
        )}
        {editions && edition && view === 'fait' && fait && (
          <FicheFait fait={fait.fait} edition={fait.edition} etat={etat} update={update}
            goBack={retourFiche}
            openFait={(id) => openFait(id, faitBack)} />
        )}
        {editions && edition && view === 'reviser' && (
          <Reviser editions={editions} edition={edition} etat={etat} update={update}
            changerEdition={changerEdition} openFait={openFait} />
        )}
        {editions && edition && view === 'qcm' && (
          <QcmHome editions={editions} edition={edition} etat={etat}
            changerEdition={changerEdition} startTest={startTest}
            reprendre={() => go(etat.session?.terminee ? 'bilan' : 'test')} />
        )}
        {editions && view === 'test' && etat.session && (
          <Test editions={editions} etat={etat} update={update}
            onFinish={() => go('bilan')} goQcm={() => go('qcm')} />
        )}
        {editions && view === 'bilan' && etat.session && (
          <Bilan editions={editions} etat={etat} go={go} startTest={startTest} />
        )}
      </main>

      <nav className="bottom" aria-label="Navigation principale">
        {NAV.map(([v, label, ic]) => (
          <button key={v} className={active === v ? 'on' : ''} aria-label={label}
            onClick={() => (v === 'actus' ? goDomaines(false) : go(v))}>
            <Icon name={ic} /><span>{label}</span>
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

function Home({ editions, edition, etat, go, goDomaines, openFait, startTest }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  go: (v: View) => void;
  goDomaines: () => void;
  openFait: (id: string, back: View) => void; startTest: (m: ModeTest) => void;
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
  const [pos, setPos] = useState(0);
  useEffect(() => { setPos(0); }, [edition.id]);
  const faitEss = essentiel[Math.min(pos, Math.max(essentiel.length - 1, 0))];
  const marques = editions.flatMap((e) => e.faits)
    .filter((f) => etat.favoris.includes(f.id) || etat.aRevoir.includes(f.id));

  return (
    <>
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

      <div className="section-label">Continuer</div>
      <section className="card list-card">
        <ActionRow icon="newspaper" titre="Actualités par domaine"
          sub="Burkina Faso, région, international"
          onClick={goDomaines} />
        <ActionRow icon="layers" titre="QCM de la semaine"
          sub={`${edition.qcm.length} questions, bilan à la fin`}
          onClick={() => startTest('semaine')} />
        <ActionRow icon="zap" titre="Révision éclair"
          sub="Dates, noms, chiffres et pièges"
          onClick={() => go('reviser')} />
      </section>

      {marques.length > 0 && (
        <>
          <div className="section-label">Tes faits marqués</div>
          <section className="card list-card">
            {marques.map((f) => (
              <FaitRow key={f.id} fait={f} etat={etat}
                meta={`${ZONE_LABEL[f.zone]} · ${fmtDateCourt(f.date)}`}
                onClick={() => openFait(f.id, 'home')} />
            ))}
          </section>
        </>
      )}
    </>
  );
}

/* ================= Actualités : domaines, puis thèmes ================= */

function Actus({ editions, edition, etat, changerEdition, openFait, domaine, setDomaine, recherche, setRecherche }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  changerEdition: (id: string) => void;
  openFait: (id: string, back: View) => void;
  domaine: Zone | null; setDomaine: (z: Zone | null) => void;
  recherche: string; setRecherche: (r: string) => void;
}) {
  const enRecherche = recherche.trim().length > 0;
  const resultats = enRecherche ? filtrerFaits(edition.faits, 'toutes', recherche) : [];
  const faitsDomaine = domaine ? edition.faits.filter((f) => f.zone === domaine) : [];
  const groupes = grouperParTheme(faitsDomaine);
  const lusDomaine = faitsDomaine.filter((f) => etat.lus.includes(f.id)).length;
  // Changer de domaine = changer de page : on arrive en haut, période visible.
  const choisirDomaine = (z: Zone | null) => {
    setDomaine(z); window.scrollTo(0, 0);
  };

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
        </>
      )}
    </>
  );
}

/* ================= Fiche fait ================= */

/* Gras **…** des fiches, rendu en vrai gras, jamais en astérisques. */
function texteRiche(texte: string) {
  return texte.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : part);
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

function Reviser({ editions, edition, etat, update, changerEdition, openFait }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  changerEdition: (id: string) => void;
  openFait: (id: string, back: View) => void;
}) {
  const [ecran, setEcran] = useState<'accueil' | 'session' | 'bilan'>('accueil');
  const [revele, setRevele] = useState(false);
  // Chaque écran de Réviser s'ouvre en haut : accueil, session, bilan.
  useEffect(() => { window.scrollTo(0, 0); }, [ecran]);
  const session = etat.sessionCartes;
  const toutes = useMemo(() => toutesCartes(editions), [editions]);
  const parId = useMemo(
    () => new Map(toutes.map((c) => [c.id, c])),
    [toutes],
  );
  const dues = useMemo(() => cartesDues(editions, etat).length, [editions, etat]);
  const marques = editions.flatMap((e) => e.faits)
    .filter((f) => etat.aRevoir.includes(f.id) || etat.favoris.includes(f.id));
  const cartesMarques = useMemo(() => {
    const ids = new Set(marques.map((f) => f.id));
    return toutes.filter((c) => c.faitId != null && ids.has(c.faitId)).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toutes, etat.aRevoir, etat.favoris]);

  const demarrer = (mode: ModeCartes, opts?: { type?: string; ids?: string[] }) => {
    const nouvelle = construireSessionCartes(editions, etat, {
      mode, editionId: edition.id, type: opts?.type ?? null, ids: opts?.ids,
    });
    if (!nouvelle) return;
    update((s) => { s.sessionCartes = nouvelle; });
    setRevele(false);
    setEcran('session');
    window.scrollTo(0, 0);
  };

  if (ecran === 'session' && session && !session.terminee) {
    const carte = parId.get(session.ids[session.index]);
    if (carte) {
      const noter = (su: boolean) => {
        const derniere = session.index >= session.ids.length - 1;
        update((s) => {
          s.cartes[carte.id] = appliquerResultatCarte(s.cartes[carte.id], su);
          if (s.sessionCartes) {
            s.sessionCartes.resultats[carte.id] = su;
            if (derniere) s.sessionCartes.terminee = true;
            else s.sessionCartes.index += 1;
          }
        });
        setRevele(false);
        if (derniere) setEcran('bilan');
        window.scrollTo(0, 0);
      };
      return (
        <>
          <button className="back-link" onClick={() => setEcran('accueil')}>
            <Icon name="back" /> Mettre en pause
          </button>
          <div className="q-head">
            <span className="q-count">Carte {session.index + 1}/{session.ids.length}</span>
            <span className="q-context">{session.titre}</span>
          </div>
          <div className="q-progress" aria-hidden="true">
            <i style={{ width: `${(session.index / session.ids.length) * 100}%` }} />
          </div>
          <button className="card flash-card" onClick={() => setRevele(!revele)}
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
                <button className="btn carte-pas-encore" onClick={() => noter(false)}>
                  Pas encore
                </button>
                <button className="btn primary carte-su" onClick={() => noter(true)}>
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
        </>
      );
    }
  }

  if (ecran === 'bilan' && session?.terminee) {
    const resultats = session.ids.map((id) => session.resultats[id]);
    const sues = resultats.filter(Boolean).length;
    const pasEncore = session.ids.filter((id) => session.resultats[id] === false);
    return (
      <>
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
        <button className="btn ghost" onClick={() => setEcran('accueil')}>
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
          onClick={() => { setRevele(false); setEcran('session'); }}>
          Reprendre la session · carte {session.index + 1}/{session.ids.length}
        </button>
      ) : (
        <button className="btn primary primary-action" onClick={() => demarrer('jour')}>
          Réviser 10 cartes
        </button>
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
      <PeriodePicker editions={editions} edition={edition}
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

function QcmHome({ editions, edition, etat, changerEdition, startTest, reprendre }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  changerEdition: (id: string) => void; startTest: (m: ModeTest) => void;
  reprendre: () => void;
}) {
  const dues = questionsDues(editions, etat).length;
  const ratees = questionsRatees(editions, etat).length;
  const session = etat.session;
  return (
    <>
      <PeriodePicker editions={editions} edition={edition} changerEdition={changerEdition} />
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
        Aucun score pendant le test. Le bilan arrive à la fin, et les
        questions ratées reviennent le lendemain.
      </p>
    </>
  );
}

function Test({ editions, etat, update, onFinish, goQcm }: {
  editions: Edition[]; etat: Etat;
  update: (m: (s: Etat) => void) => void;
  onFinish: () => void; goQcm: () => void;
}) {
  const session = etat.session!;
  const parId = useMemo(
    () => new Map(editions.flatMap((e) => e.qcm.map((q) => [q.id, { q, edition: e }] as const))),
    [editions],
  );
  const id = session.ids[session.index];
  const entree = parId.get(id);
  if (!entree) {
    return (
      <section className="card">
        <p className="empty-note">Cette question n’existe plus dans les éditions.</p>
        <button className="btn primary" onClick={goQcm}>Retour aux QCM</button>
      </section>
    );
  }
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
    s.qcm[id] = appliquerReponse(s.qcm[id], selectionJuste(s.session.reponses[id], q));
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
  const precedent = () => {
    update((s) => { if (s.session && s.session.index > 0) s.session.index -= 1; });
    window.scrollTo(0, 0);
  };

  return (
    <>
      <div className="q-head">
        <span className="q-count">Question {session.index + 1}/{session.ids.length}</span>
        <span className="q-context">{MODE_LABEL[session.mode]}</span>
      </div>
      <div className="q-progress" aria-hidden="true">
        <i style={{ width: `${((session.index + (revealed ? 1 : 0)) / session.ids.length) * 100}%` }} />
      </div>
      <section className="card">
        <QuestionCard q={q} contexte=""
          selected={selected} revealed={revealed}
          onSelect={revealed ? undefined : choisir} />
        {revealed && (
          <>
            <div className={`verdict ${bonne ? 'ok' : 'ko'}`}>
              <span className="v-ic"><Icon name={bonne ? 'check' : 'x'} /></span>
              {bonne ? 'Bonne réponse.' : `Pas tout à fait. Réponses justes : ${libelleBonneReponse(q)}.`}
            </div>
            <div className="expl">
              <h3>Explication</h3>
              {q.explication}
            </div>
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
    </>
  );
}

function Bilan({ editions, etat, go, startTest }: {
  editions: Edition[]; etat: Etat; go: (v: View) => void;
  startTest: (m: ModeTest) => void;
}) {
  const session = etat.session!;
  const b = bilanSession(session, editions);
  const ratees = questionsRatees(editions, etat).length;
  return (
    <>
      <section className="card bilan-hero">
        <div className="bilan-kicker">{session.titre}</div>
        <Ring pctVal={b.pct} size={150} label={`${b.pct} %`} sub={`${b.ok} sur ${b.total}`} tone={b.tone} />
        <p className="bilan-mention">{b.mention}</p>
        <p className="bilan-next">{b.suite}</p>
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
        <section className="card">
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
      <section className="card list-card">
        <ActionRow icon="zap" titre="Révision éclair"
          sub="Dates, noms, chiffres et pièges"
          onClick={() => go('reviser')} />
      </section>
      <button className="btn ghost" onClick={() => go('home')}>Retour à l’accueil</button>
    </>
  );
}
