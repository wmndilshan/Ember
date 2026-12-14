/**
 * Safe arithmetic evaluator for the Calculator tool. Supports + - * / % ^, parentheses, unary minus,
 * decimals, and a handful of functions. No eval, no identifiers beyond the whitelist.
 */
const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  min: Math.min,
  max: Math.max,
  ln: Math.log,
  log: Math.log10,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

type Token =
  | { type: "num"; value: number }
  | { type: "op" | "paren" | "comma" | "id"; value: string };

const tokenize = (input: string): Token[] => {
  const tokens: Token[] = [];
  const pattern = /\s*(?:(\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|([A-Za-z_]+)|(.))/y;
  let match: RegExpExecArray | null;
  pattern.lastIndex = 0;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard tokenizer loop
  while (pattern.lastIndex < input.length && (match = pattern.exec(input))) {
    if (match[1] !== undefined)
      tokens.push({ type: "num", value: Number(match[0].trim()) });
    else if (match[2])
      tokens.push({ type: "id", value: match[2].toLowerCase() });
    else if (match[3] === "(" || match[3] === ")")
      tokens.push({ type: "paren", value: match[3] });
    else if (match[3] === ",") tokens.push({ type: "comma", value: "," });
    else if (match[3] && "+-*/%^".includes(match[3]))
      tokens.push({ type: "op", value: match[3] });
    else throw new Error(`Unexpected character "${match[3]}"`);
  }
  return tokens;
};

export const evaluateExpression = (input: string): number => {
  const tokens = tokenize(input.replace(/×/g, "*").replace(/÷/g, "/"));
  if (!tokens.length) throw new Error("Empty expression");
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const expect = (value: string) => {
    const token = next();
    if (!token || token.value !== value) throw new Error(`Expected "${value}"`);
  };

  // expression := term (('+'|'-') term)*
  const expression = (): number => {
    let value = term();
    while (
      peek()?.type === "op" &&
      (peek().value === "+" || peek().value === "-")
    ) {
      value = next().value === "+" ? value + term() : value - term();
    }
    return value;
  };
  // term := power (('*'|'/'|'%') power)*
  const term = (): number => {
    let value = power();
    while (
      peek()?.type === "op" &&
      ["*", "/", "%"].includes(peek().value as string)
    ) {
      const op = next().value;
      const right = power();
      if ((op === "/" || op === "%") && right === 0)
        throw new Error("Division by zero");
      value =
        op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  };
  // power := unary ('^' power)?   (right associative)
  const power = (): number => {
    const base = unary();
    if (peek()?.type === "op" && peek().value === "^") {
      next();
      return base ** power();
    }
    return base;
  };
  const unary = (): number => {
    if (
      peek()?.type === "op" &&
      (peek().value === "-" || peek().value === "+")
    ) {
      return next().value === "-" ? -unary() : unary();
    }
    return primary();
  };
  const primary = (): number => {
    const token = next();
    if (!token) throw new Error("Unexpected end of expression");
    if (token.type === "num") return token.value;
    if (token.type === "paren" && token.value === "(") {
      const value = expression();
      expect(")");
      return value;
    }
    if (token.type === "id") {
      if (token.value in CONSTANTS) return CONSTANTS[token.value];
      const fn = FUNCTIONS[token.value];
      if (!fn) throw new Error(`Unknown function "${token.value}"`);
      expect("(");
      const args: number[] = [];
      if (peek()?.value !== ")") {
        args.push(expression());
        while (peek()?.type === "comma") {
          next();
          args.push(expression());
        }
      }
      expect(")");
      return fn(...args);
    }
    throw new Error(`Unexpected "${token.value}"`);
  };

  const result = expression();
  if (pos < tokens.length) throw new Error(`Unexpected "${tokens[pos].value}"`);
  if (!Number.isFinite(result))
    throw new Error("The result is not a finite number");
  return result;
};
