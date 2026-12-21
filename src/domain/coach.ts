/* Catalogue des coachs 3D (maquette 21/12/2026).
   Tous les modèles sont CC0 1.0, licences détaillées dans
   public/models/LICENCES-coachs.md. Doublures de maquette :
   les personnages finaux devront être propres à l'application.
   Modèles servis en base64 (.glb.b64, texture intégrée) : le
   connecteur GitHub ne pousse que du texte UTF-8, pas de binaire. */

export type TypeCoach = 'robot' | 'homme' | 'femme';

export interface PersonnageCoach {
  id: string;
  nom: string;
  type: TypeCoach;
  /** Libellé simple affiché dans le choix. */
  typeLabel: string;
  fichier: string;
  /** Correspondance humeur -> clip du modèle. Repli : idle. */
  clips: {
    idle: string; marche: string; salut: string; point: string;
    encourage: string; joie: string; reflexion: string; celebration: string;
  };
  /** Recoloration marque à l'affichage (robot uniquement). */
  recolorer?: boolean;
}

const CLIPS_KENNEY = {
  idle: 'idle', marche: 'walk', salut: 'interact-right',
  point: 'interact-right', encourage: 'emote-yes', joie: 'jump',
  reflexion: 'emote-no', celebration: 'jump',
};

export const COACHS: PersonnageCoach[] = [
  {
    id: 'robo', nom: 'Robo', type: 'robot', typeLabel: 'Robot',
    fichier: '/models/coach-doublure.glb.b64', recolorer: true,
    clips: {
      idle: 'Idle', marche: 'Walking', salut: 'Wave', point: 'ThumbsUp',
      encourage: 'Yes', joie: 'Jump', reflexion: 'No', celebration: 'Dance',
    },
  },
  {
    id: 'aicha', nom: 'Aïcha', type: 'femme', typeLabel: 'Femme',
    fichier: '/models/coach/femme-aicha.glb.b64', clips: CLIPS_KENNEY,
  },
  {
    id: 'fatou', nom: 'Fatou', type: 'femme', typeLabel: 'Femme',
    fichier: '/models/coach/femme-fatou.glb.b64', clips: CLIPS_KENNEY,
  },
  {
    id: 'mariam', nom: 'Mariam', type: 'femme', typeLabel: 'Femme',
    fichier: '/models/coach/femme-mariam.glb.b64', clips: CLIPS_KENNEY,
  },
  {
    id: 'issa', nom: 'Issa', type: 'homme', typeLabel: 'Homme',
    fichier: '/models/coach/homme-issa.glb.b64', clips: CLIPS_KENNEY,
  },
  {
    id: 'moussa', nom: 'Moussa', type: 'homme', typeLabel: 'Homme',
    fichier: '/models/coach/homme-moussa.glb.b64', clips: CLIPS_KENNEY,
  },
  {
    id: 'karim', nom: 'Karim', type: 'homme', typeLabel: 'Homme',
    fichier: '/models/coach/homme-karim.glb.b64', clips: CLIPS_KENNEY,
  },
];

export const COACH_DEFAUT = 'robo';

export function personnageCoach(id: string | null | undefined): PersonnageCoach {
  return COACHS.find((c) => c.id === id) ?? COACHS[0];
}

/** Nom que le coach utilise : nettoyage doux, jamais d'envoi réseau.
    Lettres (accents compris), espaces, tirets et apostrophes, 24 max. */
export function nettoyerNom(brut: unknown): string {
  if (typeof brut !== 'string') return '';
  return brut
    .replace(/[^\p{L}\p{M}'’\- ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
    .trim();
}

/** « Salut Albert. » avec nom, « Salut. » sans : aucun prénom inventé. */
export function salutation(nom: string): string {
  const n = nettoyerNom(nom);
  return n ? `Salut ${n}.` : 'Salut.';
}

/** Virgule d'appel en fin de phrase : « Beau travail, Albert. » */
export function appel(nom: string): string {
  const n = nettoyerNom(nom);
  return n ? `, ${n}` : '';
}
