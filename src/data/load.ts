import type { DataIndex, Edition, Etat } from '../domain/types';
import { ETAT_VIDE } from '../domain/types';
import { migrerEtat, preparerIndexCartes, type IndexCartes } from '../domain/logic';
import { loadPublication } from './publication';

export async function loadEditions(): Promise<{
  index: DataIndex; editions: Edition[]; indexCartes: IndexCartes;
}> {
  const publiee = await loadPublication('admin_contenu');
  const indexPublie = publiee?.fichiers['data/index.json'] as DataIndex | undefined;
  if (publiee && indexPublie?.editions) {
    const editions = indexPublie.editions.map((e) =>
      publiee.fichiers[e.fichier.replace(/^\//, '')] as Edition);
    if (editions.every(Boolean)) {
      return {
        index: indexPublie, editions,
        indexCartes: preparerIndexCartes(editions),
      };
    }
  }
  const res = await fetch('/data/index.json');
  if (!res.ok) throw new Error('Index des éditions introuvable.');
  const index = (await res.json()) as DataIndex;
  const editions = await Promise.all(index.editions.map(async (e) => {
    const r = await fetch(e.fichier);
    if (!r.ok) throw new Error(`Édition ${e.titre} introuvable.`);
    return (await r.json()) as Edition;
  }));
  // Catalogue préparé pendant l'écran de chargement, une fois par
  // version des données : le clic Réviser le réutilise sans recalculer.
  return { index, editions, indexCartes: preparerIndexCartes(editions) };
}

const CLE = 'actualite-concours-etat-v1';

export function loadEtat(): Etat {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return structuredClone(ETAT_VIDE);
    return migrerEtat(JSON.parse(brut));
  } catch {
    return structuredClone(ETAT_VIDE);
  }
}

export function saveEtat(etat: Etat): void {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage plein : l'app continue */ }
}
