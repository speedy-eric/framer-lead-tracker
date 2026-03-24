# Framer Lead Tracker

Framer 웹사이트의 문의 폼에서 리드(Lead) 데이터를 수집하고, UTM 유입 경로를 추적하는 시스템입니다.

**100% Cloudflare 인프라** (Workers + D1 + Pages)로 운영되며, 무료 플랜으로도 충분히 사용 가능합니다.

## 주요 기능

- **UTM 자동 추적** — 방문자의 유입 경로(Google, Naver, SNS 등)를 쿠키에 자동 저장
- **Framer 폼 연동** — Framer의 기존 폼 동작을 유지하면서 리드 데이터를 추가 수집
- **관리자 대시보드** — 리드 목록, 채널별 통계, 캠페인별 분석, CSV 내보내기
- **이메일 알림** — 새 리드 접수 시 Resend를 통한 이메일 알림 (선택)

## 아키텍처

```
[방문자] → [Framer 웹사이트 + tracking.js]
                    │
                    ├── Framer Hook (기존 폼 동작 유지)
                    │
                    └── Lead Tracker API (Cloudflare Workers)
                              │
                              ├── Cloudflare D1 (데이터 저장)
                              └── Resend API (이메일 알림, 선택)

[관리자] → [대시보드 (Cloudflare Pages)]
                    │
                    └── Lead Tracker API (데이터 조회)
```

## 작동 원리

1. `tracking.js`가 방문자의 UTM 파라미터와 유입 경로를 쿠키에 저장
2. Framer 폼 제출 시 `window.fetch`를 가로채서 FormData를 파싱
3. 폼 데이터 + UTM 정보를 우리 API로 전송 (기존 Framer Hook은 그대로 동작)
4. API가 Cloudflare D1에 리드를 저장하고, 선택적으로 이메일 알림 발송

## 설치 가이드

### 사전 요구사항

- [Cloudflare 계정](https://dash.cloudflare.com/sign-up)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/) 설치
- Framer 웹사이트 (폼이 있는 페이지)

### 1단계: D1 데이터베이스 생성

```bash
wrangler d1 create lead-tracker-db
```

출력된 `database_id`를 `wrangler.toml`에 입력합니다.

### 2단계: 테이블 생성

```bash
wrangler d1 execute lead-tracker-db --file=schema.sql
```

### 3단계: wrangler.toml 설정

```toml
name = "lead-tracker-api"
main = "src/worker.js"
compatibility_date = "2024-12-01"

[[d1_databases]]
binding = "DB"
database_name = "lead-tracker-db"
database_id = "여기에-d1-database-id-입력"
```

### 4단계: 시크릿 설정

```bash
# 관리자 비밀번호 (필수)
wrangler secret put ADMIN_PASSWORD

# 이메일 알림 (선택)
wrangler secret put RESEND_API_KEY
wrangler secret put NOTIFY_EMAIL
```

### 5단계: API 배포

```bash
wrangler deploy
```

배포 후 출력되는 Worker URL을 메모합니다.

### 6단계: 대시보드 설정

`dashboard/index.html`에서 API URL을 수정합니다:

```javascript
const API_URL = 'https://your-worker-name.your-account.workers.dev';
```

### 7단계: 대시보드 배포

```bash
cd dashboard
npx wrangler pages deploy . --project-name=lead-tracker-dashboard --branch=main
```

### 8단계: Worker CORS 설정

`src/worker.js`의 `ALLOWED_ORIGINS`에 본인 도메인을 추가합니다:

```javascript
const ALLOWED_ORIGINS = [
  'https://www.your-domain.com',
  'https://your-domain.com',
  'https://your-dashboard.pages.dev',
  'http://localhost:3000',
];
```

수정 후 다시 배포:

```bash
wrangler deploy
```

### 9단계: tracking.js 설정

`dashboard/tracking.js`에서:

1. API URL을 본인 Worker URL로 변경
2. `FIELD_MAP`에서 Framer 폼 필드명을 본인 폼에 맞게 수정

### 10단계: Framer에 스크립트 삽입

Framer > Site Settings > Custom Code > `<head>`에 추가:

```html
<script src="https://your-dashboard.pages.dev/tracking.js?v=1"></script>
```

## Framer 폼 필드 확인 방법

tracking.js의 `FIELD_MAP`을 본인 폼에 맞게 설정하려면:

1. Framer 사이트에서 F12 → Network 탭 열기
2. 필터에 `submit` 입력
3. 폼을 제출
4. `submit` 요청 클릭 → Payload 탭에서 필드 이름 확인
5. 확인된 필드 이름을 `FIELD_MAP`에 매핑

## API 엔드포인트

| Method | Path | 설명 | 인증 |
|--------|------|------|------|
| POST | `/api/leads` | 리드 생성 | 불필요 |
| POST | `/api/auth` | 로그인 | 불필요 |
| GET | `/api/leads` | 리드 목록 조회 | 필요 |
| GET | `/api/stats` | 통계 조회 | 필요 |

## 기술 스택

- **API:** Cloudflare Workers
- **DB:** Cloudflare D1 (SQLite)
- **대시보드:** Cloudflare Pages (순수 HTML/CSS/JS)
- **추적:** 바닐라 JavaScript (외부 라이브러리 없음)
- **이메일:** Resend API (선택)

## 비용

Cloudflare 무료 플랜 기준:
- Workers: 일 10만 요청
- D1: 5GB 저장, 일 500만 읽기
- Pages: 무제한 요청

대부분의 중소규모 사이트에서 **무료로 운영 가능**합니다.

## 라이선스

MIT License
