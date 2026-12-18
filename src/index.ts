// gusam: diff scan
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const VERSION = "0.3.6";

export interface Scan { dup: boolean; big: boolean; bare: boolean; depth: number }

/** Walk raw JSON text and note duplicate keys, unsafe integers, NaN/Infinity and nesting depth. */
export function scan(t: string): Scan {
  const r: Scan = { dup: false, big: false, bare: false, depth: 0 };
  const stack: (Set<string> | null)[] = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"') {
      let j = i + 1;
      while (j < t.length && t[j] !== '"') j += t[j] === "\\" ? 2 : 1;
      const top = stack[stack.length - 1];
      if (top && /^\s*:/.test(t.slice(j + 1, j + 40))) {
        const k = t.slice(i, j + 1);
        if (top.has(k)) r.dup = true;
        top.add(k);
      }
      i = j;
    } else if (c === "{" || c === "[") {
      stack.push(c === "{" ? new Set() : null);
      r.depth = Math.max(r.depth, stack.length);
    } else if (c === "}" || c === "]") stack.pop();
    else if (/[-\d]/.test(c)) {
      const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(t.slice(i));
      if (m) {
        if (!m[1] && !m[2] && !Number.isSafeInteger(Number(m[0]))) r.big = true;
        i += m[0].length - 1;
      }
      if (t.startsWith("-Infinity", i)) r.bare = true;
    } else if (/[NI]/.test(c) && /^(NaN|Infinity)/.test(t.slice(i))) r.bare = true;
  }
  return r;
}

export function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object")
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

export function check(doc: string): { status: "ok" | "warn" | "fix" | "error"; note: string; fixed: string } {
  const bom = doc.charCodeAt(0) === 0xfeff;
  const t = bom ? doc.slice(1) : doc;
  const s = scan(t);
  let v: unknown;
  try { v = JSON.parse(t); }
  catch { return { status: "error", note: s.bare ? "NaN and Infinity are not valid JSON even though JavaScript can print them" : "not valid JSON", fixed: doc }; }
  const fixed = JSON.stringify(sortKeys(v));
  if (bom) return { status: "fix", note: "a UTF-8 byte order mark before the first brace breaks many strict parsers", fixed };
  if (s.big) return { status: "warn", note: "integers above 2^53 lose precision when parsed as IEEE-754 doubles", fixed: t };
  if (s.dup) return { status: "warn", note: "duplicate object keys: most parsers keep only the last one", fixed: t };
  if (s.depth > 100) return { status: "warn", note: `nesting depth ${s.depth} can exhaust a recursive parser's stack`, fixed: t };
  return { status: "ok", note: "valid JSON", fixed: t };
}

export function run(argv: string[]): number {
  let stdin = false, strict = false, fix = false, max = Infinity, file = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--stdin" || a === "-") stdin = true;
    else if (a === "--strict") strict = true;
    else if (a === "--fix") fix = true;
    else if (a === "--max") {
      max = Number(argv[++i]);
      if (!Number.isInteger(max) || max < 1) { console.error("gusam: --max needs a positive integer"); return 2; }
    } else if (a.startsWith("--")) { console.error(`gusam: unknown flag ${a}`); return 2; }
    else file = a;
  }
  if (!stdin && !file) { console.error("usage: gusam FILE"); return 2; }
  let text: string;
  try { text = readFileSync(stdin ? 0 : file, "utf8"); }
  catch { console.error(`gusam: cannot read ${stdin ? "stdin" : file}`); return 2; }
  // One document if the whole input parses; otherwise one document per non-empty line.
  const whole = check(text);
  const docs = whole.status !== "error" || text.trim().split("\n").length < 2 ? [text] : text.split("\n").filter((l) => l.trim());
  let bad = false;
  const out: string[] = [];
  for (let n = 0; n < Math.min(docs.length, max); n++) {
    const r = docs.length === 1 ? whole : check(docs[n]);
    out.push(r.fixed);
    console.log(`gusam: document ${n + 1}: ${r.status} - ${r.note}`);
    if (r.status !== "ok") { bad = true; if (strict) break; }
  }
  if (fix) {
    if (stdin) console.log(out.join("\n"));
    else { writeFileSync(`${file}.fixed`, out.join("\n") + "\n"); console.error(`gusam: wrote ${file}.fixed`); }
  }
  return bad ? 1 : 0;
}

export function selfTest(): void {
  const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };
  eq(check('{"a":1}').status, "ok");
  eq(check("﻿{\"b\":1,\"a\":2}").fixed, '{"a":2,"b":1}');
  eq(check('{"n":12345678901234567890}').status, "warn");
  eq(check('{"a":1,"a":2}').status, "warn");
  eq(check('{"a":NaN}').status, "error");
  eq(check("[".repeat(101) + "]".repeat(101)).status, "warn");
  eq(run([]), 2);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { selfTest(); console.log("self-test ok"); process.exit(0); }
  process.exitCode = run(args);
}
