import { useMemo } from 'react';
import type { Edition, Etat, ModeTest } from '../domain/types';
import { fmtDate, type IndexCartes, type ModeCartes } from '../domain/logic';
import { calculerStatistiques, type GroupeStat } from '../domain/statistiques';
import { appel } from '../domain/coach';
import { Chev, Icon } from '../components/icons';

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

/* ================= Statistiques : sais, oublie, retravailler =================
   Pas de note globale ni de prédiction. Chaque chiffre porte son
   total. Les actions partent en un clic vers le travail réel. */

function pct(part: number, total: number): string {
  return total > 0 ? ` (${Math.round((part / total) * 100)} %)` : '';
}

function LigneGroupe({ g }: { g: GroupeStat }) {
  const largeur = g.reponses > 0 ? Math.round((g.justes / g.reponses) * 100) : 0;
  return (
    <div className="stats-groupe">
      <div className="stats-groupe-head">
        <span className="stats-groupe-nom">{g.cle}</span>
        {g.bande
          ? <span className={`badge stats-bande ${g.bande === 'solide' ? 'ok' : g.bande === 'fragile' ? 'warn' : ''}`}>{g.bande}{g.estimation ? ' · estimation' : ''}</span>
          : <span className="badge">pas assez de réponses</span>}
      </div>
      <div className="bar" aria-hidden="true"><i style={{ width: `${largeur}%` }} /></div>
      <p className="stats-groupe-detail">
        {g.reponses > 0
          ? `${g.justes} justes sur ${g.reponses} réponses${pct(g.justes, g.reponses)} · ${g.repondues} questions répondues sur ${g.totalQuestions} · ${g.reponsesDatees} réponses datées`
          : `Aucune réponse sur ${g.totalQuestions} questions`}
      </p>
    </div>
  );
}

export default function Statistiques({ editions, indexCartes, etat, demarrerCartes, startTest, startTestTheme, openFait }: {
  editions: Edition[]; indexCartes: IndexCartes; etat: Etat;
  demarrerCartes: (mode: ModeCartes, opts?: { type?: string; ids?: string[]; titre?: string }) => void;
  startTest: (m: ModeTest) => void;
  startTestTheme: (theme: string, taille?: number) => void;
  openFait: (id: string) => void;
}) {
  const s = useMemo(
    () => calculerStatistiques(editions, etat, indexCartes),
    [editions, etat, indexCartes],
  );
  const vide = s.faitsLus === 0 && s.reponsesQcm === 0 && s.cartesVues === 0;
  const theme = s.themeAretravailler;
  // Coach : phrase simple, variée selon le jour, toujours cohérente
  // avec le bouton juste en dessous et les chiffres de la page.
  const jour = new Date().getDate();
  let phrase: string;
  let action: { label: string; onClick: () => void };
  if (vide) {
    phrase = `Rien n'est encore mesuré${appel(etat.nomUtilisateur)} : lis un fait, réponds à quelques QCM, et cette page te dira quoi retravailler.`;
    action = { label: 'Réviser 10 cartes pour commencer', onClick: () => demarrerCartes('jour') };
  } else if (s.cartesDues > 0) {
    const variantes = [
      `${s.cartesDues} cartes t'attendent aujourd'hui sur ${s.cartesTotal}. C'est le plus urgent : l'oubli avance quand on laisse traîner.`,
      `On commence par les cartes dues : ${s.cartesDues} sur ${s.cartesTotal}. Dix cartes, et la mémoire repart.`,
      `Tes cartes dues sont ${s.cartesDues} sur ${s.cartesTotal}. Les revoir maintenant coûte moins cher que les réapprendre.`,
    ];
    phrase = variantes[jour % variantes.length];
    action = { label: `Réviser mes cartes dues · ${s.cartesDues}`, onClick: () => demarrerCartes('jour') };
  } else if (theme && theme.bande === 'fragile') {
    phrase = `Le thème ${theme.cle} est fragile${theme.estimation ? ' (estimation)' : ''} : ${theme.justes} justes sur ${theme.reponses} réponses. Dix questions ciblées valent mieux qu'un test au hasard.`;
    action = {
      label: `Retravailler ${theme.cle} · 10 questions`,
      onClick: () => startTestTheme(theme.cle, 10),
    };
  } else if (s.rateesActuelles > 0) {
    phrase = `Il te reste ${s.rateesActuelles} QCM ratées sur ${s.qcmTotal} questions. Les refaire maintenant, c'est fermer les trous un par un.`;
    action = { label: `Refaire mes QCM ratées · ${s.rateesActuelles}`, onClick: () => startTest('ratees') };
  } else if (s.ancienJamaisLu) {
    phrase = `${s.anciensJamaisLus} faits de plus de 3 mois n'ont jamais été lus, sur ${s.faitsTotal} faits. Le plus ancien : « ${s.ancienJamaisLu.fait.titre} ».`;
    action = {
      label: 'Lire ce fait ancien',
      onClick: () => openFait(s.ancienJamaisLu!.fait.id),
    };
  } else {
    phrase = `Rien d'urgent${appel(etat.nomUtilisateur)} : pas de carte due, pas de QCM ratée en attente. Continue avec 10 cartes pour garder la mémoire chaude.`;
    action = { label: 'Réviser 10 cartes', onClick: () => demarrerCartes('jour') };
  }

  return (
    <>
      <div className="theme-head">
        <div className="kicker">Statistiques</div>
        <div className="periode-title">Ce que tu sais, ce que tu oublies</div>
        <p className="theme-note">
          Pas de note globale : l'actualité vieillit. Ici, chaque chiffre
          dit son total, et chaque faiblesse mène au travail en un clic.
        </p>
      </div>

      <section className="card stats-coach" aria-label="Conseil du coach">
        <p className="stats-coach-phrase">{phrase}</p>
        <button className="btn primary" onClick={action.onClick}>{action.label}</button>
      </section>

      <div className="section-label">Quoi je sais</div>
      <section className="card">
        <div className="stats-ligne">
          <span>Faits lus</span>
          <b>{s.faitsLus} sur {s.faitsTotal} faits{pct(s.faitsLus, s.faitsTotal)}</b>
        </div>
        <div className="bar" aria-hidden="true">
          <i style={{ width: `${s.faitsTotal ? (s.faitsLus / s.faitsTotal) * 100 : 0}%` }} />
        </div>
        <div className="stats-ligne">
          <span>Questions QCM répondues</span>
          <b>{s.qcmRepondues} sur {s.qcmTotal} questions{pct(s.qcmRepondues, s.qcmTotal)}</b>
        </div>
        <div className="stats-ligne">
          <span>Réponses justes, ensemble exact seulement</span>
          <b>{s.reponsesQcm > 0
            ? `${s.justesQcm} justes sur ${s.reponsesQcm} réponses${pct(s.justesQcm, s.reponsesQcm)}`
            : 'Aucune réponse pour le moment'}</b>
        </div>
        <div className="stats-ligne">
          <span>Réponses datées enregistrées</span>
          <b>{s.reponsesQcmDatees} QCM · {s.resultatsCartesDates} cartes</b>
        </div>
        <div className="stats-ligne">
          <span>Série de bonnes réponses</span>
          <b>{s.serieActuelle} en cours · record {s.serieRecord}</b>
        </div>
        <div className="stats-ligne">
          <span>Tests terminés</span>
          <b>{s.testsTermines}</b>
        </div>
      </section>

      <div className="section-label">Quoi j'oublie</div>
      <section className="card">
        <div className="stats-ligne">
          <span>Cartes dues aujourd'hui</span>
          <b>{s.cartesDues} sur {s.cartesTotal} cartes</b>
        </div>
        <div className="stats-ligne">
          <span>Cartes en retard de plus d'un jour</span>
          <b>{s.cartesEnRetard} sur {s.cartesTotal} cartes</b>
        </div>
        <div className="stats-ligne">
          <span>Cartes à risque d'oubli</span>
          <b>{s.cartesMesureesFsrs > 0
            ? `${s.cartesRisqueOubli} sur ${s.cartesMesureesFsrs} cartes mesurées`
            : 'Pas encore mesuré : révise des cartes pour lancer la mesure'}</b>
        </div>
        <div className="stats-ligne">
          <span>Cartes déjà vues</span>
          <b>{s.cartesVues} sur {s.cartesTotal} cartes{pct(s.cartesVues, s.cartesTotal)}</b>
        </div>
        <div className="stats-ligne">
          <span>Prochaine échéance de carte</span>
          <b>{s.prochaineEcheance
            ? fmtDate(s.prochaineEcheance.slice(0, 10))
            : 'Aucune échéance à venir'}</b>
        </div>
        <div className="stats-ligne">
          <span>Faits de plus de 3 mois jamais lus</span>
          <b>{s.anciensJamaisLus} sur {s.faitsTotal} faits</b>
        </div>
        <div className="stats-ligne">
          <span>Favoris · à revoir</span>
          <b>{s.favoris} favoris · {s.aRevoir} à revoir</b>
        </div>
        {s.cartesDues > 0 && (
          <button className="btn primary stats-action" onClick={() => demarrerCartes('jour')}>
            Réviser mes cartes dues · {s.cartesDues}
          </button>
        )}
        {s.ancienJamaisLu && (
          <button className="btn stats-action" onClick={() => openFait(s.ancienJamaisLu!.fait.id)}>
            <span className="grow">
              <span className="t">Relire le fait ancien jamais lu</span>
              <span className="sub">{s.ancienJamaisLu.fait.titre} · {fmtDate(s.ancienJamaisLu.fait.date)}</span>
            </span>
            <Chev />
          </button>
        )}
      </section>

      <div className="section-label">Quoi retravailler maintenant</div>
      <section className="card list-card">
        {theme && (
          <ActionRow icon="target"
            titre={`${theme.cle} · ${theme.bande}`}
            sub={`${theme.justes} justes sur ${theme.reponses} réponses · 10 questions ciblées`}
            onClick={() => startTestTheme(theme.cle, 10)} />
        )}
        {s.rateesActuelles > 0 && (
          <ActionRow icon="refresh" titre="Refaire mes QCM ratées"
            sub={`${s.rateesActuelles} questions ratées sur ${s.qcmTotal}`}
            onClick={() => startTest('ratees')} />
        )}
        {s.qcmDues > 0 && (
          <ActionRow icon="clock" titre="Rappel espacé QCM"
            sub={`${s.qcmDues} questions dues sur ${s.qcmTotal}`}
            onClick={() => startTest('rappel')} />
        )}
        {!theme && s.rateesActuelles === 0 && s.qcmDues === 0 && (
          <p className="muted" style={{ margin: '4px 2px' }}>
            {vide
              ? 'Réponds à au moins 10 QCM d’un thème pour voir où tu es fragile, en cours ou solide.'
              : 'Rien de fragile mesuré pour le moment. Continue les cartes et les QCM, la page suivra.'}
          </p>
        )}
      </section>

      <div className="section-label">Par thème</div>
      <section className="card">
        <p className="muted stats-note">
          Bande fragile, en cours ou solide seulement à partir de 10 réponses
          dans le thème. Tant qu'il n'y a pas 10 réponses datées, elle est
          marquée « estimation » : tes anciennes réponses comptent dans les
          totaux, sans date inventée. Dès 10 réponses datées, le calcul lit
          leur vrai ordre et le mot estimation disparaît.
        </p>
        {s.parTheme.map((g) => <LigneGroupe key={g.cle} g={g} />)}
      </section>

      <div className="section-label">Par domaine</div>
      <section className="card">
        {s.parDomaine.map((g) => <LigneGroupe key={g.cle} g={g} />)}
      </section>

      <div className="section-label">Par période</div>
      <section className="card">
        {s.parPeriode.map((g) => <LigneGroupe key={g.cle} g={g} />)}
      </section>
    </>
  );
}
