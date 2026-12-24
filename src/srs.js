const DAY = 864e5;
export const GRADES = ['Forgot', 'Hard', 'Good', 'Easy'];
/** Next schedule for a card. grade: 0 forgot, 1 hard, 2 good, 3 easy. A simplified SM-2. */
export function schedule(card, grade, now = Date.now()) {
  const { ivl = 0, ease = 2.5, reps = 0, lapses = 0 } = card;
  if (grade === 0) return { ivl: 0, ease: Math.max(1.3, ease - 0.2), reps: 0, lapses: lapses + 1, due: now + 10 * 60e3 };
  const e = Math.max(1.3, ease + [0, -0.15, 0, 0.15][grade]);
  const days = ivl ? Math.max(ivl + 1, Math.round(ivl * [0, 1.2, e, e * 1.3][grade])) : [0, 1, reps ? 3 : 2, 4][grade];
  return { ivl: days, ease: e, reps: reps + 1, lapses, due: now + days * DAY };
}
export const wait = (card, grade) => { const d = schedule(card, grade).ivl; return d ? (d < 60 ? `${d} d` : `${Math.round(d / 30)} mo`) : '10 min'; };
