/**
 * Version publiée depuis l'administration (feu vert d'Albert le
 * 27/12/2026). La version courante Supabase prime sur les fichiers
 * statiques ; hors ligne ou en cas d'erreur, dernier bundle vérifié
 * en cache, sinon fichiers statiques du déploiement. La progression
 * locale n'est jamais touchée par ce chargement.
 */
import {SYNC_PUBLIC_KEY, SYNC_URL} from '../sync/config';

const SUPABASE = SYNC_URL;
const CLE_PUBLIABLE = SYNC_PUBLIC_KEY;
const CACHE = 'publication-candidat-v1';

export interface Publication {
  numero: number;
  empreinte: string;
  fichiers: Record<string, unknown>;
}

function canonique(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonique).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v as Record<string, unknown>).sort()
      .map((k) => JSON.stringify(k) + ':' +
        canonique((v as Record<string, unknown>)[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

async function sha256(texte: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(texte));
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchTimeout(url: string, init: RequestInit, ms: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {...init, signal: ctrl.signal});
  } finally {
    clearTimeout(timer);
  }
}

function entetes(schema: string): HeadersInit {
  return {apikey: CLE_PUBLIABLE, 'Accept-Profile': schema};
}

async function depuisCache(schema: string): Promise<Publication | null> {
  try {
    const pointeur = JSON.parse(
      localStorage.getItem(`publication-courante-${schema}`) || 'null');
    if (!pointeur?.empreinte) return null;
    const cache = await caches.open(CACHE);
    const hit = await cache.match(
      `/__publication/${schema}/${pointeur.empreinte}.json`);
    if (!hit) return null;
    const fichiers = await hit.json();
    return {numero: pointeur.numero, empreinte: pointeur.empreinte, fichiers};
  } catch {
    return null;
  }
}

async function verifierEtCacher(
  schema: string, numero: number, empreinte: string,
  charge: {format?: string; fichiers?: Record<string, string>;
           charge_gzip_base64?: string},
): Promise<Publication | null> {
  if (charge?.format !== 'repetition-publication-v1'
      || !charge.fichiers || !charge.charge_gzip_base64) return null;
  if (await sha256(canonique(charge.fichiers)) !== empreinte) return null;
  const bin = atob(charge.charge_gzip_base64);
  const octets = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const flux = new Blob([octets]).stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const fichiers = JSON.parse(await new Response(flux).text());
  for (const [chemin, hash] of Object.entries(charge.fichiers)) {
    if (!(chemin in fichiers)) return null;
    if (await sha256(canonique(fichiers[chemin])) !== hash) return null;
  }
  try {
    const cache = await caches.open(CACHE);
    await cache.put(`/__publication/${schema}/${empreinte}.json`,
      new Response(JSON.stringify(fichiers),
        {headers: {'Content-Type': 'application/json'}}));
    localStorage.setItem(`publication-courante-${schema}`,
      JSON.stringify({numero, empreinte}));
  } catch { /* cache plein : la version du jour suffit */ }
  return {numero, empreinte, fichiers};
}

/** Version courante publiée d'un espace, ou null (repli statique). */
export async function loadPublication(
  schema: 'admin_contenu' | 'admin_nebila',
): Promise<Publication | null> {
  const champDate = schema === 'admin_contenu' ? 'cree_le' : 'publie_le';
  const champCharge = schema === 'admin_contenu' ? 'charge' : 'contenu';
  try {
    const metaRes = await fetchTimeout(
      `${SUPABASE}/rest/v1/version_courante_publique` +
        `?select=numero,empreinte,${champDate}`,
      {headers: entetes(schema), cache: 'no-cache'}, 5000);
    if (!metaRes.ok) throw new Error(String(metaRes.status));
    const meta = await metaRes.json();
    if (!Array.isArray(meta) || meta.length === 0) return null;
    const {empreinte} = meta[0];
    const cache = await depuisCache(schema);
    if (cache && cache.empreinte === empreinte) return cache;
    const res = await fetchTimeout(
      `${SUPABASE}/rest/v1/version_courante_publique` +
        `?select=numero,empreinte,${champCharge}`,
      {headers: entetes(schema), cache: 'no-cache'}, 20000);
    if (!res.ok) throw new Error(String(res.status));
    const lignes = await res.json();
    if (!Array.isArray(lignes) || lignes.length === 0) return cache;
    return await verifierEtCacher(
      schema, lignes[0].numero, lignes[0].empreinte,
      lignes[0][champCharge]) ?? cache;
  } catch {
    return depuisCache(schema);
  }
}
