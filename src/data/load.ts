import type { DataIndex, Edition, Etat } from '../domain/types';
import { ETAT_VIDE } from '../domain/types';

export async function loadEditions(): Promise<{ index: DataIndex; editions: Edition[] }> {
  const res = await fetch('/data/index.json');
  if (!res.ok) throw new Error('Index des éditions introuvable.');
  const index = (await res.json()) as DataIndex;
  const editions = await Promise.all(index.editions.map(async (e) => {
    const r = await fetch(e.fichier);
    if (!r.ok) throw new Error(`Édition ${e.titre} introuvable.`);
    return (await r.json()) as Edition;
  }));
  return { index, editions };
}

const CLE = 'actualite-concours-etat-v1';

export function loadEtat(): Etat {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return structuredClone(ETAT_VIDE);
    const etat = { ...structuredClone(ETAT_VIDE), ...(JSON.parse(brut) as Partial<Etat>) };
    // Migration : anciennes sessions à réponse unique (nombre) vers
    // sélection multiple (tableau d'indices, [4] = « aucune »).
    if (etat.session?.reponses) {
      for (const [id, v] of Object.entries(etat.session.reponses)) {
        if (typeof v === 'number') etat.session.reponses[id] = [v];
      }
    }
    return etat;
  } catch {
    return structuredClone(ETAT_VIDE);
  }
}

export function saveEtat(etat: Etat): void {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage plein : l'app continue */ }
}
