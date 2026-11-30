import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import {
  appendSection,
  applyTransforms,
  buildOutputs,
  dropLine,
  dropTableColumn,
  insertBefore,
  MANIFEST,
  replaceLine,
  sameContent,
  SyncError,
} from "./sync.mjs";
import config from "../sync.config.mjs";

// 전화번호 모양의 값이 파일에 그대로 있으면 민감정보 검사에 걸리므로 실행할 때 만든다.
const PHONE = ["010", "0000", "0000"].join("-");

const RESUME = [
  "# 이름",
  "",
  "| 전화번호 | 이메일 | GitHub |",
  "| --- | --- | --- |",
  `| ${PHONE} | buff4701@gmail.com | https://github.com/BuffSo |`,
  "",
  "※ 정부 과제 안내",
  "※ 태니지먼트 안내",
  "",
].join("\n");

const CONFIG = {
  outputDir: "content/synced",
  files: [
    {
      source: "이력서.md",
      output: "resume.md",
      transforms: [
        { type: "drop-table-column", header: "전화번호" },
        { type: "drop-line", startsWith: "※ 태니지먼트" },
      ],
    },
  ],
};

const tempDirs = [];
after(() => tempDirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function tempDir(prefix) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

function makeCareerRepo(files) {
  const dir = tempDir("career-");
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content);
  const git = (...args) =>
    execFileSync(
      "git",
      ["-C", dir, "-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args],
      { stdio: "ignore" },
    );
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  return dir;
}

describe("dropTableColumn", () => {
  test("머리글, 구분선, 값까지 열을 통째로 지운다", () => {
    const out = dropTableColumn(RESUME, "전화번호");
    assert.ok(out.includes("| 이메일 | GitHub |"));
    assert.ok(out.includes("| --- | --- |"));
    assert.ok(out.includes("| buff4701@gmail.com | https://github.com/BuffSo |"));
    assert.ok(!out.includes(PHONE));
    assert.ok(!out.includes("전화번호"));
  });

  test("들여쓰기를 지키고, 그 머리글이 없는 표는 건드리지 않는다", () => {
    const text = ["  | 전화번호 | 이메일 |", "  | --- | --- |", `  | ${PHONE} | a@example.com |`, "", "| 이름 | 값 |", "|---|---|", "| a | b |"].join("\n");
    const out = dropTableColumn(text, "전화번호");
    assert.deepEqual(out.split("\n"), ["  | 이메일 |", "  | --- |", "  | a@example.com |", "", "| 이름 | 값 |", "|---|---|", "| a | b |"]);
  });

  test("남는 칸이 없으면 그 표의 줄을 지운다", () => {
    const text = ["앞", "| 전화번호 |", "| --- |", `| ${PHONE} |`, "뒤"].join("\n");
    assert.equal(dropTableColumn(text, "전화번호"), "앞\n뒤");
  });

  test("머리글을 찾지 못하면 멈춘다", () => {
    assert.throws(() => dropTableColumn("| 이메일 |\n| --- |\n| a |", "전화번호"), SyncError);
  });

  test("구분선이 없는 줄은 표 머리글로 보지 않는다", () => {
    assert.throws(() => dropTableColumn(`| 전화번호 |\n| ${PHONE} |`, "전화번호"), SyncError);
  });
});

describe("dropLine", () => {
  test("prefix로 시작하는 줄만 지운다", () => {
    const out = dropLine(RESUME, "※ 태니지먼트");
    assert.ok(out.includes("※ 정부 과제 안내"));
    assert.ok(!out.includes("태니지먼트"));
  });

  test("찾는 줄이 없으면 멈춘다", () => {
    assert.throws(() => dropLine("본문", "※ 태니지먼트"), SyncError);
  });
});

describe("replaceLine", () => {
  test("prefix로 시작하는 줄을 바꾸고 들여쓰기는 지킨다", () => {
    const out = replaceLine("앞\n  - 옛 문구 뒷부분\n뒤", "- 옛 문구", "- 새 문구");
    assert.equal(out, "앞\n  - 새 문구\n뒤");
  });

  test("맞는 줄이 없거나 두 줄 이상이면 멈춘다", () => {
    assert.throws(() => replaceLine("본문", "- 옛 문구", "- 새 문구"), SyncError);
    assert.throws(() => replaceLine("- 옛 문구 1\n- 옛 문구 2", "- 옛 문구", "- 새 문구"), SyncError);
  });
});

describe("appendSection", () => {
  test("글 끝에 구분선과 절을 붙이고, 끝의 빈 줄 수와 관계없이 같은 결과를 낸다", () => {
    const want = "## 강의\n\n- 특강\n\n---\n\n## 자격증\n\n- 자격 하나\n";
    assert.equal(appendSection("## 강의\n\n- 특강\n", "## 자격증", "- 자격 하나"), want);
    assert.equal(appendSection("## 강의\n\n- 특강\n\n\n", "## 자격증", "- 자격 하나\n"), want);
  });

  test("같은 제목이 이미 있으면 멈춘다", () => {
    assert.throws(() => appendSection("## 자격증\n\n- 자격 하나\n", "## 자격증", "- 자격 둘"), SyncError);
  });

  test("본문이 없으면 멈춘다", () => {
    assert.throws(() => appendSection("본문\n", "## 자격증", ""), SyncError);
    assert.throws(() => appendSection("본문\n", "## 자격증"), SyncError);
  });
});

describe("insertBefore", () => {
  const INTRO = "## 자기소개\n\n**[핵심 역량]**\n\n- 역량 하나\n\n※ 각주\n";

  test("기준 줄 앞에 묶음과 빈 줄을 끼우고, body 끝의 빈 줄 수와 관계없이 같은 결과를 낸다", () => {
    const want = "## 자기소개\n\n**[핵심 역량]**\n\n- 역량 하나\n\n**[강점]**\n\n강점 하나\n강점 둘\n\n※ 각주\n";
    assert.equal(insertBefore(INTRO, "※ 각주", "**[강점]**\n\n강점 하나\n강점 둘"), want);
    assert.equal(insertBefore(INTRO, "※ 각주", "**[강점]**\n\n강점 하나\n강점 둘\n\n"), want);
  });

  test("기준 줄이 없거나 둘 이상이면 멈춘다", () => {
    assert.throws(() => insertBefore(INTRO, "※ 없는 줄", "**[강점]**"), SyncError);
    assert.throws(() => insertBefore(`${INTRO}※ 각주 둘\n`, "※ 각주", "**[강점]**"), SyncError);
  });

  test("끼울 묶음의 이름표가 이미 원본에 있으면 멈춘다", () => {
    assert.throws(() => insertBefore(INTRO, "※ 각주", "**[핵심 역량]**\n\n- 역량 둘"), SyncError);
  });

  test("본문이 없으면 멈춘다", () => {
    assert.throws(() => insertBefore(INTRO, "※ 각주", "  \n"), SyncError);
    assert.throws(() => insertBefore(INTRO, "※ 각주"), SyncError);
  });
});

describe("insertBefore의 within (절 안에서만 기준 줄을 찾는다)", () => {
  const DOC = [
    "## 2. 상세",
    "",
    "### 2-1. 가",
    "",
    "#### 결정",
    "",
    "### 2-2. 나",
    "",
    "- 나 불릿",
    "",
    "#### 결정",
    "",
    "#### 덧붙임",
    "",
    "---",
    "",
    "## 3. 다음",
    "",
    "---",
    "",
  ].join("\n");

  test("기준 줄이 글 전체에 여럿이어도 within 절 안에서 한 줄이면 그 앞에 끼운다", () => {
    const out = insertBefore(DOC, "#### 결정", "**나 묶음**\n\n- 나 상세", "### 2-2. 나").split("\n");
    assert.deepEqual(out.slice(8, 15), ["- 나 불릿", "", "**나 묶음**", "", "- 나 상세", "", "#### 결정"]);
    assert.equal(out.indexOf("**나 묶음**") > out.indexOf("### 2-2. 나"), true);
  });

  test("절은 같거나 높은 단계의 다음 제목 전까지라, 낮은 단계 제목 뒤의 기준 줄도 찾고 다음 절의 줄은 세지 않는다", () => {
    const out = insertBefore(DOC, "---", "**끝 묶음**", "### 2-2. 나").split("\n");
    const at = out.indexOf("**끝 묶음**");
    assert.equal(out[at + 2], "---");
    assert.ok(at > out.indexOf("#### 덧붙임") && at < out.indexOf("## 3. 다음"));
  });

  test("within 제목이 없거나 둘 이상이면 멈춘다", () => {
    assert.throws(() => insertBefore(DOC, "#### 결정", "**묶음**", "### 2-9. 없음"), /"### 2-9. 없음" 제목 줄이 한 줄이어야 하는데 0줄/);
    assert.throws(() => insertBefore(`${DOC}### 2-2. 나 다시\n`, "#### 결정", "**묶음**", "### 2-2. 나"), /제목 줄이 한 줄이어야 하는데 2줄/);
  });

  test("within 제목은 제목 줄이어야 한다", () => {
    assert.throws(() => insertBefore(DOC, "#### 결정", "**묶음**", "- 나 불릿"), /"- 나 불릿" 제목 줄이 한 줄이어야 하는데 0줄/);
  });

  test("기준 줄이 within 절 안에 없거나 둘 이상이면 멈춘다", () => {
    assert.throws(() => insertBefore(DOC, "## 3. 다음", "**묶음**", "### 2-2. 나"), /절 안에서 "## 3. 다음"로 시작하는 줄이 한 줄이어야 하는데 0줄/);
    assert.throws(() => insertBefore(DOC.replace("#### 덧붙임", "#### 결정 둘"), "#### 결정", "**묶음**", "### 2-2. 나"), /절 안에서 "#### 결정"로 시작하는 줄이 한 줄이어야 하는데 2줄/);
  });

  test("코드 블록 안의 # 줄은 제목으로 보지 않는다", () => {
    const fenced = DOC.replace("- 나 불릿", "```\n# 주석\n```");
    const out = insertBefore(fenced, "#### 결정", "**나 묶음**", "### 2-2. 나").split("\n");
    assert.equal(out[out.indexOf("**나 묶음**") + 2], "#### 결정");
    assert.ok(out.indexOf("**나 묶음**") > out.indexOf("# 주석"));
  });

  test("끼울 묶음의 첫 줄은 절 밖에서 원본에 돌아와도 멈춘다", () => {
    assert.throws(() => insertBefore(DOC.replace("## 3. 다음", "## 3. 다음\n\n**나 묶음**"), "#### 결정", "**나 묶음**", "### 2-2. 나"), /"\*\*나 묶음\*\*" 줄이 이미 원본에 있습니다/);
  });
});

test("알 수 없는 변환이면 멈춘다", () => {
  assert.throws(() => applyTransforms("본문", [{ type: "replace-all" }]), SyncError);
});

describe("buildOutputs", () => {
  test("전화번호와 지정한 줄을 지우고, manifest에는 원본 해시와 경로를 넣지 않는다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    const { outputs, findings, state } = buildOutputs({ careerDir, config: CONFIG, privateTerms: [] });

    assert.deepEqual(findings, []);
    assert.ok(!outputs.get("resume.md").includes(PHONE));
    assert.ok(!outputs.get("resume.md").includes("태니지먼트"));

    const manifestText = outputs.get(MANIFEST);
    assert.deepEqual(JSON.parse(manifestText), {
      source: { commit: state.commit, dirty: false },
      files: [{ output: "resume.md", transforms: ["drop-table-column 전화번호", "drop-line ※ 태니지먼트"] }],
    });
    assert.ok(!manifestText.includes(careerDir));
  });

  test("표 밖에 남은 전화번호는 검사에 걸린다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": `${RESUME}\n- 연락처 ${PHONE}\n` });
    const { findings } = buildOutputs({ careerDir, config: CONFIG, privateTerms: [] });
    assert.deepEqual(
      findings.map((f) => f.id),
      ["phone-mobile"],
    );
    assert.ok(!findings[0].shown.includes(PHONE));
  });

  test("비공개 금지어가 남으면 검사에 걸린다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": `${RESUME}\n회사 가나다\n` });
    const { findings } = buildOutputs({ careerDir, config: CONFIG, privateTerms: ["가나다"] });
    assert.deepEqual(
      findings.map((f) => f.id),
      ["private-term#1"],
    );
  });

  test("원본에 커밋하지 않은 변경이 있으면 멈추고, --allow-dirty면 manifest에 남긴다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    writeFileSync(path.join(careerDir, "이력서.md"), `${RESUME}\n추가\n`);

    assert.throws(() => buildOutputs({ careerDir, config: CONFIG, privateTerms: [] }), /커밋하지 않은 변경/);
    const { outputs } = buildOutputs({ careerDir, config: CONFIG, privateTerms: [], allowDirty: true });
    assert.equal(JSON.parse(outputs.get(MANIFEST)).source.dirty, true);
  });

  test("허용 목록 밖의 파일 변경은 원본 상태에 영향을 주지 않는다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME, "기타.md": "다른 문서" });
    writeFileSync(path.join(careerDir, "기타.md"), "고친 다른 문서");
    const { state } = buildOutputs({ careerDir, config: CONFIG, privateTerms: [] });
    assert.deepEqual(state.dirty, []);
  });

  test("원본 파일이 없으면 멈추고, 메시지에 로컬 경로를 넣지 않는다", () => {
    const careerDir = makeCareerRepo({ "다른.md": RESUME });
    assert.throws(
      () => buildOutputs({ careerDir, config: CONFIG, privateTerms: [] }),
      (e) => e instanceof SyncError && e.message.includes("이력서.md") && !e.message.includes(careerDir),
    );
  });

  test("링크로 원본 저장소 밖을 가리키면 멈춘다", () => {
    const outside = tempDir("outside-");
    writeFileSync(path.join(outside, "secret.md"), "밖의 문서");
    const careerDir = makeCareerRepo({ "README.md": "x" });
    symlinkSync(path.join(outside, "secret.md"), path.join(careerDir, "이력서.md"));
    assert.throws(() => buildOutputs({ careerDir, config: CONFIG, privateTerms: [] }), /원본 저장소 밖/);
  });

  test("허용 목록에 상대 경로가 아닌 값이 있으면 아무것도 읽기 전에 멈춘다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    const bad = (source) => ({ ...CONFIG, files: [{ ...CONFIG.files[0], source }] });
    assert.throws(() => buildOutputs({ careerDir, config: bad("../이력서.md"), privateTerms: [] }), SyncError);
    assert.throws(() => buildOutputs({ careerDir, config: bad("/etc/hosts"), privateTerms: [] }), SyncError);
  });

  test("출력 이름이 manifest와 겹치면 멈춘다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    const config = { ...CONFIG, files: [{ ...CONFIG.files[0], output: MANIFEST }] };
    assert.throws(() => buildOutputs({ careerDir, config, privateTerms: [] }), SyncError);
  });
});

describe("글 파일과 그림 파일 (ADR-0003 원본 추가)", () => {
  // PNG 머리와, 글자로 읽으면 전화번호 모양이 되는 바이트를 섞는다.
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]), Buffer.from(PHONE)]);
  const CASE = '{\n  "title": "사례",\n  "subtitle": "부제  |  이름",\n  "heading": "본문 제목"\n}\n';
  const caseConfig = (files) => ({ outputDir: "content/synced", files });

  test("json은 줄 규칙으로 고치고, txt는 그대로, 그림은 바이트 그대로 옮긴다", () => {
    const careerDir = makeCareerRepo({ "사례.json": CASE, "사례.txt": "첫 문단\n\n둘째 문단\n", "4컷.png": PNG });
    const config = caseConfig([
      { source: "사례.json", output: "ai-case.json", transforms: [{ type: "replace-line", startsWith: '"subtitle":', with: '"subtitle": "부제",' }] },
      { source: "사례.txt", output: "ai-case.txt", transforms: [] },
      { source: "4컷.png", output: "ai-case.png", transforms: [] },
    ]);
    const { outputs, findings } = buildOutputs({ careerDir, config, privateTerms: [] });

    assert.equal(JSON.parse(outputs.get("ai-case.json")).subtitle, "부제");
    assert.equal(outputs.get("ai-case.txt"), "첫 문단\n\n둘째 문단\n");
    assert.ok(Buffer.isBuffer(outputs.get("ai-case.png")));
    assert.ok(outputs.get("ai-case.png").equals(PNG));
    // 그림은 글자 검사를 하지 않는다. 바이트 안의 전화번호 모양은 걸리지 않는다.
    assert.deepEqual(findings, []);
    assert.deepEqual(
      JSON.parse(outputs.get(MANIFEST)).files.map((f) => f.output),
      ["ai-case.json", "ai-case.txt", "ai-case.png"],
    );
  });

  test("그림 파일에 변환 규칙을 달면 멈춘다", () => {
    const careerDir = makeCareerRepo({ "4컷.png": PNG });
    const config = caseConfig([{ source: "4컷.png", output: "ai-case.png", transforms: [{ type: "drop-line", startsWith: "x" }] }]);
    assert.throws(() => buildOutputs({ careerDir, config, privateTerms: [] }), /변환 규칙을 달 수 없습니다/);
  });

  test("출력 이름은 md, txt, json, png만 받는다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    for (const output of ["resume.html", "resume.pdf", "Resume.md", "ai case.json"]) {
      const config = { ...CONFIG, files: [{ ...CONFIG.files[0], output }] };
      assert.throws(() => buildOutputs({ careerDir, config, privateTerms: [] }), SyncError, output);
    }
  });

  test("sameContent는 글은 문자열로, 그림은 바이트로 비교한다", () => {
    assert.equal(sameContent(Buffer.from("본문\n"), "본문\n"), true);
    assert.equal(sameContent(Buffer.from("본문\n"), "본문"), false);
    assert.equal(sameContent(Buffer.from(PNG), PNG), true);
    assert.equal(sameContent(Buffer.from(PNG), Buffer.concat([PNG, Buffer.from([0])])), false);
  });
});

describe("허용 목록 밖은 읽지 않는다", () => {
  test("같은 폴더의 다른 파일은 결과에 들어가지 않는다", () => {
    const careerDir = makeCareerRepo({ "이력서.md": RESUME });
    mkdirSync(path.join(careerDir, "비공개"));
    writeFileSync(path.join(careerDir, "비공개", "메모.md"), "비공개");
    const { outputs } = buildOutputs({ careerDir, config: CONFIG, privateTerms: [] });
    assert.deepEqual([...outputs.keys()], ["resume.md", MANIFEST]);
  });
});

describe("포트폴리오 동기화 규칙 (scripts/sync.config.mjs)", () => {
  const rules = config.files.find((f) => f.output === "portfolio.md").transforms;
  // 원본의 차례: 프로젝트마다 기술적 결정 표가 있고(GENYS Lotto AI는 없음), 프로젝트 상세 끝과 다음 장 사이에 구분선이 있다.
  const SOURCE = [
    "## 2. 프로젝트 상세",
    "",
    "### 2-1. Jake English - 넷",
    "",
    "본문 넷",
    "",
    "#### 기술적 결정",
    "",
    "표 넷",
    "",
    "### 2-2. Recueve - 하나",
    "",
    "본문 하나",
    "",
    "#### 기술적 결정",
    "",
    "표 하나",
    "",
    "### 2-3. ProWith - 둘",
    "",
    "본문 둘",
    "",
    "#### 기술적 결정",
    "",
    "표 둘",
    "",
    "### 2-4. GENYS Lotto AI - 셋",
    "",
    "본문 셋",
    "",
    "---",
    "",
    "## 3. AI 활용 - 개발",
    "",
    "---",
    "",
  ].join("\n");

  test("빠진 상세를 ProWith는 기술적 결정 표 앞에, GENYS Lotto AI는 불릿 뒤 구분선 앞에 끼운다", () => {
    const lines = applyTransforms(SOURCE, rules).split("\n");
    const at = (prefix, from = 0) => lines.findIndex((l, i) => i >= from && l.startsWith(prefix));
    const decisions = lines.flatMap((l, i) => (l === "#### 기술적 결정" ? [i] : []));
    assert.equal(decisions.length, 3, "기술적 결정 제목은 원본의 세 개뿐이다");

    const shop = at("**쇼핑몰** - 설정으로 켜는 옵션");
    const prowithDecision = decisions[2];
    assert.ok(shop > at("본문 둘") && shop < prowithDecision);
    assert.ok(at("**백엔드·회원 시스템**") < prowithDecision);

    const mongo = at("#### 로그는 NoSQL인 MongoDB에 분리해서 저장했습니다");
    const rule = at("---", at("본문 셋"));
    assert.ok(mongo > at("본문 셋") && mongo < rule);
    assert.ok(at("**인프라** - ") > mongo && at("**인프라** - ") < rule);
    assert.ok(rule < at("## 3. AI 활용 - 개발"));
  });

  test("Jake English와 Recueve 절은 원본 그대로 둔다", () => {
    const out = applyTransforms(SOURCE, rules);
    const part = (text) => text.slice(text.indexOf("### 2-1."), text.indexOf("### 2-3."));
    assert.equal(part(out), part(SOURCE));
  });

  test("끼운 글에 원문 이미지와 인쇄용 묶음이 없다", () => {
    const out = applyTransforms(SOURCE, rules);
    assert.doesNotMatch(out, /<img|assets\/|<sub>|class="split"/);
  });

  test("끼울 자리가 없거나 끼울 글의 첫 줄이 원본에 이미 있으면 멈춘다", () => {
    assert.throws(() => applyTransforms(SOURCE.replace("### 2-4. GENYS Lotto AI - 셋", "### 다른 제목"), rules), SyncError);
    assert.throws(() => applyTransforms(SOURCE.replace("#### 기술적 결정\n\n표 둘", "표 둘"), rules), SyncError);
    assert.throws(() => applyTransforms(SOURCE.replace("본문 셋\n\n---", "본문 셋"), rules), SyncError);
    const firstLines = rules.map((r) => r.body.split("\n")[0]);
    for (const first of firstLines) {
      assert.throws(() => applyTransforms(SOURCE.replace("본문 넷", first), rules), /이미 원본에 있습니다/, first);
    }
  });

  test("규칙마다 이유가 있다", () => {
    for (const rule of rules) assert.ok(rule.reason, `${rule.type}: reason 없음`);
  });
});
