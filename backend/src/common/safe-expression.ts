/**
 * Safe expression evaluator for admin-authored BOM formulas.
 *
 * Replaces `new Function(...)` evaluation: even though formulas are authored
 * only by admins, Function-construction executes arbitrary JS in the API
 * process, so a compromised/over-privileged admin account becomes RCE
 * (`constructor` chains escape any argument "scoping"). This is a closed
 * interpreter instead: no prototype access, no global access, no function
 * construction — only the operators and context values a quantity/attribute
 * formula actually needs.
 *
 * Supported grammar (JS-like semantics):
 *   literals:    numbers, 'strings' / "strings", true/false/null
 *   identifiers: resolved from the provided context object only
 *   member:      a.b.c — plain own-data reads; __proto__/constructor/prototype refused
 *   calls:       fn(args) where fn is a context-provided function (ceil/floor/round/min/max)
 *   operators:   ?: || && === !== == != < <= > >= + - * / % unary- unary+ !
 *   grouping:    ( ... )
 */

const MAX_EXPRESSION_LENGTH = 2000;
const FORBIDDEN_PROPERTIES = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

type Token =
  | { kind: "num"; value: number }
  | { kind: "str"; value: string }
  | { kind: "ident"; value: string }
  | { kind: "punct"; value: string };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const punct3 = ["===", "!=="];
  const punct2 = ["==", "!=", "<=", ">=", "&&", "||"];
  const punct1 = "+-*/%()<>?:,.!";

  while (i < input.length) {
    const ch = input[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    if (ch >= "0" && ch <= "9") {
      let j = i;
      while (j < input.length && /[0-9.]/.test(input[j])) j++;
      const raw = input.slice(i, j);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number literal: ${raw}`);
      }
      tokens.push({ kind: "num", value });
      i = j;
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      let out = "";
      while (j < input.length && input[j] !== ch) {
        if (input[j] === "\\" && j + 1 < input.length) {
          out += input[j + 1];
          j += 2;
        } else {
          out += input[j];
          j++;
        }
      }
      if (j >= input.length) throw new Error("Unterminated string literal");
      tokens.push({ kind: "str", value: out });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++;
      tokens.push({ kind: "ident", value: input.slice(i, j) });
      i = j;
      continue;
    }
    const three = input.slice(i, i + 3);
    if (punct3.includes(three)) {
      tokens.push({ kind: "punct", value: three });
      i += 3;
      continue;
    }
    const two = input.slice(i, i + 2);
    if (punct2.includes(two)) {
      tokens.push({ kind: "punct", value: two });
      i += 2;
      continue;
    }
    if (punct1.includes(ch)) {
      tokens.push({ kind: "punct", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character in expression: ${ch}`);
  }
  return tokens;
}

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly ctx: Record<string, unknown>
  ) {}

  evaluate(): unknown {
    const value = this.ternary();
    if (this.pos < this.tokens.length) {
      throw new Error("Unexpected trailing tokens in expression");
    }
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private eatPunct(value: string): boolean {
    const t = this.peek();
    if (t && t.kind === "punct" && t.value === value) {
      this.pos++;
      return true;
    }
    return false;
  }

  private expectPunct(value: string): void {
    if (!this.eatPunct(value)) {
      throw new Error(`Expected '${value}' in expression`);
    }
  }

  private ternary(): unknown {
    const cond = this.or();
    if (this.eatPunct("?")) {
      // Evaluate both branches eagerly: formulas are tiny, side-effect free,
      // and eager evaluation keeps the interpreter simple.
      const whenTrue = this.ternary();
      this.expectPunct(":");
      const whenFalse = this.ternary();
      return cond ? whenTrue : whenFalse;
    }
    return cond;
  }

  private or(): unknown {
    let left = this.and();
    while (this.eatPunct("||")) {
      const right = this.and();
      left = left || right;
    }
    return left;
  }

  private and(): unknown {
    let left = this.equality();
    while (this.eatPunct("&&")) {
      const right = this.equality();
      left = left && right;
    }
    return left;
  }

  private equality(): unknown {
    let left = this.relational();
    for (;;) {
      if (this.eatPunct("===")) left = left === this.relational();
      else if (this.eatPunct("!==")) left = left !== this.relational();
      // eslint-disable-next-line eqeqeq
      else if (this.eatPunct("==")) left = (left as any) == this.relational();
      // eslint-disable-next-line eqeqeq
      else if (this.eatPunct("!=")) left = (left as any) != this.relational();
      else return left;
    }
  }

  private relational(): unknown {
    let left = this.additive();
    for (;;) {
      if (this.eatPunct("<=")) left = (left as any) <= (this.additive() as any);
      else if (this.eatPunct(">=")) left = (left as any) >= (this.additive() as any);
      else if (this.eatPunct("<")) left = (left as any) < (this.additive() as any);
      else if (this.eatPunct(">")) left = (left as any) > (this.additive() as any);
      else return left;
    }
  }

  private additive(): unknown {
    let left = this.multiplicative();
    for (;;) {
      if (this.eatPunct("+")) left = (left as any) + (this.multiplicative() as any);
      else if (this.eatPunct("-")) left = (left as any) - (this.multiplicative() as any);
      else return left;
    }
  }

  private multiplicative(): unknown {
    let left = this.unary();
    for (;;) {
      if (this.eatPunct("*")) left = (left as any) * (this.unary() as any);
      else if (this.eatPunct("/")) left = (left as any) / (this.unary() as any);
      else if (this.eatPunct("%")) left = (left as any) % (this.unary() as any);
      else return left;
    }
  }

  private unary(): unknown {
    if (this.eatPunct("!")) return !this.unary();
    if (this.eatPunct("-")) return -(this.unary() as any);
    if (this.eatPunct("+")) return +(this.unary() as any);
    return this.postfix();
  }

  private postfix(): unknown {
    const t = this.peek();

    // Calls are only allowed directly on a context identifier (ceil(...), max(...)).
    if (
      t &&
      t.kind === "ident" &&
      this.tokens[this.pos + 1]?.kind === "punct" &&
      (this.tokens[this.pos + 1] as any).value === "("
    ) {
      const name = t.value;
      this.pos += 2; // ident + '('
      const args: unknown[] = [];
      if (!this.eatPunct(")")) {
        do {
          args.push(this.ternary());
        } while (this.eatPunct(","));
        this.expectPunct(")");
      }
      const fn = this.resolveIdentifier(name);
      if (typeof fn !== "function") {
        throw new Error(`'${name}' is not a callable formula helper`);
      }
      // Call unbound (no `this`) with evaluated args only.
      return (fn as (...a: unknown[]) => unknown)(...args);
    }

    let value = this.primary();
    while (this.eatPunct(".")) {
      const prop = this.peek();
      if (!prop || prop.kind !== "ident") {
        throw new Error("Expected property name after '.'");
      }
      this.pos++;
      value = Parser.readProperty(value, prop.value);
    }
    return value;
  }

  private primary(): unknown {
    const t = this.peek();
    if (!t) throw new Error("Unexpected end of expression");

    if (t.kind === "num" || t.kind === "str") {
      this.pos++;
      return t.value;
    }
    if (t.kind === "ident") {
      this.pos++;
      if (t.value === "true") return true;
      if (t.value === "false") return false;
      if (t.value === "null") return null;
      return this.resolveIdentifier(t.value);
    }
    if (this.eatPunct("(")) {
      const value = this.ternary();
      this.expectPunct(")");
      return value;
    }
    throw new Error(`Unexpected token '${(t as any).value}' in expression`);
  }

  private resolveIdentifier(name: string): unknown {
    if (FORBIDDEN_PROPERTIES.has(name)) {
      throw new Error(`Access to '${name}' is not allowed`);
    }
    if (!Object.prototype.hasOwnProperty.call(this.ctx, name)) {
      // Mirrors the ReferenceError the old Function-based evaluator threw, so
      // callers' try/catch fallbacks behave identically.
      throw new Error(`Unknown identifier '${name}' in formula`);
    }
    return this.ctx[name];
  }

  private static readProperty(target: unknown, prop: string): unknown {
    if (FORBIDDEN_PROPERTIES.has(prop)) {
      throw new Error(`Access to property '${prop}' is not allowed`);
    }
    if (target === null || target === undefined) return undefined;
    if (typeof target !== "object") {
      // Refuse method/property reads on primitives ("x".constructor etc.) —
      // formulas only ever read data off context objects.
      throw new Error("Property access on primitives is not allowed");
    }
    if (!Object.prototype.hasOwnProperty.call(target, prop)) return undefined;
    return (target as Record<string, unknown>)[prop];
  }
}

/**
 * Evaluate an admin-authored formula against a context of plain values and
 * whitelisted helper functions. Throws on any syntax error, unknown
 * identifier, or attempt to reach outside the context.
 */
export function evaluateSafeExpression(
  expression: string,
  ctx: Record<string, unknown>
): unknown {
  if (typeof expression !== "string") {
    throw new Error("Formula must be a string");
  }
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    throw new Error("Formula is too long");
  }
  return new Parser(tokenize(expression), ctx).evaluate();
}
