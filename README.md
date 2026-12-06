# ALTF — 비교하고, 모으고, 만기까지

사회초년생이 예·적금을 **세금 뗀 실제 수령액**으로 비교하고, 내가 채울 수 있는 우대조건만 반영해 금리를 다시 계산하며,
가입한 상품의 만기까지 관리하도록 돕는 웹 서비스입니다.

> ALTF는 금융상품을 추천하거나 가입을 중개하지 않는 **정보·계산 도구**입니다. (금융소비자보호법)
> 정렬 순서는 입력한 조건에서의 계산 결과일 뿐이며, 실제 금리·조건은 가입 전 금융회사에서 확인해야 합니다.

| 구분 | 주소 |
|---|---|
| 서비스 (Vercel) | https://altf-eight.vercel.app |
| API 서버 (Render) | https://altf-server.onrender.com |
| 저장소 | https://github.com/ecokdh/ALTF |

![홈 화면](docs/screenshots/01-home.png)

---

## 주요 기능

| 기능 | 설명 | 로그인 |
|---|---|---|
| 세후 실수령액 비교 | 금액·기간·과세 유형을 넣으면 상품별 세전 이자 → 세금 → 세후 수령액을 계산해 많은 순으로 정렬 (가입 한도가 있는 상품은 한도 금액까지만 계산) | 필요 없음 |
| 내 우대금리 반영 | 원페이저 화면처럼 **"내 조건"(급여·연금, 카드, 첫거래, 자동이체, 비대면, 마케팅 동의, 청년, 가입금액·잔액, 재예치·만기 유지, 자녀·가족 10가지)을 한 번 고르고 [적용]** 하면 모든 상품에 반영, 카드에서 하나씩 조정도 가능 (최고금리 이하) | 필요 없음 |
| 나란히 비교 | 최대 3개 상품을 표로 비교, 항목별 유리한 값 강조 | 필요 없음 |
| 관심 상품 ★ | 브라우저에만 저장, "관심 상품만" 보기 | 필요 없음 |
| 상품 검색 | 상품명·은행으로 검색 (띄어쓰기 무시, 주소에 저장) | 필요 없음 |
| 목표액 역산 | "만기에 500만 원 받으려면 매월 얼마?" → 필요한 월 납입액(예치금) 계산 | 필요 없음 |
| 내 상품(만기 관리) | 가입한 상품 등록 → 진행률·D-day·예상 수령액·총액 대시보드 | 필요 |
| 마이데이터로 불러오기 (시연) | 실제 마이데이터는 금융위원회 본허가가 필요해 연동하지 않고, **가상 기관·가상 계좌**로 "기관 선택 → 전송 요구 동의 → 계좌 불러오기 → 골라서 등록" 흐름만 보여 줌 (외부 전송 없음, 은행 이름에 "(시연)" 표시, 이미 등록한 계좌는 다시 넣지 않음) | 필요 |
| 만기 알림 | 로그인하면 30일 안에 만기인 상품을 화면 위쪽에 알림 ("오늘 그만 보기" 가능) | 필요 |
| 만기 알림 메일 | 내 정보에서 켜면 만기 30일 전·7일 전·당일에 한 번씩 메일 발송 (Gmail SMTP, 매일 09:00 GitHub Actions), 테스트 메일 받기 | 필요 |
| 제보·정정 요청 | 목록에 없는 상품 제보, 금리 정정 요청 → 관리자가 승인·거절 | 필요 |
| 내 정보 | 이름·사진 수정, 비밀번호 변경, 계정 비활성화 | 필요 |
| 관리자 | 금감원 공시 다시 불러오기, 정책 상품 등록, 우대조건 정리(**AI 초안**), 노출 관리, 제보 검토, 회원 역할 관리, **이용 지표(KPI)** | 관리자 |
| 금감원 실시간 조회 | 서버가 금감원 오픈 API에서 공시 예·적금을 받아 1시간마다 새로 고침. 약관 제9조 ③에 따라 공시 내용은 DB에 저장하지 않고, 화면 하단에 제9조 ④ 출처 문구 표시 | — |
| 우대조건 AI 정리 | 관리자 화면 [우대조건 AI 정리] 한 번이면 아직 정리되지 않은 상품만 OpenAI로 조건·금리를 나눠 바로 저장 (이미 정리된 상품·같은 문구는 다시 돌리지 않음, 합계가 최고금리를 넘으면 "검토 필요"로 남김). 상품 하나씩 [AI로 초안 만들기]도 가능 | 관리자 |
| 청년미래적금 | 2026년 정책 상품, 취급 14개 은행을 직접 등록 상품으로 등록 (`npm run seed:youth`) | — |
| 로그인 | 이메일 · Google · 네이버 | — |

### 화면

| 상품 비교 (세후 수령액 순) | 나란히 비교 (우대조건 반영) |
|---|---|
| ![비교](docs/screenshots/02-compare.png) | ![나란히 비교](docs/screenshots/04-compare-table.jpg) |
| **상품 상세 (기간별 예상 수령액)** | **내 상품 (만기 관리)** |
| ![상세](docs/screenshots/03-detail.png) | ![내 상품](docs/screenshots/05-my-products.jpg) |
| **제보·정정 요청** | **로그인 (이메일·Google·네이버)** |
| ![제보](docs/screenshots/06-requests.jpg) | ![로그인](docs/screenshots/08-login.png) |
| **관리자: 상품 관리 (위쪽은 만기 알림)** | **관리자: 이용 지표 (원페이저 KPI)** |
| ![관리자 상품](docs/screenshots/09-admin-products.jpg) | ![관리자 지표](docs/screenshots/10-admin-kpi.jpg) |

서비스 소개·유의사항 페이지: [docs/screenshots/07-about.png](docs/screenshots/07-about.png)

---

## 계산 방식

`altf-client/src/lib/interest.ts` — 화면과 분리된 순수 함수입니다. (3주차: 계산 로직 / 상태 / 화면 분리)

- 적금은 **매월 초 같은 금액 납입**으로 가정합니다. 단리 이자 = `월 납입액 × 연이율 × n(n+1)/2 ÷ 12`
- 월복리는 납입한 달마다 남은 개월 수만큼 복리로 계산해 합칩니다.
- 세금: 일반과세 15.4% · 세금우대 9.5% · 비과세 0%. 이자·세금 모두 **원 미만 절사**
- 적용 금리 = 기본금리 + 고른 우대조건 (최고금리를 넘지 않음)

예) 월 30만 원 × 12개월 × 연 3.0% 단리 → 이자 58,500원 − 세금 9,009원 → **세후 3,649,491원**

---

## 구조

```
altf-client/   React 19 + TypeScript + Vite (화면) ─ Vercel
altf-server/   Express 5 + TypeScript (API) ─ Render
  └ supabase/  schema.sql · seed.sql (Supabase PostgreSQL)
docs/          README 화면 캡처
render.yaml    Render 배포 설정
```

```
브라우저 ──(공개 조회)──────────────▶ Express API ──(Secret key)──▶ Supabase DB
   │      ──(Bearer 토큰 + 요청)───▶   │ 토큰 검증(Supabase Auth)·권한 확인
   └──(로그인·가입·소셜 로그인)──▶ Supabase Auth
```

- 브라우저는 **DB에 직접 접근할 수 없습니다.** 모든 테이블에 RLS를 켜고 `anon`·`authenticated` 권한을 회수했습니다.
  DB는 서버의 Secret key(service_role)로만 읽고 씁니다.
- 브라우저는 공개 키(Publishable key)로 Supabase Auth만 사용하고, 서버는 요청마다 토큰을 `auth.getUser`로 검증합니다.
- 여러 테이블을 함께 바꾸는 작업은 **SQL 함수 하나(트랜잭션)** 로 처리합니다: 공시 상품 코드 등록, 정책 상품 저장, 우대조건 정리,
  제보 승인(행 잠금·중복 승인 방지), 역할 변경·계정 비활성화(마지막 관리자 보호)

### 주차별 실습 내용 적용

| 주차 | 실습에서 배운 것 | ALTF 적용 |
|---|---|---|
| 1 | HTML·CSS·JS 기본, GitHub 배포 | 화면 구성, GitHub 저장소 |
| 2 | 라우팅·동적 경로·404, about, robots.txt, Prettier, 자동 배포 | HashRouter·`/products/:id`·NotFound, 소개 페이지, `robots.txt`, Prettier, Vercel 자동 배포 |
| 3 | TypeScript strict, 계산·상태·화면 분리, 직접 테스트 캡처 README | `lib/interest.ts`·`lib/compare.ts`·`lib/dashboard.ts`, 이 README |
| 5 | React Query·axios·Emotion·react-hook-form·toastify·react-icons, 실행 시간 타입 검사, `vercel.json` | 전 화면, `services/validation.ts`(서버 응답·저장 데이터 검사) |
| 6 | Express 계층(routes·controllers·services·models·middleware), `asyncHandler`, `HttpError`, `{ data }` 응답, Jest·supertest | `altf-server/src` 전체 |
| 7 | Supabase(서버 전용 Secret key), schema·seed, RLS, snake_case↔camelCase, 가짜 클라이언트 테스트, PGlite SQL 테스트, `db:check` | `supabase/`, `models/`, `tests/` |
| 8 | Supabase Auth(이메일·Google·네이버 OIDC), 토큰 검증 미들웨어, 관리자 권한, 트랜잭션 SQL 함수, 제보→승인, `test:live` | 로그인·내 정보·관리자·제보 승인·통합 검사 |

---

## 실행 방법 (로컬)

Node.js 24가 필요합니다.

### 1. Supabase 준비
1. Supabase 프로젝트를 만들고 **SQL Editor**에서 `altf-server/supabase/schema.sql` → `seed.sql` 순서로 실행합니다.
2. Authentication → URL Configuration
   - Site URL: `http://localhost:5173`
   - Redirect URLs: `http://localhost:5173/auth/callback`

### 2. 서버
```bash
cd altf-server
cp .env.example .env     # SUPABASE_URL, SUPABASE_SECRET_KEY 등 입력
npm install
npm run db:check         # DB 연결·테이블 확인
npm run dev              # http://localhost:3000
```

### 3. 화면
```bash
cd altf-client
cp .env.example .env.local   # VITE_API_BASE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev                  # http://localhost:5173
```
`VITE_API_BASE_URL`이 없으면 비교 화면은 샘플 상품(가상의 A·B·C·D 은행)으로 동작합니다.

### 4. 관리자 지정·소셜 로그인
```bash
cd altf-server
npm run change-user-type -- <가입한 이메일> admin   # 첫 관리자 지정
npm run auth:setup-naver    # .env의 NAVER_CLIENT_ID/SECRET으로 네이버 로그인 등록
npm run auth:check          # 이메일·Google·네이버 설정 상태 점검 (읽기 전용)
npm run fss:check           # 금감원 오픈 API 응답 확인 (FSS_API_KEY 필요, DB에 저장하지 않음)
npm run seed:youth          # 청년미래적금 14개 은행 등록 (다시 실행하면 수정)
npm run ai:check -- <상품번호>  # OpenAI 키·모델 확인 후 실제로 우대조건 초안 한 번 만들기
npm run ai:fill -- --dry-run     # 아직 정리되지 않은 상품 수 (빼면 실제로 일괄 정리·저장)
npm run alerts:send -- --dry-run  # 오늘 보낼 만기 알림 메일 목록만 확인 (빼면 실제 발송)
```
Google은 Google Cloud Console에서 OAuth 클라이언트를 만들고, Supabase Authentication → Sign In / Providers → Google에 입력합니다.
두 공급자 모두 리디렉션 주소는 `https://<프로젝트>.supabase.co/auth/v1/callback`입니다.

---

## 테스트

| 명령 | 내용 | 개수 |
|---|---|---|
| `altf-server`: `npm test` | Jest + supertest: 라우팅·401/403·입력 검증·서비스 로직(가짜 Supabase)·이벤트 기록 횟수 제한·금감원 실시간 조회(1시간 재사용·장애 시 직전 정보)·AI 초안 응답 검사·만기 알림 단계·중복 발송 방지·우대조건 AI 일괄 정리(대상 고르기·실패 재시도·중단)·고객이 채울 수 없는 우대 거르기 | 175 |
| | PGlite(메모리 PostgreSQL): 제약 조건·트랜잭션 롤백·권한 차단·트리거·마지막 관리자 보호·KPI 집계·공시 내용 저장 차단·알림 발송 기록·AI 정리 기록 | 28 |
| `altf-client`: `npm test` | node:test: 이자 계산·비교 정렬·내 조건 일괄 적용·검색·목표액 역산·가입 한도 계산·대시보드·만기 알림·마이데이터 시연·응답 형식 검사·로그인 콜백·출처 표시·관리자 정리 필요 목록 | 79 |
| `altf-server`: `npm run test:live` | **실제 Supabase** 통합 검사: 임시 계정 2개로 실제 로그인 → 권한·소유자 확인·제보 승인 → 모두 정리 | — |

클라이언트는 `npm run lint`(Prettier + ESLint), 두 프로젝트 모두 `npm run typecheck`, `npm run build`가 통과합니다.

### 직접 확인한 것 (실제 Supabase 연결)

| 확인 항목 | 결과 |
|---|---|
| 비교: 월 30만 원 × 12개월, B 정기적금 "첫 거래 고객(+0.4%p)" 체크 | 3.0% → 3.4%, 1위로 이동, 세후 3,656,090원 |
| 나란히 비교 2개 | 세전 이자 66,300 / 58,500원, 차이 6,599원 강조 |
| 브라우저 공개 키로 `products`·`profiles`·`my_products` 직접 조회 | 모두 `permission denied` |
| 관리자: 우대조건 추가 → 비교 화면 | 해당 상품 카드에 체크박스 생성 |
| 관리자: 상품 숨기기 → 공개 API | 목록에서 사라지고, 노출하면 다시 나타남 |
| 내 상품 등록·수정·삭제, 새로고침 후 유지 | 정상, 다른 사용자 기록은 404 |
| 새 상품 제보 → 승인 | 숨김 상품 생성, 공개 목록에는 없음, 제보자 화면에 "반영됨"·관리자 메모 표시 |
| 정정 요청 → 거절 | 제보자 화면에 "반려"·메모 표시 |
| Google 로그인 (같은 이메일의 기존 계정) | 같은 계정에 연결, 관리자 권한 유지, 프로필 사진 반영 |
| 네이버 로그인 | 새 일반 사용자 계정 생성 (이메일 없음 허용, 이름 설정 안내 표시) |
| 휴대폰 너비(375px) | 가로 스크롤 없음 |

---

## 배포

### 서버 — Render
`render.yaml`(Blueprint)로 만들거나, Web Service를 직접 만들 때 아래처럼 설정합니다.

| 항목 | 값 |
|---|---|
| Root Directory | `altf-server` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check | `/health` |
| 환경 변수 | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL`(Vercel 주소), `FSS_API_KEY`, `OPENAI_API_KEY`, `SMTP_USER`, `SMTP_PASS`, `NODE_ENV=production` |

### 화면 — Vercel
| 항목 | 값 |
|---|---|
| Root Directory | `altf-client` |
| Framework | Vite (빌드 `npm run build`, 출력 `dist`) |
| 환경 변수 | `VITE_API_BASE_URL`(Render 주소), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

### 금감원 공시 데이터 — 실시간 조회
금감원 오픈 API 이용약관 제9조 ③은 받은 정보를 복제·저장하지 말고 실시간으로 연동하도록 정합니다.
그래서 매일 DB에 복사하는 방식(예전 GitHub Actions 동기화)을 없애고, 서버가 요청 때 금감원에서 받아 메모리에 1시간만 두고 다시 받습니다.
DB(`products`)에는 공시 상품의 코드와 우리가 정한 값(노출 여부·정리한 우대조건)만 있고, 공시 내용을 넣으면 제약 조건 `altf_products_fss_no_copy`가 거부합니다.
Render 환경 변수에 `FSS_API_KEY`만 넣으면 되며, 키는 12개월 동안 쓰지 않으면 금감원이 삭제합니다.

### 만기 알림 메일 — GitHub Actions
`.github/workflows/maturity-alerts.yml`이 매일 00:00 UTC(09:00 KST)에 `npm run alerts:send`를 실행합니다.
저장소 Settings → Secrets and variables → Actions에 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SMTP_USER`, `SMTP_PASS`, `CLIENT_URL`을 넣습니다. 없으면 경고만 남기고 건너뜁니다.
같은 상품·단계·만기일은 `maturity_alert_log`에 기록해 한 번만 보내고, 발송에 실패하면 기록하지 않아 다음 날 다시 보냅니다.

### 우대조건 AI 정리와 약관
관리자가 [우대조건 AI 정리]를 누르면 우대조건 원문이 있는 공시 상품 중 아직 정리되지 않은 것만 OpenAI로 보내 조건·가산 금리로 나눕니다.
DB에는 나눈 조건(`preferential_conditions`)과 처리 기록(`condition_ai_runs`: 상태·조건 수·원문 요약값)만 남고, 공시 원문과 AI 응답 원본은 저장하지 않습니다.
원문 요약값(SHA-256 앞 16자리)으로 같은 문구는 다시 돌리지 않으며, 은행이 문구를 바꾼 상품만 다음 실행 때 다시 처리합니다.
263개 전체를 처음 돌릴 때 비용은 약 0.2달러(gpt-5.4-mini 기준)입니다.

### 배포 후 주소 등록
- Supabase: Site URL을 Vercel 주소로, Redirect URLs에 `https://altf-eight.vercel.app/**` 추가
- Google Cloud: 승인된 JavaScript 원본에 Vercel 주소 추가, 앱을 "프로덕션"으로 게시
- 네이버 개발자센터: 서비스 URL에 Vercel 주소 추가, 검수 요청

---

## 데이터 출처
- 금융감독원 「금융상품통합비교공시」 Open API (은행·저축은행 예·적금)
- 청년미래적금: 금융위원회 보도자료 「청년미래적금 취급기관별 금리 공시」(2026-05-29), 「청년미래적금 출시 및 운영개시」(2026-06-22)
- 샘플 상품(가상의 A·B·C·D 은행)은 예시이며 DB에 숨김 상태로 들어갑니다.
