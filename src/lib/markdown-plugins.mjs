// 원문 마크다운을 그릴 때 쓰는 플러그인 (src/components/markdown.tsx, ADR-0009).
// 의존성을 더하지 않으려고 트리를 직접 돈다. 사이트와 테스트(scripts/lib/)가 같이 쓴다.

import { techLogo } from "./tech-logos.mjs";

/** 원문 HTML이 정한 style 속성과 style 요소(인쇄용 규칙)를 버린다 (rehype). 모양은 globals.css의 .md가 정한다. */
export function rehypeDropStyle() {
  const walk = (node) => {
    if (node.properties) delete node.properties.style;
    if (node.children) node.children = node.children.filter((c) => !(c.type === "element" && c.tagName === "style"));
    node.children?.forEach(walk);
  };
  return (tree) => walk(tree);
}

/**
 * 원문의 그림 묶음(div.fig: 인라인 svg와 설명 한 줄)에서 svg를 상자(div.md-figure)로 감싼다 (rehype).
 * 그림은 폭 700 기준으로 그려져 좁은 화면에 맞춰 줄이면 글자가 읽히지 않는다. 상자 안에서만 옆으로 넘기고 설명 줄은 넘기지 않는다.
 * 넓은 표의 상자처럼 키보드로도 넘길 수 있게 역할과 이름, 초점을 준다. 이름은 svg의 aria-label에서 콜론 앞이다.
 * 모양은 globals.css의 .md-figure가 정한다.
 */
export function rehypeFigures() {
  const isFig = (node) => node.type === "element" && node.tagName === "div" && (node.properties?.className ?? []).includes("fig");
  const wrap = (svg) => ({
    type: "element",
    tagName: "div",
    properties: {
      className: ["md-figure"],
      role: "region",
      ariaLabel: String(svg.properties?.ariaLabel ?? "").split(":")[0].trim() || "그림",
      tabIndex: 0,
    },
    children: [svg],
  });
  const walk = (node) => {
    if (!node.children) return;
    if (isFig(node)) {
      node.children = node.children.map((c) => (c.type === "element" && c.tagName === "svg" ? wrap(c) : c));
      return;
    }
    node.children.forEach(walk);
  };
  return (tree) => walk(tree);
}

/**
 * 첫 칸의 글이 긴 표에 표시(md-long-first)를 붙인다 (rehype).
 * .md 표의 첫 칸은 이름표라 줄을 바꾸지 않는다. "기술적 결정" 표처럼 첫 칸이 문장이면 첫 칸이 표를 다 차지해 둘째 칸이 좁아진다.
 * 그런 표만 첫 칸도 줄을 바꾸게 한다. 모양은 globals.css의 .md-long-first가 정한다.
 * 첫 칸의 글이 over자를 넘는 표와, 머리글 첫 칸이 headers 가운데 하나인 표가 해당한다. "결정" 표는 첫 칸이 모두 짧은 문장(28자)일 수 있는데,
 * 길이 기준을 그만큼 낮추면 이름과 명령어를 나눈 스킬 표(22~24자)와 여유가 거의 없다.
 * 칸이 셋 이상이고 첫 칸 뒤의 칸이 모두 수치(0.467, 28/30, 966ms, 3.3%p 같은 값)인 표(검색 지표 표)도 해당하고, md-numeric을 더 붙인다.
 * 수치 칸은 짧아 표가 좁은 화면 폭에 들어갈 수 있는데, 첫 칸이 줄을 바꾸지 않으면 첫 칸이 화면을 다 쓰고 수치가 옆으로 밀린다.
 * 머리글 문구로 고르지 않는 것은 원문의 머리글이 바뀌어도 그대로 맞게 하려는 것이다. 스킬 표는 두 칸이라 해당하지 않는다.
 */
const NUMBER = String.raw`[-+]?\d[\d,]*(?:\.\d+)?\s?(?:%p?|[A-Za-z]{1,3}|[가-힣]{1,2})?`;
const NUMERIC = new RegExp(`^${NUMBER}(?:\\s?/\\s?${NUMBER})?$`);

export function rehypeLongFirstColumn({ over = 30, headers = ["결정"] } = {}) {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  const elements = (node, tag) => (node?.children ?? []).filter((c) => c.type === "element" && c.tagName === tag);
  const cells = (tr) => elements(tr, "td").map((td) => text(td).trim());
  const mark = (table) => {
    const rows = elements(table, "tbody").flatMap((tbody) => elements(tbody, "tr"));
    const head = elements(table, "thead").flatMap((thead) => elements(thead, "tr"))[0];
    const named = headers.includes(text(elements(head, "th")[0] ?? { children: [] }).trim());
    const long = named || rows.some((tr) => (cells(tr)[0] ?? "").length > over);
    const numeric =
      rows.length > 0 && rows.every((tr) => cells(tr).length >= 3 && cells(tr).slice(1).every((cell) => NUMERIC.test(cell)));
    const added = [...(long || numeric ? ["md-long-first"] : []), ...(numeric ? ["md-numeric"] : [])];
    if (added.length) table.properties = { ...table.properties, className: [...(table.properties?.className ?? []), ...added] };
  };
  const walk = (node) => {
    for (const child of node.children ?? []) {
      if (child.type === "element" && child.tagName === "table") mark(child);
      else walk(child);
    }
  };
  return (tree) => walk(tree);
}

/**
 * 원문 HTML 링크(<a>…</a>) 안의 글에는 링크를 다시 걸지 않는다 (remark).
 * GFM은 글 속의 주소를 자동 링크로 만든다. 링크 글자가 주소인 원문 링크(포트폴리오 "한눈에 보기"의 Jake English 칸)에서는
 * <a> 안에 <a>가 생기고, 브라우저가 이를 빈 링크와 링크 둘로 나눠 ↗가 두 번 보인다. 그 안의 링크는 글자만 남긴다.
 */
export function remarkNoNestedLinks() {
  const OPEN = /^<a(\s[^>]*)?>$/i;
  const CLOSE = /^<\/a\s*>$/i;
  const walk = (node) => {
    if (!node.children) return;
    let depth = 0;
    node.children = node.children.flatMap((child) => {
      if (child.type === "html") {
        const tag = child.value.trim();
        if (OPEN.test(tag)) depth++;
        else if (CLOSE.test(tag)) depth = Math.max(0, depth - 1);
        return [child];
      }
      if (depth > 0 && child.type === "link") return child.children;
      walk(child);
      return [child];
    });
  };
  return (tree) => walk(tree);
}

/**
 * 문단 안의 줄바꿈을 그대로 줄바꿈으로 그린다 (remark).
 * 마크다운은 빈 줄 없이 바꾼 줄을 한 문단으로 붙인다. 이력서의 강점 다섯 줄과 동료 평가 인용이 한 줄로 이어지지 않게 한다.
 * mdast의 text만 바꾸므로 코드와 블록 사이 공백에는 닿지 않는다.
 */
export function remarkSoftBreaks() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value.includes("\n")) {
        walk(child);
        return [child];
      }
      return child.value
        .split("\n")
        .flatMap((part, i) => [...(i > 0 ? [{ type: "break" }] : []), ...(part ? [{ type: "text", value: part }] : [])]);
    });
  };
  return (tree) => walk(tree);
}

/**
 * 절 제목(h2)에 정해 둔 id를 붙인다 (rehype). ids는 제목 글자 → id다.
 * 모르는 제목이면 예외를 던져 빌드를 멈춘다. 목차가 가리킬 곳이 없는 채로 배포되지 않게 한다.
 */
export function rehypeHeadingIds({ ids }) {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  const walk = (node) => {
    if (node.type === "element" && node.tagName === "h2") {
      const title = text(node).trim();
      if (!Object.hasOwn(ids, title)) throw new Error(`id를 정하지 않은 절 제목입니다: ${title}`);
      node.properties = { ...node.properties, id: ids[title] };
    }
    node.children?.forEach(walk);
  };
  return (tree) => walk(tree);
}

/**
 * 머리글 문단(label, 이력서의 **Peer Review**) 바로 뒤의 인용을 상자 하나(div.md-review)로 묶는다 (rehype).
 * 원문 글은 고치지 않고 묶음만 더한다. 모양은 globals.css의 .md-review가 정한다.
 * quotes({ id, text })는 그 글이 든 상자에 id를 붙인다. 다른 페이지에서 한 상자로 바로 보내려고 쓴다(홈 About의 동료 평가).
 * 글이 든 상자를 못 찾으면 예외를 던져 빌드를 멈춘다. 링크가 갈 곳이 없는 채로 배포되지 않게 한다.
 * 한 글이 여러 상자에 들어 있거나(id가 겹친다), 한 상자에 글이 둘 이상 걸려도(상자 하나에 id는 하나다) 멈춘다.
 */
export function rehypeReviews({ label, quotes = [] }) {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  return (tree) => {
    const found = new Set();
    const walk = (node) => {
      if (!node.children) return;
      const children = [];
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        // 머리글과 인용 사이의 줄바꿈 글자는 건너뛰고 다음 요소를 본다
        let j = i + 1;
        while (node.children[j]?.type === "text" && !node.children[j].value.trim()) j++;
        const next = node.children[j];
        const isLabel = child.type === "element" && child.tagName === "p" && text(child).trim() === label;
        if (!isLabel || next?.type !== "element" || next.tagName !== "blockquote") {
          walk(child);
          children.push(child);
          continue;
        }
        const box = { type: "element", tagName: "div", properties: { className: ["md-review"] }, children: [child, next] };
        const matches = quotes.filter((q) => text(next).includes(q.text));
        if (matches.length > 1) throw new Error(`한 상자에 글이 둘 이상 걸렸습니다: ${matches.map((q) => q.text).join(", ")}`);
        const [quote] = matches;
        if (quote) {
          if (found.has(quote.id)) throw new Error(`글이 든 상자가 둘 이상입니다: ${quote.text}`);
          box.properties.id = quote.id;
          found.add(quote.id);
        }
        children.push(box);
        i = j;
      }
      node.children = children;
    };
    walk(tree);
    const missing = quotes.filter((q) => !found.has(q.id));
    if (missing.length) throw new Error(`${label} 상자에서 찾지 못한 글입니다: ${missing.map((q) => q.text).join(", ")}`);
  };
}

/**
 * 좁은 화면에서 넘치는 이력서 표를 행마다 상자로 그릴 수 있게 표시한다 (docs/guide/UI_모바일_표_20261017.md).
 * 네 칸 이상이거나 본문 행이 하나뿐인 표(연락처, 학력)를 고른다. 여러 행에 세 칸 이하인 표(수상)는 그대로 둔다.
 * 모양은 globals.css의 .md-stack이 정한다. CSS의 :has() 안에는 :has()를 못 써서, 고르는 일은 여기서 한다.
 * - 칸마다 맨 앞에 열 머리글 이름표(.md-label)를 넣고, 원래 내용은 값(.md-value)으로 감싼다.
 *   이름표를 CSS ::before로 그리면 화면 읽기 프로그램이 열 머리글과 함께 두 번 읽어 aria-hidden 글자로 넣는다.
 * - CSS로 display를 바꾸면 브라우저가 표 구조를 접근성 트리에서 지울 수 있어 역할(role)을 적는다.
 */
export function rehypeStackTables() {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  const elements = (node, tag) => (node?.children ?? []).filter((c) => c.type === "element" && (!tag || c.tagName === tag));
  const withProps = (node, props) => {
    node.properties = { ...node.properties, ...props };
  };

  const stack = (table) => {
    const [thead] = elements(table, "thead");
    const [tbody] = elements(table, "tbody");
    if (!thead || !tbody) return;
    const heads = elements(elements(thead, "tr")[0], "th").map((th) => text(th).trim());
    const rows = elements(tbody, "tr");
    if (heads.length < 4 && rows.length !== 1) return;

    withProps(table, { className: [...(table.properties?.className ?? []), "md-stack"], role: "table" });
    for (const group of [thead, tbody]) {
      withProps(group, { role: "rowgroup" });
      for (const tr of elements(group, "tr")) {
        withProps(tr, { role: "row" });
        elements(tr).forEach((cell, i) => {
          if (cell.tagName === "th") return withProps(cell, { role: "columnheader" });
          withProps(cell, { role: "cell" });
          // 칸의 원래 내용은 값(.md-value) 하나로 감싼다. 글자와 굵은 글자, 링크가 섞인 칸도 격자의 값 칸 하나에 머문다.
          const label = { type: "element", tagName: "span", properties: { className: ["md-label"], ariaHidden: "true" }, children: [{ type: "text", value: heads[i] ?? "" }] };
          const value = { type: "element", tagName: "span", properties: { className: ["md-value"] }, children: cell.children };
          cell.children = [label, value];
        });
      }
    }
  };

  return (tree) => {
    const walk = (node) => {
      for (const child of elements(node)) (child.tagName === "table" ? stack : walk)(child);
    };
    walk(tree);
  };
}

/**
 * 굵은 글씨만 있는 줄 바로 뒤에 목록이 오면 그 줄을 목록의 묶음 제목(.md-group)으로 표시한다 (rehype).
 * 이력서 업무 경험의 "사업 기획", "서비스 개발" 같은 줄이다. 모양은 globals.css의 .md-group이 정한다.
 * 자기소개의 대괄호 이름표([핵심 역량] 등)는 고르지 않는다. 같은 절의 다른 이름표 뒤에는 문단이 와서 간격을 맞춘다.
 * 굵은 글씨 뒤에 글이 더 있는 줄(직함과 기간, 기타 경력의 회사 줄)도 고르지 않는다.
 */
export function rehypeGroupTitles() {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  const blank = (node) => node.type === "text" && !node.value.trim();
  const isTitle = (node) => {
    if (node.type !== "element" || node.tagName !== "p") return false;
    const kids = node.children.filter((c) => !blank(c));
    return kids.length === 1 && kids[0].type === "element" && kids[0].tagName === "strong" && !text(node).trim().startsWith("[");
  };
  const walk = (node) => {
    const kids = (node.children ?? []).filter((c) => !blank(c));
    kids.forEach((child, i) => {
      const next = kids[i + 1];
      if (isTitle(child) && next?.type === "element" && ["ul", "ol"].includes(next.tagName)) {
        child.properties = { ...child.properties, className: [...(child.properties?.className ?? []), "md-group"] };
      }
      walk(child);
    });
  };
  return (tree) => walk(tree);
}

/**
 * 인라인 코드만 늘어선 문단을 칩 목록(ul.md-chips)으로 바꾼다 (rehype).
 * 이력서의 스킬 줄과 프로젝트 스택 줄이다. 기술 이름 목록이라 /work의 스택 칩과 같은 모양으로 그린다(globals.css .md-chips).
 * 문장 안의 코드처럼 다른 글과 섞인 코드는 그대로 둔다.
 * logos(이름 → SVG path, src/lib/tech-logos.mjs)에 있는 이름은 칩 앞에 단색 로고를 넣는다. 찾는 규칙은 /work 칩과 같은 techLogo다.
 * 로고는 aria-hidden이라 화면 낭독기는 이름만 읽는다.
 */
export function rehypeChipLists({ logos = {} } = {}) {
  const text = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(text).join(""));
  const logo = (name) => {
    const d = techLogo(name, logos);
    if (!d) return [];
    const path = { type: "element", tagName: "path", properties: { d }, children: [] };
    return [{ type: "element", tagName: "svg", properties: { className: ["md-chip-logo"], viewBox: "0 0 24 24", ariaHidden: "true" }, children: [path] }];
  };
  const blank = (node) => node.type === "text" && !node.value.trim();
  const isChips = (node) => {
    if (node.type !== "element" || node.tagName !== "p") return false;
    const kids = node.children.filter((c) => !blank(c));
    return kids.length > 0 && kids.every((c) => c.type === "element" && c.tagName === "code");
  };
  const walk = (node) => {
    (node.children ?? []).forEach((child, i) => {
      if (!isChips(child)) return walk(child);
      node.children[i] = {
        type: "element",
        tagName: "ul",
        properties: { className: ["md-chips"] },
        children: child.children
          .filter((c) => !blank(c))
          .map((code) => ({ type: "element", tagName: "li", properties: {}, children: [...logo(text(code).trim()), ...code.children] })),
      };
    });
  };
  return (tree) => walk(tree);
}
