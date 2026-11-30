import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parseFrontmatter } from "../src/lib/frontmatter.mjs";
import { capturePath, collectErrors } from "./helpers";

// 홈 화면 확인 (ADR-0008). 캡처는 test-results/에만 남고 커밋하지 않는다.
// 기대값은 사이트 전용 글(content/site/)에서 읽는다. 문구를 고쳐도 테스트는 그대로 두고, 화면에 빠진 것만 잡는다.

type Layer = { name: string; items: { name: string; usedBy: string[]; detailOnly?: boolean }[] };
type Project = {
  slug: string;
  order: number;
  title: string;
  summary: string;
  headline: string;
  liveUrl: string;
  liveLabel?: string;
  imageAlt: string;
  cardImageAlt?: string;
};
type AiWork = {
  slug: string;
  order: number;
  home?: number;
  headline: string;
};

const read = (file: string) => parseFrontmatter(readFileSync(file, "utf8"), file).data;
const home = read("content/site/home.md") as {
  headline: string;
  lines: string[];
  contact: { email: string; github: string };
  layers: Layer[];
  sections: { ai: { title: string; award: { title: string; detail: string; cta: string; href: string } } };
  about: { title: string; body: string[]; reviewsTitle: string; reviews: { quote: string; by: string; href: string }[] };
};
const readDir = <T extends { order: number }>(dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => read(`${dir}/${f}`) as T)
    .sort((a, b) => a.order - b.order);
const projects = readDir<Project>("content/site/projects");
// 홈에는 home 순서가 있는 네 장만 싣는다. 나머지는 /ai에만 있다.
const aiWorks = readDir<AiWork>("content/site/ai")
  .filter((w) => w.home !== undefined)
  .sort((a, b) => a.home! - b.home!);
// 영상 카드는 영상 목록의 마지막 두 편을 겹친다. 앞선 편이 뒤, 나중 편이 앞이다.
const videoWork = read("content/site/ai/video.md") as {
  headline: string;
  videos: { order: number; thumbnailAlt: string }[];
};
const [backVideo, frontVideo] = [...videoWork.videos].sort((a, b) => a.order - b.order).slice(-2);

test("홈이 열리고 콘솔 오류와 실패한 요청이 없다", async ({ page }) => {
  const errors = collectErrors(page);
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("문서 언어는 한국어이고, 첫 줄만 영어로 표시한다", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAttribute("lang", "en");
});

test("가로 스크롤이 생기지 않는다", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("헤더 왼쪽의 프로필 그림과 별칭 Jake가 실명 대신 홈 링크다", async ({ page }) => {
  for (const path of ["/", "/work", "/ai", "/resume"]) {
    await page.goto(path);
    const header = page.locator("body > header");
    const homeLink = header.getByRole("link", { name: "Jake", exact: true });
    await expect(homeLink).toHaveAttribute("href", "/");
    // 그림은 장식이라 대체 텍스트가 비어 있고, 불러와져 보인다.
    const avatar = homeLink.locator("img");
    await expect(avatar).toHaveAttribute("alt", "");
    await expect(avatar).toBeVisible();
    await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(header).not.toContainText("소재희");
  }
});

test("탭 아이콘(favicon.ico, icon.png)과 홈 화면 아이콘(apple-icon.png)이 있다", async ({ page, request }) => {
  await page.goto("/");
  const icons = [
    { rel: "icon", sizes: "48x48", type: "image/x-icon" },
    { rel: "icon", sizes: "192x192", type: "image/png" },
    { rel: "apple-touch-icon", sizes: "180x180", type: "image/png" },
  ];
  for (const { rel, sizes, type } of icons) {
    const href = await page.locator(`head link[rel="${rel}"][sizes="${sizes}"]`).getAttribute("href");
    const response = await request.get(href!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain(type);
  }

  // 탭 아이콘은 16, 32, 48 세 크기를 한 파일에 담는다
  const ico = await (await request.get("/favicon.ico")).body();
  const count = ico.readUInt16LE(4);
  const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i]).sort((a, b) => a - b);
  expect(sizes).toEqual([16, 32, 48]);
});

test("헤더에서 Work, AI, Resume로 갈 수 있다", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "mobile") await page.locator("header summary").click();
  const nav = page.getByRole("navigation", { name: "주요 메뉴" }).locator("visible=true");
  await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("href", "/work");
  await expect(nav.getByRole("link", { name: "AI" })).toHaveAttribute("href", "/ai");
  await expect(nav.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/resume");
});

test("헤더에 지금 보는 페이지가 표시된다", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  const nav = page.getByRole("navigation", { name: "주요 메뉴" }).locator("visible=true");
  const open = async () => {
    if (mobile) await page.locator("header summary").click();
  };
  // 메뉴 아래의 페이지(/ai/case, /ai/jake-english, /ai/axwar)는 밑줄은 같고, 화면 읽기 프로그램에는 "true"로 알린다.
  for (const [path, label, state] of [
    ["/work", "Work", "page"],
    ["/ai", "AI", "page"],
    ["/ai/case", "AI", "true"],
    ["/ai/jake-english", "AI", "true"],
    ["/ai/axwar", "AI", "true"],
    ["/resume", "Resume", "page"],
  ]) {
    await page.goto(path);
    await open();
    for (const other of ["Work", "AI", "Resume"]) {
      const link = nav.getByRole("link", { name: other });
      if (other === label) {
        await expect(link).toHaveAttribute("aria-current", state);
        // 모바일은 이름 글자에만 밑줄을 준다. 링크에 주면 옆의 페이지 제목까지 밑줄이 번진다.
        await expect(mobile ? link.locator("span").first() : link).toHaveCSS("text-decoration-line", "underline");
      } else {
        await expect(link).not.toHaveAttribute("aria-current");
      }
    }
  }
  await page.goto("/");
  await open();
  await expect(nav.locator("[aria-current]")).toHaveCount(0);
});

test("화면만 바뀌는 이동 뒤에도 헤더의 표시가 따라온다", async ({ page }, testInfo) => {
  // 헤더는 루트 레이아웃이라 다시 그려지지 않는다. 경로가 바뀌면 표시도 옮겨 가야 한다.
  // 모바일은 메뉴 링크를 누르면 메뉴가 닫히므로, 이동 뒤에 메뉴를 다시 열어 본다.
  const open = async () => {
    if (testInfo.project.name === "mobile") await page.locator("header summary").click();
  };
  await page.goto("/work");
  const nav = page.getByRole("navigation", { name: "주요 메뉴" }).locator("visible=true");
  await open();
  await nav.getByRole("link", { name: "AI" }).click();
  await expect(page).toHaveURL(/\/ai$/);
  await open();
  await expect(nav.getByRole("link", { name: "AI" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Work" })).not.toHaveAttribute("aria-current");
});

test.describe("모바일 메뉴", () => {
  // 헤더는 루트 레이아웃에 있어 페이지를 옮겨도 남는다. 열린 메뉴가 새 페이지를 가리지 않는지 본다.
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "메뉴는 모바일 폭에서만 보인다");
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });

  // 화면만 바뀌는 이동이라 헤더의 메뉴는 그대로 남는다. 닫히고 새 페이지 제목이 보여야 한다.
  test("메뉴 링크로 이동하면 메뉴가 닫힌다", async ({ page }) => {
    const menu = page.locator("header details");
    await menu.locator("summary").click();
    await expect(menu).toHaveAttribute("open", "");
    await menu.getByRole("link", { name: "Work" }).click();
    await expect(page).toHaveURL(/\/work$/);
    await expect(menu).not.toHaveAttribute("open");
    await expect(page.getByRole("heading", { level: 1, name: "포트폴리오" })).toBeInViewport();
  });

  test("메뉴 밖이나 어둡게 덮은 곳을 누르거나 Esc를 누르면 닫힌다", async ({ page }) => {
    const menu = page.locator("header details");
    const summary = menu.locator("summary");

    // 헤더의 홈 링크 옆 빈 곳(메뉴 밖)
    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    await page.mouse.click(200, 28);
    await expect(menu).not.toHaveAttribute("open");

    // 패널 아래 어둡게 덮은 곳. 페이지를 덮고 있어 그 아래 글은 눌리지 않는다.
    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    await page.mouse.click(187, 700);
    await expect(menu).not.toHaveAttribute("open");

    await summary.click();
    await expect(menu).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveAttribute("open");
    await expect(summary).toBeFocused();
  });

  test("버튼은 이름이 메뉴인 아이콘이고, 열면 X로 바뀐다", async ({ page }) => {
    const menu = page.locator("header details");
    const summary = menu.locator("summary");
    const [bars, close] = [summary.locator("svg").nth(0), summary.locator("svg").nth(1)];
    // 보이는 글자는 없고, 화면 읽기용 이름만 있다.
    await expect(summary).toHaveText("메뉴");
    await expect(summary.getByText("메뉴")).toHaveClass(/sr-only/);
    await expect(bars).toBeVisible();
    await expect(close).toBeHidden();
    const box = (await summary.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);

    await summary.click();
    await expect(bars).toBeHidden();
    await expect(close).toBeVisible();
  });

  test("패널은 헤더 아래 화면 폭 전체이고, 줄마다 그 페이지의 브라우저 제목이 있다", async ({ page }) => {
    await page.locator("header summary").click();
    const nav = page.locator("header details nav");
    const header = (await page.locator("header").boundingBox())!;
    const panel = (await nav.boundingBox())!;
    expect(panel.x).toBe(0);
    expect(panel.width).toBe(page.viewportSize()!.width);
    expect(panel.y).toBe(header.y + header.height);

    const rows = await nav.getByRole("link").evaluateAll((links) =>
      links.map((a) => ({ href: a.getAttribute("href")!, note: a.querySelectorAll("span")[1]?.textContent ?? "" })),
    );
    expect(rows.map((r) => r.href)).toEqual(["/work", "/ai", "/resume"]);
    // 페이지 제목은 그 페이지의 브라우저 제목 앞부분과 같다. 이력서의 h1은 이력서 원문의 이름이라 브라우저 제목으로 맞춘다.
    for (const { href, note } of rows) {
      await page.goto(href);
      await expect(page).toHaveTitle(`${note} · 소재희`);
    }
  });
});

test("푸터에는 저작권 한 줄만 있다", async ({ page }) => {
  for (const path of ["/", "/work"]) {
    await page.goto(path);
    const footer = page.locator("body > footer");
    await expect(footer).toHaveText("© 2026 소재희");
    await expect(footer.getByRole("link")).toHaveCount(0);
  }
});

test("다크 모드에서는 어두운 바탕을 쓴다", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const background = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(background).toBe("rgb(15, 16, 17)");
});

test.describe("첫 화면", () => {
  test("첫 줄은 두 줄로 나뉘고, 소개 두 줄과 연락 링크가 있다", async ({ page }, testInfo) => {
    await page.goto("/");
    const hero = page.getByRole("region", { name: /^Idea to\s+production\.$/ });
    const lines = await hero.getByRole("heading", { level: 1 }).evaluate((h1) => {
      return Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight));
    });
    expect(lines).toBe(2);
    for (const line of home.lines) await expect(hero.getByText(line)).toBeVisible();

    // 연락 링크는 모든 폭에서 소개 아래, 기술 층 위에 한 번만 있다. 작은 폰에서도 첫 화면에 보이게 하기 위해서다.
    const contact = hero.getByRole("list", { name: "연락" });
    await expect(contact).toHaveCount(1);
    const contactBox = (await contact.boundingBox())!;
    const layersBox = (await hero.getByRole("list", { name: "기술 층" }).boundingBox())!;
    if (testInfo.project.name === "mobile") expect(contactBox.y + contactBox.height).toBeLessThanOrEqual(layersBox.y);
    await expect(contact.getByRole("link", { name: home.contact.email })).toHaveAttribute("href", `mailto:${home.contact.email}`);
    // GitHub도 이메일처럼 주소로 보인다.
    await expect(contact.getByRole("link", { name: home.contact.github.replace(/^https:\/\//, "") })).toHaveAttribute("href", home.contact.github);
    // 이력서는 헤더의 Resume와 About의 "이력서 보기"로 간다. 첫 화면 연락 줄에는 두지 않는다.
    await expect(contact.getByRole("link", { name: "이력서 보기" })).toHaveCount(0);
  });

  test("첫 줄의 첫 낱말은 윤곽만, 마지막 낱말은 그라데이션이다", async ({ page }) => {
    await page.goto("/");
    const h1 = page.getByRole("heading", { level: 1 });
    const words = home.headline.split(" ");
    const first = h1.getByText(words[0], { exact: true });
    await expect(first).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    expect(parseFloat(await first.evaluate((el) => getComputedStyle(el).webkitTextStrokeWidth))).toBeGreaterThan(0);
    const last = h1.getByText(words[words.length - 1], { exact: true });
    await expect(last).toHaveCSS("background-image", /linear-gradient/);
    await expect(last).toHaveCSS("background-clip", "text");
  });

  test("기술 층 여섯이 순서대로 버튼으로 있다", async ({ page }) => {
    await page.goto("/");
    const buttons = page.getByRole("list", { name: "기술 층" }).getByRole("button");
    await expect(buttons).toHaveCount(home.layers.length);
    for (const [i, layer] of home.layers.entries()) {
      await expect(buttons.nth(i)).toContainText(layer.name);
      // 층 줄에는 detailOnly가 아닌 기술만 싣는다(서비스별 줄에는 모두 나온다)
      const row = layer.items.filter((item) => !item.detailOnly).map((item) => item.name);
      await expect(buttons.nth(i)).toContainText(row.join(" · "));
    }
  });

  test("360 폭에서 층 줄 여섯이 모두 한 줄이다", async ({ page }, testInfo) => {
    // 층 줄은 360 폭에서도 한 줄이어야 한다(docs/04-motion.md 기술 층). 한도는 글자 수가 아니라 층 이름 폭을 더한 값이라,
    // AI 층 줄과 글자 수가 같은 화면 층 줄이 이름 「화면」이 넓어 360에서만 넘친 적이 있다. 모바일 프로젝트의 375 폭으로는 잡히지 않는다.
    test.skip(testInfo.project.name !== "mobile", "휴대폰 폭 확인");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const rows = await page.getByRole("list", { name: "기술 층" }).evaluate((ul) =>
      [...ul.querySelectorAll("button")].map((button) => {
        // 버튼 안의 두 번째 글자 덩이가 층 줄이다. 글자 상자의 줄 위치(top) 수가 줄 수다.
        const techs = button.querySelectorAll("span")[1];
        const range = document.createRange();
        range.selectNodeContents(techs);
        return { text: techs.textContent ?? "", rows: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size };
      }),
    );
    expect(rows).toHaveLength(home.layers.length);
    for (const row of rows) expect(row.rows, row.text).toBe(1);
  });

  test("서비스 세 개가 번호, 이름, 라이브 링크로 있다", async ({ page }) => {
    await page.goto("/");
    const items = page.getByRole("list", { name: "운영 중인 서비스" }).getByRole("listitem");
    await expect(items).toHaveCount(projects.length);
    for (const [i, project] of projects.entries()) {
      const item = items.nth(i);
      await expect(item).toContainText(String(project.order).padStart(2, "0"));
      await expect(item).toContainText(project.summary);
      await expect(item.getByRole("link", { name: project.title, exact: true })).toHaveAttribute("href", `#${project.slug}`);
      const live = item.getByRole("link", { name: new RegExp(new URL(project.liveUrl).host) });
      await expect(live).toHaveAttribute("href", project.liveUrl);
      await expect(live).toHaveAttribute("target", "_blank");
    }
  });

  test("서비스 목록과 연락 링크가 스크롤 없이 첫 화면에 들어온다", async ({ page }) => {
    await page.goto("/");
    const height = page.viewportSize()!.height;
    for (const name of ["운영 중인 서비스", "연락"]) {
      const box = await page.getByRole("list", { name }).first().boundingBox();
      expect(box!.y + box!.height, name).toBeLessThanOrEqual(height);
    }
  });
});

test.describe("기술 층 강조", () => {
  // 서비스마다 그 층에서 쓴 기술 (content/site/home.md의 items[].usedBy)
  const techs = (layer: Layer, project: Project) =>
    layer.items.filter((item) => item.usedBy.includes(project.slug)).map((item) => item.name);
  // 서비스마다 쓴 기술이 모두 다른 층(지금은 워커). 강조가 서비스별로 맞게 갈리는지 보기 좋다.
  const layer = home.layers.find((l) => new Set(projects.map((p) => techs(l, p).join())).size === projects.length)!;
  // 그 층의 기술을 하나도 안 쓰는 서비스가 있어야 흐려지는 서비스가 생긴다. 지금 데이터에는 없다.
  const dimLayer = home.layers.find((l) => projects.some((p) => techs(l, p).length === 0));
  const serviceItems = (page: Page) => page.getByRole("list", { name: "운영 중인 서비스" }).getByRole("listitem");

  // 강조색 토큰(#rrggbb)을 계산된 색 표기(rgb(r, g, b))로 바꾼다.
  async function accentColor(page: Page) {
    const hex = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
    return `rgb(${hex.match(/\w\w/g)!.map((h) => parseInt(h, 16)).join(", ")})`;
  }

  async function expectHighlight(page: Page, target: Layer | null) {
    const accent = await accentColor(page);
    for (const [i, project] of projects.entries()) {
      const item = serviceItems(page).nth(i);
      const used = target ? techs(target, project) : [];
      await expect(item).toHaveCSS("opacity", target && used.length === 0 ? "0.3" : "1");
      // 층마다의 기술 줄은 자리만 잡는 보이지 않는 사본이 있으므로 보이는 것만 센다. 쓴 기술은 누른 층과 같은 강조색이다.
      const line = item.getByText(used.join(" · "), { exact: true }).filter({ visible: true });
      if (used.length) await expect(line).toHaveCount(1);
      if (used.length) await expect(line).toHaveCSS("color", accent);
      // 쓴 기술이 보이는 동안 설명은 자리만 남고, 그 밖에는 설명이 무채색으로 보인다.
      const summary = item.getByText(project.summary);
      if (used.length) await expect(summary).toBeHidden();
      else await expect(summary).toBeVisible();
      if (!used.length) await expect(summary).not.toHaveCSS("color", accent);
    }
  }

  const layerButton = (page: Page, target: Layer) => page.getByRole("button", { name: new RegExp(`^${target.name}`) });
  // 층을 보이게 한다. 데스크톱은 마우스를 올리고(눌러도 고정하지 않는다), 모바일은 탭해서 고정한다.
  async function show(page: Page, target: Layer, mobile: boolean) {
    const button = layerButton(page, target);
    if (mobile) await button.tap();
    else await button.hover();
  }
  // 보이던 층을 돌린다. 데스크톱은 마우스를 치우고, 모바일은 같은 층을 다시 탭한다.
  async function hide(page: Page, target: Layer, mobile: boolean) {
    if (mobile) await layerButton(page, target).tap();
    else await page.mouse.move(0, 0);
  }

  test("모바일은 층을 탭하면 고정되고, 서비스마다 그 층에서 쓴 기술이 보인다", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "마우스가 없는 화면만 탭으로 고정한다");
    await page.goto("/");
    const button = layerButton(page, layer);
    const band = page.getByRole("list", { name: "운영 중인 서비스" });
    const before = (await band.boundingBox())!.height;
    await expect(button).toHaveAttribute("aria-pressed", "false");

    await button.tap();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expectHighlight(page, layer);
    // 설명 자리에 겹쳐 보이므로 목록 높이가 바뀌지 않는다.
    expect((await band.boundingBox())!.height).toBe(before);
    const announced = projects
      .map((p) => `${p.title} ${techs(layer, p).length ? techs(layer, p).join(", ") : "쓰지 않음"}`)
      .join(" / ");
    await expect(page.getByText(`${layer.name} 층: ${announced}`)).toBeAttached();

    await button.tap();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expectHighlight(page, null);
  });

  test("모바일은 층 밖을 탭하면 풀리고, 스크롤로는 풀리지 않으며, 다른 층을 탭하면 그 층으로 바뀐다", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "마우스가 없는 화면만 탭으로 고정한다");
    await page.goto("/");
    const button = layerButton(page, layer);

    await button.tap();
    // 층을 누른 뒤 아래 서비스 목록을 보려고 스크롤해도 풀리지 않는다(층 밖에서 누르고 뗀 것만 본다)
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expectHighlight(page, layer);

    // 스크롤 직후(0.1초 안)의 누름은 스크롤을 멈춘 것으로 보고 세지 않는다(stack-layers.tsx). 맨 위로 돌아가 멈춘 뒤 탭한다.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.getByRole("heading", { level: 1 }).tap();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expectHighlight(page, null);

    const other = home.layers.find((l) => l.name !== layer.name)!;
    await button.tap();
    await layerButton(page, other).tap();
    await expect(layerButton(page, other)).toHaveAttribute("aria-pressed", "true");
    await expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("여섯 층 모두 서비스마다 그 층에서 쓴 기술이 보이고, 목록 높이가 바뀌지 않는다", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const band = page.getByRole("list", { name: "운영 중인 서비스" });
    const before = (await band.boundingBox())!.height;
    for (const target of home.layers) {
      await show(page, target, mobile);
      await expectHighlight(page, target);
      expect((await band.boundingBox())!.height, target.name).toBe(before);
      await hide(page, target, mobile);
    }
  });

  test("1024 폭에서 기술 줄이 두 줄이 되어도 목록 높이가 바뀌지 않는다", async ({ page }, testInfo) => {
    // 서비스 칸이 가장 좁은 데스크톱 폭이다. 층마다의 기술 줄을 보이지 않게 겹쳐 자리를 미리 잡아 둔다(service-list.tsx).
    test.skip(testInfo.project.name === "mobile", "데스크톱 폭 확인");
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/");
    const band = page.getByRole("list", { name: "운영 중인 서비스" });
    const before = (await band.boundingBox())!.height;
    for (const target of home.layers) {
      await show(page, target, false);
      expect((await band.boundingBox())!.height, target.name).toBe(before);
      for (const [i] of projects.entries()) {
        const item = serviceItems(page).nth(i);
        const shown = item.locator("p:not([aria-hidden])").last();
        const domain = (await item.getByRole("link").last().boundingBox())!;
        const box = (await shown.boundingBox())!;
        expect(box.y + box.height, `${target.name} · ${projects[i].title}`).toBeLessThanOrEqual(domain.y + 0.5);
      }
      await hide(page, target, false);
    }
  });

  test("360 폭에서 서비스별 기술 줄은 두 줄 이하로 이름 사이에서만 바뀌고, 칸마다 자기 줄만 자리를 잡아 층을 바꿔도 높이가 그대로다", async ({ page }, testInfo) => {
    // 서비스별 줄은 휴대폰에서 두 줄까지 허용한다(docs/04-motion.md 기술 층). 360은 서비스 칸이 가장 좁은 휴대폰 폭이다.
    // 층마다의 기술 줄은 보이지 않게 겹쳐 둔 사본(aria-hidden)에 모두 있으므로, 층을 누르지 않고 사본으로 잰다.
    test.skip(testInfo.project.name !== "mobile", "휴대폰 폭 확인");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const lines = await page.getByRole("list", { name: "운영 중인 서비스" }).evaluate((ol) => {
      // 글자 상자의 줄 위치(top) 수가 줄 수다. 칸 안의 줄들은 한 격자 칸에 겹쳐 늘어나므로 높이로 세지 않는다.
      const rows = (node: Node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      };
      return [...ol.querySelectorAll("p[aria-hidden]")].map((p) => ({
        text: p.textContent ?? "",
        rows: rows(p),
        // 기술 이름(과 뒤의 「 ·」)은 한 덩이라 두 줄에 걸치면 안 된다. 줄은 「 · 」 뒤에서만 바뀐다.
        broken: [...p.querySelectorAll("span")].filter((s) => rows(s) > 1).map((s) => s.textContent),
      }));
    });
    expect(lines.some((line) => line.rows > 0)).toBe(true);
    for (const line of lines) {
      expect(line.rows, line.text).toBeLessThanOrEqual(2);
      expect(line.broken, line.text).toEqual([]);
    }

    // 휴대폰은 칸마다 자기 서비스의 줄만 자리를 잡는다. 다른 서비스의 줄까지 잡으면 줄 하나가 두 줄이 될 때 세 칸이 모두 길어진다.
    for (const [i, project] of projects.entries()) {
      const own = [...new Set(home.layers.map((l) => techs(l, project).join(" · ")).filter(Boolean))].sort();
      const reserved = await serviceItems(page)
        .nth(i)
        .locator("p[aria-hidden]")
        .evaluateAll((ps) => ps.filter((p) => getComputedStyle(p).display !== "none").map((p) => p.textContent ?? ""));
      expect(reserved.sort(), project.title).toEqual(own);
    }

    // 층을 바꿔 눌러도 칸과 목록의 높이가 그대로다.
    const heights = () =>
      page
        .getByRole("list", { name: "운영 중인 서비스" })
        .evaluate((ol) => [ol, ...ol.children].map((el) => el.getBoundingClientRect().height));
    const before = await heights();
    for (const target of home.layers) {
      await layerButton(page, target).tap();
      await expect(layerButton(page, target)).toHaveAttribute("aria-pressed", "true");
      expect(await heights(), target.name).toEqual(before);
    }
  });

  test("하나도 안 쓴 서비스만 흐려진다", async ({ page }, testInfo) => {
    test.skip(!dimLayer, "지금 층 데이터에는 기술을 하나도 안 쓰는 서비스가 있는 층이 없다");
    await page.goto("/");
    await show(page, dimLayer!, testInfo.project.name === "mobile");
    await expectHighlight(page, dimLayer!);
  });

  test("층 안의 기술마다 쓴 서비스가 달라도, 하나라도 쓴 서비스는 흐려지지 않는다", async ({ page }, testInfo) => {
    // API 층은 TypeScript를 세 서비스가 모두 쓴다. 층 하나로 묶었을 때 GENYS Lotto AI가 흐려졌던 일을 막는다.
    const api = home.layers.find((l) => l.name === "API")!;
    await page.goto("/");
    await show(page, api, testInfo.project.name === "mobile");
    await expectHighlight(page, api);
    for (const [i] of projects.entries()) await expect(serviceItems(page).nth(i)).toHaveAttribute("data-state", "hit");
  });

  test("키보드로 누르면 고정되고, 다시 누르거나 Esc를 누르면 풀린다", async ({ page }) => {
    await page.goto("/");
    const button = layerButton(page, layer);
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "false");

    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expectHighlight(page, null);

    // 층 밖을 마우스로 눌러도 풀린다. 오른쪽 클릭으로는 풀리지 않는다.
    await button.press("Enter");
    await page.getByRole("heading", { level: 1 }).click({ button: "right" });
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("마우스로 층을 누른 채 밖에서 떼어도, 다음 키보드 Enter는 고정한다", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "마우스 동작 확인");
    await page.goto("/");
    const button = layerButton(page, layer);
    await button.hover();
    await page.mouse.down();
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
  });

  test("데스크톱은 마우스를 올리면 보여 주고 떼면 돌아가며, 눌러도 고정하지 않는다", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "터치 화면은 탭으로 고정한다");
    await page.goto("/");
    const button = layerButton(page, layer);
    await button.hover();
    await expectHighlight(page, layer);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await page.mouse.move(0, 0);
    await expectHighlight(page, null);
  });
});

test.describe("첫 화면 아래 SCROLL 표시", () => {
  test("첫 화면 안에 보이고, 누르면 운영 중인 서비스로 내려간다", async ({ page }) => {
    await page.goto("/");
    const cue = page.getByRole("link", { name: /^SCROLL/ });
    await expect(cue).toBeInViewport();
    await cue.click();
    await expect(page).toHaveURL(/#work$/);
    await expect(page.getByRole("heading", { level: 2, name: "운영 중인 서비스" })).toBeInViewport();
  });
});

test.describe("아래 섹션", () => {
  test("서비스 카드 세 장에 화면, 제목, 서비스 링크가 있고 첫 화면 목록이 카드를 가리킨다", async ({ page }) => {
    await page.goto("/");
    const section = page.getByRole("region", { name: "운영 중인 서비스" });
    const cards = section.getByRole("article");
    await expect(cards).toHaveCount(projects.length);
    for (const [i, project] of projects.entries()) {
      const card = cards.nth(i);
      await expect(card).toHaveAttribute("id", project.slug);
      // 홈 카드는 /work 챕터와 다른 화면을 쓸 수 있다(cardImageAlt).
      await expect(card.getByRole("img", { name: project.cardImageAlt ?? project.imageAlt })).toBeVisible();
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(project.headline);
      const live = card.getByRole("link", { name: new RegExp(project.liveLabel ?? "서비스 열기") });
      await expect(live).toHaveAttribute("href", project.liveUrl);
      await expect(card.getByRole("link", { name: "자세히 보기" })).toHaveAttribute("href", `/work#${project.slug}`);
    }
    await expect(section.getByRole("link", { name: /포트폴리오 전체 보기/ })).toHaveAttribute("href", "/work");

    // 첫 화면 목록의 이름을 누르면 해당 카드로 내려간다
    const first = projects[0];
    await page.getByRole("list", { name: "운영 중인 서비스" }).getByRole("link", { name: first.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#${first.slug}$`));
    await expect(cards.first()).toBeInViewport();
  });

  test("AI 카드 네 장에 제목과 자세히 보기 하나가 있고, 저장소에서 센 숫자가 채워져 있다", async ({ page }) => {
    await page.goto("/");
    const section = page.getByRole("region", { name: "AI로 일하는 방식" });
    const cards = section.getByRole("article");
    await expect(cards).toHaveCount(aiWorks.length);
    for (const [i, work] of aiWorks.entries()) {
      const card = cards.nth(i);
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(work.headline);
      // 바깥 링크(영상, 저장소)는 /ai 항목에서 연다. 홈 카드의 링크는 자세히 보기 하나다.
      const links = card.getByRole("link");
      await expect(links).toHaveCount(1);
      await expect(links.first()).toHaveText("자세히 보기");
      await expect(links.first()).toHaveAttribute("href", `/ai#${work.slug}`);
    }
    // {adrCount} 같은 자리가 그대로 남지 않았는지
    await expect(section).not.toContainText("{");
    await expect(section).toContainText(/ADR \d+개/);
  });

  test("AI 섹션 머리와 카드 사이의 띠에 대회 결과 두 줄과 /ai/axwar로 가는 버튼이 있다", async ({ page }) => {
    await page.goto("/");
    const { award } = home.sections.ai;
    const section = page.getByRole("region", { name: home.sections.ai.title });
    const title = section.getByText(award.title, { exact: true });
    const detail = section.getByText(award.detail, { exact: true });
    await expect(title).toBeVisible();
    await expect(detail).toBeVisible();
    // 버튼 글(자세히 보기)이 아래 카드의 버튼과 같아 띠 안에서 찾는다
    const link = section.getByRole("note", { name: award.title }).getByRole("link", { name: award.cta });
    await expect(link).toHaveCount(1);
    // 사이트 안의 /ai/axwar로 같은 창에서 간다. 인증서는 그 페이지 위쪽에 있다(2026-11-27)
    await expect(link).toHaveAttribute("href", "/ai/axwar");
    await expect(link).not.toHaveAttribute("target", "_blank");
    await expect(link).not.toContainText("↗");
    // 띠는 섹션 머리(소개 문장) 아래, 첫 카드 위에 있다
    const head = (await section.getByRole("heading", { level: 2 }).boundingBox())!;
    const first = (await section.getByRole("article").first().boundingBox())!;
    const linkBox = (await link.boundingBox())!;
    for (const box of [(await title.boundingBox())!, (await detail.boundingBox())!, linkBox]) {
      expect(box.y).toBeGreaterThan(head.y + head.height);
      expect(box.y + box.height).toBeLessThan(first.y);
    }
    // 버튼은 띠의 오른쪽에 붙는다. 제목이 꺾여 띠 폭을 다 채우면 버튼 오른쪽 끝이 제목 오른쪽 끝과 같아진다
    const titleBox = (await title.boundingBox())!;
    const bandBox = (await page.getByRole("note", { name: award.title }).boundingBox())!;
    expect(linkBox.x + linkBox.width).toBeGreaterThanOrEqual(titleBox.x + titleBox.width - 1);
    expect(linkBox.x).toBeGreaterThan(bandBox.x + bandBox.width / 2);
    await link.click();
    await expect(page).toHaveURL(/\/ai\/axwar$/);
  });

  test("영상 카드는 두 영상의 썸네일을 겹치고, 나중 영상이 앞 오른쪽 아래에 있다", async ({ page }) => {
    await page.goto("/");
    const card = page
      .getByRole("region", { name: "AI로 일하는 방식" })
      .getByRole("article")
      .filter({ hasText: videoWork.headline });
    const imgs = card.getByRole("img");
    await expect(imgs).toHaveCount(2);
    await expect(imgs.nth(0)).toHaveAttribute("alt", backVideo.thumbnailAlt);
    await expect(imgs.nth(1)).toHaveAttribute("alt", frontVideo.thumbnailAlt);
    const back = (await imgs.nth(0).boundingBox())!;
    const front = (await imgs.nth(1).boundingBox())!;
    expect(front.x).toBeGreaterThan(back.x);
    expect(front.y).toBeGreaterThan(back.y);
    // 나란히가 아니라 겹친다
    expect(front.x).toBeLessThan(back.x + back.width);
    expect(front.y).toBeLessThan(back.y + back.height);
    // 두 장은 같은 크기다
    expect(Math.round(front.width)).toBe(Math.round(back.width));
  });

  test("영상 카드의 썸네일은 화면 폭이 달라도 그림 칸 안에 든다", async ({ page }, testInfo) => {
    // 휴대폰(375), 휴대폰보다 넓은 한 칸 화면(600, 744), 두 칸 화면(800), 데스크톱(1024, 1280)
    test.skip(testInfo.project.name !== "desktop", "폭을 직접 바꿔 보므로 한 번만 돈다");
    for (const width of [375, 600, 744, 800, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const card = page
        .getByRole("region", { name: "AI로 일하는 방식" })
        .getByRole("article")
        .filter({ hasText: videoWork.headline });
      const imgs = card.getByRole("img");
      // 그림 칸은 무대(썸네일의 부모)의 부모다
      const frame = (await imgs.first().locator("xpath=../..").boundingBox())!;
      for (const img of await imgs.all()) {
        const box = (await img.boundingBox())!;
        expect(box.x, `${width}: 왼쪽`).toBeGreaterThanOrEqual(frame.x - 1);
        expect(box.y, `${width}: 위`).toBeGreaterThanOrEqual(frame.y - 1);
        expect(box.x + box.width, `${width}: 오른쪽`).toBeLessThanOrEqual(frame.x + frame.width + 1);
        expect(box.y + box.height, `${width}: 아래`).toBeLessThanOrEqual(frame.y + frame.height + 1);
      }
    }
  });

  test("About에 소개, 동료 평가, 이력서와 연락 링크가 있다", async ({ page }) => {
    await page.goto("/");
    const section = page.getByRole("region", { name: home.about.title });
    for (const paragraph of home.about.body) {
      // 문단 안의 \n은 <br>로 그린다
      const lines = paragraph.split("\n");
      const p = section.locator("p", { hasText: lines[0] });
      for (const line of lines) await expect(p).toContainText(line);
      await expect(p.locator("br")).toHaveCount(lines.length - 1);
    }
    for (const review of home.about.reviews) await expect(section.getByText(`“${review.quote}”`)).toBeVisible();
    await expect(section.getByRole("link", { name: "이력서 보기" })).toHaveAttribute("href", "/resume");
    await expect(section.getByRole("link", { name: home.contact.email })).toHaveAttribute("href", `mailto:${home.contact.email}`);
    await expect(section.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", home.contact.github);
  });

  test("동료 평가 세 줄의 출처를 누르면 이력서에서 그 문장이 든 Peer Review 상자로 간다", async ({ page }) => {
    for (const review of home.about.reviews) {
      await page.goto("/");
      const section = page.getByRole("region", { name: home.about.title });
      await expect(section.getByRole("heading", { name: home.about.reviewsTitle })).toBeVisible();
      await section.getByRole("link", { name: `${review.by} 동료 평가 원문` }).click();
      await expect(page).toHaveURL(new RegExp(`${review.href}$`));
      const box = page.locator(review.href.slice(review.href.indexOf("#")));
      await expect(box).toHaveClass("md-review");
      await expect(box.locator("> p")).toHaveText("Peer Review");
      await expect(box.locator("blockquote")).toContainText(review.quote.replace(/ …$/, ""));
      // 상자가 화면 맨 위 근처(절 제목과 같은 1rem 아래)에 멈춘다
      await expect.poll(async () => Math.round((await box.boundingBox())!.y)).toBe(16);
    }
  });

  test("이미지마다 대체 텍스트가 있다", async ({ page }) => {
    await page.goto("/");
    const missing = await page.locator("main img").evaluateAll((imgs) => imgs.filter((img) => !img.getAttribute("alt")).length);
    expect(missing).toBe(0);
  });
});

test("캡처를 남긴다 (라이트, 다크)", async ({ page }) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await page.screenshot({ path: capturePath(page, `home-${scheme}`), fullPage: true });
  }
});
