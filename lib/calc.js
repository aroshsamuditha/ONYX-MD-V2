import { UserError } from './util.js';

/** A calculator with its own parser: nothing from the chat is ever run as code. */
export function calculate(input) {
  const src = input.replace(/[×x](?=\s*[\d(.-])/g, '*').replace(/÷/g, '/').replace(/,/g, '').replace(/\*\*/g, '^').replace(/π/g, 'pi');
  const tokens = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/^%()!]/gi) || [];
  if (!tokens.length || tokens.length > 200 || tokens.join('') !== src.replace(/\s/g, '')) throw new UserError('ගණන තේරුණේ නෑ. උදා: calc (5+3)*2');
  const fn = { sqrt: Math.sqrt, sin: (d) => Math.sin(d * Math.PI / 180), cos: (d) => Math.cos(d * Math.PI / 180), tan: (d) => Math.tan(d * Math.PI / 180), log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round };
  const constants = { pi: Math.PI, e: Math.E };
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
