/**
 * Copie de secours de la progression : client et moteur.
 *
 * Local-first : Le stockage local reste la source immédiate, hors ligne
 * compris. Quand le réseau est là, le moteur récupère la copie,
 * fusionne élément par élément (merge.ts), applique le résultat
 * localement puis renvoie la fusion avec le curseur lu ; en cas de
 * conflit de curseur, il relit et refusionne. Chaque envoi porte un
 * identifiant déterministe : rejoué, il ne crée aucun doublon.
 * Sans activation, ce module ne fait rien et n'appelle aucun réseau.
 */
import type { Etat } from '../domain/types';
import { SYNC_PUBLIC_KEY, SYNC_URL } from './config';
import {
  docFromState, docIsEmpty, emptyDoc, mergeDocs, type SyncDoc,
} from './merge';

export interface DeviceInfo {
  label: string;
  created_at: string;
  last_seen_at: string;
  current: boolean;
}

export interface ProtectionSession {
  token: string;
  cursor: number;
  lastDoc: SyncDoc | null;
  lastSyncAt: number | null;
  pending: boolean;
  devices: DeviceInfo[];
}

export type ProtectionStatus =
  | { kind: 'off' }
  | { kind: 'on'; lastSyncAt: number | null; pending: boolean; devices: DeviceInfo[] }
  | { kind: 'error'; message: string; lastSyncAt: number | null; pending: boolean; devices: DeviceInfo[] };

const SESSION_KEY = 'actualite_protection_v1';

export function loadSession(): ProtectionSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as ProtectionSession;
    return s && typeof s.token === 'string' ? s : null;
  } catch { return null; }
}

export function saveSession(session: ProtectionSession | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* stockage plein ou refusé : la progression locale reste */ }
  notify();
}

const listeners = new Set<() => void>();
export function onProtectionChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify(): void { listeners.forEach((fn) => fn()); }

let lastError: string | null = null;
export function protectionStatus(): ProtectionStatus {
  const s = loadSession();
  if (!s) return { kind: 'off' };
  if (lastError) {
    return {
      kind: 'error', message: lastError,
      lastSyncAt: s.lastSyncAt, pending: s.pending, devices: s.devices || [],
    };
  }
  return {
    kind: 'on', lastSyncAt: s.lastSyncAt,
    pending: s.pending, devices: s.devices || [],
  };
}

export class SyncError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_code: 'Cette clé ne correspond à aucune copie. Vérifie les caractères, sans confondre les lettres.',
  rate_limited: 'Trop d’essais pour le moment. Attends quelques minutes, puis réessaie.',
  invalid_token: 'Cet appareil n’est plus lié à la copie. Lie-le à nouveau avec ta clé.',
  empty_refused: 'Copie refusée : une progression vide ne peut pas remplacer ta copie pleine. Rien n’a été modifié.',
  invalid_doc: 'La copie n’a pas pu être lue. Rien n’a été modifié.',
  cursor_conflict: 'La copie a changé entre-temps. On relit et on fusionne.',
};

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  // Reprise réseau pour les appels rejouables sans doublon
  // (lecture, envoi idempotent, révocation, suppression) :
  // une coupure en plein envoi ne doit pas faire échouer la copie.
  const replayable = ['sync2_pull', 'sync2_push', 'sync2_revoke_self', 'sync2_delete_space']
    .includes(fn);
  let resp: Response | null = null;
  for (let attempt = 0; attempt < (replayable ? 3 : 1); attempt++) {
    try {
      resp = await fetch(`${SYNC_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: {
          apikey: SYNC_PUBLIC_KEY,
          Authorization: `Bearer ${SYNC_PUBLIC_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(args),
      });
      break;
    } catch {
      if (attempt === (replayable ? 2 : 0)) {
        throw new SyncError('offline', 'Pas de connexion pour le moment.');
      }
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  if (!resp) throw new SyncError('offline', 'Pas de connexion pour le moment.');
  const text = await resp.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* réponse illisible */ }
  if (!resp.ok) {
    const raw = (data as { message?: string } | null)?.message || '';
    const code = Object.keys(ERROR_MESSAGES).find((k) => raw.includes(k))
      || 'server';
    throw new SyncError(code, ERROR_MESSAGES[code]
      || 'La copie de secours n’a pas répondu. Ta progression locale est intacte.');
  }
  const err = (data as { error?: string } | null)?.error;
  if (err) {
    throw new SyncError(err, ERROR_MESSAGES[err]
      || 'La copie de secours n’a pas répondu. Ta progression locale est intacte.');
  }
  return data as T;
}

export function deviceLabel(): string {
  const ua = navigator.userAgent || '';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Téléphone Android';
  if (/Macintosh/.test(ua)) return 'Ordinateur Mac';
  if (/Windows/.test(ua)) return 'Ordinateur Windows';
  if (/Linux/.test(ua)) return 'Ordinateur Linux';
  return 'Appareil';
}

interface CreateResult { code: string; token: string; cursor: number; doc: SyncDoc | null }
interface LinkResult {
  token: string; cursor: number; doc: SyncDoc | null;
  updated_at: string | null; devices: DeviceInfo[];
}
interface PullResult {
  cursor: number; doc: SyncDoc | null;
  updated_at: string | null; devices: DeviceInfo[];
}

export async function createVault(): Promise<CreateResult> {
  return rpc<CreateResult>('sync2_create', { p_label: deviceLabel(), p_app: 'actualite' });
}

export async function linkVault(code: string): Promise<LinkResult> {
  return rpc<LinkResult>('sync2_link', { p_code: code, p_label: deviceLabel(), p_app: 'actualite' });
}

export async function regenerateCode(token: string): Promise<string> {
  const r = await rpc<{ code: string }>('sync2_regenerate', { p_token: token });
  return r.code;
}

export async function revokeSelf(token: string): Promise<void> {
  await rpc('sync2_revoke_self', { p_token: token });
}

export async function deleteVault(token: string): Promise<void> {
  await rpc('sync2_delete_vault', { p_token: token });
}

export async function deleteSpace(token: string): Promise<void> {
  await rpc('sync2_delete_space', { p_token: token });
}

/** Empreinte stable d'un document : identifiant d'envoi idempotent
 *  et détection de changement sans envoyer pour rien. */
export function docHash(doc: SyncDoc): string {
  const stable = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.keys(v as object).sort()
        .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(v) ?? 'null';
  };
  const s = stable({ state: doc.state, meta: doc.meta, resetAt: doc.resetAt });
  let h1 = 0x811c9dc5; let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 + s.charCodeAt(i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}-${s.length}`;
}

export type ApplyMerged = (state: Etat) => void;

let syncing: Promise<boolean> | null = null;
let queuedState: Etat | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Synchronisation complète : lire la copie, fusionner, appliquer
 * localement si besoin, renvoyer la fusion. Renvoie false hors
 * ligne ou sans activation, sans jamais bloquer l'étude.
 */
export function syncNow(
  state: Etat, applyMerged: ApplyMerged, full = true,
): Promise<boolean> {
  const session = loadSession();
  if (!session) return Promise.resolve(false);
  if (syncing) {
    queuedState = state;
    return syncing;
  }
  syncing = (async () => {
    let current = state;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const s = loadSession();
        if (!s) return false;
        const base = s.lastDoc || emptyDoc(0);
        const localDoc = docFromState(current, s.lastDoc);
        let merged = localDoc;
        let cursor = s.cursor;
        let devices = s.devices || [];
        if (full || attempt > 0) {
          const pulled = await rpc<PullResult>('sync2_pull', { p_token: s.token });
          cursor = pulled.cursor;
          devices = pulled.devices || devices;
          if (pulled.doc) merged = mergeDocs(base, localDoc, pulled.doc);
          if (docHash(merged) !== docHash(localDoc)) {
            current = merged.state;
            applyMerged(merged.state);
          }
          if (pulled.doc && docHash(merged) === docHash(pulled.doc)) {
            saveSession({
              ...s, cursor, lastDoc: merged,
              lastSyncAt: Date.now(), pending: false, devices,
            });
            lastError = null; notify();
            return true;
          }
        } else if (s.lastDoc && docHash(localDoc) === docHash(s.lastDoc)) {
          if (s.pending) saveSession({ ...s, pending: false });
          return true; // rien de nouveau à envoyer
        }
        if (docIsEmpty(merged) && s.lastDoc && !docIsEmpty(s.lastDoc)
          && !merged.resetAt) {
          throw new SyncError('empty_refused', ERROR_MESSAGES.empty_refused);
        }
        try {
          const pushed = await rpc<{ cursor: number; applied: boolean }>(
            'sync2_push', {
              p_token: s.token,
              p_op_id: `op-${cursor}-${docHash(merged)}`,
              p_base_cursor: cursor,
              p_doc: merged,
            });
          saveSession({
            ...s, cursor: pushed.cursor, lastDoc: merged,
            lastSyncAt: Date.now(), pending: false, devices,
          });
          lastError = null; notify();
          return true;
        } catch (e) {
          if (e instanceof SyncError && e.code === 'cursor_conflict'
            && attempt < 2) continue;
          throw e;
        }
      }
      return false;
    } catch (e) {
      const s = loadSession();
      if (s) saveSession({ ...s, pending: true });
      lastError = e instanceof SyncError && e.code === 'offline'
        ? null // hors ligne : attente dite simplement, pas une erreur
        : e instanceof Error ? e.message : String(e);
      if (e instanceof SyncError && e.code === 'invalid_token') {
        saveSession(null);
      }
      notify();
      return false;
    } finally {
      syncing = null;
      if (queuedState) {
        const next = queuedState;
        queuedState = null;
        void syncNow(next, applyMerged, false);
      }
    }
  })();
  return syncing;
}

/** Après chaque changement de progression : envoi différé, coalescé.
 *  La file d'attente est la progression locale elle-même, marquée
 *  en attente tant que la copie n'est pas à jour. */
export function scheduleSync(state: Etat, applyMerged: ApplyMerged): void {
  const session = loadSession();
  if (!session) return;
  if (!session.pending) saveSession({ ...session, pending: true });
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncNow(state, applyMerged, false);
  }, 8000);
}

export function installSyncListeners(
  getState: () => Etat | null, applyMerged: ApplyMerged,
): void {
  window.addEventListener('online', () => {
    const s = getState();
    if (s) void syncNow(s, applyMerged, true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const s = getState();
      if (s && loadSession()?.pending) void syncNow(s, applyMerged, true);
    }
  });
}
