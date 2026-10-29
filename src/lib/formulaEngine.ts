/**
 * Safe, Restricted AppSheet-Style Formula & Expression Engine
 * - Supports [COLUMN_NAME] references
 * - Supports IF, IFS, AND, OR, NOT, ISBLANK, ISNOTBLANK, IN, CONCATENATE,
 *   SUM, COUNT, ROUND, UPPER, LOWER, TODAY, NOW
 * - Supports arithmetic (+, -, *, /), string concatenation (&), and comparisons (=, !=, <>, <, >, <=, >=)
 * - Zero eval() or arbitrary JS execution
 * - Includes syntax validation, dependency extraction, and circular reference detection
 */

export type FormulaValue = string | number | boolean | null | undefined | FormulaValue[];

export interface FormulaFunctionDoc {
  name: string;
  signature: string;
  category: 'Logical' | 'Text' | 'Math' | 'List' | 'Date';
  description: string;
  example: string;
}

export const SUPPORTED_FORMULA_FUNCTIONS: FormulaFunctionDoc[] = [
  {
    name: 'IF',
    signature: 'IF(condition, then_value, else_value)',
    category: 'Logical',
    description: 'Returns then_value if condition is true, otherwise else_value.',
    example: 'IF([QTY] > 0, "AVAILABLE", "CLEARED")',
  },
  {
    name: 'IFS',
    signature: 'IFS(cond1, val1, cond2, val2, ...)',
    category: 'Logical',
    description: 'Evaluates multiple conditions and returns the first matching value.',
    example: 'IFS([Transaction_Type] = "ISSUE", [From_WMS_Bin], [Transaction_Type] = "RETURN", [From_WIP_Bin])',
  },
  {
    name: 'AND',
    signature: 'AND(expr1, expr2, ...)',
    category: 'Logical',
    description: 'Returns TRUE if all arguments evaluate to true.',
    example: 'AND(ISNOTBLANK([Batch_No]), [QTY_IN_STOCK] > 0)',
  },
  {
    name: 'OR',
    signature: 'OR(expr1, expr2, ...)',
    category: 'Logical',
    description: 'Returns TRUE if any argument evaluates to true.',
    example: 'OR([Status] = "RUNNING", [Status] = "HOLD")',
  },
  {
    name: 'NOT',
    signature: 'NOT(expr)',
    category: 'Logical',
    description: 'Negates a boolean expression.',
    example: 'NOT(ISBLANK([Product Code]))',
  },
  {
    name: 'ISBLANK',
    signature: 'ISBLANK(value)',
    category: 'Logical',
    description: 'Returns TRUE if value is empty, null, or whitespace.',
    example: 'ISBLANK([Remarks])',
  },
  {
    name: 'ISNOTBLANK',
    signature: 'ISNOTBLANK(value)',
    category: 'Logical',
    description: 'Returns TRUE if value is not empty.',
    example: 'ISNOTBLANK([From_WMS_Bin])',
  },
  {
    name: 'IN',
    signature: 'IN(needle, list_or_arg1, arg2, ...)',
    category: 'List',
    description: 'Checks whether a value exists in a list of values.',
    example: 'IN([Receipt_Type], "PURCHASE", "FG_RETURN")',
  },
  {
    name: 'CONCATENATE',
    signature: 'CONCATENATE(part1, part2, ...)',
    category: 'Text',
    description: 'Joins multiple text or numeric values into a single string.',
    example: 'CONCATENATE([PRODUCT_CODE], " | Bin: ", [BIN], " | Bal: ", [Balance_QTY])',
  },
  {
    name: 'SUM',
    signature: 'SUM(num1, num2, ...)',
    category: 'Math',
    description: 'Sums numeric values or a list of numbers.',
    example: 'SUM([QTY_IN], -[QTY_OUT])',
  },
  {
    name: 'COUNT',
    signature: 'COUNT(val1, val2, ...)',
    category: 'Math',
    description: 'Counts non-blank items.',
    example: 'COUNT([Batch_No], [BIN])',
  },
  {
    name: 'ROUND',
    signature: 'ROUND(number, [decimals])',
    category: 'Math',
    description: 'Rounds a number to the specified decimal places (default 0).',
    example: 'ROUND([QTY_IN_STOCK] - [Dispatch_QTY], 2)',
  },
  {
    name: 'UPPER',
    signature: 'UPPER(text)',
    category: 'Text',
    description: 'Converts text to uppercase.',
    example: 'UPPER([Brand])',
  },
  {
    name: 'LOWER',
    signature: 'LOWER(text)',
    category: 'Text',
    description: 'Converts text to lowercase.',
    example: 'LOWER([Usermail])',
  },
  {
    name: 'TODAY',
    signature: 'TODAY()',
    category: 'Date',
    description: 'Returns current ISO date (YYYY-MM-DD).',
    example: 'TODAY()',
  },
];

export interface FormulaValidationResult {
  valid: boolean;
  error?: string;
  referencedColumns: string[];
  usedFunctions: string[];
}

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'BOOLEAN'
  | 'COLUMN'
  | 'IDENT'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'DOT'
  | 'OP'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export function tokenizeFormula( rawFormula: string ): Token[] {
  const input = rawFormula.trim().replace(/^=\s*/, '');
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Column reference: [Column Name]
    if (ch === '[') {
      const start = i;
      i++;
      let col = '';
      while (i < input.length && input[i] !== ']') {
        col += input[i];
        i++;
      }
      if (i >= input.length || input[i] !== ']') {
        throw new Error(`Unclosed column bracket starting at position ${start}`);
      }
      i++; // consume ']'
      tokens.push({ type: 'COLUMN', value: col.trim(), pos: start });
      continue;
    }

    // String literal: "..." or '...'
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let str = '';
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i++;
        }
        str += input[i];
        i++;
      }
      if (i >= input.length || input[i] !== quote) {
        throw new Error(`Unclosed string literal starting at position ${start}`);
      }
      i++;
      tokens.push({ type: 'STRING', value: str, pos: start });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < input.length && /[0-9]/.test(input[i + 1]))) {
      const start = i;
      let num = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        num += input[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: num, pos: start });
      continue;
    }

    // Dot operator for dereference: [stock_uid].[Brand]
    if (ch === '.') {
      tokens.push({ type: 'DOT', value: '.', pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',', pos: i });
      i++;
      continue;
    }

    // Multi-char operators: !=, <>, <=, >=, ==
    const twoChar = input.slice(i, i + 2);
    if (['!=', '<>', '<=', '>=', '=='].includes(twoChar)) {
      tokens.push({ type: 'OP', value: twoChar, pos: i });
      i += 2;
      continue;
    }

    // Single-char operators: +, -, *, /, =, <, >, &
    if (['+', '-', '*', '/', '=', '<', '>', '&'].includes(ch)) {
      tokens.push({ type: 'OP', value: ch, pos: i });
      i++;
      continue;
    }

    // Identifier / Function / Boolean
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      let ident = '';
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) {
        ident += input[i];
        i++;
      }
      const upper = ident.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE') {
        tokens.push({ type: 'BOOLEAN', value: upper, pos: start });
      } else {
        tokens.push({ type: 'IDENT', value: upper, pos: start });
      }
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: 'EOF', value: '', pos: input.length });
  return tokens;
}

export function extractFormulaColumns(formula: string): string[] {
  try {
    const tokens = tokenizeFormula(formula);
    const cols = new Set<string>();
    for (const t of tokens) {
      if (t.type === 'COLUMN' && t.value) {
        cols.add(t.value);
      }
    }
    return Array.from(cols);
  } catch {
    return [];
  }
}

export function validateAppSheetFormula(
  formula: string,
  availableColumns?: string[]
): FormulaValidationResult {
  const trimmed = formula.trim();
  if (!trimmed) {
    return { valid: true, referencedColumns: [], usedFunctions: [] };
  }

  try {
    const tokens = tokenizeFormula(trimmed);
    const referencedColumns: string[] = [];
    const usedFunctions: string[] = [];
    let depth = 0;

    for (let idx = 0; idx < tokens.length; idx++) {
      const tok = tokens[idx];
      if (tok.type === 'LPAREN') depth++;
      if (tok.type === 'RPAREN') {
        depth--;
        if (depth < 0) {
          return {
            valid: false,
            error: `Unmatched closing parenthesis at position ${tok.pos}`,
            referencedColumns,
            usedFunctions,
          };
        }
      }
      if (tok.type === 'COLUMN') {
        if (!referencedColumns.includes(tok.value)) {
          referencedColumns.push(tok.value);
        }
        if (
          availableColumns &&
          availableColumns.length > 0 &&
          !availableColumns.some((c) => c.toLowerCase() === tok.value.toLowerCase())
        ) {
          return {
            valid: false,
            error: `Unknown column reference [${tok.value}]`,
            referencedColumns,
            usedFunctions,
          };
        }
      }
      if (tok.type === 'IDENT') {
        const nextTok = tokens[idx + 1];
        if (nextTok && nextTok.type === 'LPAREN') {
          if (!usedFunctions.includes(tok.value)) {
            usedFunctions.push(tok.value);
          }
        }
      }
    }

    if (depth !== 0) {
      return {
        valid: false,
        error: 'Unclosed parenthesis in formula expression',
        referencedColumns,
        usedFunctions,
      };
    }

    // Dry-run parse check using dummy record
    evaluateAppSheetFormula(trimmed, {});

    return {
      valid: true,
      referencedColumns,
      usedFunctions,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid formula syntax',
      referencedColumns: [],
      usedFunctions: [],
    };
  }
}

/**
 * Detects circular dependencies among a map of { columnName: formulaExpression }
 */
export function detectCircularFormulaReferences(
  formulasByColumn: Record<string, string>
): { hasCycle: boolean; cyclePath?: string[] } {
  const deps: Record<string, string[]> = {};
  for (const [col, expr] of Object.entries(formulasByColumn)) {
    deps[col] = extractFormulaColumns(expr);
  }

  const visited = new Set<string>();
  const inStack = new Set<string>();

  function dfs(node: string, path: string[]): string[] | null {
    visited.add(node);
    inStack.add(node);

    const neighbors = deps[node] || [];
    for (const next of neighbors) {
      // Find matching key case-insensitively
      const resolvedKey = Object.keys(deps).find(
        (k) => k.toLowerCase() === next.toLowerCase()
      );
      if (!resolvedKey) continue;

      if (!visited.has(resolvedKey)) {
        const found = dfs(resolvedKey, [...path, resolvedKey]);
        if (found) return found;
      } else if (inStack.has(resolvedKey)) {
        return [...path, resolvedKey];
      }
    }

    inStack.delete(node);
    return null;
  }

  for (const col of Object.keys(deps)) {
    if (!visited.has(col)) {
      const cycle = dfs(col, [col]);
      if (cycle) {
        return { hasCycle: true, cyclePath: cycle };
      }
    }
  }

  return { hasCycle: false };
}

function isBlankValue(v: FormulaValue): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function toNumber(v: FormulaValue): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toBoolean(v: FormulaValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const u = v.trim().toUpperCase();
    return u === 'TRUE' || u === 'YES' || u === '1' || u === 'Y';
  }
  return Boolean(v);
}

function toStringVal(v: FormulaValue): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(toStringVal).join(', ');
  return String(v);
}

/**
 * Evaluates an AppSheet-style formula against a record object safely without eval().
 */
export function evaluateAppSheetFormula(
  formula: string,
  record: Record<string, unknown>,
  allTablesData?: Record<string, Record<string, unknown>[]>
): FormulaValue {
  const trimmed = formula.trim();
  if (!trimmed) return '';

  const tokens = tokenizeFormula(trimmed);
  let pos = 0;

  function peek(): Token {
    return tokens[pos] || { type: 'EOF', value: '', pos: -1 };
  }

  function consume(expectedType?: TokenType): Token {
    const tok = peek();
    if (expectedType && tok.type !== expectedType) {
      throw new Error(
        `Expected ${expectedType} but found ${tok.type} ("${tok.value}") at position ${tok.pos}`
      );
    }
    pos++;
    return tok;
  }

  function parseExpression(): FormulaValue {
    return parseComparison();
  }

  function parseComparison(): FormulaValue {
    let left = parseConcat();
    while (
      peek().type === 'OP' &&
      ['=', '==', '!=', '<>', '<', '>', '<=', '>='].includes(peek().value)
    ) {
      const op = consume('OP').value;
      const right = parseConcat();
      if (op === '=' || op === '==') {
        left =
          toStringVal(left).trim().toLowerCase() ===
          toStringVal(right).trim().toLowerCase();
      } else if (op === '!=' || op === '<>') {
        left =
          toStringVal(left).trim().toLowerCase() !==
          toStringVal(right).trim().toLowerCase();
      } else if (op === '<') {
        left = toNumber(left) < toNumber(right);
      } else if (op === '>') {
        left = toNumber(left) > toNumber(right);
      } else if (op === '<=') {
        left = toNumber(left) <= toNumber(right);
      } else if (op === '>=') {
        left = toNumber(left) >= toNumber(right);
      }
    }
    return left;
  }

  function parseConcat(): FormulaValue {
    let left = parseAdditive();
    while (peek().type === 'OP' && peek().value === '&') {
      consume('OP');
      const right = parseAdditive();
      left = `${toStringVal(left)}${toStringVal(right)}`;
    }
    return left;
  }

  function parseAdditive(): FormulaValue {
    let left = parseMultiplicative();
    while (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      const op = consume('OP').value;
      const right = parseMultiplicative();
      if (op === '+') {
        left = toNumber(left) + toNumber(right);
      } else {
        left = toNumber(left) - toNumber(right);
      }
    }
    return left;
  }

  function parseMultiplicative(): FormulaValue {
    let left = parseUnary();
    while (peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
      const op = consume('OP').value;
      const right = parseUnary();
      if (op === '*') {
        left = toNumber(left) * toNumber(right);
      } else {
        const denom = toNumber(right);
        left = denom === 0 ? 0 : toNumber(left) / denom;
      }
    }
    return left;
  }

  function parseUnary(): FormulaValue {
    if (peek().type === 'OP' && peek().value === '-') {
      consume('OP');
      return -toNumber(parseUnary());
    }
    if (peek().type === 'OP' && peek().value === '+') {
      consume('OP');
      return toNumber(parseUnary());
    }
    return parsePrimary();
  }

  function resolveColumnFromRecord(rec: Record<string, unknown>, colName: string): FormulaValue {
    if (colName in rec) {
      return rec[colName] as FormulaValue;
    }
    const caseMatchKey = Object.keys(rec).find(
      (k) => k.toLowerCase() === colName.toLowerCase()
    );
    return caseMatchKey ? (rec[caseMatchKey] as FormulaValue) : '';
  }

  function parsePrimary(): FormulaValue {
    const tok = peek();

    if (tok.type === 'NUMBER') {
      consume('NUMBER');
      return Number(tok.value);
    }

    if (tok.type === 'STRING') {
      consume('STRING');
      return tok.value;
    }

    if (tok.type === 'BOOLEAN') {
      consume('BOOLEAN');
      return tok.value === 'TRUE';
    }

    if (tok.type === 'COLUMN') {
      consume('COLUMN');
      const colName = tok.value;
      const refVal = resolveColumnFromRecord(record, colName);

      // Support AppSheet Dereference syntax: [stock_uid].[Brand]
      if (peek().type === 'DOT') {
        consume('DOT');
        const targetTok = consume('COLUMN');
        const targetCol = targetTok.value;
        // 1. Check if record directly has targetCol
        const directTarget = resolveColumnFromRecord(record, targetCol);
        if (directTarget !== '' && directTarget !== undefined) {
          return directTarget;
        }
        // 2. Look up refVal across allTablesData
        if (allTablesData && refVal) {
          const refStr = String(refVal).trim().toLowerCase();
          for (const rows of Object.values(allTablesData)) {
            if (!Array.isArray(rows)) continue;
            const foundRow = rows.find((r) =>
              Object.values(r).some((v) => String(v ?? '').trim().toLowerCase() === refStr)
            );
            if (foundRow) {
              return resolveColumnFromRecord(foundRow, targetCol);
            }
          }
        }
        return '';
      }

      return refVal;
    }

    if (tok.type === 'LPAREN') {
      consume('LPAREN');
      const val = parseExpression();
      consume('RPAREN');
      return val;
    }

    if (tok.type === 'IDENT') {
      const fnName = consume('IDENT').value;
      // Support AppSheet Table[Column] list syntax: e.g. GFG[GFG_UID] or BIN_TRANSFER[stock_uid]
      if (peek().type === 'COLUMN') {
        const colTok = consume('COLUMN');
        if (allTablesData) {
          const tableKey = Object.keys(allTablesData).find(
            (k) => k.toLowerCase() === fnName.toLowerCase()
          );
          if (tableKey && Array.isArray(allTablesData[tableKey])) {
            return allTablesData[tableKey].map((r) =>
              resolveColumnFromRecord(r, colTok.value)
            );
          }
        }
        return [];
      }
      if (peek().type === 'LPAREN') {
        consume('LPAREN');
        const args: FormulaValue[] = [];
        if (peek().type !== 'RPAREN') {
          args.push(parseExpression());
          while (peek().type === 'COMMA') {
            consume('COMMA');
            args.push(parseExpression());
          }
        }
        consume('RPAREN');
        return executeFunction(fnName, args);
      }
      // Bare identifier fallback
      return fnName;
    }

    throw new Error(`Unexpected token ${tok.type} ("${tok.value}") at position ${tok.pos}`);
  }

  function executeFunction(name: string, args: FormulaValue[]): FormulaValue {
    switch (name.toUpperCase()) {
      case 'IF': {
        const cond = toBoolean(args[0]);
        return cond ? (args[1] ?? '') : (args[2] ?? '');
      }
      case 'IFS': {
        for (let i = 0; i < args.length - 1; i += 2) {
          if (toBoolean(args[i])) {
            return args[i + 1];
          }
        }
        return '';
      }
      case 'AND': {
        return args.every((a) => toBoolean(a));
      }
      case 'OR': {
        return args.some((a) => toBoolean(a));
      }
      case 'NOT': {
        return !toBoolean(args[0]);
      }
      case 'ISBLANK': {
        return isBlankValue(args[0]);
      }
      case 'ISNOTBLANK': {
        return !isBlankValue(args[0]);
      }
      case 'IN': {
        const target = toStringVal(args[0]).trim().toLowerCase();
        const rest = args.slice(1).flatMap((item) => (Array.isArray(item) ? item : [item]));
        return rest.some((r) => toStringVal(r).trim().toLowerCase() === target);
      }
      case 'CONCATENATE': {
        return args.map((a) => toStringVal(a)).join('');
      }
      case 'SUM': {
        const flat = args.flatMap((item) => (Array.isArray(item) ? item : [item]));
        return flat.reduce<number>((acc, cur) => acc + toNumber(cur), 0);
      }
      case 'COUNT': {
        const flat = args.flatMap((item) => (Array.isArray(item) ? item : [item]));
        return flat.filter((item) => !isBlankValue(item)).length;
      }
      case 'ANY': {
        const flat = args.flatMap((item) => (Array.isArray(item) ? item : [item]));
        return flat[0] ?? '';
      }
      case 'LIST': {
        return args.flatMap((item) => (Array.isArray(item) ? item : [item]));
      }
      case 'SELECT': {
        const list = Array.isArray(args[0]) ? args[0] : [args[0]];
        if (args.length > 1 && !toBoolean(args[1])) {
          return [];
        }
        return list.filter((item) => !isBlankValue(item));
      }
      case 'ROUND': {
        const num = toNumber(args[0]);
        const dec = args.length > 1 ? Math.max(0, Math.floor(toNumber(args[1]))) : 0;
        const factor = Math.pow(10, dec);
        return Math.round(num * factor) / factor;
      }
      case 'UPPER': {
        return toStringVal(args[0]).toUpperCase();
      }
      case 'LOWER': {
        return toStringVal(args[0]).toLowerCase();
      }
      case 'TODAY': {
        return new Date().toISOString().slice(0, 10);
      }
      case 'NOW': {
        return new Date().toISOString();
      }
      case 'UNIQUEID': {
        return Math.random().toString(16).slice(2, 10);
      }
      case 'USEREMAIL': {
        return 'gamingcopzz@gmail.com';
      }
      default:
        throw new Error(`Unsupported formula function "${name}()"`);
    }
  }

  const result = parseExpression();
  if (peek().type !== 'EOF') {
    throw new Error(`Unexpected trailing token "${peek().value}" at position ${peek().pos}`);
  }
  return result;
}

export function validateFormulaSyntax(
  formula: string,
  availableColumns?: string[]
): FormulaValidationResult {
  return validateAppSheetFormula(formula, availableColumns);
}

export function detectCircularDependencies(
  formulasByColumn: Record<string, string>
): { hasCycle: boolean; cyclePath: string[] } {
  const res = detectCircularFormulaReferences(formulasByColumn);
  return {
    hasCycle: res.hasCycle,
    cyclePath: res.cyclePath || [],
  };
}

export function evaluateFormula(
  formula: string,
  context: {
    record?: Record<string, unknown>;
    allTablesData?: Record<string, Record<string, unknown>[]>;
  } = {}
): {
  value: FormulaValue;
  error: string | null;
  referencedColumns: string[];
} {
  const refs = extractFormulaColumns(formula);
  try {
    const val = evaluateAppSheetFormula(formula, context.record || {}, context.allTablesData);
    return { value: val, error: null, referencedColumns: refs };
  } catch (err: any) {
    return {
      value: null,
      error: err instanceof Error ? err.message : 'Formula evaluation error',
      referencedColumns: refs,
    };
  }
}

