import { UserError } from './util.js';

/** A calculator with its own parser: nothing from the chat is ever run as code. */
export function calculate(input, x = null) {
  // With a value for x (graphs), x is a number, 2x means 2*x, and angles are in radians.
  const text = x === null ? input.replace(/[×x](?=\s*[\d(.-])/g, '*') : input.toLowerCase().replace(/×/g, '*').replace(/(\d|\)|\bx)\s*(?=x|\(|(?:sqrt|sin|cos|tan|log|ln|abs|pi)\b)/g, '$1*');
  const turn = x === null ? Math.PI / 180 : 1;
  const src = text.replace(/÷/g, '/').replace(/,/g, '').replace(/\*\*/g, '^').replace(/π/g, 'pi');
  const tokens = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/^%()!]/gi) || [];
  if (!tokens.length || tokens.length > 200 || tokens.join('') !== src.replace(/\s/g, '')) throw new UserError('ගණන තේරුණේ නෑ. උදා: calc (5+3)*2');
  const fn = { sqrt: Math.sqrt, sin: (d) => Math.sin(d * turn), cos: (d) => Math.cos(d * turn), tan: (d) => Math.tan(d * turn), log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round };
  const constants = { pi: Math.PI, e: Math.E, ...(x !== null && { x }) };
  let i = 0; let depth = 0;
  const fail = () => { throw new UserError('ගණන වැරදියි.'); };
  const eat = (t) => tokens[i] === t && (i += 1, true);
  function primary() {
    const t = tokens[i++];
    if (t === undefined || (depth += 1) > 300) fail();
    let v;
    if (t === '(') { v = sum(); if (!eat(')')) fail(); }
    else if (/^[\d.]/.test(t)) v = Number(t);
    else if (Object.hasOwn(fn, t.toLowerCase())) { if (!eat('(')) fail(); v = fn[t.toLowerCase()](sum()); if (!eat(')')) fail(); }
    else if (Object.hasOwn(constants, t.toLowerCase())) v = constants[t.toLowerCase()];
    else fail();
    for (;;) {
      if (eat('!')) { if (!Number.isInteger(v) || v < 0 || v > 170) fail(); let r = 1; for (let k = 2; k <= v; k += 1) r *= k; v = r; }
      else if (tokens[i] === '%' && !/^[\d.(a-z]/i.test(tokens[i + 1] || '')) { i += 1; v /= 100; }
      else return v;
    }
  }
  const power = () => { const b = primary(); return eat('^') ? b ** unary() : b; };
  const unary = () => (eat('-') ? -unary() : eat('+') ? unary() : power());
  function product() { let v = unary(); for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else if (eat('%')) v %= unary(); else return v; } }
  function sum() { let v = product(); for (;;) { if (eat('+')) v += product(); else if (eat('-')) v -= product(); else return v; } }
  const result = sum();
  if (i !== tokens.length || !Number.isFinite(result)) fail();
  return Number(result.toPrecision(12));
}
