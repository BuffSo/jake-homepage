# CLAUDE.md

이 저장소에서 작업하는 에이전트를 위한 규칙이다. 사람을 위한 소개는 `README.md`에 있다.

@AGENTS.md

## 프로젝트

- 소재희 개인 홈페이지(jakeso.dev)의 소스다. Next.js 16 App Router, TypeScript, Tailwind CSS 4로 만들고 Vercel에 배포한다.
- 목적과 독자는 `docs/00-vision.md`, 요구사항과 범위는 `docs/01-prd.md`, 페이지 구조는 `docs/02-ia.md`, 디자인 원칙은 `docs/03-design.md`, 첫 화면 움직임은 `docs/04-motion.md`에 있다.
- 지금까지의 결정은 `docs/adr/`에 있다. 결정을 뒤집으려면 해당 ADR을 먼저 고친다.
- 같이 정한 규칙과 정책, 그 분야를 구현하며 겪은 문제와 해결은 `docs/guide/`에 있다(색인 `docs/guide/README.md`). 페이지를 더하거나 공유 정보를 바꿀 때는 검색과 공유 정책 가이드를 따른다.

## 작업 순서

기능(PRD의 F 번호)마다 기획, 구현, 기록을 한 바퀴씩 돈다. 다음 기능의 기획은 앞 기능이 끝난 뒤에 한다. 앞 기능을 구현하며 정해진 것(글자 크기 단계, 간격, 컴포넌트 모양)을 이어 쓰기 위해서다.

superpowers 플러그인은 이 프로젝트에만 설치했다(`.claude/settings.json`의 `enabledPlugins`). 기획과 구현은 superpowers 스킬의 흐름을 따르고, 아래 순서와 이 파일의 다른 규칙은 그 흐름 안에서도 지킨다.

1. 요청이 PRD 범위에 없으면 구현 전에 PRD에 추가할지 먼저 묻는다.
2. **기획은 superpowers brainstorming으로 한다.** 사실 확인은 에이전트가 하고 결정은 사람이 한다. 화면 모양을 바꾸는 결정은 개발 서버의 실제 페이지에 CSS를 얹은 시안 2~3개를 지금 화면과 나란히 캡처해 비교판으로 보여 준 뒤 묻는다. 설계는 `docs/superpowers/specs/`에 쓰고, 정한 내용은 IA, 디자인 문서, 스토리보드 캡처(`docs/design/`)에도 남긴다. 기능의 기획이 끝나기 전에는 구현하지 않는다.
   - brainstorming은 카드의 feature 브랜치에서 시작한다(아래 "세션과 worktree"). superpowers는 설계와 계획을 지금 브랜치에 커밋하므로, 설계, 계획, 구현이 PR 하나에 들어간다.
   - 이 저장소는 공개라 설계와 계획도 공개된다. `CLAUDE.local.md`와 `docs/private/`의 내용은 쓰지 않는다.
3. 되돌리기 어려운 결정(구조, 의존성 추가, 외부 서비스, 데이터 저장)은 ADR 초안을 먼저 쓰고 승인받는다.
4. **구현 계획은 superpowers writing-plans로 쓴다**(`docs/superpowers/plans/`). 바꿀 파일, 방법, 검증 명령, 커밋 나누기를 보여 주고 승인받은 뒤 구현한다. 작은 변경은 설계 문서, 계획 문서, 계획 승인 없이 바로 구현한다. 파일 하나를 고치는 수정, 그리고 생김새와 문구를 비교판이나 대화에서 이미 정했고 새 페이지, 새 컴포넌트, 의존성이 없는 변경이 해당한다. 이때도 feature 브랜치, `npm run verify`, PR, IA와 `docs/design/` 캡처, devlog는 지금 규칙대로 하고, 카드는 PR을 연 뒤 한 번만 알린다.
   - finishing-a-development-branch에서는 묻지 않고 "push하고 PR 열기"를 고른다. 머지는 아래 "브랜치와 PR"을 따른다.
5. 구현한 뒤 `npm run verify`를 통과시킨다. 실패하면 마지막 요약 표와 실패 내용을 그대로 보고한다. 로컬 전용 검사가 건너뛰어졌으면 그것도 밝힌다.
6. 기능 하나가 끝났을 때, 또는 그 사이에 AI 제안과 판단이 갈린 일이 있었을 때 `docs/devlog/`에 요약을 남긴다. 형식은 `docs/devlog/README.md`를 따른다.

## 세션과 worktree

기능 하나는 오르카 worktree에 띄운 새 Claude 세션(카드)이 맡는다. 원래 폴더의 세션(main 세션)은 무엇을 할지 의논하고, 카드를 띄우고, 카드의 질문과 머지 요청을 사용자에게 전한다.

- **카드 띄우기:** `orca worktree create --name <영어-주제> --branch <type>/<영어-주제> --no-parent --agent claude --prompt "<넘길 글>"`. 넘길 글에는 정한 것, 읽을 문서, 사용자에게 물을 것, main 세션의 이름을 적는다. 새 세션은 앞 대화를 모른다.
- **카드가 하는 일:** 설계, 계획, 구현, PR, devlog. 사용자에게 할 말(질문, 볼 화면의 주소, 머지 준비 됨)은 `SendMessage`로 main 세션에 보내고, main 세션이 사용자에게 전한다. 받는 이름은 `ListAgents`에 보이는 이름을 그대로 쓴다.
- **머지:** 사용자가 main 세션에서 요청하면 main 세션이 한다(아래 "브랜치와 PR"). 머지한 뒤 원래 폴더의 main을 맞추고 worktree를 지우는 것도 main 세션이 한다.
- **git에 없는 로컬 파일:** worktree에는 git에 든 파일만 펼쳐진다. 오르카의 이 프로젝트 설정 스크립트가 `.env.local`, `.sensitive-terms.local`, `CLAUDE.local.md`, `docs/private/`를 원래 폴더에서 복사하고 `npm install`을 돌린다. Claude Code 도구로 만든 worktree에는 `.worktreeinclude`가 같은 목록을 복사한다. 복사본이라 고칠 때는 원래 폴더의 파일을 고친다.
- **포트:** 원래 폴더의 개발 서버가 3300을 쓴다. 카드는 `npx next dev -p 3301`처럼 다른 포트를 쓴다. E2E(포트 3210)는 한 번에 한 카드만 돌리도록 main 세션이 순서를 정한다.

## 진행 규칙

- "~하는 게 나은가?" 같은 질문에는 판단과 추천만 답하고 멈춘다. 실행은 명시적인 지시가 있을 때만 한다.
- main의 커밋과 푸시는 직접 하지 않는다. 커밋 메시지와 포함할 파일을 제안하고 승인을 기다린다. 승인 뒤에 내용이 바뀌면 다시 확인받는다. feature 브랜치는 아래 "브랜치와 PR"을 따른다.
- 커밋 메시지와 PR 본문에 AI 공동 작성자 줄이나 생성 도구 서명을 넣지 않는다. AI 활용은 문서와 devlog로 보여 준다(ADR-0006).
- 커밋 메시지는 Conventional Commits 형식에 영어로 쓴다. `.githooks/commit-msg`가 첫 줄 형식을 검사한다.
  - 첫 줄은 `<type>(<scope>): <summary>`다. type은 feat, fix, docs, refactor, test, chore, build, ci, perf, style 중 하나다.
  - scope는 필요할 때만 쓴다: `app`(페이지와 화면), `content`(사이트 전용 글), `sync`(콘텐츠 동기화), `hooks`(민감정보 검사와 훅), `ci`, `deps`, `adr`, `devlog`.
  - summary는 명령형으로, 소문자로 시작하고 마침표 없이 72자 이내로 쓴다.
  - 본문에는 무엇을 바꿨는지보다 왜 바꿨는지를 쓴다. 한 커밋에는 type 하나만 담고, 섞이면 나눈다.
  - 쌍따옴표를 쓰지 않는다. 셸에 붙여 넣을 때 깨진다.
- `--no-verify`로 훅을 건너뛰지 않는다. 훅에 걸리면 원인을 고친다.

## 브랜치와 PR

- **동작이 바뀌는 변경은 feature 브랜치에서 하고 PR로 합친다.** 화면과 동작, 스크립트, 의존성, CI, 훅, 동작을 바꾸는 설정이 해당한다. 브랜치 이름은 `feat/`, `fix/`, `refactor/`, `docs/`, `chore/`로 시작한다.
- **동작이 바뀌지 않는 수정은 main에 바로 커밋한다.** `*.md`, `docs/**`, 코드 주석, 오타가 해당한다. 커밋은 승인을 받고 한다. 애매하면 PR로 올리거나 한 줄로 묻는다.
  - 사이트 글(`content/site/**`)의 문구만 바꾸는 것도 해당한다. 푸시하면 바로 운영에 배포되므로 `npm test`를 먼저 돌리고, 바뀐 화면을 개발 서버에서 확인한다.
- **feature 브랜치에서는 에이전트가 승인 없이 커밋하고 브랜치를 푸시한다.** 작업 단위가 끝나면 `gh pr create`로 PR을 만들고 주소를 알린다. 덜 끝났거나 확신이 낮으면 Draft PR로 만든다. 중간에 사람이 정해야 할 것이 생기면 그때 묻는다.
- PR 제목은 커밋 메시지 형식(영어)으로 쓴다. 본문은 한국어 합니다체로 쓰고 다음 절을 둔다.
  - `## 요약`: 바뀐 것을 항목으로 쓴다.
  - `## 배경`: 왜 바꿨는지 쓴다.
  - `## 한계`(있으면): 알려진 제약과 뒤로 미룬 일을 쓴다.
  - `## 테스트 체크리스트`: 검증 항목을 체크박스로 쓴다. 돌린 것은 `[x]`에 명령과 결과(통과 개수)를 적고, 아직 하지 않은 것(배포 뒤 확인 등)은 `[ ]`로 남긴다. 검사는 `npm run verify`의 요약 표를 붙여도 된다.
  - 고치기 전과 뒤를 잰 값이 있으면 표로 붙인다.
- **PR 리뷰는 자동으로 돌리지 않는다.** PR을 만든 뒤 리뷰를 제안하고, 요청이 있으면 `pr-review` 스킬로 리뷰해 PR 코멘트로 남긴다. 고칠 범위는 사람이 정하고, 고친 커밋은 같은 PR에 더한다.
  - 리뷰 도구는 `pr-review`로 정했다(2026-10-17). PR #8~#17에서 Gemini 4 Argon(`argon-review`, 지금 `gemini-review`)과 나란히 비교했고, 기록은 `docs/todo/20261015_04_todo_gemini_argon_pr_review.md`에 있다.
  - 명령 해석이나 경계 조건처럼 로직이 많은 PR은 요청이 있을 때 `gemini-review`로 한 번 더 본다. 기본 모델은 Gemini 4 Neon이고 `--argon`으로 Argon을 고른다. 코드의 실제 버그는 Argon이 더 많이 찾았다(위 비교 때의 결과이고, Neon은 비교하지 않았다).
- **머지는 사람이 요청할 때만 한다.** 실행 직전에 PR 번호와 제목을 한 줄로 확인한다. merge commit만 쓰고(`gh pr merge --merge`), squash, rebase, force push는 하지 않는다. 커밋이나 PR을 승인한 것은 머지 요청이 아니다.
- 로직 변경을 main에 직접 커밋하거나 푸시하지 않는다.

## 글쓰기

- 사람이 읽는 글(사이트, 문서, 답변)은 합니다체로 쓴다.
- em dash(U+2014)와 en dash(U+2013)를 쓰지 않는다. 하이픈(-)이나 가운뎃점(·)을 쓴다.
- AI 활용은 AI를 얼마나 잘 활용했는지가 드러나게 쓴다. 에이전트가 주어인 표현("에이전트가 구현했다", "오케스트레이션")을 그대로 쓴다. 사람이 한 일은 AI가 더 많이, 더 잘 일하게 만든 것(작업 나누기, 하네스, 기준과 검증 장치)으로 쓰고, 사람이 직접 한 일을 부풀리지 않는다.
- 사이트 글은 1인칭(저)으로 쓴다. 본인 이름을 3인칭 주어로 쓰지 않는다.
- 독자를 특정하지 않는다. 사이트와 문서, 커밋 메시지는 누가 읽어도 제가 어떻게 개발하는지, 그리고 따라 할 수 있는 방법이 보이게 쓴다.
- 근거 없는 생산성 수치("2배 빨라졌다" 같은 자기 추정치)는 쓰지 않는다. 라이브 URL, 실제 개수, 측정값처럼 확인할 수 있는 근거를 쓴다.

## 콘텐츠

- 사실(수치, 날짜, 회사명, 기술명)은 이력서와 포트폴리오, AI 도구 활용 사례 원본(`/ai/case`)에 있는 것만 쓴다. 없는 사실을 만들지 않는다. 포트폴리오에 없는 작업(의뢰받아 만든 사이트, AI 작업)은 `content/site/`의 사이트 전용 글에 있는 사실만 쓴다(ADR-0003).
  - 예외: 첫 화면 기술 층의 기술 이름과 기술-서비스 짝은 각 서비스의 소스 코드로 확인한다(ADR-0010). 층 데이터를 고치면 `npm run check:stack`을 로컬에서 돌린다.
  - 예외: 본인이 확인해 준 자기 작업의 사실(역할, 혼자 했는지, 만든 방법)은 원본에 같은 문장이 없어도 쓴다. 원본과 어긋나면 쓰지 않고, 쓴 곳 주석에 확인한 날짜를 남긴다. 분명하지 않으면 한 번 묻고, 확인되면 원본부터 고치자고 하지 않는다(ADR-0003).
- 콘텐츠 원본은 비공개 커리어 저장소에 있다. `content/synced/`는 동기화 결과물이라 직접 고치지 않는다(ADR-0003). 사이트 전용 글은 `content/site/`에 쓴다.
- 외부 링크는 넣기 전에 실제로 열어 본다. HTTP 200이어도 호스팅 만료 안내 페이지일 수 있다.
- Recoeve와 Recueve는 소스 저장소 링크나 코드를 싣지 않는다.
- Jake Wiki는 개인 위키라 내용과 화면을 싣지 않는다. 만든 방법만 쓴다.

## 민감정보

- 다음은 커밋하지 않는다: 전화번호, 개인 조건(급여 등), 비공개 문서에 나오는 다른 회사나 사람의 이름, 로컬 절대 경로, API 키와 토큰, 공개 연락처가 아닌 이메일.
- 커밋 전에 `npm run check:sensitive`가 자동으로 돈다(git pre-commit 훅과 Claude Code 훅, ADR-0006). 걸리면 값을 지운다. 규칙을 끄거나 예외를 늘려서 통과시키지 않는다.
- 비공개 금지어 목록은 `.sensitive-terms.local`(git 제외)에 있다. 이 파일의 내용을 출력하거나 다른 파일로 옮기지 않는다.
- devlog에는 대화 원문을 붙이지 않는다. 요약만 쓴다.

## 질문 창 (2차)

- 답변 기준은 ADR-0004를 따른다. 기준을 바꿀 때는 ADR과 평가 세트를 함께 고친다.

## 명령

```bash
npm run verify            # 검사 전부를 순서대로 돌리고 표로 요약 (실패해도 끝까지, 로컬 전용 검사는 경로가 없으면 건너뜀)
npm run dev               # 개발 서버 (http://localhost:3300, 다른 로컬 프로젝트의 3000~3101을 피함)
npm run build             # 프로덕션 빌드
npm run lint              # ESLint
npm run typecheck         # TypeScript 검사
npm run check:sensitive   # 추적 중인 파일 전체의 민감정보 검사
npm run check:units       # 손으로 쓴 px 길이 검사 (docs/03-design.md 원칙 7)
npm run check:motion-size # 빌드 뒤 첫 화면 움직임 코드 용량 검사 (gzip 10KB 이하)
npm test                  # 스크립트 테스트 (node --test)
npm run test:e2e          # 빌드 후 Playwright E2E (포트 3210, 데스크톱 1280과 모바일 375)
npm run check:captures    # E2E 뒤 주요 화면 캡처 30장이 test-results/captures/에 모두 생겼는지 확인
npm run sync              # 콘텐츠 동기화 (CAREER_DIR, .sensitive-terms.local 필요)
npm run sync -- --check   # content/synced/가 원본과 같은지 확인만
npm run og:image          # 공유 미리보기 그림(src/assets/og-image.png) 다시 만들기 (개발 서버가 떠 있어야 함)
npm run check:stack       # 기술 층 짝을 세 서비스 코드와 대조 (RECUEVE_DIR, PROWITH_DIR, LOTTO_DIR 필요, 없으면 건너뜀)
```
