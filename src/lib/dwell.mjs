// 페이지에 머문 시간을 방문 통계의 커스텀 이벤트 값으로 바꾼다 (ADR-0012 "머문 시간 추가").
// 화면(src/components/dwell-time.tsx)과 테스트(scripts/lib/dwell.test.mjs)가 같이 쓴다.
// page는 바깥 링크 이벤트의 from과 같은 규칙(src/lib/event-page.mjs)으로 만든다.
// 정확한 초는 보내지 않고 구간 네 개로 묶는다. 페이지 조회 하나에 이벤트는 한 번만 보낸다.

import { eventPagePath } from "./event-page.mjs";

// 커스텀 이벤트 이름이다. 바깥 링크 클릭(outbound)과 이름으로 나눠 본다.
export const DWELL_EVENT = "dwell";

/**
 * 화면에 보인 시간을 구간 이름으로 바꾼다. 경계 값은 위 구간에 들어간다(정확히 10초는 10-30s).
 * 음수나 숫자가 아닌 값은 0-10s로 본다.
 * @param {number} ms 화면에 보인 시간(밀리초)
 * @returns {"0-10s" | "10-30s" | "30s-2m" | "2m+"}
 */
export function dwellBucket(ms) {
  if (!(ms >= 10_000)) return "0-10s";
  if (ms < 30_000) return "10-30s";
  if (ms < 120_000) return "30s-2m";
  return "2m+";
}

/**
 * 페이지 조회 하나의 머문 시간을 잰다. 탭이 보이는 동안만 시간을 더한다.
 * end는 처음 부를 때만 이벤트 값을 돌려주고, 그 뒤로는 null을 돌려준다.
 * 다른 탭에 갔다가 돌아와도 다시 보내지 않기 위해서다(ADR-0012).
 * @param {string} pageUrl 머문 페이지의 주소 (location.href). 쿼리와 해시를 떼고 255자로 자른 경로가 page가 된다
 * @param {number} now 지금 시각(밀리초, performance.now())
 * @param {boolean} visible 시작할 때 탭이 보이는지
 * @returns {{ show(now: number): void, end(now: number): { page: string, time: string } | null }}
 */
export function createDwellTimer(pageUrl, now, visible) {
  const page = eventPagePath(pageUrl);
  let total = 0;
  let visibleSince = visible ? now : null;
  let ended = false;

  return {
    show(at) {
      if (ended || visibleSince !== null) return;
      visibleSince = at;
    },
    end(at) {
      if (ended) return null;
      ended = true;
      if (visibleSince !== null) total += Math.max(0, at - visibleSince);
      visibleSince = null;
      return { page, time: dwellBucket(total) };
    },
  };
}
