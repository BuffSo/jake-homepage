# TODO: 리뷰 스킬 이름 바뀜 반영 (argon-review → gemini-review)

> 작성: 2026-11-27
> 상태: **완료** (2026-12-18). `CLAUDE.md` 66~67줄과 메모리 세 곳(review-tool-trial, short-comment-banner, MEMORY.md 색인)을 고쳤습니다. jake-english-stack-no-dev-tools에는 `argon-review`가 이미 없었습니다.

## 무엇이 바뀌었나

- 전역 스킬 `argon-review`가 2026-11-27에 `gemini-review`로 이름이 바뀌었다(`argon-ask`도 `gemini-ask`로).
- 기본 모델은 Gemini 4 Argon에서 Gemini 4 Neon(2026-11-18 출시)으로 바뀌었다. Argon은 `--argon`으로 계속 고를 수 있다.
- 한도도 Argon 전용 주간 한도가 아니라 Gemini 공용 한도(주간·5시간)로 바뀌었다.
- 「제미나이 리뷰해줘」, 「네온 리뷰해줘」로 부른다. 「아르곤 리뷰해줘」는 Argon 모델로 돈다.

## 고칠 곳

- `CLAUDE.md` 66~67줄
  - 66줄: PR #8~#17 비교는 실제로 Argon으로 했으니 그대로 두고, 스킬 이름만 `argon-review`(지금 `gemini-review`)처럼 적는다.
  - 67줄: 「한 번 더 본다」의 도구를 `gemini-review`로 바꾼다. 기본 모델이 Neon이 됐으니, 「실제 버그는 Argon이 더 많이 찾았다」는 문장은 Argon 때 결과라는 것을 밝힌다.
- 이 프로젝트의 Claude 메모리 폴더에서 `argon-review`가 나오는 메모: review-tool-trial, short-comment-banner, jake-english-stack-no-dev-tools, MEMORY.md 색인. 지금 쓰는 도구를 가리키는 줄만 바꾼다.

## 고치지 않는 것

- devlog와 `20261015_04_todo_gemini_argon_pr_review.md`는 그때의 기록이라 그대로 둔다.
