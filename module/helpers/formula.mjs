/**
 * A tiny, safe arithmetic evaluator for hack-defined formulas such as
 *   "ceil((strength + agility) / 2) + 1"      (SRD dice pool Health)
 *   "ceil((strength + agility) / 4)"          (SRD step dice Health, using die sizes)
 *   "strength + agility + endure"             (attribute + skill sums)
 * Identifiers are looked up in `vars` (unknown names are 0). Supports + - * / % ( ) and
 * ceil, floor, round, min, max, abs. No eval, no property access.
 */

const FUNCS = { ceil: Math.ceil, floor: Math.floor, round: Math.round, min: Math.min, max: Math.max, abs: Math.abs };

function tokenize(src) {
  const tokens = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][\w.]*)|(.))/gy;
  let m;
  while ((m = re.exec(src)) && m[0].length) {
    if (m[1] !== undefined) tokens.push({ t: "num", v: Number(m[1]) });
    else if (m[2] !== undefined) tokens.push({ t: "id", v: m[2] });
    else if (m[3] !== undefined && m[3].trim()) tokens.push({ t: "op", v: m[3] });
  }
  return tokens;
}

export function evaluate(formula, vars = {}) {
  const src = String(formula ?? "").trim();
  if (!src) return 0;
  const tokens = tokenize(src);
  let i = 0;
  const peek = () => tokens[i];
  const take = v => {
    const tok = tokens[i];
    if (v !== undefined && tok?.v !== v) throw new Error(`Expected "${v}" in formula "${src}"`);
    i++;
    return tok;
  };

  function primary() {
    const tok = take();
    if (!tok) throw new Error(`Unexpected end of formula "${src}"`);
    if (tok.t === "num") return tok.v;
    if (tok.t === "op" && tok.v === "(") { const v = expr(); take(")"); return v; }
    if (tok.t === "op" && tok.v === "-") return -primary();
    if (tok.t === "op" && tok.v === "+") return primary();
    if (tok.t === "id") {
      const name = tok.v;
      if (peek()?.v === "(" && FUNCS[name.toLowerCase()]) {
        take("(");
        const args = [];
        if (peek()?.v !== ")") {
          args.push(expr());
          while (peek()?.v === ",") { take(","); args.push(expr()); }
        }
        take(")");
        return FUNCS[name.toLowerCase()](...args);
      }
      const value = vars[name] ?? vars[name.toLowerCase()];
      return Number(value) || 0;
    }
    throw new Error(`Unexpected "${tok.v}" in formula "${src}"`);
  }
  function term() {
    let v = primary();
    while (["*", "/", "%"].includes(peek()?.v)) {
      const op = take().v;
      const r = primary();
      v = op === "*" ? v * r : op === "/" ? (r === 0 ? 0 : v / r) : v % r;
    }
    return v;
  }
  function expr() {
    let v = term();
    while (["+", "-"].includes(peek()?.v)) {
      const op = take().v;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  const value = expr();
  if (i < tokens.length) throw new Error(`Unexpected "${tokens[i].v}" in formula "${src}"`);
  return value;
}

/** Evaluate, returning a whole number and swallowing errors (a broken formula gives `fallback`). */
export function evaluateInt(formula, vars = {}, fallback = 0) {
  try {
    const v = evaluate(formula, vars);
    return Number.isFinite(v) ? Math.floor(v) : fallback;
  } catch {
    return fallback;
  }
}

/** Check a formula parses; returns an error message or "". */
export function formulaError(formula, names = []) {
  try {
    evaluate(formula, Object.fromEntries(names.map(n => [n, 1])));
    return "";
  } catch (err) {
    return err.message;
  }
}
