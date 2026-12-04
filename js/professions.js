// Профессии: выбор ветви у наставника Рагнара после испытания на 10 уровне, вторая и третья ступени —
// у магистра гильдии в гавани Большой земли (поручения prof2 и prof3 в js/mainland-data.js).
// Данные ветвей и умения: js/prof-data.js. Прибавки складывает statsFor (js/game/state.js).
import { PROFS, PROF_SKILLS, PROF_ICONS, profTitle } from './prof-data.js';
import { SKILLS, QUESTS, PROF_LEVELS } from './data.js';
import { ICON_ALIAS } from './icons.js';

Object.assign(ICON_ALIAS, PROF_ICONS);

const statText = { hpPct: 'здоровье', defPct: 'защита', dmgRed: 'снижение урона', area: 'площадь умений', killHp: 'здоровье за убийство', atkPct: 'урон', leech: 'вампиризм',
  crit: 'шанс крита', critMult: 'сила крита', execute: 'добивание', aspd: 'скорость атаки', move: 'скорость бега', dashCd: 'перезарядка кувырка', skillDmg: 'урон умений',
  bossDmg: 'урон по боссам', stunDur: 'длительность оглушения', mpPct: 'мана', cdr: 'перезарядка умений', stunDmg: 'урон по оглушённым', hpRegen: 'восстановление здоровья', buffDur: 'длительность усилений' };
const pct = (k, v) => (k === 'hpRegen' ? `+${(v * 100).toFixed(1)}%/с` : `+${Math.round(v * 100)}%`);
export const modsText = (m) => Object.entries(m).map(([k, v]) => `${statText[k] ?? k} ${pct(k, v)}`).join(', ');

export function initProfessions(W) {
  const { P, ui, sfx, vfx } = W;
  const branches = () => PROFS[P.clsId] ?? {};
  const giveSkill = (id) => {
    if (!id || P.skills.includes(id)) return;
    P.skills.push(id);
    const i = P.bar.indexOf(null); if (i >= 0) P.bar[i] = id;
  };
  function choose(branch) {
    if (P.prof || !branches()[branch]) return;
    P.prof = { branch, rank: 1 };
    const br = branches()[branch];
    giveSkill(br.ranks[0][3]);
    celebrate(`${br.ranks[0][0]}`, `Первая профессия: ${br.ranks[0][0]}. Новое умение: «${SKILLS[br.ranks[0][3]].name}».`);
  }
  function promote(rank) {
    if (!P.prof || P.prof.rank >= rank) return;
    const br = branches()[P.prof.branch];
    P.prof.rank = rank;
    giveSkill(br.ranks[rank - 1][3]);
    celebrate(br.ranks[rank - 1][0], `${rank === 2 ? 'Вторая' : 'Третья'} профессия: ${br.ranks[rank - 1][0]}. Новое умение: «${SKILLS[br.ranks[rank - 1][3]].name}».`);
  }
  function celebrate(title, text) {
    W.recalc(); P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    vfx.pillar(P.pos, 2.2, 20, 0xffd27a, 1.4); vfx.ring(P.pos, 0xffd27a, 0.6, 10, 1);
    sfx.play('talent'); ui.banner(title); ui.log(`<span class="good">${text}</span> Умение уже в быстрой панели, если в ней было место.`);
    W.save(); ui.refresh();
  }
  function levelUpNote(level) {
    if (level === PROF_LEVELS[0]) return ' Наставник Рагнар готов дать испытание профессии. С этого уровня открыта и Большая земля: капитан на площади.';
    if (level === PROF_LEVELS[1]) return ' Магистр гильдии в гавани Большой земли ждёт вас: вторая профессия.';
    if (level === PROF_LEVELS[2]) return ' Высший уровень. Магистр гильдии даст испытание третьей профессии.';
    return null;
  }

  // ----- карточка ветви -----
  const card = (id, br, ctx, pick) => {
    const lines = br.ranks.map((r, i) => `<li${P.prof?.branch === id && P.prof.rank > i ? ' class="got"' : ''}><b>${PROF_LEVELS[i]} ур. · ${r[0]}</b> — ${r[1]}<br><span class="small">${modsText(r[2])} · умение «${PROF_SKILLS[r[3]].name}»</span></li>`).join('');
    const row = ctx.row(`<div class="prof-card" style="--pc:${br.color}"><b>${br.name}</b> <span class="muted small">${br.short}</span><ol>${lines}</ol></div>`, pick ? 'Выбрать этот путь' : null, pick, false);
    row.classList.add('prof-row');
  };

  // У наставника: выбор ветви после испытания
  function mentorBlock(n, ctx) {
    ctx.section('Профессия');
    const trialDone = P.quests.trial?.s === 'done' || P.skills.includes(P.cls.slots[4]);
    if (P.prof) {
      const br = branches()[P.prof.branch], next = P.prof.rank < 3 ? PROF_LEVELS[P.prof.rank] : null;
      ctx.box.appendChild(ctx.el('p', '', `Ваш путь: <b style="color:${br.color}">${br.name}</b>, звание «${profTitle(P)}».${next ? ` Следующая ступень — с ${next} уровня у магистра гильдии в гавани Большой земли.` : ' Пройдены все ступени.'}`));
      card(P.prof.branch, br, ctx);
      return;
    }
    if (!trialDone) {
      ctx.box.appendChild(ctx.el('p', 'muted small', `После испытания профессии (с ${PROF_LEVELS[0]} уровня) вы выберете один из двух путей. Выбор навсегда.`));
      for (const [id, br] of Object.entries(branches())) card(id, br, ctx);
      return;
    }
    ctx.say('Испытание пройдено. Теперь решай, кем станешь. Передумать потом нельзя.');
    for (const [id, br] of Object.entries(branches())) card(id, br, ctx, () => { choose(id); ctx.rerender(); });
  }

  // Магистр гильдии в гавани: вторая и третья ступени
  function masterBlock(n, ctx) {
    const { row, section, box, el } = ctx;
    if (!P.prof) { box.appendChild(el('p', 'muted', 'Сначала выбери путь у наставника Рагнара в Причале Ветров. Без первой профессии гильдия тебя не примет.')); return; }
    section('Профессия');
    const br = branches()[P.prof.branch];
    box.appendChild(el('p', '', `Путь: <b style="color:${br.color}">${br.name}</b> · звание «${profTitle(P)}».`));
    for (const [qid, rank] of [['prof2', 2], ['prof3', 3]]) {
      const q = QUESTS[qid], st = P.quests[qid], r = br.ranks[rank - 1];
      const info = `<b>${q.name}: ${r[0]}</b> <span class="${P.level < q.level ? 'bad' : 'muted'}">с ур. ${q.level}</span><br><span class="small">${q.where}<br>Награда: звание «${r[0]}», ${modsText(r[2])}, умение «${PROF_SKILLS[r[3]].name}»</span>`;
      if (P.prof.rank >= rank) row(info + ' <span class="good small">пройдено</span>');
      else if (P.prof.rank < rank - 1) row(info, 'Нужна прошлая ступень', null, true);
      else if (!st) row(info, 'Принять испытание', () => { W.actions.questAccept(qid); ctx.rerender(); }, P.level < q.level);
      else if (st.s === 'active') row(info, `${st.n}/${q.goal.n}`, null, true);
      else if (st.s === 'ready') row(info, 'Получить звание', () => { W.actions.questClaim(qid); ctx.rerender(); });
    }
    card(P.prof.branch, br, ctx);
  }

  (W.npcRoles ??= {}).mentor_prof = mentorBlock;
  W.npcRoles.master = masterBlock;
  W.prof = { choose, promote, levelUpNote, title: () => profTitle(P), branches };
  return W.prof;
}
