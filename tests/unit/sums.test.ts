import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mount, {
  ALL_LEVELS,
  answerOf,
  explain,
  type Level,
  makeQ,
  moneyHTML,
  needsSwap,
  type Op,
  optionsFor,
  type SumQ,
  spoken,
  workHTML,
} from '../../src/widgets/sums';
import { btn, click, mountRoot, steps } from './helpers';

const voice = vi.hoisted(() => ({ said: [] as string[] }));
vi.mock('../../src/lib/voice', () => ({
  speak: (text: string) => {
    voice.said.push(text);
    return Promise.resolve();
  },
  say: (text: string) => {
    voice.said.push(text);
  },
  hush: () => {},
  soundOn: () => false,
}));

/** Value of a money picture: $10 per note, $1 per coin. `left` = only what is not crossed out. */
const money = (el: Element, left = false) => {
  const x = left ? ':not(.su-x)' : '';
  return el.querySelectorAll(`.su-note${x}`).length * 10 + el.querySelectorAll(`.su-coin${x}`).length;
};
const pics = (el: Element) => [...el.querySelectorAll('.su-money')];
const box = document.createElement('div');
const html = (s: string) => {
  box.innerHTML = s;
  return box;
};
const OPS: Op[] = ['+', '-'];

describe('sums: question maker', () => {
  it('every level keeps its rules over 200 questions each', () => {
    for (const level of ALL_LEVELS)
      for (const op of OPS)
        for (let i = 0; i < 200; i++) {
          const q = makeQ(level, op);
          const c = answerOf(q);
          expect(c, `${q.a} ${op} ${q.b}`).toBeGreaterThanOrEqual(1);
          expect(c).toBeLessThanOrEqual(99);
          expect(needsSwap(q), `${q.a} ${op} ${q.b} at level ${level}`).toBe(level === 2 || level === 4);
          if (level === 1) expect(Math.max(q.a, q.b, c)).toBeLessThanOrEqual(9);
          if (level === 2) expect(q.b).toBeLessThanOrEqual(9);
          if (level === 2) expect(op === '+' ? q.a : c).toBeLessThanOrEqual(9);
          if (level >= 3) expect(Math.min(q.a, q.b)).toBeGreaterThanOrEqual(10);
        }
  });

  it('options: exactly one right answer, three different whole numbers (200 per level and sign)', () => {
    for (const level of ALL_LEVELS)
      for (const op of OPS)
        for (let i = 0; i < 200; i++) {
          const q = makeQ(level, op);
          const o = optionsFor(q);
          expect(o).toHaveLength(3);
          expect(new Set(o).size).toBe(3);
          expect(o.filter((v) => v === answerOf(q))).toHaveLength(1);
          for (const v of o) expect(Number.isInteger(v) && v >= 1 && v <= 99).toBe(true);
        }
  });

  it('pictures: the money drawn always matches the numbers in the sum', () => {
    for (const level of ALL_LEVELS)
      for (const op of OPS)
        for (let i = 0; i < 200; i++) {
          const q = makeQ(level, op);
          const work = pics(html(workHTML(q)));
          if (op === '+') {
            expect(money(work[0])).toBe(answerOf(q));
            if (needsSwap(q)) {
              expect(work[0].querySelectorAll('.su-ten .su-coin')).toHaveLength(10);
              expect(money(work[1])).toBe(answerOf(q));
              expect(work[1].querySelectorAll('.su-coin').length).toBeLessThan(10);
            }
          } else {
            const last = work[work.length - 1];
            expect(money(work[0])).toBe(q.a);
            expect(money(last)).toBe(q.a);
            expect(money(last, true)).toBe(answerOf(q));
            expect(money(last) - money(last, true)).toBe(q.b);
          }
        }
  });

  it('explains with short sentences and the right numbers', () => {
    const cases: [SumQ, string][] = [
      [{ level: 1, op: '+', a: 4, b: 3 }, '4 coins and 3 coins make 7 coins.'],
      [{ level: 2, op: '+', a: 8, b: 5 }, '8 + 2 = 10. 10 + 3 = 13.'],
      [{ level: 2, op: '+', a: 3, b: 7 }, '7 and 3 make 10.'],
      [{ level: 2, op: '-', a: 13, b: 5 }, '13 coins take away 5 leaves 8.'],
      [{ level: 3, op: '-', a: 38, b: 15 }, 'Tens: 3 − 1 = 2.'],
      [{ level: 4, op: '+', a: 27, b: 15 }, 'Tens: 2 + 1 + 1 = 4.'],
      [{ level: 4, op: '-', a: 42, b: 15 }, 'Ones: 12 − 5 = 7.'],
    ];
    for (const [q, line] of cases) expect(explain(q)).toContain(line);
    for (const level of ALL_LEVELS)
      for (const op of OPS)
        for (let i = 0; i < 50; i++) for (const s of explain(makeQ(level as Level, op))) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(12);
  });

  it('speaks signs and money as words', () => {
    expect(spoken('27 + 15 = 42')).toBe('27 plus 15 is 42');
    expect(spoken('13 − 5 = 8')).toBe('13 minus 5 is 8');
    expect(spoken('Change the $10 note for ten $1 coins.')).toBe('Change the 10 dollar note for ten 1 dollar coins.');
    expect(spoken('You have $27. You buy a toy for $1.')).toBe('You have 27 dollars. You buy a toy for 1 dollar.');
  });

  it('crossed-out money is described for screen readers', () => {
    const el = html(moneyHTML(2, 3, { crossT: 1, crossO: 1 })).firstElementChild!;
    expect(el.getAttribute('aria-label')).toContain('12 dollars left');
  });
});

describe('sums widget', () => {
  let root: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    voice.said = [];
    root = mountRoot();
    mount(root, {}, { lang: 'en', title: 'Add and take away' });
  });
  afterEach(() => vi.useRealTimers());

  it('has See, Try and Check steps', () => {
    expect(steps(root)).toHaveLength(3);
  });

  it('see: every screen shows money that matches its sum', async () => {
    const s = steps(root)[0];
    click(btn(s, 'Start'));
    await vi.runAllTimersAsync();
    const seen: string[] = [];
    for (let i = 0; i < 9; i++) {
      const eq = s.querySelector('.su-eq')!.textContent!;
      const m = eq.match(/^(\d+) ([+−]) (\d+) = (\d+)$/);
      if (m) {
        const [a, op, b, c] = [Number(m[1]), m[2], Number(m[3]), Number(m[4])];
        expect(c).toBe(op === '+' ? a + b : a - b);
        const p = pics(s.querySelector('.su-pic')!);
        expect(money(p[p.length - 1], true)).toBe(c);
        seen.push(eq);
      }
      click(btn(s, 'Next'));
      await vi.runAllTimersAsync();
    }
    expect(seen).toEqual(['4 + 3 = 7', '7 − 2 = 5', '7 + 5 = 12', '13 − 5 = 8', '24 + 13 = 37', '27 + 15 = 42', '42 − 15 = 27']);
  });

  it('see: only shows the screens for the lesson’s levels', () => {
    const r = mountRoot();
    mount(r, { levels: [3] }, { lang: 'en', title: 'x' });
    expect(r.querySelectorAll('.dots span')).toHaveLength(3);
    expect(r.querySelectorAll('.su-lvl')).toHaveLength(1);
    const r2 = mountRoot();
    mount(r2, { levels: [] }, { lang: 'en', title: 'x' });
    expect(r2.querySelectorAll('.su-lvl')).toHaveLength(4);
  });

  const tryParts = () => {
    const t = steps(root)[1];
    const [a, op, b] = t.querySelector('.su-eq')!.textContent!.split(' ');
    const c = op === '+' ? Number(a) + Number(b) : Number(a) - Number(b);
    const opts = [...t.querySelectorAll<HTMLButtonElement>('.qopt')];
    return { t, op, a: Number(a), b: Number(b), c, opts, good: opts.find((o) => Number.parseInt(o.textContent!, 10) === c)! };
  };

  it('try: question picture matches, one right button, wrong answers explain', () => {
    for (let i = 0; i < 40; i++) {
      const { t, op, a, b, c, opts, good } = tryParts();
      const p = pics(t.querySelector('.su-pic')!);
      expect(money(p[0])).toBe(a);
      if (op === '+') expect(money(p[1])).toBe(b);
      expect(opts.filter((o) => Number.parseInt(o.textContent!, 10) === c)).toHaveLength(1);
      const bad = opts.find((o) => o !== good)!;
      click(bad);
      expect(t.querySelector('.qfb')!.textContent).toContain('Not quite');
      expect(t.querySelector('.su-why')!.textContent!.length).toBeGreaterThan(5);
      expect(bad.disabled).toBe(true);
      click(good);
      expect(t.querySelector('.qfb')!.textContent).toContain(`= ${c}`);
      click(btn(t, 'Next'));
    }
    expect(steps(root)[1].querySelectorAll('.su-star.on')).toHaveLength(0);
  });

  it('try: 5 right first time fills the stars and moves up a level', () => {
    for (let i = 0; i < 5; i++) {
      const { t, good } = tryParts();
      click(good);
      expect(t.querySelectorAll('.su-star.on')).toHaveLength(i + 1);
      if (i < 4) click(btn(t, 'Next'));
    }
    const t = steps(root)[1];
    expect(t.querySelector('.qfb')!.textContent).toContain('Level 1 done');
    click(btn(t, 'Level 2'));
    expect(t.querySelector('.su-lvl[aria-pressed="true"]')!.getAttribute('data-l')).toBe('2');
    expect(t.querySelectorAll('.su-star.on')).toHaveLength(0);
  });

  it('try: level and add/take away buttons change the questions', () => {
    const t = steps(root)[1];
    const go = () => click(t.querySelector('.ctl .btn.go'));
    click(t.querySelector('.su-lvl[data-l="4"]'));
    click(t.querySelector('.su-op[data-m="-"]'));
    for (let i = 0; i < 20; i++) {
      const { op, a, b, good } = tryParts();
      expect(op).toBe('−');
      expect(needsSwap({ level: 4, op: '-', a, b })).toBe(true);
      click(t.querySelector('.su-op[data-m="-"]'));
      click(tryParts().good);
      expect(good.isConnected).toBe(false);
    }
    click(t.querySelector('.su-op[data-m="mix"]'));
    const ops = new Set<string>();
    for (let i = 0; i < 40; i++) {
      ops.add(tryParts().op);
      click(t.querySelector('.su-op[data-m="mix"]'));
    }
    expect(ops).toEqual(new Set(['+', '−']));
    for (let i = 0; i < 5; i++) {
      click(tryParts().good);
      if (i < 4) go();
    }
    expect(btn(t, 'Play again')).toBeTruthy();
    go();
    expect(t.querySelector('.su-lvl[aria-pressed="true"]')!.getAttribute('data-l')).toBe('4');
    expect(t.querySelectorAll('.su-star.on')).toHaveLength(0);
  });

  it('check: every question has exactly one right answer and explains it (200 questions)', () => {
    const c = steps(root)[2];
    for (let q = 0; q < 200; q++) {
      click(btn(c, 'Next question'));
      const text = c.querySelector('.qtext')!.textContent!;
      const nums = text.match(/\d+/g)!.map(Number);
      const sub = text.includes('−') || text.includes('left');
      const want = sub ? nums[0] - nums[1] : nums[0] + nums[1];
      const p = pics(c.querySelector('.su-pic')!);
      expect(money(p[0])).toBe(nums[0]);
      const opts = [...c.querySelectorAll<HTMLButtonElement>('.qopt')];
      expect(opts.filter((o) => Number(o.dataset.v) === want)).toHaveLength(1);
      click(opts[q % 3]);
      expect(c.querySelector('.qfb')!.className).toMatch(/qfb (ok|no)/);
      expect(c.querySelector('.su-why')!.textContent).toContain(String(want));
      expect(c.querySelectorAll('.su-work, .su-pic .su-money').length).toBeGreaterThan(0);
    }
    expect(c.querySelector('.score')!.textContent).toMatch(/of 200 right/);
  });
});
