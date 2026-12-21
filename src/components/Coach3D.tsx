import { useEffect, useRef, useState } from 'react';
import type { PersonnageCoach } from '../domain/coach';
import { personnageCoach } from '../domain/coach';

/* Coach 3D interactif (maquette 21/12/2026).
   Personnage doublure : RobotExpressive, modèle et animations de
   Tomás Laulhé (Quaternius), préparation glTF Don McCurdy, licence
   CC0 1.0, source exemples three.js. Recoloré vert profond / sable.
   Le personnage final devra être le nôtre, design à valider.
   Three.js et le modèle ne sont chargés que lorsque le coach
   apparaît à l'écran (import dynamique), pause hors écran et
   onglet caché, repli statique si mouvement réduit ou WebGL absent. */

export type HumeurCoach =
  | 'arrive' | 'point' | 'encourage' | 'cheer' | 'think' | 'celebrate';

function clipDe(p: PersonnageCoach, h: HumeurCoach): string {
  switch (h) {
    case 'arrive': return p.clips.salut;
    case 'point': return p.clips.point;
    case 'encourage': return p.clips.encourage;
    case 'cheer': return p.clips.joie;
    case 'think': return p.clips.reflexion;
    case 'celebrate': return p.clips.celebration;
  }
}

export default function Coach3D({ humeur, signal, phrase, onTap, taille = 'grand', personnage }: {
  humeur: HumeurCoach;
  /** Incrémenter pour rejouer une réaction (toucher, Je sais…). */
  signal?: number;
  phrase: string;
  onTap?: () => void;
  taille?: 'grand' | 'petit' | 'apercu';
  /** Personnage choisi ; robot par défaut. */
  personnage?: PersonnageCoach;
}) {
  const perso = personnage ?? personnageCoach(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'repli'>('chargement');
  const [clip, setClip] = useState(perso.clips.idle);
  const apiRef = useRef<{ jouer: (h: HumeurCoach, arrivee?: boolean) => void } | null>(null);
  const premierRef = useRef(true);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    setEtat('chargement');
    premierRef.current = true;
    let dispose = () => {};
    let annule = false;

    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    (async () => {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        if (annule) return;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
        camera.position.set(0, 1.45, 7.6);
        camera.lookAt(0, 1.08, 0);

        scene.add(new THREE.HemisphereLight(0xfff6e0, 0x0a3d34, 1.15));
        const soleil = new THREE.DirectionalLight(0xffffff, 2.1);
        soleil.position.set(2.5, 4, 3);
        scene.add(soleil);
        const rebond = new THREE.DirectionalLight(0xc98a2d, 0.55);
        rebond.position.set(-3, 1.5, 2);
        scene.add(rebond);

        // Ombre au sol douce, pas de décor qui charge l'écran.
        const ombre = new THREE.Mesh(
          new THREE.CircleGeometry(0.85, 32),
          new THREE.MeshBasicMaterial({ color: 0x0a3d34, transparent: true, opacity: 0.16 }),
        );
        ombre.rotation.x = -Math.PI / 2;
        ombre.position.y = 0.01;
        ombre.scale.set(1, 0.42, 1);
        scene.add(ombre);

        // Modèle base64 : décodé localement, aucun envoi réseau
        // au-delà du fichier statique de l'application.
        const reponse = await fetch(perso.fichier);
        if (!reponse.ok) throw new Error(`modèle ${reponse.status}`);
        const b64 = (await reponse.text()).replace(/\s/g, '');
        const brut = atob(b64);
        const octets = new Uint8Array(brut.length);
        for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
        const gltf = await new GLTFLoader().parseAsync(octets.buffer, '');
        if (annule) { renderer.dispose(); return; }
        const robot = gltf.scene;
        // Recoloration marque : corps vert profond, membres sable,
        // détails sombres. Les matériaux d'origine sont Grey/Main/Black.
        if (perso.recolorer) robot.traverse((o) => {
          const mesh = o as InstanceType<typeof THREE.Mesh>;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const mat = m as InstanceType<typeof THREE.MeshStandardMaterial>;
            if (mat.name === 'Main') mat.color.set('#0e5546');
            else if (mat.name === 'Grey') mat.color.set('#d9c49a');
            else if (mat.name === 'Black') mat.color.set('#122b25');
            mat.metalness = 0.05;
            mat.roughness = 0.75;
          }
        });
        // Taille normalisée : chaque personnage fait la même hauteur
        // à l'écran, pieds au sol, quel que soit le modèle d'origine.
        const boite = new THREE.Box3().setFromObject(robot);
        const hauteur = Math.max(boite.max.y - boite.min.y, 0.01);
        const echelle = 2.45 / hauteur;
        robot.scale.setScalar(echelle);
        robot.position.y = -boite.min.y * echelle;
        const solY = robot.position.y;
        scene.add(robot);

        const mixer = new THREE.AnimationMixer(robot);
        const actions = new Map<string, InstanceType<typeof THREE.AnimationAction>>();
        for (const c of gltf.animations) actions.set(c.name, mixer.clipAction(c));
        let courante: InstanceType<typeof THREE.AnimationAction> | null = null;
        let minuterie: number | undefined;

        const jouerClip = (nom: string, boucle = false, vitesse = 1) => {
          const a = actions.get(nom) ?? actions.get(perso.clips.idle);
          if (!a) return;
          a.reset();
          a.setLoop(boucle ? THREE.LoopRepeat : THREE.LoopOnce, boucle ? Infinity : 1);
          a.clampWhenFinished = !boucle;
          a.timeScale = vitesse;
          a.fadeIn(0.22).play();
          if (courante && courante !== a) courante.fadeOut(0.22);
          courante = a;
          setClip(nom);
        };
        const retourIdle = (delai: number) => {
          window.clearTimeout(minuterie);
          minuterie = window.setTimeout(() => jouerClip(perso.clips.idle, true), delai);
        };

        // Arrivée : il entre en marchant depuis la gauche, salue,
        // montre le plan du pouce, puis reste vivant en idle.
        let arriveeDebut = performance.now();
        let enArrivee = false;
        const jouer = (h: HumeurCoach, arrivee = false) => {
          if (reduit) { jouerClip(perso.clips.idle, true); return; }
          if (arrivee) {
            enArrivee = true;
            arriveeDebut = performance.now();
            robot.position.x = -2.1;
            robot.rotation.y = 0.55;
            jouerClip(perso.clips.marche, true, 1.15);
            window.clearTimeout(minuterie);
            minuterie = window.setTimeout(() => {
              enArrivee = false;
              robot.position.x = 0;
              robot.rotation.y = 0.12;
              jouerClip(perso.clips.salut);
              minuterie = window.setTimeout(() => {
                jouerClip(perso.clips.point);
                retourIdle(1500);
              }, 1700);
            }, 1450);
            return;
          }
          jouerClip(clipDe(perso, h), h === 'celebrate');
          if (h === 'cheer') {
            window.clearTimeout(minuterie);
            minuterie = window.setTimeout(() => {
              jouerClip(perso.clips.point);
              retourIdle(1300);
            }, 950);
          } else if (h === 'celebrate') {
            retourIdle(4200);
          } else {
            retourIdle(h === 'think' ? 1600 : 1500);
          }
        };
        apiRef.current = { jouer };

        const tailleCanvas = () => {
          const w = mount.clientWidth || 160;
          const h = mount.clientHeight || 200;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        tailleCanvas();
        const ro = new ResizeObserver(tailleCanvas);
        ro.observe(mount);

        let visible = true;
        const io = new IntersectionObserver(
          (es) => { visible = es[0]?.isIntersecting ?? true; },
          { threshold: 0.05 },
        );
        io.observe(mount);

        const horloge = new THREE.Clock();
        let raf = 0;
        let dernierRendu = 0;
        const boucle = (t: number) => {
          raf = requestAnimationFrame(boucle);
          if (!visible || document.hidden) { horloge.getDelta(); return; }
          // ~30 images/s suffisent sur téléphone et ménagent la batterie.
          if (t - dernierRendu < 33) return;
          dernierRendu = t;
          const dt = Math.min(horloge.getDelta(), 0.05);
          if (enArrivee) {
            const p = Math.min((performance.now() - arriveeDebut) / 1450, 1);
            const ease = 1 - Math.pow(1 - p, 2);
            robot.position.x = -2.1 + ease * 2.1;
            robot.rotation.y = 0.55 - ease * 0.43;
          } else if (!reduit) {
            // Idle vivant : léger balancement, regard qui respire.
            robot.rotation.y = 0.12 + Math.sin(t / 1600) * 0.07;
            robot.position.y = solY + Math.sin(t / 900) * 0.012;
          }
          mixer.update(reduit ? 0 : dt);
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(boucle);
        setEtat('pret');
        jouer(humeurRef.current, humeurRef.current === 'arrive');
        if (reduit) {
          // Une seule image posée, aucun mouvement.
          mixer.update(0.4);
          renderer.render(scene, camera);
          cancelAnimationFrame(raf);
        }

        dispose = () => {
          cancelAnimationFrame(raf);
          window.clearTimeout(minuterie);
          ro.disconnect();
          io.disconnect();
          mixer.stopAllAction();
          scene.traverse((o) => {
            const mesh = o as InstanceType<typeof THREE.Mesh>;
            if (mesh.isMesh) {
              mesh.geometry.dispose();
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              mats.forEach((m) => m.dispose());
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
          apiRef.current = null;
        };
      } catch {
        if (!annule) setEtat('repli');
      }
    })();

    return () => { annule = true; dispose(); };
    // Recharge quand le personnage choisi change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perso.fichier]);

  const humeurRef = useRef(humeur);
  humeurRef.current = humeur;

  useEffect(() => {
    if (premierRef.current) { premierRef.current = false; return; }
    apiRef.current?.jouer(humeur);
  }, [humeur, signal]);

  return (
    <div className={`coach3d coach3d-${taille}`} data-coach3d={etat} data-clip={clip}
      data-personnage={perso.id}>
      <button type="button" className="coach3d-scene" onClick={onTap}
        aria-label={`Toucher ${perso.nom}, ton coach, pour un conseil`}>
        <span className="coach3d-mount" ref={mountRef} aria-hidden="true" />
        {etat !== 'pret' && (
          <span className="coach3d-repli" aria-hidden="true">
            <svg viewBox="0 0 48 48"><circle cx="24" cy="14" r="8" /><path d="M10 42c2-9 7-13 14-13s12 4 14 13" /></svg>
          </span>
        )}
      </button>
      {phrase && (
        <div className="coach3d-bulle" role="status">
          <p>{phrase}</p>
        </div>
      )}
    </div>
  );
}
