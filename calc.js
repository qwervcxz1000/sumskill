const floor = (x) => Math.floor(x + 1e-8);
const effects = [
  "バトルリタニー",
  "連環計",
  "バトルボイス",
  "攻めのタンゴ",
  "薬",
];
const defaults = [152, 5646, 2350, 3399, 1872, 550, 0, 1, 0, 0.82];
function speed(ms, ss, haste = 0) {
  return floor(
    (floor((ms * (1000 - floor((130 * (ss - 420)) / 2780))) / 1000) *
      (100 - haste)) /
      1000,
  );
}
function damage(p, s, hammer, active, petRace = null) {
  const [wd, int, det, crit, dh, , pt, , med] = s;
  const potion = active[4] ? med : 0;
  // Lv100 base INT: player 506 + race, pet 440. Apply scalar after potion.
  const main = petRace === null
    ? floor(int * (100 + pt) / 100) + potion
    : floor((int - 66 - petRace + potion) * 88 / 100);
  const ap = 100 + floor((237 * (main - 440)) / 440);
  const determination =
    1000 +
    floor((140 * (det - 440)) / 2780) +
    (hammer ? floor((140 * (dh - 420)) / 2780) : 0);
  const base = floor(
    floor(
      (floor(((wd + (petRace === null ? 50 : 44)) * p) / 100) * floor((ap * determination) / 1000)) / 100,
    ) * 1.3,
  );
  const step = floor((200 * (crit - 420)) / 2780);
  const cm = (1400 + step) / 1000;
  const cb = (+active[0] + +active[1] + 2 * active[3]) / 10,
    db = (+active[2] + +active[3]) / 5;
  const c = hammer ? 1 : Math.min(1, (50 + step) / 1000 + cb);
  const d = hammer
    ? 1
    : Math.min(1, floor((550 * (dh - 420)) / 2780) / 1000 + db);
  let hit = floor(base * cm);
  if (hammer) hit = floor((hit * floor(1000 * (1 + cb * (cm - 1)))) / 1000);
  let both = floor(hit * 1.25);
  if (hammer) both = floor((both * floor(1000 * (1 + 0.25 * db))) / 1000);
  return {
    base,
    c,
    d,
    cm,
    hit,
    both,
    mean:
      (1 - c) * ((1 - d) * base + d * floor(base * 1.25)) +
      c * ((1 - d) * hit + d * both),
  };
}
function petRatio(s, race, active = [], potency = 400) {
  return damage(potency, s, false, active, race).base /
    damage(potency, s, false, active).base;
}
function simulate({ stats: s, seq, buffs, autoPet, race = 0 }) {
  let gcd = 0,
    free = 0,
    light = -2000,
    total = 0,
    power = 0;
  const rows = seq.map((id) => {
    const auto = [4, 10, 16].includes(id);
    const pet = auto || [7, 13, 18, 20, 24, 29].includes(id);
    const weave = auto || [6, 7, 12, 13, 18, 22].includes(id) || id >= 34;
    const start = weave ? free : Math.max(gcd, free);
    if (id === 37) light = start;
    const slip = id === 26 || id === 27,
      ruby = id === 30 || id === 33;
    const duration = weave
      ? 0
      : speed(
          slip ? 3500 : ruby ? 3000 : [25, 28].includes(id) ? 1500 : 2500,
          s[5],
        );
    const cast = speed(
      slip ? 3000 : ruby ? 2800 : [0, 2].includes(id) ? 1500 : 0,
      s[5],
    );
    const at = start + cast;
    if (!auto) free = at + (cast ? 0 : 60);
    if (!weave) gcd = start + duration;
    const boost = at < light + 2000;
    const active = buffs.map(
      ([on, t], i) =>
        on && at >= t * 100 && at < t * 100 + (i === 4 ? 3000 : 2000),
    );
    const labels = effects.filter((_, i) => active[i]);
    if (boost) labels.unshift("ライト");

    const rate = [2, 8, 14, 19, 23, 28, 33, 36, 38, 39].includes(id)
      ? 1
      : [1, 22, 26, 27, 31, 32].includes(id)
        ? 0.4
        : [6, 7, 12, 13, 18, 20, 24, 29].includes(id)
          ? 0.5
          : 0;
    const p = skills[id][2],
      hits = auto ? 4 : 1,
      ticks = id === 26 ? 5 : id === 27 ? 1 : 0;
    const extra = floor(p * rate),
      n = s[7] - 1;
    const pot = (p + extra * n) * hits + ticks * 30 * s[7];
    const petRace = pet && autoPet ? race : null;
    const primary = damage(p, s, false, active, petRace);
    primary.factor = pet && !autoPet ? s[9] : 1;
    if (pet) labels.push(autoPet ? "自動 ×" + petRatio(s, race, active, p).toFixed(4) : "手動 ×" + s[9]);
    const direct =
      (primary.mean + n * damage(extra, s, false, active, petRace).mean) *
      hits *
      primary.factor;
    const dot =
      ticks *
      s[7] *
      damage(30, s, false, active).mean *
      (1 + floor((130 * (s[5] - 420)) / 2780) / 1000);
    const mean = (direct + dot) * (boost ? 1.05 : 1);
    total += mean;
    power += pot;
    return { id, start, at, duration, labels, pot, mean, primary, boost };
  });
  const seconds = Math.max(free, gcd) / 100;
  return { rows, seconds, total, power, dps: seconds ? total / seconds : 0 };
}
