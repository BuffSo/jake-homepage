import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EVENT_VALUE_MAX, eventPagePath } from "../../src/lib/event-page.mjs";
import { createDwellTimer } from "../../src/lib/dwell.mjs";
import { outboundEvent } from "../../src/lib/outbound.mjs";

// 바깥 링크(from)와 머문 시간(page)이 같이 쓰는 페이지 경로 규칙 (src/lib/event-page.mjs, ADR-0012)

describe("eventPagePath", () => {
  test("쿼리와 해시를 떼고 경로만 돌려준다", () => {
    assert.equal(eventPagePath("https://jakeso.dev/resume?a=1#top"), "/resume");
  });

  test("경로는 255자로 자른다", () => {
    const url = "https://jakeso.dev/" + "a".repeat(300);
    assert.equal(eventPagePath(url).length, EVENT_VALUE_MAX);
    assert.equal(EVENT_VALUE_MAX, 255);
  });

  test("주소를 읽을 수 없으면 빈 문자열이다", () => {
    assert.equal(eventPagePath("not a url"), "");
  });
});

describe("from과 page", () => {
  test("같은 페이지 주소에서 outbound의 from과 dwell의 page가 같다", () => {
    for (const url of ["https://jakeso.dev/resume?a=1#top", "https://jakeso.dev/" + "b".repeat(300)]) {
      const from = outboundEvent("https://github.com/BuffSo", url)?.from;
      const page = createDwellTimer(url, 0, true).end(1)?.page;
      assert.equal(from, page);
    }
  });
});
