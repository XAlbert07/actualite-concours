import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Edition, Etat, Fait, ModeTest, Qcm, Zone } from '../domain/types';
import { ZONE_LABEL } from '../domain/types';
import {
  appliquerReponse, bilanSession, construireSession, filtrerFaits,
  fmtDate, fmtDateCourt, melanger, moisLabel, progressionLecture,
  questionsDues, questionsRatees,
} from '../domain/logic';
import { loadEditions, loadEtat, saveEtat } from '../data/load';
import { Chev, Icon } from '../components/icons';
import QuestionCard, { LETTERS, Ring } from '../components/QuestionCard';
import { registerPwa } from '../pwa';

type View = 'home' | 'actus' | 'reviser' | 'qcm' | 'fait' | 'test' | 'bilan';
const NAV: [View, string, string][] = [
  ['home', 'Accueil', 'home'],
  ['actus', 'Actualités', 'newspaper'],
  ['reviser', 'Réviser', 'zap'],
  ['qcm', 'QCM', 'layers'],
];
const ZONE_ICON: Record<Zone, string> = {
  burkina: 'flag', region: 'layers', international: 'target',
};

export default function App() {
  const [editions, setEditions] = useState<Edition[] | null>(null);
  const [etat, setEtat] = useState<Etat>(() => loadEtat());
  const [view, setView] = useState<View>('home');
  const [editionId, setEditionId] = useState<string | null>(null);
  const [faitId, setFaitId] = useState<string | null>(null);
  const [faitBack, setFaitBack] = useState<View>('actus');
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
  const edition = useMemo(
    () => editions?.find((e) => e.id === editionId) ?? editions?.[0] ?? null,
    [editions, editionId],
  );
  const fait = useMemo(() => {
    if (!editions || !faitId) return null;
    for (const e of editions) {
      const f = e.faits.find((x) => x.id === faitId);
      if (f) return { fait: f, edition: e };
    }
    return null;
  }, [editions, faitId]);

  const openFait = useCallback((id: string, back: View) => {
    setFaitId(id); setFaitBack(back); setView('fait'); window.scrollTo(0, 0);
  }, []);

  const startTest = useCallback((mode: ModeTest) => {
    if (!editions) return;
    const session = construireSession(mode, editions, etat, edition?.id ?? null);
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
          <div>
            <h1>Actualité</h1>
            <p>Burkina Faso · Région · International — pour les concours</p>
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
          <section className="card" style={{ borderColor: 'var(--brand-line)' }}>
            <p style={{ margin: '0 0 8px' }}>
              <b>Nouvelles actualités disponibles.</b> Ta progression est conservée.
            </p>
            <button className="btn primary" onClick={applyUpdate}>Mettre à jour maintenant</button>
          </section>
        )}
        {installApp && (
          <section className="card" style={{ borderColor: 'var(--brand-line)' }}>
            <p style={{ margin: '0 0 8px' }}>
              <b>Installe Actualité sur ton téléphone</b> pour l’ouvrir comme une
              vraie application et réviser hors ligne.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn primary" onClick={() => {
                void installApp().then(() => setInstallApp(null));
              }}>Installer l’application</button>
              <button className="btn ghost" onClick={() => {
                localStorage.setItem('actualite_install_dismissed', '1');
                setInstallApp(null);
              }}>Plus tard</button>
            </div>
          </section>
        )}

        {editions && edition && view === 'home' && (
          <Home editions={editions} edition={edition} etat={etat}
            setEditionId={setEditionId} go={go} openFait={openFait} startTest={startTest} />
        )}
        {editions && edition && view === 'actus' && (
          <Actus editions={editions} edition={edition} etat={etat}
            setEditionId={setEditionId} openFait={openFait} />
        )}
        {editions && edition && view === 'fait' && fait && (
          <FicheFait fait={fait.fait} edition={fait.edition} etat={etat} update={update}
            goBack={() => go(faitBack)} />
        )}
        {editions && edition && view === 'reviser' && (
          <Reviser editions={editions} edition={edition} etat={etat}
            setEditionId={setEditionId} openFait={openFait} />
        )}
        {editions && edition && view === 'qcm' && (
          <QcmHome editions={editions} edition={edition} etat={etat}
            setEditionId={setEditionId} startTest={startTest}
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
            onClick={() => go(v)}>
            <Icon name={ic} /><span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

/* ================= Accueil ================= */

function Home({ editions, edition, etat, setEditionId, go, openFait, startTest }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  setEditionId: (id: string) => void; go: (v: View) => void;
  openFait: (id: string, back: View) => void; startTest: (m: ModeTest) => void;
}) {
  const prog = progressionLecture(edition, etat);
  const dues = questionsDues(editions, etat).length;
  const ratees = questionsRatees(editions, etat).length;
  const totalFaits = editions.reduce((a, e) => a + e.faits.length, 0);
  const totalQcm = editions.reduce((a, e) => a + e.qcm.length, 0);
  const session = etat.session;
  return (
    <>
      <div className="today-head">
        <div className="today-date">{edition.titre}{edition.prototype ? ' · prototype' : ''}</div>
      </div>

      <section className="card">
        <h2>Ta semaine
          <span className="h-sub">{edition.faits.length} faits · {edition.qcm.length} QCM · nouvelle édition chaque dimanche soir</span>
        </h2>
        <div className="home-line" style={{ marginTop: 0 }}>
          <span>Lecture : <b>{prog.lus}/{prog.total} faits</b></span>
          <span>QCM dus : <b>{dues}</b></span>
          <span>Ratées à retravailler : <b>{ratees}</b></span>
        </div>
        <div className="bar" style={{ marginTop: 12 }} aria-label={`Lecture ${prog.pct} %`}>
          <i style={{ width: `${prog.pct}%` }} />
        </div>
        {session && !session.terminee && (
          <button className="btn primary" style={{ marginTop: 14 }} onClick={() => go('test')}>
            Reprendre le test en cours · question {session.index + 1}/{session.ids.length}
          </button>
        )}
      </section>

      <div className="section-label">L’essentiel de la semaine</div>
      <section className="card">
        <ol className="essentiel-list">
          {edition.essentiel.map((e, i) => <li key={i}>{e.texte}</li>)}
        </ol>
      </section>

      <div className="section-label">À faire maintenant</div>
      <button className="btn" onClick={() => go('actus')}>
        <span className="mode-ic"><Icon name="newspaper" /></span>
        <span className="grow">
          <span className="t">Lire les faits de la semaine</span>
          <span className="sub">Burkina, région et international, par période</span>
        </span><Chev />
      </button>
      <button className="btn" onClick={() => startTest('semaine')}>
        <span className="mode-ic"><Icon name="layers" /></span>
        <span className="grow">
          <span className="t">Test QCM de la semaine</span>
          <span className="sub">{edition.qcm.length} questions corrigées, bilan à la fin</span>
        </span><Chev />
      </button>
      {dues > 0 && (
        <button className="btn" onClick={() => startTest('rappel')}>
          <span className="mode-ic sand"><Icon name="refresh" /></span>
          <span className="grow">
            <span className="t">Rappel espacé</span>
            <span className="sub">{dues} question{dues > 1 ? 's' : ''} due{dues > 1 ? 's' : ''} aujourd’hui</span>
          </span><Chev />
        </button>
      )}
      {ratees > 0 && (
        <button className="btn" onClick={() => startTest('ratees')}>
          <span className="mode-ic sand"><Icon name="target" /></span>
          <span className="grow">
            <span className="t">Retravailler les ratées</span>
            <span className="sub">{ratees} question{ratees > 1 ? 's' : ''} à reprendre</span>
          </span><Chev />
        </button>
      )}
      <button className="btn" onClick={() => go('reviser')}>
        <span className="mode-ic"><Icon name="zap" /></span>
        <span className="grow">
          <span className="t">Révision éclair</span>
          <span className="sub">Dates, noms, chiffres et pièges en cartes</span>
        </span><Chev />
      </button>

      <div className="section-label">Périodes</div>
      <section className="card">
        {editions.map((e) => (
          <button key={e.id} className="home-link" onClick={() => { setEditionId(e.id); go('actus'); }}>
            <span>{e.titre}<span className="li-sub" style={{ display: 'block', fontSize: 13, color: 'var(--muted)' }}>
              {e.faits.length} faits · {e.qcm.length} QCM{e.prototype ? ' · prototype' : ''}
            </span></span>
            <span className="go">Ouvrir</span>
          </button>
        ))}
        <p className="muted" style={{ margin: '12px 0 0' }}>
          Au total : {totalFaits} faits et {totalQcm} QCM. Chaque dimanche, la
          nouvelle édition s’ajoute ici et les QCM se mettent à jour.
        </p>
      </section>

      {(etat.favoris.length > 0 || etat.aRevoir.length > 0) && (
        <>
          <div className="section-label">Tes faits marqués</div>
          <section className="card">
            {editions.flatMap((e) => e.faits)
              .filter((f) => etat.favoris.includes(f.id) || etat.aRevoir.includes(f.id))
              .map((f) => (
                <FaitRow key={f.id} fait={f} etat={etat} onClick={() => openFait(f.id, 'home')} />
              ))}
          </section>
        </>
      )}
    </>
  );
}

/* ================= Actualités / périodes ================= */

function PeriodePicker({ editions, edition, setEditionId }: {
  editions: Edition[]; edition: Edition; setEditionId: (id: string) => void;
}) {
  const idx = editions.findIndex((e) => e.id === edition.id);
  return (
    <div className="periode-head">
      <div>
        <div className="today-date">{moisLabel(edition.debut)}</div>
        <div style={{ fontWeight: 720, fontSize: 18 }}>{edition.titre}</div>
      </div>
      <div className="periode-nav">
        <button className="tool-btn" disabled={idx >= editions.length - 1}
          aria-label="Semaine précédente"
          onClick={() => setEditionId(editions[idx + 1].id)}>
          <Icon name="back" />
        </button>
        <button className="tool-btn" disabled={idx <= 0}
          aria-label="Semaine suivante"
          onClick={() => setEditionId(editions[idx - 1].id)}>
          <Icon name="chev" />
        </button>
      </div>
    </div>
  );
}

function FaitRow({ fait, etat, onClick }: { fait: Fait; etat: Etat; onClick: () => void }) {
  const lu = etat.lus.includes(fait.id);
  return (
    <button className={`fait-row${lu ? ' lu' : ''}`} onClick={onClick}>
      <span className={`zone-ic zone-${fait.zone}`}><Icon name={ZONE_ICON[fait.zone]} /></span>
      <span className="fait-main">
        <span className="fait-title">{fait.titre}</span>
        <span className="fait-meta">
          <span>{fmtDateCourt(fait.date)} · {fait.lieu}</span>
          <span className="badge">{ZONE_LABEL[fait.zone]}</span>
          {fait.probabilite != null && <span className="badge lock">Probabilité {fait.probabilite}/5</span>}
          {lu && <span className="badge ok">Lu</span>}
        </span>
      </span>
      <span className="fait-flags">
        {etat.favoris.includes(fait.id) && <Icon name="star" />}
        {etat.aRevoir.includes(fait.id) && <Icon name="bookmark" />}
      </span>
      <Chev />
    </button>
  );
}

function Actus({ editions, edition, etat, setEditionId, openFait }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  setEditionId: (id: string) => void; openFait: (id: string, back: View) => void;
}) {
  const [zone, setZone] = useState<Zone | 'toutes'>('toutes');
  const [recherche, setRecherche] = useState('');
  const faits = filtrerFaits(edition.faits, zone, recherche);
  const prog = progressionLecture(edition, etat);
  return (
    <>
      <PeriodePicker editions={editions} edition={edition} setEditionId={setEditionId} />
      {edition.note && <section className="card"><p className="empty-note">{edition.note}</p></section>}
      <div className="search-row">
        <span className="search-ic"><Icon name="search" /></span>
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)}
          placeholder="Chercher un nom, un lieu, un chiffre, une date…"
          aria-label="Rechercher dans les faits" />
      </div>
      <div className="chips" role="tablist" aria-label="Filtrer par zone">
        {(['toutes', 'burkina', 'region', 'international'] as const).map((z) => (
          <button key={z} className={`chip${zone === z ? ' on' : ''}`}
            onClick={() => setZone(z)}>
            {z === 'toutes' ? 'Toutes' : ZONE_LABEL[z]}
          </button>
        ))}
      </div>
      <section className="card">
        <h2>{faits.length} fait{faits.length > 1 ? 's' : ''}
          <span className="h-sub">Lecture de la semaine : {prog.lus}/{prog.total}</span>
        </h2>
        {faits.length === 0 && <p className="empty-note">Aucun fait ne correspond. Essaie un autre mot ou enlève le filtre.</p>}
        {faits.map((f) => (
          <FaitRow key={f.id} fait={f} etat={etat} onClick={() => openFait(f.id, 'actus')} />
        ))}
      </section>
    </>
  );
}

/* ================= Fiche fait ================= */

function FicheFait({ fait, edition, etat, update, goBack }: {
  fait: Fait; edition: Edition; etat: Etat;
  update: (m: (s: Etat) => void) => void; goBack: () => void;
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
  const idx = edition.faits.findIndex((f) => f.id === fait.id);
  return (
    <>
      <button className="btn ghost" style={{ width: 'auto' }} onClick={goBack}>
        <Icon name="back" /> Retour
      </button>
      <section className="card">
        <div className="fait-kicker">
          {ZONE_LABEL[fait.zone]} · {fait.categorie}
          {fait.probabilite != null ? ` · probabilité concours ${fait.probabilite}/5` : ''}
        </div>
        <h2 className="fait-h">{fait.titre}</h2>
        <p className="muted" style={{ margin: 0 }}>
          {fmtDate(fait.date)} · {fait.lieu}
          {fait.statut ? ` · ${fait.statut}` : ''} · {edition.titre}
        </p>
        <div className="fait-actions">
          <button className={`tool-btn${favori ? ' on' : ''}`} onClick={() => bascule('favoris')}>
            <Icon name="star" /> {favori ? 'Favori' : 'Mettre en favori'}
          </button>
          <button className={`tool-btn${aRevoir ? ' on' : ''}`} onClick={() => bascule('aRevoir')}>
            <Icon name="bookmark" /> {aRevoir ? 'À revoir' : 'Marquer à revoir'}
          </button>
        </div>
        <div className="fait-body">
          <h3>Ce qui s’est passé</h3>
          <p>{fait.quoi}</p>
          <h3>Pourquoi c’est important</h3>
          <p>{fait.pourquoi}</p>
          <div className="retenir-box">
            <h3>À retenir pour le concours</h3>
            <p style={{ margin: 0 }}>{fait.aRetenir}</p>
          </div>
          <div className="piege-box">
            <h3>Piège possible</h3>
            <p style={{ margin: 0 }}>{fait.piege}</p>
          </div>
          <p className="source-line">
            Source : {fait.source.url
              ? <a href={fait.source.url} target="_blank" rel="noreferrer">{fait.source.nom}</a>
              : fait.source.nom}
            {fait.source.mention ? ` — ${fait.source.mention.replace(/^Sources?\s*:\s*/, '')}` : ''}
          </p>
        </div>
      </section>
      <div className="q-nav">
        <button className="btn prev" disabled={idx <= 0}
          onClick={() => { /* navigation via retour liste */ goBack(); }}>
          Fait {idx + 1}/{edition.faits.length}
        </button>
        <button className="btn primary next" onClick={goBack}>Retour à la liste</button>
      </div>
    </>
  );
}

/* ================= Révision éclair ================= */

function Reviser({ editions, edition, etat, setEditionId, openFait }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  setEditionId: (id: string) => void; openFait: (id: string, back: View) => void;
}) {
  const types = edition.revision.map((b) => b.type);
  const [type, setType] = useState(types[0] ?? '');
  const [ordre, setOrdre] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [revele, setRevele] = useState(false);
  const bloc = edition.revision.find((b) => b.type === type) ?? edition.revision[0];
  const cartes = bloc?.cartes ?? [];
  const indices = ordre.length === cartes.length ? ordre : cartes.map((_, i) => i);
  const carte = cartes[indices[pos] ?? 0];
  const choisir = (t: string) => { setType(t); setOrdre([]); setPos(0); setRevele(false); };
  const marques = editions.flatMap((e) => e.faits)
    .filter((f) => etat.aRevoir.includes(f.id) || etat.favoris.includes(f.id));
  return (
    <>
      <PeriodePicker editions={editions} edition={edition} setEditionId={(id) => {
        setEditionId(id); setPos(0); setRevele(false); setOrdre([]);
      }} />
      <div className="chips" role="tablist" aria-label="Type de cartes">
        {types.map((t) => (
          <button key={t} className={`chip${bloc?.type === t ? ' on' : ''}`}
            onClick={() => choisir(t)}>{t}</button>
        ))}
      </div>
      {carte ? (
        <>
          <button className="card flash-card" onClick={() => setRevele(!revele)}
            aria-label={revele ? 'Masquer la réponse' : 'Révéler la réponse'}>
            <span className="flash-type">{bloc.type} · carte {pos + 1}/{cartes.length}</span>
            <span className="flash-recto">{carte.recto}</span>
            {revele
              ? <span className="flash-verso">{carte.verso}</span>
              : <span className="flash-hint">Touche la carte pour révéler</span>}
          </button>
          <div className="q-nav">
            <button className="btn prev" disabled={pos <= 0}
              onClick={() => { setPos(pos - 1); setRevele(false); }}>
              Précédente
            </button>
            <button className="btn" style={{ flex: '0 0 auto', width: 'auto' }}
              onClick={() => { setOrdre(melanger(cartes.map((_, i) => i))); setPos(0); setRevele(false); }}>
              <Icon name="refresh" /> Mélanger
            </button>
            <button className="btn primary next" disabled={pos >= cartes.length - 1}
              onClick={() => { setPos(pos + 1); setRevele(false); }}>
              Suivante
            </button>
          </div>
        </>
      ) : (
        <section className="card"><p className="empty-note">Pas encore de cartes pour cette période.</p></section>
      )}

      <div className="section-label">Faits à revoir et favoris</div>
      <section className="card">
        {marques.length === 0
          ? <p className="empty-note">Aucun fait marqué. Sur une fiche fait, touche « Marquer à revoir » ou « Mettre en favori ».</p>
          : marques.map((f) => (
            <FaitRow key={f.id} fait={f} etat={etat} onClick={() => openFait(f.id, 'reviser')} />
          ))}
      </section>
    </>
  );
}

/* ================= QCM : accueil, test, bilan ================= */

function QcmHome({ editions, edition, etat, setEditionId, startTest, reprendre }: {
  editions: Edition[]; edition: Edition; etat: Etat;
  setEditionId: (id: string) => void; startTest: (m: ModeTest) => void;
  reprendre: () => void;
}) {
  const dues = questionsDues(editions, etat).length;
  const ratees = questionsRatees(editions, etat).length;
  const total = editions.reduce((a, e) => a + e.qcm.length, 0);
  const vues = Object.keys(etat.qcm).length;
  const ok = Object.values(etat.qcm).reduce((a, s) => a + s.ok, 0);
  const ko = Object.values(etat.qcm).reduce((a, s) => a + s.ko, 0);
  const session = etat.session;
  return (
    <>
      <PeriodePicker editions={editions} edition={edition} setEditionId={setEditionId} />
      <div className="kpi-row">
        <div className="kpi"><div className="n">{total}</div><div className="l">questions au total</div></div>
        <div className="kpi"><div className="n">{vues}</div><div className="l">questions vues</div></div>
        <div className="kpi"><div className="n">{ok + ko ? Math.round((ok / (ok + ko)) * 100) : 0} %</div><div className="l">de réussite</div></div>
      </div>
      {session && !session.terminee && (
        <button className="btn primary" onClick={reprendre}>
          Reprendre le test en cours · question {session.index + 1}/{session.ids.length}
        </button>
      )}
      <button className="btn" onClick={() => startTest('semaine')}>
        <span className="mode-ic"><Icon name="calendar" /></span>
        <span className="grow">
          <span className="t">Test de la semaine</span>
          <span className="sub">{edition.titre} · {edition.qcm.length} questions</span>
        </span><Chev />
      </button>
      <button className="btn" onClick={() => startTest('cumulatif')}>
        <span className="mode-ic"><Icon name="layers" /></span>
        <span className="grow">
          <span className="t">Test cumulatif</span>
          <span className="sub">Toutes les éditions, 20 questions, dues et ratées d’abord</span>
        </span><Chev />
      </button>
      <button className="btn" disabled={ratees === 0} onClick={() => startTest('ratees')}>
        <span className="mode-ic sand"><Icon name="target" /></span>
        <span className="grow">
          <span className="t">Retravailler les ratées</span>
          <span className="sub">{ratees ? `${ratees} question${ratees > 1 ? 's' : ''} ratée${ratees > 1 ? 's' : ''} au dernier passage` : 'Aucune ratée pour le moment'}</span>
        </span><Chev />
      </button>
      <button className="btn" disabled={dues === 0} onClick={() => startTest('rappel')}>
        <span className="mode-ic sand"><Icon name="refresh" /></span>
        <span className="grow">
          <span className="t">Rappel espacé</span>
          <span className="sub">{dues ? `${dues} question${dues > 1 ? 's' : ''} due${dues > 1 ? 's' : ''} aujourd’hui` : 'Rien de dû aujourd’hui, reviens demain'}</span>
        </span><Chev />
      </button>
      <section className="card">
        <h2>Comment ça marche</h2>
        <p className="empty-note">
          Pendant le test, aucun score ne s’affiche : tu réponds, tu valides,
          tu lis l’explication. Le bilan arrive à la fin. Les questions ratées
          reviennent le lendemain, les réussies après 1, 3, 7 puis 14 jours.
          Chaque dimanche, la nouvelle édition ajoute ses questions au cumulatif.
        </p>
        <p className="muted" style={{ marginBottom: 0 }}>
          Tests terminés : {etat.testsTermines}
        </p>
      </section>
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
  const selected = session.reponses[id] ?? null;
  const revealed = session.validees.includes(id);
  const bonne = selected === q.bonneReponse;
  const derniere = session.index >= session.ids.length - 1;

  const choisir = (i: number) => update((s) => {
    if (s.session) s.session.reponses[id] = i;
  });
  const valider = () => update((s) => {
    if (!s.session || s.session.validees.includes(id)) return;
    s.session.validees.push(id);
    s.qcm[id] = appliquerReponse(s.qcm[id], s.session.reponses[id] === q.bonneReponse);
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
        <span className="q-context">{session.titre}</span>
      </div>
      <div className="q-progress" aria-hidden="true">
        <i style={{ width: `${((session.index + (revealed ? 1 : 0)) / session.ids.length) * 100}%` }} />
      </div>
      <section className="card">
        <QuestionCard q={q} contexte={entree.edition.titre}
          selected={selected} revealed={revealed}
          onSelect={revealed ? undefined : choisir} />
        {revealed && (
          <>
            <div className={`verdict ${bonne ? 'ok' : 'ko'}`}>
              <span className="v-ic"><Icon name={bonne ? 'check' : 'x'} /></span>
              {bonne ? 'Bonne réponse.' : `Pas tout à fait. La bonne réponse est ${LETTERS[q.bonneReponse]}.`}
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
            <button className="btn primary next" disabled={selected == null} onClick={valider}>
              Valider
            </button>
          )
          : (
            <button className="btn primary next" onClick={suivant}>
              {derniere ? 'Voir le bilan' : 'Question suivante'}
            </button>
          )}
      </div>
      <button className="btn ghost" onClick={goQcm}>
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
        <Ring pctVal={b.pct} size={150} label={`${b.pct} %`} sub={`${b.ok}/${b.total} bonnes réponses`} tone={b.tone} />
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
                Bonne réponse {LETTERS[q.bonneReponse]} : {q.propositions[q.bonneReponse]}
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
      <button className="btn" onClick={() => go('reviser')}>
        <span className="mode-ic"><Icon name="zap" /></span>
        <span className="grow">
          <span className="t">Révision éclair</span>
          <span className="sub">Dates, noms, chiffres et pièges en cartes</span>
        </span><Chev />
      </button>
      <button className="btn ghost" onClick={() => go('home')}>Retour à l’accueil</button>
    </>
  );
}
