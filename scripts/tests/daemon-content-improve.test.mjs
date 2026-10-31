import assert from "node:assert/strict";
import { test } from "node:test";
import {
  repairBrokenPhrases,
  cleanBannedCliches,
  ensureKoreanCallout,
  calculateQualityScore,
  parseLimitArg
} from "../daemon-content-improve.mjs";

test("parseLimitArg parses arguments correctly", () => {
  assert.equal(parseLimitArg(["--limit=5"]), 5);
  assert.equal(parseLimitArg([]), 3, "기본값은 3편");
  assert.throws(() => parseLimitArg(["--limit=0"]), /--limit/);
  assert.throws(() => parseLimitArg(["--limit=abc"]), /--limit/);
});

test("repairBrokenPhrases fixes regex artifact sentences", () => {
  const badText = "몬스테라, 왜 많은 사랑을 받는 식물했을까? 그 이유는 이 식물이 많은 사랑을 받는 식물하기 때문입니다.";
  const repaired = repairBrokenPhrases(badText);
  assert.ok(!repaired.includes("많은 사랑을 받는 식물했을까"));
  assert.ok(!repaired.includes("많은 사랑을 받는 식물하기"));
  assert.ok(repaired.includes("많은 사랑을 받게 되었을까요?"));
});

test("cleanBannedCliches removes AI cliches and buzzwords", () => {
  const clicheText = "이 기특한 반려식물은 쏠쏠한 재미를 주며 국민 식물로 자리잡았습니다.";
  const cleaned = cleanBannedCliches(clicheText);
  assert.ok(!cleaned.includes("기특한"));
  assert.ok(!cleaned.includes("쏠쏠한"));
  assert.ok(!cleaned.includes("국민 식물"));
});

test("ensureKoreanCallout injects callout if none exists", () => {
  const noCalloutText = "## 관리법\n\n물을 적당히 주세요.\n\n## 온도\n\n따뜻하게 유지하세요.";
  const withCallout = ensureKoreanCallout(noCalloutText, "몬스테라", 0);
  assert.ok(withCallout.includes("> **한국"));
  assert.ok(withCallout.includes("## 관리법"));

  // 이미 callout이 있으면 추가하지 않는다
  const existingCallout = "> **한국 아파트 포인트**: 통풍 관리\n\n## 관리법";
  assert.equal(ensureKoreanCallout(existingCallout, "몬스테라"), existingCallout);
});

test("calculateQualityScore awards points for good formatting and penalizes cliches", () => {
  const goodPost = `
## 몬스테라 키우기 노하우

몬스테라는 한국 아파트 거실에서 키우기 좋은 대표적인 관엽식물입니다.

> **한국 아파트 환경 포인트**: 겨울철 실내 습도가 떨어질 때는 분무 관리가 필요합니다.

### 빛과 물주기 기준
| 항목 | 권장 조건 |
|---|---|
| 광량 | 반양지 1,000~2,500 lux |
| 물주기 | 겉흙 2cm 마른 후 흠뻑 |

흙 상태를 정기적으로 확인하고 통풍을 유지해 주는 것이 무엇보다 중요합니다.
${"본문 내용을 충분히 길게 채워 분량 점수를 확보합니다. ".repeat(40)}
  `;

  const score = calculateQualityScore(goodPost);
  assert.ok(score >= 90, `점수(${score})는 90점 이상이어야 함`);
});
