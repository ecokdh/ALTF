# ALTF — 비교하고, 모으고, 만기까지

사회초년생이 예·적금을 **세금 뗀 실제 수령액**으로 비교하고, 내가 채울 수 있는 우대조건만 반영해 금리를 다시 계산하며,
가입한 상품의 만기까지 관리하도록 돕는 웹 서비스입니다. (아주대학교 「실전 웹서비스 개발」 기말 프로젝트)

> ALTF는 금융상품을 추천하거나 가입을 중개하지 않는 **정보·계산 도구**입니다. (금융소비자보호법)
> 정렬 순서는 입력한 조건에서의 계산 결과일 뿐이며, 실제 금리·조건은 가입 전 금융회사에서 확인해야 합니다.

| 구분 | 주소 |
|---|---|
| 서비스 (Vercel) | 배포 후 추가 |
| API 서버 (Render) | 배포 후 추가 |

![홈 화면](docs/screenshots/01-home.png)

---

## 주요 기능

| 기능 | 설명 | 로그인 |
|---|---|---|
| 세후 실수령액 비교 | 금액·기간·과세 유형을 넣으면 상품별 세전 이자 → 세금 → 세후 수령액을 계산해 많은 순으로 정렬 | 필요 없음 |
| 내 우대금리 반영 | 원페이저 화면처럼 **"내 조건"(급여이체·첫 거래 등)을 한 번 고르고 [적용]** 하면 모든 상품에 반영, 카드에서 하나씩 조정도 가능 (최고금리 이하) | 필요 없음 |
| 나란히 비교 | 최대 3개 상품을 표로 비교, 항목별 유리한 값 강조 | 필요 없음 |
| 관심 상품 ★ | 브라우저에만 저장, "관심 상품만" 보기 | 필요 없음 |
| 상품 검색 | 상품명·은행으로 검색 (띄어쓰기 무시, 주소에 저장) | 필요 없음 |
| 목표액 역산 | "만기에 500만 원 받으려면 매월 얼마?" → 필요한 월 납입액(예치금) 계산 | 필요 없음 |
| 내 상품(만기 관리) | 가입한 상품 등록 → 진행률·D-day·예상 수령액·총액 대시보드 | 필요 |
| 만기 알림 | 로그인하면 30일 안에 만기인 상품을 화면 위쪽에 알림 ("오늘 그만 보기" 가능) | 필요 |
| 제보·정정 요청 | 목록에 없는 상품 제보, 금리 정정 요청 → 관리자가 승인·거절 | 필요 |
| 내 정보 | 이름·사진 수정, 비밀번호 변경, 계정 비활성화 | 필요 |
| 관리자 | 금감원 공시 동기화, 정책 상품 등록, 우대조건 정리, 노출 관리, 제보 검토, 회원 역할 관리, **이용 지표(KPI)** | 관리자 |
| 매일 자동 동기화 | GitHub Actions가 매일 오전 6시 금감원 공시 상품을 동기화 (`.github/workflows/daily-sync.yml`) | — |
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
- 여러 테이블을 함께 바꾸는 작업은 **SQL 함수 하나(트랜잭션)** 로 처리합니다: 공시 동기화, 정책 상품 저장, 우대조건 정리,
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
npm run sync:products       # 금감원 공시 상품 동기화 (FSS_API_KEY 필요)
```
Google은 Google Cloud Console에서 OAuth 클라이언트를 만들고, Supabase Authentication → Sign In / Providers → Google에 입력합니다.
두 공급자 모두 리디렉션 주소는 `https://<프로젝트>.supabase.co/auth/v1/callback`입니다.

---

## 테스트

| 명령 | 내용 | 개수 |
|---|---|---|
| `altf-server`: `npm test` | Jest + supertest: 라우팅·401/403·입력 검증·서비스 로직(가짜 Supabase)·이벤트 기록 횟수 제한 | 130 |
| | PGlite(메모리 PostgreSQL): 제약 조건·트랜잭션 롤백·권한 차단·트리거·마지막 관리자 보호·KPI 집계 | 25 |
| `altf-client`: `npm test` | node:test: 이자 계산·비교 정렬·내 조건 일괄 적용·검색·목표액 역산·대시보드·만기 알림·응답 형식 검사·로그인 콜백 | 71 |
| `altf-server`: `npm run test:live` | **실제 Supabase** 통합 검사: 임시 계정 2개로 실제 로그인 → 권한·소유자 확인·제보 승인 → 모두 정리 | — |

두 프로젝트 모두 `npm run lint`(클라이언트: Prettier + ESLint), `npm run typecheck`, `npm run build`가 통과합니다.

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
| 환경 변수 | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL`(Vercel 주소), `FSS_API_KEY`, `NODE_ENV=production` |

### 화면 — Vercel
| 항목 | 값 |
|---|---|
| Root Directory | `altf-client` |
| Framework | Vite (빌드 `npm run build`, 출력 `dist`) |
| 환경 변수 | `VITE_API_BASE_URL`(Render 주소), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

### 매일 자동 동기화 — GitHub Actions
저장소 **Settings → Secrets and variables → Actions**에 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FSS_API_KEY`를 등록하면
`.github/workflows/daily-sync.yml`이 매일 오전 6시(한국 시간)에 `npm run sync:products`를 실행합니다.
키가 없으면 경고만 남기고 건너뛰며, Actions 탭의 **Run workflow**로 바로 실행할 수도 있습니다.

### 배포 후 주소 등록
- Supabase: Site URL을 Vercel 주소로, Redirect URLs에 `https://<vercel 주소>/auth/callback` 추가
- Google Cloud: 승인된 JavaScript 원본에 Vercel 주소 추가, 앱을 "프로덕션"으로 게시
- 네이버 개발자센터: 서비스 URL에 Vercel 주소 추가, 검수 요청

---

## 데이터 출처
- 금융감독원 「금융상품통합비교공시」 Open API (은행·저축은행 예·적금)
- 정책 상품·샘플 데이터는 예시이며 실제 상품과 다를 수 있습니다. 샘플 은행명은 가상의 A·B·C·D 은행입니다.
