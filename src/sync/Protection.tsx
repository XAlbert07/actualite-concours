/**
 * Écrans « Protéger ma série » (maquette validée par Albert
 * le 24/12/2026) : activer, ta clé, lier un appareil, aperçu avant
 * fusion, état. Mots simples : protéger, clé, copie de secours.
 */
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Etat } from '../domain/types';
import { Icon } from '../components/icons';
import {
  createVault, deleteSpace, deleteVault, linkVault, loadSession, onProtectionChange,
  protectionStatus, regenerateCode, revokeSelf, saveSession, syncNow,
  type DeviceInfo,
} from './client';
import {
  docCounts, docFromState, docIsEmpty, emptyDoc, mergeDocs, type SyncDoc,
} from './merge';

interface Props {
  state: Etat;
  applyState: (state: Etat) => void;
  onExport: () => void;
  goBack: () => void;
}

type Step = 'home' | 'key' | 'link' | 'preview';

function fmtDate(ts: number | null): string {
  if (!ts) return 'pas encore';
  const d = new Date(ts);
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return today ? `aujourd’hui à ${time.replace(':', ' h ')}`
    : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${time.replace(':', ' h ')}`;
}

export default function Protection({ state, applyState, onExport, goBack }: Props) {
  const [, setTick] = useState(0);
  const [step, setStep] = useState<Step>('home');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const [keyMode, setKeyMode] = useState<'create' | 'regen'>('create');
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState<{
    token: string; cursor: number; devices: DeviceInfo[];
    local: SyncDoc; remote: SyncDoc; merged: SyncDoc;
  } | null>(null);
  const [confirm, setConfirm] = useState<'remove' | 'delete' | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => onProtectionChange(() => setTick((t) => t + 1)), []);
  useEffect(() => () => stopScan(), []);
  useEffect(() => {
    if (!code) { setQr(null); return; }
    QRCode.toDataURL(code, { width: 220, margin: 1, color: { dark: '#0a3d34' } })
      .then(setQr).catch(() => setQr(null));
  }, [code]);

  const status = protectionStatus();
  const session = loadSession();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const activate = () => run(async () => {
    const created = await createVault();
    setPendingToken(created.token);
    setCode(created.code);
    setKeyMode('create');
    setKept(false);
    setStep('key');
  });

  const confirmKey = () => run(async () => {
    if (keyMode === 'create' && pendingToken) {
      saveSession({
        token: pendingToken, cursor: 0, lastDoc: null,
        lastSyncAt: null, pending: true, devices: [],
      });
      setPendingToken(null);
      setStep('home');
      const ok = await syncNow(state, applyState, true);
      setNotice(ok
        ? 'Série protégée. Ta copie de secours est à jour.'
        : 'Clé gardée. La copie partira dès que la connexion reviendra, tu peux continuer à étudier.');
    } else {
      setStep('home');
      setNotice('Nouvelle clé en place. L’ancienne ne marche plus dans Nebila ni Actualité, tes appareils déjà liés restent liés.');
    }
    setCode(null);
  });

  const cancelCreate = () => run(async () => {
    if (pendingToken) {
      try { await deleteVault(pendingToken); } catch { /* casier vide abandonné */ }
    }
    setPendingToken(null); setCode(null); setStep('home');
  });

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setNotice('Clé copiée. Colle-la dans un endroit sûr.');
    } catch {
      setError('Copie impossible ici : note la clé à la main ou télécharge le fichier.');
    }
  };

  const downloadCode = () => {
    if (!code) return;
    const blob = new Blob([
      'Actualité Concours et Nebila Prépa — clé de récupération commune\n\n'
      + `${code}\n\n`
      + 'Garde ce fichier en lieu sûr. Sans cette clé, la copie de '
      + 'secours ne pourra pas être récupérée sur un autre appareil.\n',
    ], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cle-recuperation-actualite-nebila.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  function stopScan() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  const startScan = () => run(async () => {
    const Detector = (window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => {
        detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
      };
    }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Le scan n’est pas disponible sur cet appareil : tape la clé à la main.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    });
    streamRef.current = stream;
    setScanning(true);
    await new Promise((r) => setTimeout(r, 60));
    const video = videoRef.current;
    if (!video) { stopScan(); return; }
    video.srcObject = stream;
    await video.play();
    const detector = new Detector({ formats: ['qr_code'] });
    const started = Date.now();
    const loop = async () => {
      if (!streamRef.current) return;
      if (Date.now() - started > 60000) {
        stopScan();
        setError('Aucun QR code lu. Tape la clé à la main.');
        return;
      }
      try {
        const codes = await detector.detect(video);
        if (codes.length) {
          stopScan();
          setInput(codes[0].rawValue);
          return;
        }
      } catch { /* image pas encore lisible */ }
      setTimeout(loop, 350);
    };
    void loop();
  });

  const link = () => run(async () => {
    const linked = await linkVault(input.trim());
    const local = docFromState(state, null);
    const remote = linked.doc || emptyDoc(0);
    const merged = mergeDocs(emptyDoc(0), local, remote);
    setPreview({
      token: linked.token, cursor: linked.cursor,
      devices: linked.devices || [], local, remote, merged,
    });
    setStep('preview');
  });

  const chooseMerge = () => run(async () => {
    if (!preview) return;
    saveSession({
      token: preview.token, cursor: preview.cursor,
      lastDoc: preview.remote, lastSyncAt: null,
      pending: true, devices: preview.devices,
    });
    applyState(preview.merged.state);
    setPreview(null); setStep('home');
    const ok = await syncNow(preview.merged.state, applyState, true);
    setNotice(ok
      ? 'Appareil lié. Ta série est protégée et à jour.'
      : 'Appareil lié. La copie se mettra à jour dès que la connexion reviendra.');
  });

  const chooseReplace = () => run(async () => {
    if (!preview) return;
    if (docIsEmpty(preview.remote) && !docIsEmpty(preview.local)) {
      throw new Error('La copie est vide, elle ne peut pas remplacer la série de cet appareil. Choisis « Fusionner ».');
    }
    saveSession({
      token: preview.token, cursor: preview.cursor,
      lastDoc: preview.remote, lastSyncAt: Date.now(),
      pending: false, devices: preview.devices,
    });
    applyState(preview.remote.state);
    setPreview(null); setStep('home');
    setNotice('Appareil lié. La copie de secours a remplacé la série de cet appareil.');
  });

  const cancelPreview = () => run(async () => {
    if (preview) {
      try { await revokeSelf(preview.token); } catch { /* déjà délié */ }
    }
    setPreview(null); setStep('home');
  });

  const regen = () => run(async () => {
    if (!session) return;
    const fresh = await regenerateCode(session.token);
    setCode(fresh);
    setKeyMode('regen');
    setKept(false);
    setStep('key');
  });

  const removeDevice = () => run(async () => {
    if (!session) return;
    await revokeSelf(session.token);
    saveSession(null);
    setConfirm(null);
    setNotice('Cet appareil n’est plus lié. Ta série reste sur cet appareil, et ta copie reste gardée pour tes autres appareils.');
  });

  const deleteCopy = () => run(async () => {
    if (!session) return;
    await deleteSpace(session.token);
    saveSession(null);
    setConfirm(null);
    setNotice('Copie Actualité supprimée, sans toucher à ta copie Nebila. Ta série reste sur cet appareil.');
  });

  const countsLine = (doc: SyncDoc) => {
    const c = docCounts(doc);
    return `série ${c.serieJours} jour${c.serieJours > 1 ? 's' : ''} · record ${c.record} · ${c.faitsLus} fait${c.faitsLus > 1 ? 's' : ''} lu${c.faitsLus > 1 ? 's' : ''}`;
  };

  return (
    <>
      <button className="btn ghost" onClick={step === 'home' ? goBack : () => setStep('home')}>
        ‹ {step === 'home' ? 'Accueil' : 'Protéger ma série'}
      </button>

      {error && (
        <section className="card" style={{ borderColor: 'var(--ko-line)' }}>
          <p style={{ margin: 0 }}>{error}</p>
        </section>
      )}
      {notice && step === 'home' && (
        <section className="card" style={{ borderColor: 'var(--brand-line)' }}>
          <p style={{ margin: 0 }}>{notice}</p>
          <button className="btn ghost" onClick={() => setNotice(null)}>D’accord</button>
        </section>
      )}

      {step === 'home' && status.kind === 'off' && (
        <>
          <div className="section-label">Protéger ma série</div>
          <section className="card">
            <h2>Protéger ma série</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Ta série, tes records et les faits que tu as lus, gardés si ce
              téléphone est perdu ou remplacé.
            </p>
            <div className="engagement">
              Copie de secours : <b>non activée</b>. Ta série vit seulement
              sur cet appareil pour le moment.
            </div>
            <button className="btn primary" disabled={busy}
              onClick={() => { setError(null); setStep('link'); }}>
              <Icon name="lock" /> J’ai déjà ma clé Nebila
            </button>
            <button className="btn ghost" disabled={busy} onClick={activate}>
              Créer ma clé
            </button>
            <p className="muted" style={{ marginBottom: 0 }}>
              La même clé que Nebila Prépa. Les deux applications restent
              séparées, seule la clé est commune. Sans copie, Actualité
              continue de marcher comme aujourd’hui, même hors ligne.
            </p>
          </section>
        </>
      )}

      {step === 'home' && status.kind !== 'off' && (
        <>
          <div className="section-label">Protéger ma série</div>
          <section className="card">
            <h2>Série protégée</h2>
            <div className="engagement">
              Dernière copie : <b>{fmtDate(status.lastSyncAt)}</b>
              {status.pending
                ? '. Des progrès attendent la connexion, ils partiront tout seuls. Tu peux continuer à étudier.'
                : '. Ta copie de secours est à jour.'}
            </div>
            {status.kind === 'error' && (
              <p className="muted">{status.message}</p>
            )}
            {status.devices.length > 0 && (
              <>
                <p className="muted" style={{ marginBottom: 4 }}>Appareils liés :</p>
                {status.devices.map((d, i) => (
                  <div className="list-item" key={i}>
                    <span className="li-main">{d.label}
                      {d.current ? ' (cet appareil)' : ''}
                      <span className="li-sub">
                        vu {fmtDate(Date.parse(d.last_seen_at))}
                      </span>
                    </span>
                  </div>
                ))}
              </>
            )}
            <button className="btn primary" disabled={busy}
              onClick={() => run(async () => {
                const ok = await syncNow(state, applyState, true);
                setNotice(ok ? 'Copie à jour.' : 'Pas de connexion pour le moment : la copie partira plus tard.');
              })}>
              <Icon name="refresh" /> Mettre la copie à jour
            </button>
            <button className="btn ghost" disabled={busy} onClick={regen}>
              Générer une nouvelle clé
            </button>
            <p className="muted" style={{ marginBottom: 0 }}>
              Une nouvelle clé invalide l’ancienne dans Nebila et Actualité :
              tes appareils déjà liés restent liés. À faire si ta clé a été vue par
              quelqu’un d’autre.
            </p>
          </section>
          <section className="card">
            <button className="btn ghost" disabled={busy}
              onClick={() => setConfirm('remove')}>
              Retirer cet appareil
            </button>
            <button className="btn danger" disabled={busy}
              onClick={() => setConfirm('delete')}>
              <Icon name="trash" /> Supprimer la copie Actualité
            </button>
            {confirm === 'remove' && (
              <div className="engagement">
                Cet appareil ne recevra plus la copie et n’enverra plus rien.
                Ta série reste ici, ta copie reste pour tes autres appareils.
                <button className="btn primary" disabled={busy} onClick={removeDevice}>
                  Oui, retirer cet appareil
                </button>
                <button className="btn ghost" onClick={() => setConfirm(null)}>Annuler</button>
              </div>
            )}
            {confirm === 'delete' && (
              <div className="engagement">
                La copie Actualité gardée hors de cet appareil sera effacée pour
                tous tes appareils, sans toucher à ta copie Nebila.
                Ta série reste sur cet appareil.
                <button className="btn danger" disabled={busy} onClick={deleteCopy}>
                  Oui, supprimer la copie
                </button>
                <button className="btn ghost" onClick={() => setConfirm(null)}>Annuler</button>
              </div>
            )}
          </section>
        </>
      )}

      {step === 'key' && code && (
        <>
          <div className="section-label">Ta clé de récupération</div>
          <section className="card">
            <h2>Garde cette clé</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              C’est elle qui prouve que la copie est à toi, comme un mot de
              passe. Elle ne sera plus jamais affichée.
            </p>
            <div className="protection-code">{code}</div>
            {qr && <img className="protection-qr" src={qr} alt="QR code de ta clé" />}
            <button className="btn ghost" onClick={() => void copyCode()}>
              Copier la clé
            </button>
            <button className="btn ghost" onClick={downloadCode}>
              <Icon name="download" /> Télécharger en fichier
            </button>
            <label className="confirm-check">
              <input type="checkbox" checked={kept}
                onChange={(e) => setKept(e.target.checked)} />
              <span>Je l’ai gardée en lieu sûr. Sans elle, la copie ne
                pourra pas être récupérée sur un autre appareil.</span>
            </label>
            <button className="btn primary" disabled={!kept || busy} onClick={confirmKey}>
              Continuer
            </button>
            {keyMode === 'create' && (
              <button className="btn ghost" disabled={busy} onClick={cancelCreate}>
                Annuler, ne pas activer
              </button>
            )}
          </section>
        </>
      )}

      {step === 'link' && (
        <>
          <div className="section-label">Lier cet appareil</div>
          <section className="card">
            <h2>Entre ta clé</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Elle retrouvera ta série et tes records sur cet appareil. Une seule
              fois : ensuite, la copie se met à jour toute seule quand il
              y a du réseau.
            </p>
            <label className="field">
              <span>Ta clé de récupération</span>
              <input value={input} onChange={(e) => setInput(e.target.value)}
                placeholder="NEBILA-______-____-____-____-____-____"
                autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
            </label>
            {scanning && (
              <video ref={videoRef} className="protection-video"
                playsInline muted aria-label="Caméra pour scanner le QR code" />
            )}
            <button className="btn primary" disabled={busy || input.trim().length < 10}
              onClick={link}>
              Lier cet appareil
            </button>
            {!scanning
              ? <button className="btn ghost" disabled={busy} onClick={startScan}>
                  Scanner le QR code
                </button>
              : <button className="btn ghost" onClick={stopScan}>
                  Arrêter le scan
                </button>}
          </section>
        </>
      )}

      {step === 'preview' && preview && (
        <>
          <div className="section-label">Avant de fusionner</div>
          <section className="card">
            <h2>Rien n’est écrasé sans ton choix</h2>
            <div className="list-item">
              <span className="li-main">Cet appareil</span>
              <b>{countsLine(preview.local)}</b>
            </div>
            <div className="list-item">
              <span className="li-main">Ta copie de secours</span>
              <b>{countsLine(preview.remote)}</b>
            </div>
            <div className="list-item">
              <span className="li-main">Après fusion</span>
              <b style={{ color: 'var(--brand)' }}>{countsLine(preview.merged)}</b>
            </div>
            <button className="btn primary" disabled={busy} onClick={chooseMerge}>
              Fusionner, recommandé
            </button>
            <button className="btn ghost" disabled={busy} onClick={chooseReplace}>
              Remplacer par la copie
            </button>
            <button className="btn ghost" disabled={busy} onClick={cancelPreview}>
              Annuler
            </button>
            <button className="btn ghost" onClick={onExport}>
              <Icon name="download" /> Exporter d’abord en fichier
            </button>
          </section>
        </>
      )}
    </>
  );
}
