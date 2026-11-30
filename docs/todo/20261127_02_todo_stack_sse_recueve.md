# TODO: 기술 층 검사에 걸린 Recueve의 SSE 정리하기

> 작성: 2026-11-27
> 상태: **완료** (2026-11-30). Recueve의 SSE는 11-26에 main에 머지된 답변 스트리밍 API의 응답 형식이었습니다. 사용자 결정으로 층 데이터의 SSE 짝에 Recueve를 더했고(`content/site/home.md`), `docs/04-motion.md` 짝 표도 고쳤습니다. 360~1440 폭에서 서비스 목록 높이는 바뀌지 않았습니다.

## 증상

- 2026-11-27 main에서 `npm run check:stack`이 실패한다.
  - `SSE · recueve: 코드에 표지가 있는데 층 데이터에 없음`
  - `기술 층 확인 실패 - 1건이 어긋납니다. 층 데이터나 표지를 고쳐 주세요.`
- `/ai/axwar` 카드(feat/ai-axwar)의 `npm run verify`에서도 같은 실패가 났다. 그 PR과는 관계없다.

## 원인 (추정)

- Recueve 코드에 SSE 표지가 새로 생겼는데, 첫 화면 기술 층 데이터에는 Recueve-SSE 짝이 없다.

## 할 일

- Recueve 코드에서 SSE를 어디에 쓰는지 확인한다(ADR-0010, `docs/04-motion.md`의 기술 층 짝 표).
- 층 데이터에 Recueve-SSE 짝을 더할지, 표지 규칙을 고칠지 사용자에게 묻는다. 첫 화면에 보이는 기술 이름이 바뀌는 결정이다.
- 고친 뒤 `npm run check:stack`을 로컬에서 돌린다.
