# 작업지시서: Cloudflare Pages + D1 기반 개인용 통합 보안 금고 (API Key & Secure Notes Vault)

## 0. AI 에이전트 자율 실행 규칙 (최우선 준수)
당신은 이 `SPEC.ko.md`를 읽고 **사용자에게 중간 확인이나 질문을 하지 않고** 프로젝트 초기화, 코드 작성, 디자인 시스템 적용, 다국어(i18n)·보안 설정, DB 생성, 빌드, 프로덕션 배포 및 검증까지 자율적으로 완료해야 합니다.

1. **환경변수 로드 (`.env`):**
   - 작업 시작 시 루트의 `.env` 파일을 로드한다 (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - `.env`에 값이 비어 있거나 정의되지 않은 선택 변수는 아래 기본값을 사용한다:
     - `APP_TITLE`: `"My Vault"`
     - `PAGES_PROJECT_NAME`: `"my-vault"`
     - `D1_DATABASE_NAME`: `"my-vault-db"`
     - `CUSTOM_DOMAIN`: `""` (빈 값이면 커스텀 도메인 연결 단계를 건너뛰고 기본 `*.pages.dev` URL만 사용)
2. **보안 및 Git 초기화:**
   - 프로젝트 루트에 `.gitignore`를 가장 먼저 생성하여 `.env`, `.env.*` (`!.env.sample`, `!.env.sample.ko` 예외), `.dev.vars`, `.dev.vars.*`, `node_modules/`, `dist/`, `.wrangler/`가 절대 노출되거나 커밋되지 않도록 차단한다.
   - 공개 템플릿용 `.env.sample`에는 Cloudflare Account ID 확인 방법 및 API Token 필수 권한(`Account: D1 Edit`, `Account: Cloudflare Pages Edit`, `Account: Account Settings Read`, 커스텀 도메인 사용 시 `Zone: Zone Read`, `Zone: DNS Edit`)을 안내한다.
3. **완전 자동 배포 및 검증:**
   - `wrangler` CLI를 통해 D1 데이터베이스 생성, 원격(`--remote`) 및 로컬(`--local`) 테이블 생성, 프론트엔드 빌드(`npm run build`), Pages 프로젝트 생성 및 1차 배포, `JWT_SECRET` 시크릿 등록 및 재배포까지 순서대로 실행한다.
   - 배포 완료 후 `curl`로 실제 운영 URL의 `/api/vault/status` 엔드포인트를 호출하여 `200 OK` 및 JSON 응답을 검증한 뒤, 최종 접속 URL과 구성 결과를 요약 보고한다.

---

## 1. 프로젝트 개요
- **목표:** 서비스(사이트)별 다중 계정 API 키, OAuth 자격증명, S3/R2 엔드포인트, **서버용 SSH 키, SSL 인증서(`.pem`, `.crt`), 접속·실행 스니펫(비밀값 포함 가능)**뿐만 아니라 **보안 메모, 체크리스트, 북마크 링크, 커스텀 키-값 블록**까지 **클라이언트 측에서 암호화(Zero-Knowledge)**하여 Cloudflare D1에 저장하고, `0ms` 실시간 검색과 원클릭 복사·파일 다운로드로 즉시 꺼내 쓸 수 있는 개인용 통합 보안 금고 웹앱을 구축한다.

---

## 2. 기술 스택, 듀얼 테마, 다국어 & 디자인 시스템 (Unslop + Taste)

### 2.1 기술 스택
- **Frontend:** Vite + React + TypeScript + Tailwind CSS + Lucide Icons
- **Backend (API):** Cloudflare Pages Functions (`functions/api/[[route]].ts`) + **Hono**
- **Database:** Cloudflare **D1** (SQLite)
- **Security:** 브라우저 내장 **Web Crypto API** (`PBKDF2` + `HKDF` + `AES-256-GCM`) — 외부 암호화 라이브러리 없이 표준 API만 사용

### 2.2 Light / Dark 듀얼 테마 전환
- **테마 토글 위치:**
  1. **잠금/초기 설정 화면 (`LockScreen`):** 헤더 우측 언어 선택기 옆에 `Sun / Moon` 전환 버튼을 배치해 잠금 해제 전에도 테마를 바꿀 수 있게 한다.
  2. **메인 워크스페이스 (`SearchBar`) 및 설정 (`SettingsView`):** 상단 검색바 우측 및 설정 → 일반 탭에 테마 전환 버튼을 제공한다.
- **상태 유지 및 FOUC 방지:**
  - 사용자가 선택한 테마를 `localStorage('vault-theme')`에 저장하며, 미설정 시 기본값 `'dark'`로 동작한다.
  - `index.html` `<head>` 내부에 인라인 스크립트를 배치해 첫 페인트 전에 `<html>`에 `dark` 또는 `light` 클래스를 즉시 적용해 깜빡임을 방지한다.
- **구현 방식 (`CSS Variables + Tailwind`):**
  - `tailwind.config.js`에 `darkMode: 'class'`와 CSS 변수 기반 `vault.*` 색상 토큰을 등록하고, `src/index.css`의 `:root`(Light) 및 `html.dark`(Dark)에서 변수를 전환한다.

### 2.3 7개 언어 다국어(i18n) 지원
- **지원 언어 순서 (영어 기본값):**
  1. `en` — English (**기본값**)
  2. `ko` — 한국어
  3. `es` — Español
  4. `de` — Deutsch
  5. `fr` — Français
  6. `ja` — 日本語
  7. `zh-CN` — 简体中文
- **동작 방식:**
  - 선택 언어를 `localStorage('vault-lang')`에 저장하고 `<html lang>` 속성을 동기화한다.
  - `LockScreen` 헤더(잠금 해제·초기화 전에도 선택 가능) 및 `SettingsView` → `일반` 탭에서 언어를 전환할 수 있다.
  - 백엔드 HTTP API 응답은 영문 메시지 + 안정적인 `error_code`를 반환해 프론트엔드에서 사용자 언어에 맞게 번역 표시할 수 있게 한다.

### 2.4 Unslop 정밀 UI + Taste-Refined 디자인 가이드라인 (필수 준수)
[unslop](https://github.com/heydamir/unslop) 원칙과 고밀도 개발자 콘솔 감각을 결합하여 절제되고 세련된 UI로 구현한다:
1. **금지 패턴 (Anti-Patterns):**
   - 휴(hue) 간 그라디언트(`bg-gradient-to-r from-indigo-500 to-purple-600` 등), 그라디언트 텍스트, 컬러 글로우/그림자(`shadow-sky-*`, `shadow-indigo-*`), 방사형 배경 워시(`radial-gradient`), `backdrop-blur` 글래스 카드 **절대 사용 금지**.
   - 장식용 `Sparkles` 아이콘, `animate-pulse` / `animate-ping` 루프 모션, `transition-all` catch-all, 대문자 자간 확장 라벨(`uppercase tracking-wider`), 12px 미만 초소형 라벨, 느낌표(`!`)·장황한 `"..."` 플레이스홀더 금지.
2. **Obsidian Slate Dark & Editorial Paper Light 컬러 팔레트 (`--v-*` CSS 변수 + 1px 도트 그리드):**
   - **Dark (`html.dark`):** 사이드바 `#0b0d11`, 앱 배경 `#0f1218`, 카드·모달 `#151922`(미세 상단 하이라이트 `rgba(255,255,255,0.05)`), 활성/입력 `#1c222e`, 코드 `#0b0d12`, 보더 `rgba(226,232,240,0.08)`(호버 `0.16`), 텍스트 `#f1f5f9`/`#94a3b8`/`#64748b`, 액센트 `#38bdf8`, 의미색 `#34d399`/`#f87171`.
   - **Light (`:root`):** 사이드바 `#eef1f5`, 앱 배경 `#f6f8fb`, 카드·모달 `#ffffff`, 활성/입력 `#f1f4f9`, 보더 `rgba(15,23,42,0.09)`(호버 `0.18`), 텍스트 `#0f172a`/`#475569`/`#64748b`, 프라이머리 `#0f172a`+`#f8fafc`, 액센트 `#0284c7`(4.5:1 이상 대비), 의미색 `#16a34a`/`#dc2626`.
   - `LockScreen` 배경에 1px 도트 그리드(`.vault-dot-grid`)를 적용한다.
   - **Light (`:root`):** 사이드바/코드 `#f4f4f5`, 앱 배경 `#fafafa`, 카드·모달 `#ffffff`, 활성/입력 `#f4f4f5`, 보더 `rgba(23, 23, 23, 0.08)`(호버 `0.16`), 텍스트 `#171717`/`#525252`/`#737373`, 프라이머리 `#171717`+`#fafafa`, 단일 액센트 `#0284c7`(4.5:1 이상 대비), 의미색 `#16a34a`/`#dc2626`.
3. **간격, 중첩 반경, 타이포그래피 & 모바일 반응형:**
   - **4px 그리드 & 중첩 반경:** 패널·모달 `16px`(`rounded-2xl`) → 카드 `12px`(`rounded-xl`) → 컨트롤·필드 `8px`(`rounded-lg`) → 코드블록·태그·키캡 `4px`(`rounded`).
   - **타이포그래피:** 본문 `IBM Plex Sans` + `Pretendard` (`400`~`500` 중심), 키·토큰·URL·스니펫·생성/수정 일시·단축키(`/`, `⌘K`)·카운터는 `JetBrains Mono` + `tabular-nums`.
   - **모바일 최적화:** `< lg` 드로어 사이드바, 좁은 화면 2줄 컴팩트 상단바, `< sm` 전체화면 시트 모달, 데스크톱 테이블(`hidden md:block`) 대비 모바일 카드 리스트(`md:hidden`) 제공.

---

## 3. 보안 및 인증 아키텍처 (Zero-Knowledge 하이브리드 구조)
1. **마스터 패스워드 기반 2중 키 파생:**
   - 브라우저에서 `PBKDF2 (SHA-256, 100,000 iterations, random 16-byte salt)`로 `MasterKey` 파생 후 `HKDF`로 두 키를 분리:
     - **`AuthKey` (인증용):** `/api/vault/setup`, `/api/vault/unlock`, `/api/vault/rotate`로 전송해 DB 해시와 상수 시간 검증 후 `HttpOnly; SameSite=Strict` JWT 세션 쿠키 발급 (HTTPS 요청 시 `Secure` 적용).
     - **`EncryptionKey` (암·복호화용):** `extractable: false` 속성의 `CryptoKey`로 React 메모리에만 유지하며 **절대 서버로 전송하지 않는다.**
   - TypeScript strict 모드 호환을 위해 `fromBase64` 유틸은 `Uint8Array<ArrayBuffer>`(`new ArrayBuffer(...)`)를 반환한다.
2. **잠금 해제 시 메모리 복호화 캐싱:**
   - 잠금 해제 직후 전체 항목을 1회 조회·복호화하여 메모리에 캐시함으로써 **서버 왕복 없이 `0ms` 지연시간으로 실시간 검색·정렬·필터링**을 지원한다.
3. **자동 잠금 & 일체형 잠금 버튼:**
   - 15분간 활동이 없거나 새로고침 시 `EncryptionKey`와 복호화 캐시를 즉시 파기한다.
   - 남은 자동 잠금 카운트다운(`MM:SS`, `tabular-nums`)과 라이브 상태 점을 **사이드바 상단 잠금 버튼 내부(`[● 14:59 🔒]`)에 통합 배치**해 공간 효율성과 시인성을 높인다.
4. **클립보드 30초 자동 비우기 (선택 설정):**
   - `SettingsView` → `보안` 탭에서 활성화(`localStorage('vault-autoclear-clipboard')`)하면, 비밀값 복사 후 30초 경과 시 현재 클립보드 값이 해당 복사값과 일치할 경우 자동으로 지운다.
5. **마스터 패스워드 변경 / 키 로테이션 (`POST /api/vault/rotate`):**
   - 설정 페이지에서 현재 마스터 패스워드를 검증한 뒤, 새 salt·`AuthKey`·`EncryptionKey`를 생성하고 브라우저에서 카나리아와 **전체 항목을 재암호화**하여 `db.batch()`로 원자적 교체 및 JWT 쿠키를 재발급한다.

---

## 4. D1 데이터베이스 스키마 (`schema.sql`)

```sql
-- 금고 설정, 동기화 금고 이름 및 검증 카나리아 (단일 사용자 1행)
CREATE TABLE IF NOT EXISTS vault_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  vault_title TEXT NOT NULL DEFAULT 'API Vault',
  salt TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  canary_cipher TEXT NOT NULL,
  canary_iv TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- API 자격증명 및 보안 메모 통합 테이블
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,                  -- 통합 그룹명 (서비스, 서버, 메모 폴더)
  service_url TEXT,                            -- 선택 콘솔/참고 URL
  category TEXT NOT NULL DEFAULT 'Credential', -- D1 하위 호환용 ('Credential' | 'Note')
  account_label TEXT NOT NULL DEFAULT 'default', -- 레거시 서브 라벨 ('default'는 UI에서 숨김)
  title TEXT NOT NULL,                         -- 항목 제목
  encrypted_payload TEXT NOT NULL,             -- AES-256-GCM 암호문
  iv TEXT NOT NULL,                            -- 12-byte GCM IV (Base64)
  expires_at TEXT,                             -- YYYY-MM-DD (선택 만료일)
  is_favorite INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_credentials_service ON credentials(service_name);
CREATE INDEX IF NOT EXISTS idx_credentials_account ON credentials(account_label);
CREATE INDEX IF NOT EXISTS idx_credentials_category ON credentials(category);
CREATE INDEX IF NOT EXISTS idx_credentials_expires ON credentials(expires_at);
```

### `encrypted_payload` 복호화 후 JSON 규격
```json
{
  "entryType": "credential",
  "tags": ["production", "r2"],
  "fields": [
    { "id": "f1", "label": "API Key", "value": "sk-...", "isSecret": true, "isMultiline": false },
    { "id": "f2", "label": "Private Key (id_ed25519)", "value": "-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----", "isSecret": true, "isMultiline": true }
  ],
  "snippet": "curl -H \"Authorization: Bearer sk-...\" https://api.example.com/v1/models",
  "snippetIsSecret": true,
  "memo": "운영 메모 또는 코드 블록 본문",
  "memoIsSecret": false,
  "checklists": [
    { "id": "c1", "text": "분기별 키 로테이션 점검", "done": false }
  ],
  "links": [
    { "id": "l1", "label": "공식 문서", "url": "https://developers.cloudflare.com" }
  ]
}
```
> 하위 호환성: `entryType`이 없으면 `'credential'`, `tags`/`checklists`/`links`가 없으면 `[]`, `snippet`이 존재하고 `snippetIsSecret`이 없으면 `true`, `memoIsSecret`이 없으면 `false`로 처리한다.

---

## 5. 핵심 기능 및 UI/UX 요구사항

### 5.1 통합 내비게이션, 커스텀 금고 이름 & 홈 그룹 디렉토리
- **좌측 사이드바 (`264px`):**
  - **클릭 가능한 브랜딩 헤더:** `[ShieldCheck 아이콘 + vaultTitle]`을 나란히 큼직하게 배치하고, 클릭 시 필터를 초기화하고 **홈 화면**으로 이동한다.
  - **금고 이름 커스터마이징:** 초기값은 `APP_TITLE`이며, **설정 → 일반**에서 언제든 변경 가능 (`PUT /api/vault/settings`로 D1 `vault_config.vault_title` 영구 저장 및 브라우저 탭 제목 즉시 동기화).
  - **일체형 자동 잠금 버튼:** 헤더 하단에 `[● 14:59 🔒]` 버튼을 배치해 상태 점·남은 시간·즉시 잠금을 한 번에 제공한다.
  - **뷰 필터:** `홈` (기본), `전체 항목`, `자격증명`, `보안 메모`, `즐겨찾기`, `만료 임박 (D-30)`.
  - **그룹(`service_name`):** 서비스, 서버, 메모 폴더를 통합 관리하는 동적 그룹 목록과 항목 개수(`tabular-nums`) 표시.
  - **태그(`tags[]`):** 고정 6개 카테고리 대신 자유 태그를 사용하며, 등록된 태그가 1개 이상일 때만 사이드바에 조건부 노출한다.
  - **사이드바 하단:** 백업/임포트 버튼들을 분산 배치하지 않고 **단일 `설정` 버튼**만 배치해 전용 설정 페이지(`SettingsView`)로 통합한다.
- **홈 화면 (`HomeOverview.tsx` — 잠금 해제 직후 기본 뷰):**
  - 비대칭 Bento 계층으로 항목이 많아져도 쾌적하게 탐색한다:
    1. **비대칭 Bento 요약 + 빠른 실행 액션:** 좌측 요약 카드(전체 항목 수 + `새 자격증명`/`새 메모`/`가져오기` 퀵 버튼)와 우측 2×2 통계 타일(`자격증명`, `보안 메모`, `즐겨찾기`, `만료 임박`).
    2. **그룹 디렉토리 그리드:** 각 그룹 카드에 결정론적 톤 모노그램 배지, 그룹명, 자격증명/메모 개수, 최근 수정 시각, 콘솔 링크, **`+` 빠른 추가 버튼** 표시.
    3. **고정 즐겨찾기 그리드:** `자격증명`/`메모`/`북마크` 유형 배지와 함께 상단에서 즉시 조회·복사한다.

### 5.2 그룹 뷰, 고정 헤더 컴팩트 리스트 뷰, 상세 모달 & 정렬
- **상단 워크스페이스 툴바 (`SearchBar.tsx`):**
  - `0ms` 다중 키워드 실시간 검색 (`/` 또는 `⌘K`, `Esc` / `X` 초기화).
  - **정렬 선택기** (`기본순`, `최근 수정순`, `최근 생성순`, `이름순`, `만료 임박순`, `localStorage` 유지).
  - **테마 토글**, **뷰 모드 전환** (`그룹` / `리스트`), 단일 기본 **`[새 항목]`** CTA 버튼.
- **데스크톱 컴팩트 테이블 (`App.tsx`):**
  - **스크롤 고정 헤더(`<thead>` sticky):** `max-h-[calc(100vh-152px)] overflow-auto` 컨테이너 내에서 목록을 내려도 상단 제목줄이 항상 고정된다.
  - **생성·수정 날짜/시간 한 줄 표기:** `생성`과 `수정` 모두 `YYYY-MM-DD HH:mm` 전체 형식을 `whitespace-nowrap tabular-nums`로 잘림 없이 출력한다.
  - **다중 키 원클릭 복사 (`+N` 팝오버):** 복사할 필드가 2개 이상인 항목은 주 복사 버튼 옆에 `+N` 버튼을 표시하여 클릭 시 모든 필드·`.env`·`Bearer`를 바로 복사할 수 있는 팝오버를 띄운다.
  - **행 클릭 → `ItemDetailModal`:** 리스트 행을 클릭하면 전체 필드, 마스킹 토글, 인라인 체크리스트, 링크, 메모, 스니펫, 생성/수정 일시 및 `복사`/`복제`/`수정` 버튼이 포함된 상세 모달을 연다.
  - **모바일 카드 리스트 (`md:hidden`):** 좁은 화면에서는 테이블 대신 터치 친화적 카드 리스트로 자동 전환된다.
- **빠른 메모 입력 바:** `보안 메모` 뷰 상단에 1줄 빠른 메모 추가 바를 배치한다.

### 5.3 통합 생성·수정·가져오기 모달 (`CredentialModal.tsx` — 프리셋 제거)
- **단일 `[새 항목]` 모달 탭 구성:**
  - 생성 시: **`자격증명`** | **`보안 메모`** | **`가져오기`** (`마크다운 .md` | `브라우저 암호 .csv` | `즐겨찾기 .html`) 3개 탭.
  - 수정 시: **`자격증명`** | **`보안 메모`** 2개 탭 (항목 유형 상호 전환 가능).
- **고정 필드 프리셋 제거:** 잘 쓰지 않는 하드코딩 프리셋 7종을 제거하고, 기존 항목 카드·행의 **`항목 복제(CopyPlus)`** 버튼으로 기존 구조·그룹을 복제해 재사용한다.
- **필드 순서 변경 & 시크릿 생성기:**
  - 모든 동적 필드에 **드래그 앤 드롭(`GripVertical`)** 및 **`↑` / `↓` 순서 이동 버튼**을 제공한다.
  - 단문 입력란에 **보안 문자열 생성기** (`20자 기호 포함`, `16자 영숫자`, `32바이트 hex`, `UUID v4`)를 내장한다.
- **보안 메모 특화 모듈 블록:**
  - 보안 메모 유형에서는 **체크리스트** (카드·상세 모달에서 클릭 즉시 저장되는 인라인 체크), **링크 목록** (라벨 + URL 바로 열기/복사), **상세 정보 필드** (범용 키-값 쌍), **코드 / 스니펫 블록**을 필요에 따라 추가/제거할 수 있고 메모·스니펫 각각 비밀값 마스킹 토글을 지원한다.
- **통합 가져오기 탭 (`마크다운`, `브라우저 암호 CSV`, `즐겨찾기 HTML`):**
  - **마크다운(`.md`):** `자동 판별` / `전체 자격증명` / `전체 보안 메모` 파싱 및 미리보기 개별 배지 전환 지원.
  - **브라우저 암호(`.csv`) (`browserBackup.ts`):** RFC-4180 CSV 파서로 Chromium 계열(`Chrome · Edge · Brave · 네이버 웨일 · 삼성 인터넷 · Vivaldi · Opera · Arc`: `name,url,username,password,note`) 및 `Firefox`(`url,username,password,httpRealm,...`) CSV를 파싱해 `#browser-login` 자격증명으로 일괄 암호화 저장.
  - **브라우저 즐겨찾기(`bookmarks.html`) (`browserBackup.ts`):** `DOMParser`로 Chrome · Edge · Brave · 네이버 웨일 · 삼성 인터넷 · Firefox · Safari · Vivaldi · Opera · Arc 표준 북마크 HTML을 파싱해 **폴더별 `links[]` 보안 메모(`#bookmark`)** 로 일괄 암호화 저장.

### 5.4 원클릭 복사, 마스킹, 파일 저장 & 복제 UX
- **비밀값 미공개 원클릭 복사:** 필드·스니펫·메모가 `•••`로 마스킹된 상태에서도 눈 아이콘을 누르지 않고 `복사` 버튼만 클릭하면 즉시 원본이 복사되며 1.5초간 `"복사됨"` 피드백을 표시한다.
- **멀티라인 & 마크다운 내보내기:** SSH/SSL 멀티라인 필드는 `.pem`/`.key`/`.crt`/`.pub` 확장자로 즉시 다운로드하고, 개별 메모 및 전체 백업은 표준 **마크다운(`.md`) 내보내기**를 지원한다.
- **카드 퀵 액션:** `.env`, `Bearer`, `JSON`, `스니펫`, 즐겨찾기, **`복제(CopyPlus)`**, 수정, 삭제.

### 5.5 전용 설정 페이지 (`SettingsView.tsx`)
사이드바 하단 `설정` 버튼 클릭 시 열리는 3섹션 전용 페이지:
1. **일반:** **금고 이름 변경** (D1 동기화 + 브라우저 타이틀 반영), **언어 선택** (7개 언어, 영어 기본값), **테마 선택** (Light / Dark).
2. **데이터 및 백업:** 암호화 JSON 백업 다운로드/복원, 통합 가져오기(`.md`/`.csv`/`.html`), 복호화 Markdown(`.md`) 내보내기, 주요 브라우저(Chrome · Edge · Brave · 네이버 웨일 · 삼성 인터넷 · Firefox · Vivaldi · Opera · Arc) 복구용 비밀번호 `.csv` 내보내기(평문 경고 확인 포함), 폴더 구조 보존 `bookmarks.html` 내보내기(Safari 포함 전 주요 브라우저 호환).
3. **보안:** **30초 후 클립보드 자동 비우기** 토글, **마스터 패스워드 변경 (전체 재암호화 로테이션)**, 키보드 단축키 안내(`/` 또는 `⌘K`, `Esc`, `N` 새 항목, `M` 보안 메모, `T` 테마 전환).

---

## 6. 프로젝트 디렉토리 구조 및 API 명세

```text
├── .env                        # 사용자 환경변수 (Git 제외)
├── .env.sample                 # 공개용 환경변수 템플릿 (Cloudflare API 권한 안내 포함)
├── .gitignore                  # .env, .env.*, !.env.sample, !.env.sample.ko, .dev.vars, .dev.vars.*, node_modules, dist, .wrangler
├── wrangler.toml               # D1 바인딩 (DB) 및 Pages 설정
├── schema.sql                  # D1 초기화 SQL (vault_config.vault_title + credentials)
├── package.json
├── functions/
│   └── api/
│       └── [[route]].ts        # Hono 기반 백엔드 API (쿠키·확장앱 Bearer 인증 및 extension:// 전용 CORS 포함)
├── extension/                  # 외부 패키지 0개 하이브리드 MV3 Auto-Fill 확장앱 (activeTab 기본 + 선택적 인라인)
│   ├── manifest.json           # Chromium MV3 (Chrome/Edge/Brave/Whale/삼성인터넷PC/Vivaldi/Opera/Arc)
│   ├── manifest.firefox.json   # Firefox MV3 (gecko 설정 및 data_collection_permissions: none)
│   ├── crypto.js / matcher.js  # PBKDF2/HKDF/AES-256-GCM + 피싱 방지 엄격 도메인 매처
│   ├── background.js           # TRUSTED_CONTEXTS 메모리 세션 (15분 알람), Bearer API 통신, frameIds:[0] 실행
│   ├── autofill-action.js      # 최상위 프레임 Origin 검증 DOM 입력기 (React/Vue 이벤트 호환)
│   ├── inline-content.js       # 선택적 Shadow DOM 인라인 버튼 (optional_host_permissions 동의 시에만 등록)
│   └── popup.html/css/js       # 한/영 · Dark/Light 팝업 UI 및 icons/
└── src/
    ├── types.ts                # EntryType, CredentialField, ChecklistItem, NoteLink, CredentialPayload
    ├── lib/
    │   ├── crypto.ts           # PBKDF2, HKDF, AES-256-GCM, fromBase64 -> Uint8Array<ArrayBuffer>
    │   ├── i18n.ts             # 7개 언어 번역 사전 (en, ko, es, de, fr, ja, zh-CN)
    │   ├── mdParser.ts         # .md 파서 (자격증명/메모 자동 판별 및 스니펫 비밀값 감지 포함)
    │   ├── browserBackup.ts    # Chrome·Edge·Brave·Firefox CSV 암호 & Netscape bookmarks.html 백업/복구
    │   └── formatter.ts        # .env / Bearer / JSON / Markdown / 키 파일 다운로드 유틸
    ├── context/
    │   ├── I18nContext.tsx     # 다국어 상태, localStorage('vault-lang'), <html lang> 동기화
    │   ├── ThemeContext.tsx    # Graphite Light / Dark 테마 상태 및 localStorage('vault-theme') 연동
    │   └── VaultContext.tsx    # 메모리 EncryptionKey, 복호화 캐시, 15분 자동 잠금, 클립보드 자동비우기, 키 로테이션
    ├── components/
    │   ├── HighlightText.tsx   # 다중 키워드 검색 하이라이트
    │   ├── LockScreen.tsx      # 초기 설정·잠금 해제 화면 (언어 선택기·테마 토글 포함)
    │   ├── Sidebar.tsx         # 클릭 가능한 [ShieldCheck + vaultTitle], [● MM:SS 🔒] 버튼, 뷰/그룹/태그, 설정 버튼
    │   ├── SearchBar.tsx       # 상단 고정 다중 검색바, 정렬, 테마 토글, 뷰 전환, [새 항목] CTA
    │   ├── HomeOverview.tsx    # 홈 대시보드 (요약 통계 + 그룹 디렉토리 + 즐겨찾기)
    │   ├── ServiceGroup.tsx    # 그룹 컨테이너 (URL 링크, 추가 버튼, 카드 목록)
    │   ├── CredentialCard.tsx  # 마스킹, 인라인 체크리스트, 링크, 복제, 복사/저장 카드
    │   ├── CredentialModal.tsx # 3탭 통합 모달 (자격증명 | 보안 메모 | 마크다운 가져오기), 드래그 정렬, 생성기
    │   ├── ItemDetailModal.tsx # 리스트 행 클릭 시 열리는 전체 상세 보기 모달
    │   └── SettingsView.tsx    # 3탭 설정 페이지 (일반 | 데이터 및 백업 | 보안)
    └── App.tsx                 # 메인 레이아웃, 고정 헤더 테이블, 모바일 카드, 빠른 메모 바, 설정 라우팅
```

### API 엔드포인트 (`functions/api/[[route]].ts`)
- `GET /api/vault/status` — `initialized`, `vault_title`, `salt`, `canary_cipher`, `canary_iv` 반환
- `POST /api/vault/setup` — 최초 마스터 패스워드 및 `vault_title` 설정 + JWT 쿠키 발급 (`X-Vault-Client: extension` 헤더 시 `session_token` 반환)
- `POST /api/vault/unlock` — `auth_key_hash` 상수 시간 검증 후 JWT 세션 쿠키 발급 (`X-Vault-Client: extension` 전용 `session_token` 반환)
- `POST /api/vault/lock` — 세션 쿠키 만료 처리
- *(이하 라우트는 `HttpOnly` JWT 쿠키 또는 `Authorization: Bearer` 헤더 검증 필수, CORS는 `chrome-extension://`·`moz-extension://`·`extension://` 오리진만 허용하고 일반 웹사이트 preflight는 `403` 차단)*
- `PUT /api/vault/settings` — `vault_config.vault_title` 수정 (`1~60`자)
- `POST /api/vault/rotate` — 현재 `AuthKey` 검증 및 항목 수 일치(`COUNT_MISMATCH`) 검증 후 `db.batch()`로 `vault_config` 및 전체 `credentials` 원자적 재암호화 + 새 JWT 쿠키 발급
- `GET /api/credentials` — 전체 항목 조회 (암호문 상태 그대로 반환)
- `POST /api/credentials` — 새 항목 생성
- `POST /api/credentials/bulk` — MD 일괄 가져오기 및 JSON 백업 복원용 다건 저장 (`db.batch` 청크 + `ON CONFLICT(id) DO UPDATE`)
- `PUT /api/credentials/:id` — 항목 수정 (즐겨찾기·체크리스트 부분 업데이트 포함)
- `DELETE /api/credentials/:id` — 항목 삭제

---

## 7. 단계별 자동 실행 및 배포 절차

1. **환경 설정 및 `.gitignore` / `.env.sample` 생성:**
   - `.env` 파일을 로드하고 기본값(`APP_TITLE`, `PAGES_PROJECT_NAME`, `D1_DATABASE_NAME`, `CUSTOM_DOMAIN`)을 설정한다 (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - `.gitignore` 및 `.env.sample`을 생성한다.
   - `npm install` 시 `wrangler` (`^4.16.0`)와 `@cloudflare/workers-types` (`^5.x`) 간 호환 버전을 사용해 peer dependency 충돌을 방지한다.
   - `npx wrangler whoami`를 실행하여 Cloudflare 인증 및 계정 ID를 확인한다.
2. **D1 데이터베이스 생성 및 스키마 적용:**
   - `npx wrangler d1 create "${D1_DATABASE_NAME}"`를 실행하고 출력된 `database_id`를 `wrangler.toml`의 `[[d1_databases]]` (`binding = "DB"`)에 기입한다. *(이미 동일 이름의 D1이 존재하면 `npx wrangler d1 list`에서 ID를 조회해 재사용)*
   - `npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote --file=./schema.sql --yes` 및 `--local` 스키마를 적용한다. *(기존 DB에 `vault_title` 컬럼이 없다면 `ALTER TABLE vault_config ADD COLUMN vault_title TEXT NOT NULL DEFAULT 'API Vault'` 마이그레이션 실행)*
3. **애플리케이션 구현 및 빌드 검증:**
   - Unslop/Taste 가이드라인, Light/Dark 듀얼 테마, 7개 언어 i18n(영어 기본), 통합 자격증명·보안 메모 UX, 설정 페이지를 반영해 프론트엔드 및 Hono Pages Functions 코드를 작성한다.
   - `npm run build` (`tsc --noEmit && vite build`)를 실행하여 TypeScript 및 번들링 오류가 0건인지 검증한다.
4. **Cloudflare Pages 프로젝트 생성, 1차 배포, `JWT_SECRET` 등록 및 재배포:**
   - `npx wrangler pages project create "${PAGES_PROJECT_NAME}" --production-branch=main` 실행 (이미 존재하면 무시하고 진행).
   - **1차 배포 실행:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` *(최초 배포 완료 전에는 시크릿 등록 시 프로젝트 미존재 오류가 발생할 수 있으므로 1차 배포 후 시크릿을 등록한다).*
   - `openssl rand -hex 32 | tr -d '\n' | npx wrangler pages secret put JWT_SECRET --project-name="${PAGES_PROJECT_NAME}"`로 시크릿을 등록한다.
   - **시크릿 반영 재배포:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"`를 실행하여 운영 배포 URL(`https://${PAGES_PROJECT_NAME}.pages.dev`)을 확정한다.
5. **커스텀 도메인 조건부 연결 (`CUSTOM_DOMAIN` 설정 시에만 실행):**
   - `CUSTOM_DOMAIN`이 비어 있지 않고 토큰에 Zone/DNS 권한이 있다면 `${CUSTOM_DOMAIN}` → `${PAGES_PROJECT_NAME}.pages.dev` 프록시 `CNAME` 레코드를 확인/생성한 뒤 Pages 커스텀 도메인 API(`POST /accounts/{id}/pages/projects/{name}/domains`)를 호출한다.
   - 비어 있거나 DNS 권한이 없으면 오류로 중단하지 않고 기본 `*.pages.dev` URL과 수동 연결 방법을 안내한다.
6. **최종 동작 검증:**
   - `curl -sS -i "https://${PAGES_PROJECT_NAME}.pages.dev/api/vault/status"`(및 설정 시 `${CUSTOM_DOMAIN}`)를 호출해 D1 연결과 `200 OK` JSON 응답을 검증한 뒤 최종 리포트를 출력한다.
