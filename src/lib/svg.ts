export const MAX_LOGO_SVG_LENGTH = 200_000;
export const MAX_DATA_URL_LENGTH = 512 * 1024;

const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "mask",
  "title",
  "desc",
]);

// C0 controls (minus the tab/newline/form-feed/carriage-return that separate
// attributes) plus DEL. Stripping them makes `on\x00load=` look like `onload=`.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000E-\u001F\u007F]/g;
const ALL_CONTROL_AND_SPACE = /[\u0000-\u0020\u007F]+/g;
const WHITESPACE = /[\t\n\f\r ]/;
const TAG_NAME = /[a-zA-Z][a-zA-Z0-9:-]*/y;
const ROOT_OPEN = /^<svg(?=[\t\n\f\r />])/i;
const ROOT_CLOSE = /<\/svg\s*>$/i;
const ATTRIBUTE_NAME = /^[^\t\n\f\r "/=>'<`]+$/;
const INTERNAL_REFERENCE = /^#[A-Za-z0-9_.:-]+$/;
const URL_FUNCTION = /url\(([^)]*)\)/g;
const URL_FUNCTION_OPEN = /url\(/g;
const FORBIDDEN_VALUE =
  /javascript:|vbscript:|data:|@import|expression\(|<script|<\/script/i;
const CHARACTER_REFERENCE =
  /&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*)(;?)/g;
const CSS_ESCAPE = /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[\t\n\f\r ])?|([\s\S]))/g;

// Every HTML5 named entity that expands to ASCII punctuation or whitespace.
// Letters never need named decoding: `url(` and `javascript:` only need `:`, `(`.
const NAMED_ENTITIES: Record<string, string> = {
  Tab: "\t",
  tab: "\t",
  NewLine: "\n",
  newline: "\n",
  nbsp: "\u00a0",
  excl: "!",
  quot: '"',
  num: "#",
  dollar: "$",
  percnt: "%",
  amp: "&",
  apos: "'",
  lpar: "(",
  rpar: ")",
  ast: "*",
  plus: "+",
  comma: ",",
  period: ".",
  sol: "/",
  colon: ":",
  semi: ";",
  lt: "<",
  equals: "=",
  gt: ">",
  quest: "?",
  commat: "@",
  lsqb: "[",
  bsol: "\\",
  rsqb: "]",
  Hat: "^",
  lowbar: "_",
  grave: "`",
  lcub: "{",
  verbar: "|",
  rcub: "}",
  tilde: "~",
};

// Named references browsers accept without a trailing semicolon.
const LEGACY_ENTITIES = new Set(["lt", "gt", "amp", "quot", "nbsp", "apos"]);
const MAX_DECODE_PASSES = 4;

function codePoint(value: number): string {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 0x10ffff ||
    (value >= 0xd800 && value <= 0xdfff)
  ) {
    return "\uFFFD";
  }
  return String.fromCodePoint(value);
}

/** Decodes numeric and named character references the way an HTML parser would. */
export function decodeCharacterReferences(value: string): string {
  return value.replace(
    CHARACTER_REFERENCE,
    (match, body: string, semicolon: string) => {
      if (body.startsWith("#x") || body.startsWith("#X")) {
        return codePoint(Number.parseInt(body.slice(2), 16));
      }
      if (body.startsWith("#")) {
        return codePoint(Number.parseInt(body.slice(1), 10));
      }
      const named = NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()];
      if (named === undefined) return match;
      if (!semicolon && !LEGACY_ENTITIES.has(body)) return match;
      return named;
    }
  );
}

/** Decodes CSS backslash escapes (`\\72 ` → `r`) used in presentation attributes. */
function decodeCssEscapes(value: string): string {
  return value.replace(
    CSS_ESCAPE,
    (match, hex: string | undefined, char: string | undefined) => {
      if (hex !== undefined) return codePoint(Number.parseInt(hex, 16));
      return char === "\n" ? "" : (char ?? match);
    }
  );
}

function decodeFully(value: string): string {
  let current = value;
  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    const decoded = decodeCssEscapes(decodeCharacterReferences(current));
    if (decoded === current) break;
    current = decoded;
  }
  return current;
}

/** Entity-decoded, CSS-unescaped, control-stripped, whitespace-collapsed, lowercased form. */
function forChecks(value: string): string {
  return decodeFully(value).replace(ALL_CONTROL_AND_SPACE, "").toLowerCase();
}

function hasOnlyInternalUrlReferences(collapsed: string): boolean {
  const opens = collapsed.match(URL_FUNCTION_OPEN)?.length ?? 0;
  const references = collapsed.match(URL_FUNCTION) ?? [];
  if (opens !== references.length) return false;
  return references.every((reference) => {
    const inner = reference
      .slice("url(".length, -1)
      .replace(/^['"]|['"]$/g, "");
    return INTERNAL_REFERENCE.test(inner);
  });
}

function isSafeValue(value: string): boolean {
  const collapsed = forChecks(value);
  if (FORBIDDEN_VALUE.test(collapsed)) return false;
  return hasOnlyInternalUrlReferences(collapsed);
}

/** Text content must stay text: decoded markup such as `&lt;img onerror=…&gt;` is refused. */
function isSafeText(value: string): boolean {
  return isSafeValue(value) && !/<[a-z!/?]/i.test(forChecks(value));
}

interface Attribute {
  name: string;
  value: string | null;
}

interface Tag {
  kind: "open" | "close";
  name: string;
  attributes: Attribute[];
  selfClosing: boolean;
}

interface ParsedTag {
  tag: Tag;
  end: number;
}

function isWhitespace(char: string): boolean {
  return WHITESPACE.test(char);
}

function skipWhitespace(source: string, from: number): number {
  let i = from;
  while (i < source.length && isWhitespace(source[i])) i += 1;
  return i;
}

/** Parses one tag starting at `start` (`source[start] === "<"`), or null when malformed. */
function parseTag(source: string, start: number): ParsedTag | null {
  let i = start + 1;
  const closing = source[i] === "/";
  if (closing) i += 1;

  TAG_NAME.lastIndex = i;
  const nameMatch = TAG_NAME.exec(source);
  if (!nameMatch) return null;
  const name = nameMatch[0];
  i += name.length;

  const attributes: Attribute[] = [];
  let selfClosing = false;
  let closed = false;
  while (i < source.length) {
    i = skipWhitespace(source, i);
    if (i >= source.length) return null;
    const char = source[i];
    if (char === ">") {
      closed = true;
      i += 1;
      break;
    }
    if (char === "/") {
      if (source[i + 1] === ">") {
        selfClosing = true;
        closed = true;
        i += 2;
        break;
      }
      // HTML treats a stray `/` between attributes as whitespace.
      i += 1;
      continue;
    }
    if (closing) return null;

    let end = i;
    while (
      end < source.length &&
      !isWhitespace(source[end]) &&
      !"/=><'`\"".includes(source[end])
    ) {
      end += 1;
    }
    const attrName = source.slice(i, end);
    if (!ATTRIBUTE_NAME.test(attrName)) return null;
    i = skipWhitespace(source, end);

    let value: string | null = null;
    if (source[i] === "=") {
      i = skipWhitespace(source, i + 1);
      const quote = source[i];
      if (quote === '"' || quote === "'") {
        const close = source.indexOf(quote, i + 1);
        if (close === -1) return null;
        value = source.slice(i + 1, close);
        i = close + 1;
      } else {
        let valueEnd = i;
        while (
          valueEnd < source.length &&
          !isWhitespace(source[valueEnd]) &&
          source[valueEnd] !== ">"
        ) {
          valueEnd += 1;
        }
        value = source.slice(i, valueEnd);
        if (!value) return null;
        i = valueEnd;
      }
    }
    attributes.push({ name: attrName, value });
  }
  if (!closed) return null;

  return {
    tag: { kind: closing ? "close" : "open", name, attributes, selfClosing },
    end: i,
  };
}

interface Markup {
  tags: Tag[];
  text: string[];
}

function parseMarkup(source: string): Markup | null {
  const tags: Tag[] = [];
  const text: string[] = [];
  let i = 0;
  while (i < source.length) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      text.push(source.slice(i));
      break;
    }
    text.push(source.slice(i, lt));
    const parsed = parseTag(source, lt);
    if (!parsed || parsed.end <= lt) return null;
    tags.push(parsed.tag);
    i = parsed.end;
  }
  return { tags, text };
}

function isAllowedTag(tag: Tag): boolean {
  const name = tag.name.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(name)) return false;
  if (tag.kind === "close") return tag.attributes.length === 0;
  for (const attribute of tag.attributes) {
    const rawName = attribute.name.toLowerCase();
    const localName = rawName.split(":").pop() ?? rawName;
    const decodedName = forChecks(attribute.name);
    if (
      rawName.startsWith("on") ||
      localName.startsWith("on") ||
      decodedName.startsWith("on")
    ) {
      return false;
    }
    if (localName === "style" || localName === "href") return false;
    if (attribute.value !== null && !isSafeValue(attribute.value)) return false;
  }
  return true;
}

/** Requires exactly one balanced `<svg>…</svg>` root containing only allowlisted elements. */
function hasValidStructure(markup: Markup): boolean {
  const { tags } = markup;
  if (tags.length < 2) return false;
  const first = tags[0];
  const last = tags[tags.length - 1];
  if (!first || !last) return false;
  if (first.kind !== "open" || first.name.toLowerCase() !== "svg") return false;
  if (last.kind !== "close" || last.name.toLowerCase() !== "svg") return false;
  if (first.selfClosing) return false;

  const stack: string[] = [];
  for (const tag of tags) {
    const name = tag.name.toLowerCase();
    if (!isAllowedTag(tag)) return false;
    if (tag.kind === "open") {
      if (!tag.selfClosing) stack.push(name);
    } else {
      const opened = stack.pop();
      if (opened !== name) return false;
      // The root closes exactly once, at the very end.
      if (stack.length === 0 && tag !== last) return false;
    }
  }
  return stack.length === 0;
}

/**
 * Returns a trimmed SVG only when it is a single `<svg>` document made of
 * allowlisted shape/definition elements with no scripts, styles, event
 * handlers, external references, or active content. Otherwise null.
 */
export function sanitizeLogoSvg(raw: string | undefined): string | null {
  if (!raw) return null;
  const source = raw.trim().replace(CONTROL_CHARS, "");
  if (!source || source.length > MAX_LOGO_SVG_LENGTH) return null;
  if (!ROOT_OPEN.test(source) || !ROOT_CLOSE.test(source)) return null;

  const markup = parseMarkup(source);
  if (!markup) return null;
  if (!hasValidStructure(markup)) return null;
  if (!markup.text.every((chunk) => isSafeText(chunk))) return null;
  return source;
}

export function isSafeLogoSvg(raw: string): boolean {
  return sanitizeLogoSvg(raw) !== null;
}

const DATA_IMAGE_URL = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;
const CONTROL_IN_URL = /[\u0000-\u001F\u007F]/;

/**
 * Allows `https://`, `http://`, same-origin paths starting with a single `/`,
 * and small raster `data:image/*;base64` URLs. Everything else — including
 * protocol-relative `//host` and `/\host` forms — is rejected.
 */
export function safeMediaUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value || CONTROL_IN_URL.test(value)) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) {
    const next = value[1];
    return next === undefined || (next !== "/" && next !== "\\") ? value : null;
  }
  if (value.length > MAX_DATA_URL_LENGTH) return null;
  if (DATA_IMAGE_URL.test(value)) return value;
  return null;
}
