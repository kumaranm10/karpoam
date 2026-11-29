/**
 * Widget "sums": an add and take away game with Singapore money.
 * A $1 coin is one, a $10 note is ten. Carrying = change ten $1 coins for one $10 note.
 * Borrowing = change one $10 note for ten $1 coins. Every picture is drawn from the same numbers as the sum.
 *
 * Levels (each with add, take away, or both):
 *   1  one digit, no carry      e.g. 3 + 4, 7 − 2
 *   2  one digit, carry (make 10) e.g. 7 + 5, 13 − 5
 *   3  two digits, no carry     e.g. 23 + 14, 38 − 15
 *   4  two digits, carry        e.g. 27 + 15, 42 − 15
 *
 * params: { "levels": [1, 2, 3, 4] }  (optional; which levels this lesson plays, default all four)
 */
import './sums.css';
import { h, rnd, shuffle, step, uniq } from '../lib/dom';
import { buzz, cheer, ding, pop } from '../lib/sfx';
import { storyPlayer } from '../lib/story';
import { say, speak } from '../lib/voice';
import type { Mount } from './registry';

export type Level = 1 | 2 | 3 | 4;
export type Op = '+' | '-';
export interface SumQ {
  level: Level;
  op: Op;
  a: number;
  b: number;
}
export const ALL_LEVELS: Level[] = [1, 2, 3, 4];
export const LEVEL_INFO: Record<Level, { example: string; label: string }> = {
  1: { example: '3 + 4', label: 'one digit, no carrying' },
  2: { example: '7 + 5', label: 'one digit, carrying' },
  3: { example: '23 + 14', label: 'two digits, no carrying' },
  4: { example: '27 + 15', label: 'two digits, carrying' },
};
const STARS = 5;

export const answerOf = (q: SumQ) => (q.op === '+' ? q.a + q.b : q.a - q.b);
/** True when the ones need a swap: ten coins → a note (add), or a note → ten coins (take away). */
export const needsSwap = (q: SumQ) => (q.op === '+' ? (q.a % 10) + (q.b % 10) >= 10 : q.a % 10 < q.b % 10);

/** One random question for a level. Answers are always 1–99. */
export function makeQ(level: Level, op: Op): SumQ {
  if (level === 1) {
    if (op === '+') {
      const a = rnd(1, 8);
      return { level, op, a, b: rnd(1, 9 - a) };
    }
    const a = rnd(2, 9);
    return { level, op, a, b: rnd(1, a - 1) };
  }
  if (level === 2) {
    if (op === '+') {
      const a = rnd(1, 9);
      return { level, op, a, b: rnd(Math.max(1, 10 - a), 9) };
    }
    const a = rnd(10, 18);
    return { level, op, a, b: rnd((a % 10) + 1, 9) };
  }
  if (level === 3) {
    for (;;) {
      if (op === '+') {
        const at = rnd(1, 8),
          bt = rnd(1, 9 - at),
          ao = rnd(0, 9),
          bo = rnd(0, 9 - ao);
        if (ao + bo === 0) continue;
        return { level, op, a: at * 10 + ao, b: bt * 10 + bo };
      }
      const at = rnd(1, 9),
        bt = rnd(1, at),
        ao = rnd(1, 9),
        bo = rnd(0, ao);
      if (at === bt && ao === bo) continue;
      return { level, op, a: at * 10 + ao, b: bt * 10 + bo };
    }
  }
  if (op === '+') {
    const ao = rnd(1, 9),
      bo = rnd(10 - ao, 9),
      at = rnd(1, 7),
      bt = rnd(1, 8 - at);
    return { level, op, a: at * 10 + ao, b: bt * 10 + bo };
  }
  const bo = rnd(1, 9),
    ao = rnd(0, bo - 1),
    at = rnd(2, 9),
    bt = rnd(1, at - 1);
  return { level, op, a: at * 10 + ao, b: bt * 10 + bo };
}

/** Three answers to tap: the right one plus two likely mistakes. Exactly one is right. */
export function optionsFor(q: SumQ): number[] {
  const c = answerOf(q),
    ao = q.a % 10,
    bo = q.b % 10;
  const likely: number[] = [];
  if (q.op === '+' && needsSwap(q)) likely.push(c - 10);
  if (q.op === '-' && needsSwap(q)) likely.push(Math.floor(q.a / 10) * 10 - Math.floor(q.b / 10) * 10 + (bo - ao));
  const near = shuffle([c + 1, c - 1, c + 2, c - 2, c + 10, c - 10]);
  const ok = (v: number) => v >= 1 && v <= 99 && v !== c;
  const wrong = uniq([...likely, ...near].filter(ok)).slice(0, 2);
  for (let v = c + 3; wrong.length < 2; v++) if (ok(v) && !wrong.includes(v)) wrong.push(v);
  return shuffle([c, ...wrong]);
}

/** The reason, one short sentence per line (Singapore methods: make 10, ones then tens, change a ten). */
export function explain(q: SumQ): string[] {
  const { a, b } = q,
    c = answerOf(q);
  const at = Math.floor(a / 10),
    ao = a % 10,
    bt = Math.floor(b / 10),
    bo = b % 10;
  const sum = `So ${a} ${q.op === '+' ? '+' : '−'} ${b} = ${c}.`;
  if (q.op === '+') {
    if (q.level === 1) return [`${a} coins and ${b} coins make ${c} coins.`];
    if (q.level === 2) {
      const x = Math.max(a, b),
        y = Math.min(a, b),
        k = 10 - x;
      if (y === k) return [`${x} and ${y} make 10.`, sum];
      return [`Break ${y} into ${k} and ${y - k}.`, `${x} + ${k} = 10. 10 + ${y - k} = ${c}.`];
    }
    if (q.level === 3) return [`Ones: ${ao} + ${bo} = ${ao + bo}.`, `Tens: ${at} + ${bt} = ${at + bt}.`, sum];
    return [`Ones: ${ao} + ${bo} = ${ao + bo}.`, 'Ten $1 coins make one $10 note.', `Tens: ${at} + ${bt} + 1 = ${at + bt + 1}.`, sum];
  }
  if (q.level === 1) return [`Take away ${b} coins. ${c} coins are left.`];
  if (q.level === 2) return ['Change the $10 note for ten $1 coins.', `${a} coins take away ${b} leaves ${c}.`];
  if (q.level === 3) return [`Ones: ${ao} − ${bo} = ${ao - bo}.`, `Tens: ${at} − ${bt} = ${at - bt}.`, sum];
  return [
    'Not enough coins? Change a $10 note for ten $1 coins.',
    `Ones: ${ao + 10} − ${bo} = ${ao + 10 - bo}.`,
    `Tens: ${at - 1} − ${bt} = ${at - 1 - bt}.`,
    sum,
  ];
}

/** Text for the voice: signs as words. */
export const spoken = (s: string) =>
  s
    .replace(/ − /g, ' minus ')
    .replace(/ \+ /g, ' plus ')
    .replace(/ = /g, ' is ')
    .replace(/\$(\d+) (note|coin)/g, '$1 dollar $2')
    .replace(/\$1(?!\d)/g, '1 dollar')
    .replace(/\$(\d+)/g, '$1 dollars');
const sign = (op: Op) => (op === '+' ? '+' : '−');
const eqText = (q: SumQ, ans = '?') => `${q.a} ${sign(q.op)} ${q.b} = ${ans}`;

interface MoneyOpts {
  /** Cross out this many notes / coins (taken away). */
  crossT?: number;
  crossO?: number;
  /** Put a ring round the first ten coins (they will be changed for a note). */
  ring?: boolean;
  cls?: string;
}
/** Notes and coins, drawn one element per note/coin so they can be counted. Text is in CSS, not the DOM. */
export function moneyHTML(t: number, o: number, opts: MoneyOpts = {}): string {
  const crossT = opts.crossT ?? 0,
    crossO = opts.crossO ?? 0;
  const notes = Array.from({ length: t }, (_, i) => `<span class="su-note${i >= t - crossT ? ' su-x' : ''}"></span>`).join('');
  const coin = (i: number) => `<span class="su-coin${i >= o - crossO ? ' su-x' : ''}"></span>`;
  const fives: string[] = [];
  for (let k = 0; k < o; k += 5) fives.push(`<span class="su-five">${Array.from({ length: Math.min(5, o - k) }, (_, j) => coin(k + j)).join('')}</span>`);
  const ringed = opts.ring && o >= 10 ? `<span class="su-ten">${fives.slice(0, 2).join('')}</span>${fives.slice(2).join('')}` : fives.join('');
  const left = t - crossT,
    leftO = o - crossO;
  const label =
    `${t} ten-dollar ${t === 1 ? 'note' : 'notes'} and ${o} one-dollar ${o === 1 ? 'coin' : 'coins'}` +
    (crossT || crossO
      ? `; ${crossT} ${crossT === 1 ? 'note' : 'notes'} and ${crossO} ${crossO === 1 ? 'coin' : 'coins'} taken away, ${left * 10 + leftO} dollars left`
      : '');
  return `<div class="su-money${opts.cls ? ` ${opts.cls}` : ''}" role="img" aria-label="${label}">${notes ? `<span class="su-notes">${notes}</span>` : ''}${ringed ? `<span class="su-coins">${ringed}</span>` : ''}</div>`;
}

const digits = (n: number) => [Math.floor(n / 10), n % 10] as const;
/** The question picture: both amounts for add, the starting amount for take away. */
export function askHTML(q: SumQ): string {
  const [at, ao] = digits(q.a),
    [bt, bo] = digits(q.b);
  if (q.op === '+') return `<div class="su-row">${moneyHTML(at, ao)}<span class="su-sign" aria-hidden="true">+</span>${moneyHTML(bt, bo)}</div>`;
  return `<div class="su-row">${moneyHTML(at, ao)}</div>`;
}
/** The worked picture shown after an answer. What is not crossed out always adds up to the answer. */
export function workHTML(q: SumQ): string {
  const [at, ao] = digits(q.a),
    [bt, bo] = digits(q.b);
  if (q.op === '+') {
    const together = moneyHTML(at + bt, ao + bo, { ring: needsSwap(q) });
    if (!needsSwap(q)) return `<div class="su-row">${together}</div>`;
    const [ct, co] = digits(answerOf(q));
    return `<div class="su-row">${together}<span class="su-sign" aria-hidden="true">→</span>${moneyHTML(ct, co)}</div>`;
  }
  if (!needsSwap(q)) return `<div class="su-row">${moneyHTML(at, ao, { crossT: bt, crossO: bo })}</div>`;
  return `<div class="su-row">${moneyHTML(at, ao, { cls: 'su-before' })}<span class="su-sign" aria-hidden="true">→</span>${moneyHTML(at - 1, ao + 10, { crossT: bt, crossO: bo })}</div>`;
}

const mount: Mount = (root, params) => {
  const levels: Level[] = Array.isArray(params.levels) ? ALL_LEVELS.filter((l) => (params.levels as unknown[]).includes(l)) : [...ALL_LEVELS];
  if (!levels.length) levels.push(...ALL_LEVELS);
  const has = (l: Level) => levels.includes(l);

  /* ---------- 1. See ---------- */
  const s1 = step(root, 1, 'See: add and take away with money');
  const sc = h('div', { class: 'scene' });
  const sSay = h('div', { class: 'say', 'aria-live': 'polite' });
  const sPic = h('div', { class: 'su-pic' });
  const sEq = h('div', { class: 'su-eq' });
  sc.append(sSay, sPic, sEq);
  s1.append(sc);
  const show = (pic: string, eq = '') => {
    sPic.innerHTML = pic;
    sEq.textContent = eq;
  };
  const worked = (q: SumQ, text: string) => ({
    text,
    enter: () => show(workHTML(q), eqText(q, String(answerOf(q)))),
    play: async (alive: () => boolean) => {
      show(askHTML(q), eqText(q));
      await speak(spoken(`${eqText(q).replace(' = ?', '')}.`));
      if (!alive()) return;
      show(workHTML(q), eqText(q, String(answerOf(q))));
      for (const line of explain(q)) {
        await speak(spoken(line));
        if (!alive()) return;
      }
    },
  });
  const COUNT = 4;
  const q1: SumQ = { level: 1, op: '+', a: 4, b: 3 },
    q2: SumQ = { level: 1, op: '-', a: 7, b: 2 },
    q3: SumQ = { level: 2, op: '+', a: 7, b: 5 },
    q4: SumQ = { level: 2, op: '-', a: 13, b: 5 },
    q5: SumQ = { level: 3, op: '+', a: 24, b: 13 },
    q6: SumQ = { level: 4, op: '+', a: 27, b: 15 },
    q7: SumQ = { level: 4, op: '-', a: 42, b: 15 };
  const screens = [
    {
      lv: [1, 2, 3, 4],
      s: {
        text: 'Each coin is <b>$1</b>. Let’s count!',
        enter: () => show(moneyHTML(0, COUNT), `$${COUNT}`),
        play: async (alive: () => boolean) => {
          await speak('Each coin is one dollar. Let’s count!');
          for (let n = 1; n <= COUNT; n++) {
            if (!alive()) return;
            show(moneyHTML(0, n), `$${n}`);
            pop();
            await speak(String(n));
          }
        },
      },
    },
    { lv: [1], s: worked(q1, `<b>${q1.a}</b> coins and <b>${q1.b}</b> more make <b>${answerOf(q1)}</b>.`) },
    { lv: [1], s: worked(q2, `Take away <b>${q2.b}</b> coins. <b>${answerOf(q2)}</b> are left.`) },
    {
      lv: [2, 4],
      s: {
        text: 'Ten <b>$1</b> coins change for one <b>$10</b> note.',
        enter: () =>
          show(
            `<div class="su-row">${moneyHTML(0, 10, { ring: true })}<span class="su-sign" aria-hidden="true">→</span>${moneyHTML(1, 0)}</div>`,
            '10 ones = 1 ten',
          ),
        play: async () => {
          await speak('Ten one dollar coins change for one ten dollar note. Ten ones make one ten.');
        },
      },
    },
    { lv: [2], s: worked(q3, `${q3.a} + ${q3.b}: make <b>10</b> first, then add the rest.`) },
    { lv: [2], s: worked(q4, `${q4.a} − ${q4.b}: change the <b>$10</b> note for coins.`) },
    { lv: [3], s: worked(q5, 'Big numbers: add the <b>coins</b>, then the <b>notes</b>.') },
    { lv: [4], s: worked(q6, 'Ten coins or more? Change ten coins for a <b>note</b>.') },
    { lv: [4], s: worked(q7, 'Not enough coins? Change a <b>note</b> for ten coins.') },
    {
      lv: [1, 2, 3, 4],
      s: {
        text: 'Your turn! Play the game below. 👇',
        enter: () => show(`<div class="su-row">${moneyHTML(1, 5)}</div>`),
        play: async () => {
          await speak('Your turn! Play the game below.');
        },
      },
    },
  ];
  storyPlayer(
    s1,
    sSay,
    screens.filter((x) => x.lv.some((l) => has(l as Level))).map((x) => x.s),
  );

  /* ---------- 2. Try: the game ---------- */
  const s2 = step(root, 2, 'Try: play the game');
  const lvRow = h('div', { class: 'su-levels', role: 'group', 'aria-label': 'Choose a level' });
  levels.forEach((l) => {
    lvRow.append(
      h(
        'button',
        { class: 'su-lvl', type: 'button', 'data-l': l, 'aria-label': `Level ${l}: ${LEVEL_INFO[l].label}` },
        `<span class="su-lvl-ex">${LEVEL_INFO[l].example}</span><span class="su-lvl-n">Level ${l}</span>`,
      ),
    );
  });
  const opRow = h('div', { class: 'su-ops', role: 'group', 'aria-label': 'Add or take away' });
  for (const [m, label] of [
    ['+', '➕ Add'],
    ['-', '➖ Take away'],
    ['mix', '🔀 Both'],
  ] as const)
    opRow.append(h('button', { class: 'su-op', type: 'button', 'data-m': m }, label));
  const sc2 = h('div', { class: 'scene' });
  const tStars = h('div', { class: 'su-stars', role: 'img' });
  const tEq = h('div', { class: 'su-eq su-eq-big', 'aria-live': 'polite' });
  const tPic = h('div', { class: 'su-pic' });
  const tOpts = h('div', { class: 'qopts' });
  const tFb = h('div', { class: 'qfb', 'aria-live': 'polite' });
  const tWhy = h('div', { class: 'su-why' });
  const tWork = h('div', { class: 'su-pic' });
  sc2.append(tStars, tEq, tPic, tOpts, tFb, tWhy, tWork);
  const tNext = h('button', { class: 'btn go', type: 'button' }, 'Next ▶');
  const ctl2 = h('div', { class: 'ctl' });
  ctl2.append(tNext);
  s2.append(lvRow, opRow, sc2, ctl2);

  let level: Level = levels[0],
    mode: Op | 'mix' = '+',
    stars = 0,
    wrongs = 0,
    solved = false,
    touched = false,
    tq: SumQ = makeQ(level, '+'),
    tChoices: number[] = [];
  const pickOp = (): Op => (mode === 'mix' ? (Math.random() < 0.5 ? '+' : '-') : mode);
  const askSay = (q: SumQ) => `What is ${spoken(eqText(q).replace(' = ?', ''))}?`;
  function drawStars() {
    tStars.innerHTML = Array.from({ length: STARS }, (_, i) => `<span class="su-star${i < stars ? ' on' : ''}">${i < stars ? '★' : '☆'}</span>`).join('');
    tStars.setAttribute('aria-label', `${stars} of ${STARS} stars`);
  }
  function drawButtons() {
    for (const b of lvRow.querySelectorAll<HTMLButtonElement>('.su-lvl')) b.setAttribute('aria-pressed', String(Number(b.dataset.l) === level));
    for (const b of opRow.querySelectorAll<HTMLButtonElement>('.su-op')) b.setAttribute('aria-pressed', String(b.dataset.m === mode));
  }
  function newTry(talk: boolean) {
    const prev = tq;
    do tq = makeQ(level, pickOp());
    while (tq.a === prev.a && tq.b === prev.b && tq.op === prev.op);
    tChoices = optionsFor(tq);
    wrongs = 0;
    solved = false;
    tEq.textContent = eqText(tq);
    tPic.innerHTML = askHTML(tq);
    tOpts.innerHTML = '';
    tChoices.forEach((v, i) => {
      tOpts.append(h('button', { class: 'qopt', type: 'button', 'data-i': i }, `${v}<span class="qc"></span>`));
    });
    tFb.textContent = '';
    tFb.className = 'qfb';
    tWhy.innerHTML = '';
    tWork.innerHTML = '';
    tNext.disabled = true;
    tNext.textContent = 'Next ▶';
    drawStars();
    drawButtons();
    if (talk) say(askSay(tq));
  }
  tOpts.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button.qopt') as HTMLButtonElement | null;
    if (!b || solved) return;
    touched = true;
    const v = tChoices[Number(b.dataset.i)],
      c = answerOf(tq),
      lines = explain(tq);
    tWhy.innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
    tWork.innerHTML = workHTML(tq);
    if (v !== c) {
      wrongs++;
      b.disabled = true;
      b.classList.add('wrong');
      b.querySelector('.qc')!.textContent = '✗';
      buzz();
      tFb.textContent = `Not quite. ${v} is not right. Look at the money.`;
      tFb.className = 'qfb no';
      say(`Not quite. ${lines.map(spoken).join(' ')}`);
      return;
    }
    solved = true;
    b.classList.add('right');
    b.querySelector('.qc')!.textContent = '✓';
    for (const o of tOpts.querySelectorAll<HTMLButtonElement>('.qopt')) o.disabled = true;
    tEq.textContent = eqText(tq, String(c));
    if (wrongs === 0) stars = Math.min(STARS, stars + 1);
    drawStars();
    tNext.disabled = false;
    tFb.className = 'qfb ok';
    if (stars >= STARS) {
      cheer();
      const nextL = levels[levels.indexOf(level) + 1];
      tFb.textContent = `🎉 Level ${level} done! 5 stars!`;
      tNext.textContent = nextL ? `Level ${nextL} ▶` : 'Play again ↺';
      say(`Yes! ${spoken(eqText(tq, String(c)))}. Level ${level} done! Five stars!`);
    } else {
      ding();
      tFb.textContent = `🎉 Yes! ${eqText(tq, String(c))}`;
      say(`Yes! ${spoken(eqText(tq, String(c)))}.`);
    }
  });
  tNext.addEventListener('click', () => {
    touched = true;
    if (stars >= STARS) {
      const nextL = levels[levels.indexOf(level) + 1];
      if (nextL) level = nextL;
      stars = 0;
    }
    newTry(true);
  });
  lvRow.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button.su-lvl') as HTMLButtonElement | null;
    if (!b) return;
    touched = true;
    level = Number(b.dataset.l) as Level;
    stars = 0;
    newTry(true);
  });
  opRow.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button.su-op') as HTMLButtonElement | null;
    if (!b) return;
    touched = true;
    mode = b.dataset.m as Op | 'mix';
    stars = 0;
    newTry(true);
  });
  newTry(false);

  /* ---------- 3. Check: quiz ---------- */
  const s3 = step(root, 3, 'Check: money quiz');
  const qText = h('div', { class: 'qtext' });
  const qPic = h('div', { class: 'su-pic' });
  const qOpts = h('div', { class: 'qopts' });
  const qFb = h('div', { class: 'qfb', 'aria-live': 'polite' });
  const qWhy = h('div', { class: 'su-why' });
  const qWork = h('div', { class: 'su-pic' });
  const qScore = h('span', { class: 'score' }, '0 of 0 right');
  const qNext = h('button', { class: 'btn go', type: 'button' }, 'Next question');
  const ctl3 = h('div', { class: 'ctl' });
  ctl3.append(qScore, qNext);
  s3.append(qText, qPic, qOpts, qFb, qWhy, qWork, ctl3);
  let right = 0,
    asked = 0,
    story = false,
    cq: SumQ = makeQ(levels[0], '+'),
    cChoices: number[] = [];
  const storyText = (q: SumQ) =>
    q.op === '+' ? `You have $${q.a}. Grandma gives you $${q.b}. How much now?` : `You have $${q.a}. You buy a toy for $${q.b}. How much is left?`;
  function newQ() {
    cq = makeQ(levels[rnd(0, levels.length - 1)], Math.random() < 0.5 ? '+' : '-');
    cChoices = optionsFor(cq);
    story = Math.random() < 0.5;
    qText.textContent = story ? storyText(cq) : eqText(cq);
    qPic.innerHTML = askHTML(cq);
    qOpts.innerHTML = '';
    cChoices.forEach((v, i) => {
      const b = h('button', { class: 'qopt', type: 'button', 'data-v': v }, `${story ? '$' : ''}${v}<span class="qc"></span>`);
      b.addEventListener('click', () => answer(i));
      qOpts.append(b);
    });
    qFb.textContent = '';
    qFb.className = 'qfb';
    qWhy.innerHTML = '';
    qWork.innerHTML = '';
    if (touched) say(story ? spoken(storyText(cq)) : askSay(cq));
  }
  function answer(i: number) {
    touched = true;
    asked++;
    const c = answerOf(cq),
      ok = cChoices[i] === c,
      lines = explain(cq);
    ([...qOpts.children] as HTMLButtonElement[]).forEach((b, j) => {
      b.disabled = true;
      const r = cChoices[j] === c;
      b.classList.add(r ? 'right' : 'wrong');
      b.querySelector('.qc')!.textContent = r ? '✓' : '✗';
    });
    const unit = story ? '$' : '';
    qFb.textContent = ok ? `🎉 Yes! ${unit}${c}.` : `Not quite. The answer is ${unit}${c}.`;
    qFb.className = `qfb ${ok ? 'ok' : 'no'}`;
    qWhy.innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
    qWork.innerHTML = workHTML(cq);
    if (ok) {
      right++;
      ding();
    } else buzz();
    qScore.textContent = `${right} of ${asked} right`;
    say(`${ok ? 'Yes!' : 'Not quite.'} ${lines.map(spoken).join(' ')}`);
  }
  qNext.addEventListener('click', () => {
    touched = true;
    newQ();
  });
  newQ();
};
export default mount;
