# Askore 현재 상태

갱신: 2026-10-31. 현재 정본은 이 문서. 이전 이력/미해결 운영 항목은 STATUS.md, WORK_LOG.md 참조.

## 완료한 작업
1. **6시간 자동 콘텐츠 개선 데몬 구축 (`scripts/daemon-content-improve.mjs`)**:
   - 비문 및 정규식 치환 부작용 교정 (`많은 사랑을 받는 식물했을까` → `많은 사랑을 받게 되었을까요?` 등).
   - AI 상투어 및 금지어 정제 (`기특한`, `쏠쏠한`, `국민 식물`, `지평을 연다` 등).
   - 한국 주거 환경(아파트 실내 습도, 장마철 과습, 미세먼지 환기 등) 맞춤형 Callout 자동 주입.
   - Quality Gate(85점 이상) 검증 후 Turso DB 원자적 반영, `pipeline_runs` 실행 이력 기록 및 IndexNow 변경 알림.
2. **식물 상세 이미지 파이프(`|`) URL 정제 (`src/features/plants/queries.ts`)**:
   - 다중 이미지 파이프 문자열이 Schema.org JSON-LD 및 `<img>`에 들어가는 결함을 차단하여 단일 유효 URL만 반환.
3. **GitHub Actions 6시간 스케줄러 등록 (`.github/workflows/content-improve-daemon.yml`)**:
   - `0 */6 * * *` 주기로 자동 실행되며 수동 트리거(`workflow_dispatch`) 지원.
4. **검증 및 테스트 추가 (`scripts/tests/daemon-content-improve.test.mjs`)**:
   - CLI 인자, 비문 교정, AI 상투어 정제, Callout 주입, 품질 점수 산출 등 13/13개 테스트 전수 통과.

## 검증
- test 13/13 통과, lint 오류 0 (기존 img 경고 1 유지), build 43페이지 정상 완료, type-check 통과.
- E2E 로컬 SQLite 결함 글 개선 시뮬레이션: 품질 점수 70점 → 100점 상승, 비문 교정, `pipeline_runs` 이력 저장 확인.

## 범위와 위험
- 기존 URL 체계, 진단 로직, 라우팅 보존.
- 회당 3편 마이크로 배치 적용으로 대량 변조에 따른 검색엔진 페널티 방지.

## 다음 행동
1. GitHub main 푸시 및 GitHub Actions CI / daemon 스케줄러 확인.
2. 식물 상세·블로그 상세 V2 확장.
