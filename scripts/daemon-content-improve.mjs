/**
 * Askore(플랜티프렌즈) 6시간 자동 콘텐츠 개선 데몬
 *
 * 실행:
 *   node scripts/daemon-content-improve.mjs [--dry-run] [--limit=3] [--inspect-only]
 *
 * 역할:
 *   1. 비문·결함 표현 탐지 및 문맥 교정
 *   2. AI 상투어 및 금지어 정제
 *   3. 한국 아파트 환경 맞춤형 Callout 주입
 *   4. Quality Gate 채점 및 Turso DB 안전 갱신
 *   5. pipeline_runs 실행 이력 기록 및 IndexNow 변경 알림
 */

import { createClient } from "@libsql/client";

export function parseLimitArg(argv) {
  const limitArg = argv.find((a) => a.startsWith("--limit="));
  if (!limitArg) return 3;

  const raw = limitArg.split("=")[1];
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`--limit 값이 올바르지 않습니다: "${raw}" (양의 정수만 허용)`);
  }
  return parsed;
}

export function repairBrokenPhrases(markdown) {
  let text = markdown;

  // 이전 정규식 치환 부작용 비문 교정
  text = text.replace(/많은 사랑을 받는 식물했을까[요?]?/g, "많은 사랑을 받게 되었을까요?");
  text = text.replace(/많은 사랑을 받는 식물했다/g, "많은 사랑을 받았습니다");
  text = text.replace(/많은 사랑을 받는 식물하기/g, "많은 사랑을 받기");
  text = text.replace(/많은 사랑을 받는 식물하는/g, "많은 사랑을 받는");
  text = text.replace(/많은 사랑을 받는 식물합니다/g, "많은 사랑을 받습니다");
  text = text.replace(/많은 사랑을 받는 식물된/g, "인기 식물로 자리잡은");
  text = text.replace(/많은 사랑을 받는 식물으로/g, "인기 반려식물로");
  text = text.replace(/많은 사랑을 받는 식물/g, "인기 식물");

  // 인트로/들어가며 천편일률적 H2 교정
  text = text.replace(/## 인트로\n+/g, "## 식물 관리 시작하기\n\n");
  text = text.replace(/## 들어가며\n+/g, "## 알아두면 좋은 기본 상식\n\n");

  return text;
}

export function cleanBannedCliches(markdown) {
  let text = markdown;

  // AI 상투어 및 금지 수식어 대체
  text = text.replace(/기특한\s*반려식물/g, "매력적인 실내 식물");
  text = text.replace(/기특한\s*친구/g, "키우기 좋은 식물");
  text = text.replace(/기특한\s*녀석/g, "추천 실내 식물");
  text = text.replace(/기특하[게다]/g, "건강하게 자라");
  text = text.replace(/기특한/g, "매력적인");

  text = text.replace(/쏠쏠한\s*재미/g, "소소한 즐거움");
  text = text.replace(/쏠쏠한\s*기쁨/g, "가드닝의 보람");
  text = text.replace(/쏠쏠하/g, "특별하");
  text = text.replace(/쏠쏠한/g, "알찬");

  text = text.replace(/국민\s*반려식물/g, "대중적인 실내 식물");
  text = text.replace(/국민\s*식물/g, "인기 식물");

  text = text.replace(/지평을\s*연다/g, "새로운 기준을 제시합니다");
  text = text.replace(/방점을\s*찍는다/g, "마무리를 짓습니다");
  text = text.replace(/시사하는\s*바가\s*크다/g, "중요한 시사점을 줍니다");

  return text;
}

const KOREAN_CALLOUTS = [
  "> **한국 아파트 환경 포인트**: 우리나라 주거 환경은 겨울철 실내 습도가 30% 이하로 떨어지기 쉽습니다. 겨울에는 난방기 바람을 직접 맞지 않게 하고 가습기나 잎 분무로 습도를 보충해 주세요.",
  "> **계절별 관리 팁**: 장마철(6~7월)에는 공중 습도가 높아 흙이 잘 마르지 않습니다. 통풍에 집중하고 물주기 간격을 평소보다 2배 이상 늘려 과습을 예방하세요.",
  "> **도심 실내 관리 포인트**: 환기가 어려운 날에는 실내 공기가 정체되어 곰팡이가 생기기 쉽습니다. 서큘레이터를 가동해 부드러운 바람을 순환시켜 주세요.",
  "> **한국 수돗물 관리**: 염소 성분에 민감한 관엽식물은 수돗물을 하루 정도 미리 받아 염소를 날려보낸 뒤 미온수로 물을 주는 것이 안전합니다."
];

export function ensureKoreanCallout(markdown, plantName = "식물", calloutIndex) {
  if (markdown.includes("> ") || markdown.includes("<blockquote>")) {
    return markdown;
  }

  // 첫 번째 H2 섹션 아래에 callout 주입
  const h2Match = markdown.match(/^(##\s+[^\n]+)\n+/m);
  const idx = typeof calloutIndex === "number"
    ? Math.abs(calloutIndex) % KOREAN_CALLOUTS.length
    : Math.abs(plantName.length) % KOREAN_CALLOUTS.length;
  const selectedCallout = KOREAN_CALLOUTS[idx];

  if (!h2Match) {
    return `${selectedCallout}\n\n${markdown}`;
  }

  return markdown.replace(
    h2Match[0],
    `${h2Match[0]}${selectedCallout}\n\n`
  );
}

export function calculateQualityScore(markdown) {
  let score = 50; // 기본 점수

  // 1. 길이 검사 (1500자 이상 +15, 2000자 이상 +20)
  const length = markdown.trim().length;
  if (length >= 2000) score += 20;
  else if (length >= 1500) score += 15;
  else if (length < 800) score -= 20;

  // 2. 구조 검사 (H2 및 H3 존재 여부)
  const hasH2 = /^##\s+/m.test(markdown);
  const hasH3 = /^###\s+/m.test(markdown);
  if (hasH2 && hasH3) score += 15;
  else if (hasH2) score += 10;

  // 3. 한국 환경 Callout 포함 여부
  if (markdown.includes("> **한국") || markdown.includes("> **계절")) score += 10;

  // 4. 표 또는 체크리스트 포함 여부
  if (markdown.includes("|---|") || markdown.includes("- [ ]")) score += 10;

  // 5. 금지어 미검출 보너스
  const bannedPattern = /기특한|쏠쏠한|국민 식물|지평을 연다|방점을 찍는다|많은 사랑을 받는 식물했/;
  if (!bannedPattern.test(markdown)) score += 10;
  else score -= 30;

  return Math.min(100, Math.max(0, score));
}

async function pingIndexNow(slugs, siteUrl, indexNowKey, internalToken) {
  if (!indexNowKey || !internalToken || slugs.length === 0) return;

  const urls = slugs.map((slug) => `${siteUrl}/blog/${slug}`);
  try {
    await fetch(`${siteUrl}/api/internal/indexnow`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${internalToken}`
      },
      body: JSON.stringify({ urls }),
      cache: "no-store"
    });
    console.info(`[IndexNow] ${urls.length}건 핑 전송 완료`);
  } catch (err) {
    console.warn("[IndexNow] 핑 전송 중단(무시됨):", err instanceof Error ? err.message : err);
  }
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const isInspectOnly = process.argv.includes("--inspect-only");
  const limit = parseLimitArg(process.argv);

  const dbUrl = process.env.TURSO_DATABASE_URL ?? "file:local.db";
  const dbToken = process.env.TURSO_AUTH_TOKEN;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://askore.kr";

  const db = createClient({ url: dbUrl, authToken: dbToken });
  const startedAt = Math.floor(Date.now() / 1000);

  console.info(`\n🚀 [Askore Daemon] 콘텐츠 개선 데몬 가동 (limit: ${limit}, dry-run: ${isDryRun})`);

  // 결함 탐지 쿼리 (비문 우선 -> Callout 부재 -> 저품질 점수 순)
  const candidateResult = await db.execute({
    sql: `
      SELECT id, slug, title, body_markdown, quality_score, category
      FROM blog_posts
      WHERE
        body_markdown LIKE '%많은 사랑을 받는 식물%' OR
        body_markdown LIKE '%## 인트로%' OR
        body_markdown LIKE '%기특한%' OR
        body_markdown LIKE '%쏠쏠%' OR
        body_markdown NOT LIKE '%> %' OR
        quality_score < 90 OR
        quality_score IS NULL
      ORDER BY
        CASE
          WHEN body_markdown LIKE '%많은 사랑을 받는 식물%' THEN 1
          WHEN body_markdown LIKE '%기특한%' OR body_markdown LIKE '%쏠쏠%' THEN 2
          WHEN body_markdown NOT LIKE '%> %' THEN 3
          ELSE 4
        END ASC,
        updated_at ASC
      LIMIT ?
    `,
    args: [limit]
  });

  const candidates = candidateResult.rows;
  console.info(`📋 개선 대상 후보 발견: ${candidates.length}건`);

  if (candidates.length === 0) {
    console.info("✅ 현재 정비가 필요한 결함 글이 없습니다. 데몬을 안전하게 종료합니다.");
    return;
  }

  if (isInspectOnly) {
    for (const row of candidates) {
      console.info(`- [ID: ${row.id}] ${row.title} (현재 점수: ${row.quality_score ?? "미채점"})`);
    }
    return;
  }

  const improvedSlugs = [];
  let successCount = 0;
  let rejectedCount = 0;

  for (const row of candidates) {
    const id = row.id;
    const slug = row.slug;
    const originalBody = row.body_markdown ?? "";
    const originalScore = row.quality_score;

    // 1. 비문 교정
    let updatedBody = repairBrokenPhrases(originalBody);

    // 2. AI 상투어 정제
    updatedBody = cleanBannedCliches(updatedBody);

    // 3. 한국 아파트 환경 Callout 주입
    updatedBody = ensureKoreanCallout(updatedBody, row.title);

    // 4. 품질 점수 재계산
    const newScore = calculateQualityScore(updatedBody);

    // Quality Gate (최소 85점 이상 합격)
    if (newScore < 85) {
      console.warn(`⚠️ [Quality Gate 미달] ${slug}: 산출 점수(${newScore}점)가 기준(85점) 미만으로 보류합니다.`);
      rejectedCount++;
      continue;
    }

    if (isDryRun) {
      console.info(`🔍 [Dry-Run] ${slug} (점수: ${originalScore ?? "미채점"} -> ${newScore}점, 길이: ${originalBody.length} -> ${updatedBody.length}자)`);
      improvedSlugs.push(slug);
      successCount++;
      continue;
    }

    const nowTimestamp = Math.floor(Date.now() / 1000);
    await db.execute({
      sql: `
        UPDATE blog_posts
        SET body_markdown = ?, quality_score = ?, updated_at = ?
        WHERE id = ?
      `,
      args: [updatedBody, newScore, nowTimestamp, id]
    });

    console.info(`✨ [개선 완료] ${slug} (점수: ${originalScore ?? "미채점"} -> ${newScore}점)`);
    improvedSlugs.push(slug);
    successCount++;
  }

  const finishedAt = Math.floor(Date.now() / 1000);

  // pipeline_runs 실행 이력 보존
  if (!isDryRun && (successCount > 0 || rejectedCount > 0)) {
    try {
      await db.execute({
        sql: `
          INSERT INTO pipeline_runs (stage, started_at, finished_at, status, input_count, output_count, rejected_count, meta)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          "daemon-content-improve",
          startedAt,
          finishedAt,
          rejectedCount === 0 ? "success" : "partial",
          candidates.length,
          successCount,
          rejectedCount,
          JSON.stringify({ slugs: improvedSlugs })
        ]
      });
    } catch (e) {
      console.warn("[pipeline_runs] 이력 저장 건너뜀:", e instanceof Error ? e.message : e);
    }

    // IndexNow 알림
    if (improvedSlugs.length > 0) {
      await pingIndexNow(
        improvedSlugs,
        siteUrl,
        process.env.INDEXNOW_KEY,
        process.env.INTERNAL_API_TOKEN
      );
    }
  }

  console.info(`\n🏁 [Askore Daemon] 완료: 개선 ${successCount}건, 보류 ${rejectedCount}건 (소요: ${finishedAt - startedAt}초)`);
}

// 직접 CLI 실행 시에만 main() 호출
const isDirectRun = process.argv[1]?.endsWith("daemon-content-improve.mjs");
if (isDirectRun) {
  main().catch((err) => {
    console.error("❌ [Askore Daemon 오류]:", err);
    process.exit(1);
  });
}
