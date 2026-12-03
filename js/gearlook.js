// ============================================================================
//  НАДЕТОЕ ВИДНО НА ГЕРОЕ. Фигуры KayKit собраны из частей: голова, тело, шлем, плащ — отдельные куски на общем
//  скелете Rig_Medium. Шлем и плащ на фигуре видны, только когда в слотах «Шлем» и «Плащ» что-то надето.
//  Чего у фигуры класса нет, берётся у другой фигуры с тем же скелетом (части привязываются к костям героя по именам):
//  друиду — плащ следопыта (шлем на друиде не виден: рога и есть его убор), берсерку без шлема и на первых рангах —
//  голова варвара (и медвежья шапка), паладину без шлема — открытая голова обычного паладина. Шлем 5-го ранга у берсерка — с опущенным забралом.
//  Плащ подкрашивается цветом качества вещи. То же видно в окне персонажа.
//  Части по классам: таблица LOOKS. Модуль смотрит на P.equip раз в треть секунды и сам перестраивает вид.
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';
import { QUALITY } from './data.js';

// own — свои части фигуры по слотам; borrow — части других фигур: [файл, имя части]
const LOOKS = {
  // берсерк: голова рыцаря без шлема лысая, поэтому без шлема и под медвежьей шапкой — голова варвара с волосами и бородой
  berserker: { helmet: (tier) => (tier >= 3 ? { own: tier >= 5 ? ['Knight_Head', 'Knight_Helmet', 'Knight_HelmetVisor'] : ['Knight_Head', 'Knight_Helmet'] } : { borrow: [['k_Barbarian', 'Barbarian_Head'], ['k_Barbarian', 'Barbarian_BearHat']] }),
    bare: { borrow: [['k_Barbarian', 'Barbarian_Head']] }, cloak: { own: ['Knight_Cape'] }, all: ['Knight_Head', 'Knight_Helmet', 'Knight_HelmetVisor', 'Knight_Cape'] },
  archer: { helmet: () => ({ own: ['RogueHooded_Mask'] }), cloak: { own: ['RogueHooded_Cape'] }, all: ['RogueHooded_Mask', 'RogueHooded_Cape'] },
  mage: { helmet: () => ({ own: ['Mage_Hat'] }), cloak: { own: ['Mage_Cape'] }, all: ['Mage_Hat', 'Mage_Cape'] },
  paladin: { helmet: () => ({ own: ['Paladin_Helmet'] }), bare: { borrow: [['k_Paladin', 'Paladin_Head']] }, cloak: { own: ['Paladin_Cape'] }, all: ['Paladin_Helmet', 'Paladin_Cape'] },
  druid: { helmet: () => ({}), cloak: { borrow: [['k_Ranger', 'Ranger_Cape']] }, all: [] },      // рога друида и есть его убор: шлем не меняет вид
};
const tierOf = (it) => +(String(it?.base ?? '').match(/_(\d)$/)?.[1] ?? 1);

export function initGearLook(W) {
  const { P } = W;
  const look = LOOKS[P.clsId];
  if (!look) return null;
  const parts = new Map();                                    // 'файл|часть' → Promise<SkinnedMesh>
  const source = (file, name) => {
    const key = `${file}|${name}`;
    if (!parts.has(key)) parts.set(key, FILES[file] ? loadProp(FILES[file]).then((g) => {      // часть из нескольких сеток (name_1, name_2) берётся целиком
      const out = []; g.scene.traverse((o) => { if (o.isSkinnedMesh && (o.name === name || o.parent?.name === name)) out.push(o); }); return out;
    }).catch(() => []) : Promise.resolve([]));
    return parts.get(key);
  };
  const skelOf = (model) => { let s = null; model.traverse((o) => { if (!s && o.isSkinnedMesh && o.skeleton?.bones.length > 10) s = o; }); return s; };
  function attach(model, src, tint) {                         // чужая часть на костях героя
    const host = skelOf(model); if (!host || !src) return null;
    const byName = new Map(host.skeleton.bones.map((b) => [b.name, b]));
    const bones = src.skeleton.bones.map((b) => byName.get(b.name));
    if (bones.some((b) => !b)) return null;
    const mat = src.material.clone();
    if (tint) mat.color.lerp(tint, 0.3);
    const m = new THREE.SkinnedMesh(src.geometry, mat);
    m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale);
    m.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses), src.bindMatrix);
    m.castShadow = true; m.frustumCulled = false; m.userData.gearLook = true;
    host.parent.add(m);
    return m;
  }

  const state = new WeakMap();                                // actor → { sig, extra: [меши] }
  async function apply(actor) {
    const model = actor?.model; if (!model) return;
    const helm = P.equip.helmet, cloak = P.equip.cloak;
    const sig = `${model.uuid}|${helm ? helm.base : ''}|${cloak ? cloak.base + ':' + cloak.q : ''}`;
    const s = state.get(actor) ?? { sig: '', extra: [], busy: false };
    if (s.sig === sig || s.busy) return;
    s.busy = true; state.set(actor, s);
    try {
      const want = [], borrow = [];
      if (helm) { const h = look.helmet(tierOf(helm)); want.push(...(h.own ?? [])); borrow.push(...(h.borrow ?? []).map((b) => [...b, null])); }
      else if (look.bare) borrow.push(...look.bare.borrow.map((b) => [...b, null]));
      const tint = cloak ? new THREE.Color(QUALITY[cloak.q ?? 0][1]) : null;
      if (cloak) { want.push(...(look.cloak.own ?? [])); borrow.push(...(look.cloak.borrow ?? []).map((b) => [...b, cloak.q > 0 ? tint : null])); }
      const meshes = await Promise.all(borrow.map(([f, n]) => source(f, n)));
      for (const m of s.extra) m.removeFromParent();
      s.extra = [];
      model.traverse((o) => { if (look.all.includes(o.name)) o.visible = want.includes(o.name); });      // у части фигур одно имя у узла и у самой сетки на кости: прячем все
      model.traverse((o) => {                                  // свой плащ подкрашивается цветом качества
        if (!o.isMesh || !(look.cloak.own ?? []).includes(o.name)) return;
        if (cloak?.q > 0) { if (!o.userData.baseColor) { o.material = o.material.clone(); o.userData.baseColor = o.material.color.clone(); } o.material.color.copy(o.userData.baseColor).lerp(tint, 0.3); }
        else if (o.userData.baseColor) o.material.color.copy(o.userData.baseColor);
      });
      meshes.forEach((list, i) => { for (const src of list) { const m = attach(model, src, borrow[i][2]); if (m) s.extra.push(m); } });
      s.sig = sig;
    } finally { s.busy = false; }
  }
  const tick = () => { apply(P.actor); if (W.pv?.actor) apply(W.pv.actor); };
  setInterval(tick, 330);
  tick();
  const api = { apply, looks: LOOKS };
  W.gearLook = api;
  return api;
}
