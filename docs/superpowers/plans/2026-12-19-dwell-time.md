# 페이지에 머문 시간 세기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 페이지 조회 하나마다 화면에 보인 시간을 구간으로 묶어 커스텀 이벤트 `dwell` 하나를 Vercel Web Analytics로 보냅니다.

**Architecture:** 시간 재기와 구간 나누기는 순수 함수 파일 `src/lib/dwell.mjs`에 두고 `node --test`로 시험합니다. 클라이언트 컴포넌트 `DwellTime`은 경로가 바뀔 때마다 타이머를 새로 만들고, 탭 숨김(`visibilitychange`), 페이지 떠남(`pagehide`), 사이트 안 이동(effect 정리)을 타이머에 이어 처음 한 번만 `track("dwell", …)`을 부릅니다. `SiteAnalytics` 안에 두어 운영 배포에서만 넣고, 본인 방문 빼기는 기존 `beforeSend`가 맡습니다.

**Tech Stack:** Next.js 16 App Router, TypeScript, `@vercel/analytics` 2.0.1, node --test, Playwright(브라우저 확인 스크립트만)

**Spec:** `docs/superpowers/specs/2026-12-19-dwell-time-design.md`

## Global Constraints

- 이벤트 이름 `dwell`, 값은 `page`와 `time` 두 개뿐입니다(Pro 요금제는 값 2개까지).
- `page`: 머문 페이지의 경로(`location.pathname`)를 255자로 자른 값. 쿼리와 해시는 없습니다. `outbound`의 `from`과 같은 값입니다.
- `time`: 10초 미만 `0-10s`, 10초 이상 30초 미만 `10-30s`, 30초 이상 2분 미만 `30s-2m`, 2분 이상 `2m+`. 정확히 10초는 `10-30s`입니다.
- 페이지 조회 하나에 이벤트는 최대 한 번입니다. 처음 떠나거나 숨길 때 보내고, 돌아와도, 뒤로 가기 캐시에서 되살아나도 다시 보내지 않습니다.
- 화면에 보인 시간만 셉니다. 한 번도 보이지 않고 끝난 조회는 `0-10s`로 보냅니다.
- 쿼리나 해시만 바뀌면 같은 조회입니다(경로가 바뀔 때만 새 조회).
- 운영 배포에서만 넣습니다(`SiteAnalytics` 안). 본인 방문 빼기에 새 코드를 더하지 않습니다.
- 화면은 바뀌지 않습니다. IA와 `docs/design/` 캡처는 고치지 않습니다.
- 공개 글(주석, 문서, 커밋, PR, devlog)은 합니다체, em dash와 en dash 없이 씁니다. `CLAUDE.local.md`와 `docs/private/`의 내용은 쓰지 않습니다.
- 커밋 메시지는 Conventional Commits 영어, 쌍따옴표 없이, AI 서명 줄 없이 씁니다(`git commit -F - <<'EOF'`). `--no-verify`를 쓰지 않습니다. 한 커밋에 type 하나입니다. 커밋 전에 `git diff --cached`를 봅니다.
- 개발 서버가 필요하면 3301을 씁니다. `npm run verify`(E2E 포트 3210)는 돌리기 전에 main 세션에 알립니다.
- todo `docs/todo/20261218_01_todo_dwell_time_event.md`는 Task 4의 마지막 커밋까지 untracked로 두고, 그 커밋에서 상태 줄을 완료로 고쳐 넣습니다.

## Review Focus

1. 사이트 안에서 페이지를 옮길 때 `page`가 새 페이지가 아니라 떠난 페이지여야 합니다. Task 3의 브라우저 확인 (가)가 봅니다.
2. 탭을 숨긴 뒤 닫으면 `visibilitychange`와 `pagehide`가 둘 다 옵니다. 이벤트는 하나여야 합니다. Task 1의 "두 번째 end는 null" 시험과 Task 3 (나)가 봅니다.
3. `?stats=off`를 연 브라우저는 `dwell`도 보내지 않아야 합니다. Task 3 (라)가 봅니다.
4. 이미 보이는 중에 `show`가 다시 불려도 시작 시각이 뒤로 밀리면 안 됩니다(시간이 줄어듦). Task 1의 시험이 봅니다.
5. `/ai` 목차처럼 해시 링크만 누르면 새 조회가 아니라 이벤트가 가지 않아야 합니다. Task 3 (다)가 봅니다.

---

### Task 1: 구간과 타이머 순수 함수

**Files:**
- Create: `src/lib/dwell.mjs`
- Test: `scripts/lib/dwell.test.mjs`

**Interfaces:**
- Produces:
  - `export const DWELL_EVENT = "dwell"`
  - `export function dwellBucket(ms: number): "0-10s" | "10-30s" | "30s-2m" | "2m+"`
  - `export function createDwellTimer(page: string, now: number, visible: boolean): { show(now: number): void, end(now: number): { page: string, time: string } | null }`
- 파일 머리 주석과 JSDoc은 `src/lib/outbound.mjs`처럼 씁니다(ADR-0012, 화면과 시험이 같이 쓴다는 것, 각 함수가 하는 일).

- [ ] **Step 1: 실패하는 시험 쓰기** (`scripts/lib/dwell.test.mjs`, `outbound.test.mjs`와 같은 `describe`/`test` 모양)

```js
describe("dwellBucket", () => {
  test("경계 값은 위 구간에 들어간다", () => {
    assert.equal(dwellBucket(0), "0-10s");
    assert.equal(dwellBucket(9_999), "0-10s");
    assert.equal(dwellBucket(10_000), "10-30s");
    assert.equal(dwellBucket(29_999), "10-30s");
    assert.equal(dwellBucket(30_000), "30s-2m");
    assert.equal(dwellBucket(119_999), "30s-2m");
    assert.equal(dwellBucket(120_000), "2m+");
    assert.equal(dwellBucket(3_600_000), "2m+");
  });
  test("음수나 숫자가 아닌 값은 0-10s다", () => {
    assert.equal(dwellBucket(-5), "0-10s");
    assert.equal(dwellBucket(Number.NaN), "0-10s");
  });
});

describe("createDwellTimer", () => {
  test("보이는 채 시작하면 end까지의 시간을 보낸다", () => {
    const t = createDwellTimer("/resume", 1_000, true);
    assert.deepEqual(t.end(41_000), { page: "/resume", time: "30s-2m" });
  });
  test("두 번째 end는 null이다", () => {
    const t = createDwellTimer("/", 0, true);
    assert.ok(t.end(5_000));
    assert.equal(t.end(200_000), null);
  });
  test("숨겨진 채 시작하면 처음 보인 때부터 잰다", () => {
    const t = createDwellTimer("/work", 0, false);
    t.show(100_000);
    assert.deepEqual(t.end(115_000), { page: "/work", time: "10-30s" });
  });
  test("한 번도 보이지 않고 끝나면 0-10s다", () => {
    const t = createDwellTimer("/ai", 0, false);
    assert.deepEqual(t.end(500_000), { page: "/ai", time: "0-10s" });
  });
  test("보이는 중에 show가 다시 불려도 시작 시각은 그대로다", () => {
    const t = createDwellTimer("/", 0, true);
    t.show(20_000);
    assert.equal(t.end(35_000)?.time, "30s-2m");
  });
  test("end 뒤의 show는 아무것도 바꾸지 않는다", () => {
    const t = createDwellTimer("/", 0, true);
    t.end(1_000);
    t.show(2_000);
    assert.equal(t.end(300_000), null);
  });
  test("시계가 거꾸로 가도 0-10s다", () => {
    assert.equal(createDwellTimer("/", 5_000, true).end(1_000)?.time, "0-10s");
  });
  test("page는 255자로 자른다", () => {
    const long = "/" + "a".repeat(300);
    assert.equal(createDwellTimer(long, 0, true).end(1)?.page.length, 255);
  });
  test("이벤트 이름은 dwell이다", () => {
    assert.equal(DWELL_EVENT, "dwell");
  });
});
```

- [ ] **Step 2: 시험이 실패하는지 보기**

Run: `node --test scripts/lib/dwell.test.mjs`
Expected: FAIL (`src/lib/dwell.mjs`가 없어 import 실패)

- [ ] **Step 3: `src/lib/dwell.mjs` 구현**

`createDwellTimer`는 닫힌 값 세 개(누적 ms, 보이기 시작한 시각 또는 null, 보냈는지)만 둡니다. `end`는 보이는 중이면 `now - 시작`(음수면 0)을 더하고, 보냄으로 표시한 뒤 `{ page: page.slice(0, 255), time: dwellBucket(누적) }`을 돌려줍니다. 255는 `outbound.mjs`처럼 파일 안 상수 `MAX`로 둡니다.

- [ ] **Step 4: 시험이 통과하는지 보기**

Run: `node --test scripts/lib/dwell.test.mjs && npm run typecheck && npm run lint`
Expected: 시험 모두 통과(11개), 타입체크와 린트 오류 없음

- [ ] **Step 5: 커밋**

```bash
git add src/lib/dwell.mjs scripts/lib/dwell.test.mjs
git commit -F - <<'EOF'
feat(app): add dwell time buckets and a once-per-view timer

The timer counts visible time only and hands back the event a single
time, so one page view never sends two dwell events.
EOF
```

### Task 2: 컴포넌트를 통계에 잇기

**Files:**
- Create: `src/components/dwell-time.tsx`
- Modify: `src/components/site-analytics.tsx` (주석과 반환하는 묶음)

**Interfaces:**
- Consumes: Task 1의 `DWELL_EVENT`, `createDwellTimer`
- Produces: `export function DwellTime(): null` (`"use client"`)

- [ ] **Step 1: `src/components/dwell-time.tsx` 구현**

- `usePathname()`을 effect 의존값으로만 씁니다. effect 안에서 `createDwellTimer(location.pathname, performance.now(), document.visibilityState === "visible")`로 조회를 시작합니다.
- `send = () => { const data = timer.end(performance.now()); if (data) track(DWELL_EVENT, data); }`
- `document`의 `visibilitychange`: 보이면 `timer.show(performance.now())`, 숨겨지면 `send()`.
- `window`의 `pagehide`: `send()`.
- effect 정리: 두 리스너를 떼고 `send()`. 경로가 바뀔 때 앞 조회를 여기서 보냅니다.
- 머리 주석에 쓸 것(합니다체 아님, 기존 컴포넌트 주석처럼 평서체): ADR-0012, 처음 떠나거나 숨길 때 한 번만 보내는 이유(휴대폰에서 탭이 정리되면 `pagehide`가 오지 않음), 화면에 보인 시간만 세는 것, 본인 방문 빼기는 `PageViews`의 `beforeSend`가 이벤트도 거른다는 것.

- [ ] **Step 2: `SiteAnalytics`에 더하기**

`<OutboundClicks />` 뒤에 `<DwellTime />`를 둡니다. 파일 머리 주석의 첫 줄을 "페이지 조회는 PageViews가, 바깥 링크 클릭은 OutboundClicks가, 머문 시간은 DwellTime이 센다"로 고칩니다.

- [ ] **Step 3: 검사**

Run: `npm run typecheck && npm run lint && npm test`
Expected: 오류 없음, 시험 모두 통과

- [ ] **Step 4: 커밋**

```bash
git add src/components/dwell-time.tsx src/components/site-analytics.tsx
git commit -F - <<'EOF'
feat(app): send a dwell event when a page is left or hidden

Each page view reports its visible time bucket once, on the first of
an in-site move, the tab going hidden, or pagehide. Only production
deployments render it, and the existing beforeSend opt-out filters it.
EOF
```

### Task 3: 운영처럼 빌드해 브라우저로 확인 (커밋 없음)

**Files:**
- Create (scratchpad, 커밋하지 않음): `<scratchpad>/va/dwell-check.mjs`, 운영 스크립트 `<scratchpad>/va/script.js`(이미 받아 둠)

- [ ] **Step 1: 운영처럼 빌드하고 띄우기**

Run: `VERCEL_ENV=production npm run build && npx next start -p 3302`(백그라운드)
Expected: 빌드 성공, `http://127.0.0.1:3302` 200

- [ ] **Step 2: 확인 스크립트 작성과 실행**

저장소의 Playwright(chromium)로 씁니다. 가이드 "자동화 브라우저의 방문은 집계되지 않음"의 방법대로:
- `addInitScript`로 `navigator.webdriver`를 false로, 컨텍스트 UA를 일반 Chrome 값으로 둡니다.
- `**/_vercel/insights/script.js`에는 받아 둔 운영 스크립트를 돌려주고, `**/_vercel/insights/view`와 `**/_vercel/insights/event`는 200으로 답하며 본문을 모읍니다. `dwell`은 본문의 `en === "dwell"`, 값은 `ed`입니다.
- 숨김은 `Object.defineProperty(document, "visibilityState", { value, configurable: true })` 뒤 `visibilitychange`를 쏴서 흉내 냅니다.

확인할 것과 기대:
- (가) `/resume`을 열고 11초 기다린 뒤 헤더의 Work를 누름 → `dwell` 하나, `{ page: "/resume", time: "10-30s" }`
- (나) `/work`에서 숨김 → `{ page: "/work", time: "0-10s" }` 하나. 다시 보였다 숨기고 페이지를 닫아도(`page.close({ runBeforeUnload: true })`) 더 가지 않음
- (다) `/ai`를 열고 목차의 해시 링크를 누름 → `dwell` 없음. 그 뒤 숨김 → `page: "/ai"` 하나
- (라) 새 컨텍스트에서 `/?stats=off`를 연 뒤 Work로 옮기고 숨김 → `view`와 `event` 요청이 하나도 없음
- (마) `/about`을 열고 숨김 → `page: "/about"`(짧은 주소가 따로 잡힘)

Run: `node <scratchpad>/va/dwell-check.mjs`
Expected: 다섯 항목 모두 기대와 같음. 결과 표는 PR 본문의 테스트 체크리스트에 붙입니다.

- [ ] **Step 3: 정리**

3302 서버를 끄고, 운영 빌드 결과(`.next`)를 지웁니다(`rm -rf .next`). 뒤의 `npm run verify`가 운영 빌드를 다시 쓰지 않게 하려는 것입니다.

어긋나는 것이 나오면 Task 2로 돌아가 고치고, 원인이 잘 안 보였던 문제는 Task 4에서 가이드의 "겪은 문제와 해결"에 남깁니다.

### Task 4: 문서, 검증, PR

**Files:**
- Modify: `docs/01-prd.md:46` (방문 통계 문단)
- Modify: `docs/guide/ANALYTICS_방문_통계_20261024.md` (머리의 코드·확인 줄, "정한 것" 표의 세는 것·세지 않는 것·요금 줄, "만드는 방법"에 머문 시간 항목)
- Modify: `docs/guide/README.md` (방문 통계 줄에 머문 시간)
- Create: `docs/devlog/2026-12-19-dwell-time.md`
- Modify (untracked에서 커밋으로): `docs/todo/20261218_01_todo_dwell_time_event.md` 상태 줄 `> 상태: **완료** (2026-12-19, PR #번호)`

- [ ] **Step 1: PRD와 가이드 고치기**

- PRD 46줄: "페이지 조회 수와, 바깥으로 나가는 링크(…)를 누른 횟수" 뒤에 "페이지마다 머문 시간을 네 구간(10초 미만, 10~30초, 30초~2분, 2분 이상)으로"를 더하고, 끝에 "머문 시간은 2026-12-19에 더했다"를 붙입니다. ADR-0002 범위 문구도 ADR-0012의 새 문구와 맞춥니다.
- 가이드: 세는 것에 "페이지별 머문 시간 구간"과 이유(조회 수만으로는 읽었는지 모름), 세지 않는 것에서 머문 시간을 빼고 "정확한 초"를 더합니다. "만드는 방법"에 `DwellTime`과 `dwell.mjs`의 흐름(시작, 재기, 보내기, 한 번만)과 `visibilitychange`를 쓰는 이유를 다른 사이트에서도 따라 할 수 있게 씁니다. 요금 줄에 이벤트가 약 두 배가 된다는 것을 더합니다.

- [ ] **Step 2: 검증**

main 세션에 E2E(3210)를 돌린다고 알린 뒤 실행합니다.
Run: `npm run verify`
Expected: 요약 표의 모든 검사 통과(로컬 전용 검사가 건너뛰어지면 그대로 밝힘)

- [ ] **Step 3: 문서 커밋**

```bash
git add docs/01-prd.md docs/guide/ANALYTICS_방문_통계_20261024.md docs/guide/README.md
git commit -F - <<'EOF'
docs: add dwell time to the prd and the analytics guide
EOF
```

- [ ] **Step 4: push와 PR**

`git push -u origin feat/dwell-time-event` 뒤 HEAD와 `origin/feat/dwell-time-event`가 같은지 봅니다. `gh pr create`로 PR을 엽니다. 제목 `feat(app): count time on page as anonymous buckets`, 본문은 한국어 합니다체로 `## 요약`, `## 배경`, `## 한계`(돌아와 더 읽은 시간, 켜 둔 채 자리 비움, 배포 뒤 대시보드 확인 전), `## 테스트 체크리스트`(verify 요약 표, Task 3 결과 표, `[ ]` 배포 뒤 일반 브라우저로 Events에 `dwell` 확인)를 둡니다.

- [ ] **Step 5: devlog와 todo 커밋**

`docs/devlog/README.md` 양식대로 씁니다. 흐름 표에는 이 기능에서 AI가 추천하고 사용자가 고른 것(도구와 값, 보낼 때, 구간, 이름)과 에이전트가 정한 세 가지를 요약합니다. todo 상태 줄을 완료로 고쳐 함께 넣습니다.

```bash
git add docs/devlog/2026-12-19-dwell-time.md docs/todo/20261218_01_todo_dwell_time_event.md
git commit -F - <<'EOF'
docs(devlog): record the dwell time event
EOF
git push
```

- [ ] **Step 6: PR 리뷰**

`pr-review` 스킬로 PR을 리뷰해 PR 코멘트로 남기고, 리뷰가 추천한 범위의 수정은 같은 브랜치에 커밋해 push합니다. 고친 뒤 `npm test`와 `npm run typecheck`를 다시 돌립니다.

- [ ] **Step 7: main 세션에 PR 주소 알리기**

SendMessage로 「Todo 파일 [44e61f]」(ListAgents로 이름 다시 확인)에 PR 주소, verify 결과, 리뷰 결과를 한 번 보냅니다. 머지는 하지 않습니다.
