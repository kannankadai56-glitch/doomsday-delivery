/** Wardrobe tab: drag-to-orbit 3D preview, try-before-you-buy, coin purchases and emote preview. */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LOOK_KEY, RARITY, SLOT_LABELS, find, itemsIn, keyOf, purchase, stateOf, type DriverLook, type Item, type Slot } from '../data/CharacterCatalog';
import { buildDriver, type Driver } from '../game/DriverMeshBuilder';
import { Sfx } from '../game/effects';
import type { SaveData } from '../game/save';

const SLOTS = Object.keys(SLOT_LABELS) as Slot[];
let sfx: Sfx | undefined;

export function CharacterLocker({ save, onChange }: { save: SaveData; onChange: (s: SaveData) => void }) {
  const [slot, setSlot] = useState<Slot>('outfit');
  const [picked, setPicked] = useState<Item | null>(null);
  const [zoom, setZoom] = useState(false);
  const [burst, setBurst] = useState(0);
  const [broken, setBroken] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  // What the preview wears: the equipped look, plus whatever is being tried on.
  const look: DriverLook = picked ? { ...save.look, [LOOK_KEY[picked.slot]]: picked.id } : save.look;
  const view = useRef({ look, zoom, yaw: 0.35, emoteUntil: 0, scene: null as THREE.Scene | null, driver: null as Driver | null });
  view.current.zoom = zoom;
  const playEmote = () => { view.current.emoteUntil = performance.now() / 1000 + 3.2; };

  const lookKey = JSON.stringify(look);
  useEffect(() => {
    const v = view.current;
    v.look = look;
    if (!v.scene) return;
    if (v.driver) { v.scene.remove(v.driver.root); v.driver.dispose(); }
    v.driver = buildDriver(look, 'stand');
    v.scene.add(v.driver.root);
  }, [lookKey]);

  useEffect(() => {
    const el = canvas.current!, v = view.current;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true }); } catch { setBroken(true); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
    const sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
    sun.position.set(2, 4, -3);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.12, 24), new THREE.MeshLambertMaterial({ color: 0x4a3b56 }));
    floor.position.y = -0.06;
    scene.add(new THREE.HemisphereLight(0xffd9b0, 0x54405a, 1.8), sun, floor);
    v.scene = scene;
    v.driver = buildDriver(v.look, 'stand');
    scene.add(v.driver.root);

    let raf = 0, last = performance.now(), dist = 4.4, height = 1.05;
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      const k = Math.min(1, (ms - last) / 160);
      last = ms;
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.floor(w * renderer.getPixelRatio()) || el.height !== Math.floor(h * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }
      dist += ((v.zoom ? 1.9 : 4.4) - dist) * k;
      height += ((v.zoom ? 1.85 : 1.05) - height) * k;
      camera.position.set(0, height + 0.15, -dist);
      camera.lookAt(0, height, 0);
      const now = ms / 1000;
      v.driver!.root.rotation.y = v.yaw;
      v.driver!.update({ time: now, emote: now < v.emoteUntil ? v.look.emoteId : null });
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      v.driver?.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      v.scene = null;
      v.driver = null;
    };
  }, []);

  const drag = useRef<{ x: number; moved: number } | null>(null);
  const chime = () => { sfx ??= new Sfx(); sfx.unlock(); sfx.coin(); };

  const choose = (item: Item) => {
    setPicked(item);
    setZoom(item.slot === 'head' || item.slot === 'hair' || item.slot === 'skin');
    if (item.slot === 'emote') playEmote();
  };
  const equip = (item: Item, data = save) => onChange({ ...data, look: { ...data.look, [LOOK_KEY[item.slot]]: item.id } });
  const buy = (item: Item) => {
    const next = purchase(save, item);
    if (next === save) return;
    equip(item, next);
    setBurst((n) => n + 1);
    chime();
    navigator.vibrate?.([20, 40, 30]);
  };

  const shown = picked && picked.slot === slot ? picked : find(slot, save.look[LOOK_KEY[slot]])!;
  const state = stateOf(shown, save);
  const equipped = save.look[LOOK_KEY[slot]] === shown.id;

  return (
    <div className="locker">
      <div className="stage">
        {broken ? <p>3D preview isn't available on this device.</p> : (
          <canvas ref={canvas} aria-label="Driver preview. Drag to rotate, tap to play your emote."
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, moved: 0 }; }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              view.current.yaw += (e.clientX - d.x) * 0.012;
              d.moved += Math.abs(e.clientX - d.x);
              d.x = e.clientX;
            }}
            onPointerUp={() => { if (drag.current && drag.current.moved < 6) playEmote(); drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onWheel={(e) => setZoom(e.deltaY < 0)} />
        )}
        <div className="row small">
          <button onClick={() => setZoom(!zoom)}>{zoom ? 'Full body' : 'Zoom face'}</button>
          <button onClick={playEmote}>▶ Emote</button>
          {picked && <button onClick={() => { setPicked(null); setZoom(false); }}>Stop preview</button>}
        </div>
        {burst > 0 && <div key={burst} className="confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--a': `${i * 53}deg`, '--r': `${60 + (i % 5) * 22}px`, background: ['#ffd21f', '#6dffb0', '#ff5aa5', '#5ab4ff'][i % 4] } as React.CSSProperties} />)}</div>}
      </div>

      <div className="shelf">
        <div className="row small tabs">
          {SLOTS.map((s) => <button key={s} className={s === slot ? 'on' : ''} onClick={() => setSlot(s)}>{SLOT_LABELS[s]}</button>)}
        </div>
        <div className="items">
          {itemsIn(slot).map((i) => {
            const st = stateOf(i, save), on = save.look[LOOK_KEY[slot]] === i.id;
            return (
              <button key={keyOf(i)} className={`item ${shown.id === i.id ? 'sel' : ''}`} style={{ borderColor: RARITY[i.rarity].color }} onClick={() => choose(i)}>
                {(slot === 'skin' || slot === 'outfit') && <i style={{ background: `#${i.color.toString(16).padStart(6, '0')}` }} />}
                <b>{i.name}</b>
                <small style={{ color: RARITY[i.rarity].color }}>{RARITY[i.rarity].label}</small>
                <small>{on ? '✓ Equipped' : st === 'owned' ? 'Owned' : `${st === 'hardcore' ? '🔒 ' : ''}${i.price} 🪙`}</small>
              </button>
            );
          })}
        </div>
        <div className="row">
          {state === 'owned' && <button className="big alt" disabled={equipped} onClick={() => equip(shown)}>{equipped ? 'Equipped' : 'Equip'}</button>}
          {state === 'buyable' && <button className="big" onClick={() => buy(shown)}>Buy for {shown.price} 🪙</button>}
          {state === 'poor' && <button className="big off" disabled>Need {shown.price - save.coins} more 🪙</button>}
          {state === 'hardcore' && <button className="big off" disabled>🔒 Deliver once on Hardcore</button>}
        </div>
        {look.outfitId === 'hazmat' && slot === 'head' && <p className="small">The radiation hood covers caps and helmets.</p>}
        {picked && stateOf(picked, save) !== 'owned' && <p className="small">Preview only. Buy it to wear it in a race.</p>}
      </div>
    </div>
  );
}
