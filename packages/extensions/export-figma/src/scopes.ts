import type { FigmaModel, FigmaType } from './model';

/**
 * Scopes — which of the design tool's pickers offer a variable — from rules in the target's
 * options. A rule matches a variable by its NAME as it lands in the tool (slash form), optionally
 * narrowed to a collection and a type; the first matching rule gives its scopes.
 *
 * With rules, every variable says: a published one no rule matches gets `[]` (no picker — still
 * bindable where a component binds it, offered nowhere), and hidden ones (copies, entries) and the
 * "not available" sentinels always get `[]`. Without rules, `scopes` is absent everywhere: not set,
 * the tool's default.
 */
export interface ScopeRule {
  /** A pattern over the variable name: `*` is one segment (or part of one), `**` any number. */
  match: string;
  collection?: string;
  type?: FigmaType;
  scopes: string[];
}

/** The scopes a design tool accepts per variable type (Figma's `VariableScope`). */
const SCOPES_BY_TYPE: Record<FigmaType, ReadonlySet<string>> = {
  COLOR: new Set([
    'ALL_SCOPES',
    'ALL_FILLS',
    'FRAME_FILL',
    'SHAPE_FILL',
    'TEXT_FILL',
    'STROKE_COLOR',
    'EFFECT_COLOR',
  ]),
  FLOAT: new Set([
    'ALL_SCOPES',
    'TEXT_CONTENT',
    'CORNER_RADIUS',
    'WIDTH_HEIGHT',
    'GAP',
    'STROKE_FLOAT',
    'EFFECT_FLOAT',
    'OPACITY',
    'FONT_WEIGHT',
    'FONT_SIZE',
    'LINE_HEIGHT',
    'LETTER_SPACING',
    'PARAGRAPH_SPACING',
    'PARAGRAPH_INDENT',
  ]),
  STRING: new Set(['ALL_SCOPES', 'TEXT_CONTENT', 'FONT_FAMILY', 'FONT_STYLE']),
  BOOLEAN: new Set(['ALL_SCOPES']),
};

/** One segment against a segment pattern, where `*` stands for any run of characters. */
function segmentMatches(pattern: string, segment: string): boolean {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(segment);
}

function segmentsMatch(pattern: string[], name: string[]): boolean {
  const [head, ...rest] = pattern;
  if (head === undefined) return name.length === 0;
  if (head === '**') {
    for (let skip = 0; skip <= name.length; skip++) {
      if (segmentsMatch(rest, name.slice(skip))) return true;
    }
    return false;
  }
  const [first, ...others] = name;
  return (
    first !== undefined &&
    segmentMatches(head, first) &&
    segmentsMatch(rest, others)
  );
}

/** Whether a variable name (slash form) matches a rule's pattern. */
export function matchesName(pattern: string, name: string): boolean {
  return segmentsMatch(pattern.split('/'), name.split('/'));
}

/** Gives every variable of the model its scopes (see the module comment). Mutates `model`. */
export function applyScopes(
  model: FigmaModel,
  rules: ScopeRule[] | undefined,
  notices: string[],
): void {
  if (rules === undefined) return;
  const said = new Set<string>();
  const say = (line: string) => {
    if (said.has(line)) return;
    said.add(line);
    notices.push(line);
  };
  const sentinels = model.source.notAvailable?.collection;
  for (const collection of model.collections) {
    for (const variable of collection.variables) {
      if (variable.hiddenFromPublishing || collection.name === sentinels) {
        variable.scopes = [];
        continue;
      }
      const index = rules.findIndex(
        (rule) =>
          (rule.collection === undefined ||
            rule.collection === collection.name) &&
          (rule.type === undefined || rule.type === variable.type) &&
          matchesName(rule.match, variable.name),
      );
      const rule = rules[index];
      if (!rule) {
        variable.scopes = [];
        continue;
      }
      const where = `scopes rule ${index + 1} ('${rule.match}')`;
      const valid = SCOPES_BY_TYPE[variable.type];
      const kept = rule.scopes.filter((scope) => {
        if (valid.has(scope)) return true;
        say(`${where}: '${scope}' is not a ${variable.type} scope — dropped`);
        return false;
      });
      if (kept.includes('ALL_SCOPES') && kept.length > 1) {
        say(`${where}: ALL_SCOPES stands alone — the other scopes are dropped`);
        variable.scopes = ['ALL_SCOPES'];
        continue;
      }
      variable.scopes = [...new Set(kept)];
    }
  }
}
