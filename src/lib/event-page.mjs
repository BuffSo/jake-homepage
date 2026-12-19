// 커스텀 이벤트가 페이지를 가리키는 값(바깥 링크의 from, 머문 시간의 page)을 한 곳에서 만든다 (ADR-0012).
// outbound.mjs와 dwell.mjs가 같이 쓴다. 두 이벤트의 경로 규칙이 어긋나지 않게 하려는 것이다.

// Vercel 커스텀 이벤트는 이름, 키, 값을 각각 255자까지 받는다.
export const EVENT_VALUE_MAX = 255;

/**
 * 페이지 주소에서 이벤트에 실을 경로를 만든다. 쿼리와 해시는 떼고 255자로 자른다.
 * 주소를 읽을 수 없으면 빈 문자열을 돌려준다.
 * @param {string} pageUrl 페이지 주소 (location.href)
 * @returns {string}
 */
export function eventPagePath(pageUrl) {
  try {
    return new URL(pageUrl).pathname.slice(0, EVENT_VALUE_MAX);
  } catch {
    return "";
  }
}
