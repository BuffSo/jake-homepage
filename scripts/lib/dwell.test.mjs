import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DWELL_EVENT, createDwellTimer, dwellBucket } from "../../src/lib/dwell.mjs";

// 페이지에 머문 시간을 구간으로 묶고, 조회 하나에 한 번만 보내는 타이머 (src/lib/dwell.mjs, ADR-0012)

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
    const timer = createDwellTimer("https://jakeso.dev/resume", 1_000, true);
    assert.deepEqual(timer.end(41_000), { page: "/resume", time: "30s-2m" });
  });

  test("두 번째 end는 null이다", () => {
    const timer = createDwellTimer("https://jakeso.dev/", 0, true);
    assert.ok(timer.end(5_000));
    assert.equal(timer.end(200_000), null);
  });

  test("숨겨진 채 시작하면 처음 보인 때부터 잰다", () => {
    const timer = createDwellTimer("https://jakeso.dev/work", 0, false);
    timer.show(100_000);
    assert.deepEqual(timer.end(115_000), { page: "/work", time: "10-30s" });
  });

  test("한 번도 보이지 않고 끝나면 0-10s다", () => {
    const timer = createDwellTimer("https://jakeso.dev/ai", 0, false);
    assert.deepEqual(timer.end(500_000), { page: "/ai", time: "0-10s" });
  });

  test("보이는 중에 show가 다시 불려도 시작 시각은 그대로다", () => {
    const timer = createDwellTimer("https://jakeso.dev/", 0, true);
    timer.show(20_000);
    assert.equal(timer.end(35_000)?.time, "30s-2m");
  });

  test("end 뒤의 show는 아무것도 바꾸지 않는다", () => {
    const timer = createDwellTimer("https://jakeso.dev/", 0, true);
    timer.end(1_000);
    timer.show(2_000);
    assert.equal(timer.end(300_000), null);
  });

  test("시계가 거꾸로 가도 0-10s다", () => {
    assert.equal(createDwellTimer("https://jakeso.dev/", 5_000, true).end(1_000)?.time, "0-10s");
  });

  test("page는 255자로 자른다", () => {
    const long = "/" + "a".repeat(300);
    assert.equal(createDwellTimer("https://jakeso.dev" + long, 0, true).end(1)?.page.length, 255);
  });

  test("이벤트 이름은 dwell이다", () => {
    assert.equal(DWELL_EVENT, "dwell");
  });
});
