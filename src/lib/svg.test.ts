import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import {
  MAX_DATA_URL_LENGTH,
  MAX_LOGO_SVG_LENGTH,
  decodeCharacterReferences,
  isSafeLogoSvg,
  safeMediaUrl,
  sanitizeLogoSvg,
} from "./svg";

const koe = SEED_TOURNAMENTS.find((t) => t.slug === "king-of-europe-2027");
const KOE_CROWN = koe?.logoSvg ?? "";

const wrap = (inner: string): string => `<svg>${inner}</svg>`;

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("sanitizeLogoSvg · valid logos", () => {
  it("accepts the King of Europe crown SVG unchanged", () => {
    expect(KOE_CROWN).toContain("<svg");
    expect(sanitizeLogoSvg(KOE_CROWN)).toBe(KOE_CROWN);
    expect(sanitizeLogoSvg(`  \n${KOE_CROWN}\n  `)).toBe(KOE_CROWN);
    expect(isSafeLogoSvg(KOE_CROWN)).toBe(true);
  });

  it("accepts every allowlisted tag with gradients, clip paths and masks", () => {
    const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <title>King &amp; Europe</title>
      <desc>A crown &amp; sceptre</desc>
      <defs>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e5a93b"/>
          <stop offset="100%" stop-color="#c3a56c"/>
        </linearGradient>
        <radialGradient id="glow"><stop offset="50%" stop-color="#e5484d" stop-opacity="0.5"/></radialGradient>
        <clipPath id="clip"><rect x="0" y="0" width="10" height="10"/></clipPath>
        <mask id="fade"><rect width="10" height="10" fill="#fff" fill-opacity="url(#glow)"/></mask>
      </defs>
      <g clip-path="url(#clip)" mask="url(#fade)">
        <path d="M1 9 L3 2 L5 6 L7 1 L9 9 Z" fill="url(#gold)" stroke="#c3a56c" stroke-width="0.5"/>
        <circle cx="5" cy="5" r="1" fill="url( #gold )"/>
        <ellipse cx="5" cy="5" rx="4" ry="2" fill="url('#gold')"/>
        <rect x="1" y="8" width="8" height="1"/>
        <line x1="1" y1="1" x2="9" y2="1"/>
        <polyline points="1,1 5,9 9,1"/>
        <polygon points="1,1 5,9 9,1"/>
      </g>
    </svg>`;
    expect(sanitizeLogoSvg(logo)).toBe(logo.trim());
  });

  it("is case-insensitive for tags and attributes and tolerates stray slashes", () => {
    const logo = '<SVG VIEWBOX="0 0 1 1"><G><PATH d="M0 0"/></G></SVG>';
    expect(sanitizeLogoSvg(logo)).toBe(logo);
    expect(sanitizeLogoSvg(wrap('<path/ d="M0 0"/>'))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap('<path d="M0 0" />'))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap('<path d=M0L1Z/>'))).toBeNull();
    expect(sanitizeLogoSvg(wrap("<path d='M0 0'/>"))).not.toBeNull();
  });

  it("returns null for empty, oversized, unwrapped, multi-root or trailing content", () => {
    expect(sanitizeLogoSvg(undefined)).toBeNull();
    expect(sanitizeLogoSvg("")).toBeNull();
    expect(sanitizeLogoSvg("   ")).toBeNull();
    expect(sanitizeLogoSvg(`${wrap('<path d="M0 0"/>')}`.repeat(2))).toBeNull();
    expect(sanitizeLogoSvg(`${wrap('<path d="M0 0"/>')} trailing`)).toBeNull();
    expect(sanitizeLogoSvg(`${wrap('<path d="M0 0"/>')}<!-- x -->`)).toBeNull();
    expect(sanitizeLogoSvg("<path d=\"M0 0\"/>")).toBeNull();
    expect(sanitizeLogoSvg("<div></div>")).toBeNull();
    expect(sanitizeLogoSvg(KOE_CROWN.slice(0, -1))).toBeNull();
    const padded = wrap(`<path d="M0 ${"0".repeat(MAX_LOGO_SVG_LENGTH)}"/>`);
    expect(padded.length).toBeGreaterThan(MAX_LOGO_SVG_LENGTH);
    expect(sanitizeLogoSvg(padded)).toBeNull();
    expect(isSafeLogoSvg(padded)).toBe(false);
  });

  it("requires balanced, properly nested elements", () => {
    expect(sanitizeLogoSvg("<svg><g></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg><g></g></g></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg><path d=\"M0 0\"></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg/>")).toBeNull();
    expect(sanitizeLogoSvg("<svg></svg><svg></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg><g><path d=\"M0 0\"/></g></svg>")).not.toBeNull();
  });
});

describe("sanitizeLogoSvg · forbidden tags", () => {
  const forbidden = [
    "<script>alert(1)</script>",
    "<style>@import url(https://evil.example/x.css);</style>",
    "<a href=\"https://evil.example\">x</a>",
    "<a xlink:href=\"#x\">x</a>",
    "<animate attributeName=\"href\" to=\"javascript:alert(1)\"/>",
    "<set attributeName=\"onload\" to=\"alert(1)\"/>",
    "<animateTransform attributeName=\"transform\"/>",
    '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)/></foreignObject>',
    "<iframe src=\"https://evil.example\"/>",
    "<image href=\"https://evil.example/x.png\"/>",
    "<feImage href=\"https://evil.example/x.png\"/>",
    "<filter><feImage href=\"x\"/></filter>",
    "<use href=\"#x\"/>",
    "<use xlink:href=\"#x\"/>",
    "<object data=\"x\"/>",
    "<embed src=\"x\"/>",
    "<link rel=\"stylesheet\" href=\"x.css\"/>",
    "<meta http-equiv=\"refresh\" content=\"0;url=javascript:alert(1)\"/>",
    "<text>hello</text>",
    "<symbol id=\"x\"><path d=\"M0 0\"/></symbol>",
    "<switch><g/></switch>",
    "<svg:script>alert(1)</svg:script>",
    "<html><body/></html>",
    "<img src=x onerror=alert(1)>",
    "<math><mtext></mtext></math>",
    "<base href=\"javascript:alert(1)//\"/>",
    "<form><button formaction=\"javascript:alert(1)\"/></form>",
  ];
  it.each(forbidden)("rejects %s", (payload) => {
    expect(sanitizeLogoSvg(wrap(payload))).toBeNull();
    expect(isSafeLogoSvg(wrap(payload))).toBe(false);
  });

  it("rejects comments, CDATA, processing instructions and doctypes", () => {
    expect(sanitizeLogoSvg(wrap("<!-- hello --><path d=\"M0 0\"/>"))).toBeNull();
    expect(sanitizeLogoSvg(wrap("<![CDATA[x]]><path d=\"M0 0\"/>"))).toBeNull();
    expect(sanitizeLogoSvg(wrap("<?xml version=\"1.0\"?><path d=\"M0 0\"/>"))).toBeNull();
    expect(sanitizeLogoSvg("<!DOCTYPE svg><svg></svg>")).toBeNull();
    expect(sanitizeLogoSvg(wrap("<path d=\"a < b\"/>"))).not.toBeNull();
  });
});

describe("sanitizeLogoSvg · forbidden attributes", () => {
  const handlers = [
    "<svg onload=alert(1)>",
    "<svg OnLoad=\"alert(1)\">",
    "<svg onload =\"alert(1)\">",
    "<svg onload\n=\nalert(1)>",
    "<svg onload>",
    "<svg onload=>",
    "<svg/onload=alert(1)>",
    "<svg\x00onload=alert(1)>",
    "<svg\x01onload=alert(1)>",
    "<svg ONCLICK=\"x\" onmouseover=\"y\" onanimationstart=\"z\">",
    "<svg on-pointerdown=\"x\">",
    "<path xml:onload=\"x\"/>",
  ];
  it.each(handlers)("rejects event handler in %j", (payload) => {
    expect(sanitizeLogoSvg(`${payload}</svg>`)).toBeNull();
    expect(sanitizeLogoSvg(wrap(payload.replace("<svg", "<path d=\"M0 0\"")))).toBeNull();
  });

  it("rejects style attributes in every form", () => {
    for (const payload of [
      "<svg style=\"fill:red\">",
      "<svg STYLE=\"background:url(https://evil.example/x.svg#a)\">",
      "<svg style>",
      "<g style=\"x:expression(alert(1))\">",
    ]) {
      expect(sanitizeLogoSvg(`${payload}</svg>`)).toBeNull();
      expect(sanitizeLogoSvg(wrap(payload))).toBeNull();
    }
  });

  it("rejects href and xlink:href attributes regardless of value", () => {
    for (const payload of [
      "<use href=\"#x\"/>",
      "<use xlink:href=\"#x\"/>",
      "<use XLINK:HREF=\"#x\"/>",
      "<use xmlns:xlink=\"http://www.w3.org/1999/xlink\" href=\"x\"/>",
      "<path href=\"https://evil.example/x.svg#a\"/>",
      "<a href=\"x\"/>",
    ]) {
      expect(sanitizeLogoSvg(wrap(payload))).toBeNull();
    }
    expect(sanitizeLogoSvg(wrap("<path xmlns:xlink=\"http://www.w3.org/1999/xlink\" d=\"M0 0\"/>"))).not.toBeNull();
  });

  it("rejects malformed, unterminated or empty attributes", () => {
    expect(sanitizeLogoSvg("<svg onload=\"alert(1)></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg attr=\"unterminated></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg attr=></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg =onload=x></svg>")).toBeNull();
    expect(sanitizeLogoSvg("<svg attr=\"a\"attr2=\"b\"></svg>")).not.toBeNull();
    expect(sanitizeLogoSvg("<svg attr=\"a\" attr2=\"b\"/></svg>")).toBeNull();
  });
});

describe("sanitizeLogoSvg · URL, CSS and entity bypasses", () => {
  const bypasses = [
    "<path d=\"M0 0\" fill=\"javascript:alert(1)\"/>",
    "<path onclick=\"javascript&colon;alert(1)\"/>",
    "<desc>javascript&colon;alert(1)</desc>",
    "<desc>java&#115;cript&#58;alert(1)</desc>",
    "<desc>&#x6a;&#x61;&#x76;&#x61;&#x73;&#x63;&#x72;&#x69;&#x70;&#x74;&#x3a;alert(1)</desc>",
    "<desc>&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)</desc>",
    "<desc>&amp;colon;javascript&colon;</desc>",
    "<desc>java&#x09;script:alert(1)</desc>",
    "<desc>java&#10;script:alert(1)</desc>",
    "<desc>java&#13;script:alert(1)</desc>",
    "<desc>java\tscript:alert(1)</desc>",
    "<desc> javascript:alert(1)</desc>",
    "<desc>JAVASCRIPT:alert(1)</desc>",
    "<desc>vbscript:msgbox(1)</desc>",
    "<desc>VB&#x53;cript:msgbox(1)</desc>",
    "<desc>data:text/html;base64,PHNjcmlwdD4=</desc>",
    "<path fill=\"data:image/svg+xml;base64,PHN2Zz4=\"/>",
    "<desc>@import url(https://evil.example/x.css)</desc>",
    "<desc>@import 'https://evil.example/x.css'</desc>",
    "<path fill=\"url(https://evil.example/x.svg#a)\"/>",
    "<path fill=\"url(http://evil.example/x.svg#a)\"/>",
    "<path fill=\"url(//evil.example/x.svg#a)\"/>",
    "<path fill=\"url(/images/x.svg#a)\"/>",
    "<path fill=\"url(data:image/svg+xml;base64,PHN2Zz4=#a)\"/>",
    "<path fill=\"url(javascript:alert(1))\"/>",
    "<path fill=\"url(#a) url(https://evil.example/#b)\"/>",
    "<path fill=\"url(https://evil.example/#a) url(#b)\"/>",
    "<path fill=\"url(\"/>",
    "<path fill=\"u&#114;l(https://evil.example/#a)\"/>",
    "<path fill=\"u\\72 l(https://evil.example/#a)\"/>",
    "<path fill=\"\\75 rl(https://evil.example/#a)\"/>",
    "<path fill=\"url\\28 https://evil.example/#a\\29 \"/>",
    "<path fill=\"&#117;rl(https://evil.example/#a)\"/>",
    "<path fill=\"url(&quot;https://evil.example/#a&quot;)\"/>",
    "<path fill=\"url('https://evil.example/#a')\"/>",
    "<path fill=\"javascript&#58;alert(1)\"/>",
    "<path fill=\"jav\\61script:alert(1)\"/>",
    "<path fill=\"expression(alert(1))\"/>",
    "<desc><script>alert(1)</script></desc>",
    "<desc>&lt;script&gt;alert(1)&lt;/script&gt;</desc>",
    "<desc>&lt;img src=x onerror=alert(1)&gt;</desc>",
    "<desc>&lt;svg onload=alert(1)&gt;</desc>",
    "<path fill=\"url(#a)\" fill=\"url(https://evil.example/#b)\"/>",
    "<title>Learn more: https://evil.example/?u=data:x</title>",
  ];
  it.each(bypasses)(
    "rejects %j",
    (payload) => {
      expect(sanitizeLogoSvg(wrap(payload))).toBeNull();
      expect(isSafeLogoSvg(wrap(payload))).toBe(false);
    }
  );

  it("accepts internal fragment references and plain http namespaces", () => {
    expect(sanitizeLogoSvg(wrap('<path fill="url(#a)"/>'))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap("<path fill='url(#grad-1)'/>"))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap('<path fill="url(#a)" stroke="url(#b)"/>'))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap('<path stroke-dasharray="1,2" d="M0 0 L1 1"/>'))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap("<desc>5 &lt; 6 and 7 &gt; 3</desc>"))).not.toBeNull();
    expect(sanitizeLogoSvg(wrap("<desc>&lt;b&gt;bold&lt;/b&gt;</desc>"))).toBeNull();
    expect(sanitizeLogoSvg(wrap("<desc>Visit https://openbrackets.org/rules</desc>"))).not.toBeNull();
  });
});

describe("decodeCharacterReferences", () => {
  it("decodes decimal, hex, named, legacy and nested references", () => {
    expect(decodeCharacterReferences("&#106;&#x61;&#x4A;")).toBe("jaJ");
    expect(decodeCharacterReferences("&colon;&tab;&newline;&lt;&gt;&amp;&quot;&apos;&lpar;&rpar;&sol;&bsol;")).toBe(':\t\n<>&"\'()/\\');
    expect(decodeCharacterReferences("&lt&gt&amp")).toBe("<>&");
    expect(decodeCharacterReferences("&bogus; &copy; a&b")).toBe("&bogus; &copy; a&b");
    expect(decodeCharacterReferences("&#x110000; &#0;")).toBe("\uFFFD \uFFFD");
  });
});

describe("safeMediaUrl", () => {
  it("allows http(s) and single-slash relative paths, trimmed", () => {
    expect(safeMediaUrl("https://cdn.example.org/logo.png")).toBe("https://cdn.example.org/logo.png");
    expect(safeMediaUrl("http://cdn.example.org/logo.png")).toBe("http://cdn.example.org/logo.png");
    expect(safeMediaUrl("HTTPS://CDN.EXAMPLE.ORG/x.PNG")).toBe("HTTPS://CDN.EXAMPLE.ORG/x.PNG");
    expect(safeMediaUrl(" /images/tournaments/king-of-europe-logo.svg ")).toBe("/images/tournaments/king-of-europe-logo.svg");
    expect(safeMediaUrl("/")).toBe("/");
    expect(safeMediaUrl("/a/b/c.png?v=1#x")).toBe("/a/b/c.png?v=1#x");
    expect(safeMediaUrl("/%2F%2Fevil.com/x.png")).toBe("/%2F%2Fevil.com/x.png");
  });

  it("allows small raster data URLs up to 512KB", () => {
    expect(safeMediaUrl(TINY_PNG)).toBe(TINY_PNG);
    expect(safeMediaUrl("data:image/jpeg;base64,/9j/4AAQ")).toBe("data:image/jpeg;base64,/9j/4AAQ");
    expect(safeMediaUrl("data:image/webp;base64,UklGRg==")).toBe("data:image/webp;base64,UklGRg==");
    expect(safeMediaUrl("DATA:image/png;BASE64,iVBORw0KGgo=")).toBe("DATA:image/png;BASE64,iVBORw0KGgo=");
    expect(safeMediaUrl("DATA:IMAGE/PNG;BASE64,iVBORw0KGgo=")).toBe("DATA:IMAGE/PNG;BASE64,iVBORw0KGgo=");
    const max = `data:image/png;base64,${"A".repeat(MAX_DATA_URL_LENGTH - "data:image/png;base64,".length)}`;
    expect(max).toHaveLength(MAX_DATA_URL_LENGTH);
    expect(safeMediaUrl(max)).toBe(max);
    expect(safeMediaUrl(`${max}A`)).toBeNull();
  });

  it("rejects protocol-relative, backslash, script, and non-raster URLs", () => {
    for (const value of [
      "//evil.com/x.png",
      "//evil.com",
      " ///evil.com/x.png",
      "/\\evil.com/x.png",
      "/\tevil.com/x.png",
      "\\\\evil.com\\x.png",
      "javascript:alert(1)",
      "javascript&colon;alert(1)",
      "JaVaScRiPt:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
      "data:image/svg+xml;base64,PHN2Zz4=",
      "data:image/svg+xml,<svg onload=alert(1)>",
      "data:image/gif;base64,R0lGODlh",
      "data:image/png;base64,iVBO\nRw0K",
      "data:image/png;base64,iVBO Rw0K",

      "data:image/png;base64,",
      "data:image/png,iVBORw0KGgo=",
      "ftp://cdn.example.org/x.png",
      "file:///etc/passwd",
      "blob:https://evil.com/1234",
      "images/x.png",
      "x.png",
      "",
      "   ",
      "ht\ttp://evil.com",
      "javascript\u0000:alert(1)",
    ]) {
      expect(safeMediaUrl(value), JSON.stringify(value)).toBeNull();
    }
    expect(safeMediaUrl(undefined)).toBeNull();
  });
});
