# 작업지시서: Cloudflare Pages + D1 기반 개인용 통합 보안 금고 (API Key Vault)

## 0. AI 에이전트 자율 실행 규칙 (최우선 준수)
당신은 이 `작업지시서.md`를 읽고 **사용자에게 중간 확인이나 질문을 하지 않고** 프로젝트 초기화, 코드 작성, 디자인 시스템 적용, 보안 설정, DB 생성, 빌드, 프로덕션 배포 및 검증까지 자율적으로 완료해야 합니다.

1. **환경변수 로드 (`.env`):**
   - 작업 시작 시 루트의 `.env` 파일을 로드한다 (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - `.env`에 값이 비어 있거나 정의되지 않은 선택 변수는 아래 기본값을 사용한다:
     - `APP_TITLE`: `"API Vault"`
     - `PAGES_PROJECT_NAME`: `"my-api-vault"`
     - `D1_DATABASE_NAME`: `"my-api-vault-db"`
     - `CUSTOM_DOMAIN`: `""` (빈 값이면 커스텀 도메인 연결 단계를 건너뛰고 기본 `*.pages.dev` URL만 사용)
2. **보안 및 Git 초기화:**
   - 프로젝트 루트에 `.gitignore`를 가장 먼저 생성하여 `.env`, `.env.*` (`!.env.sample` 예외), `.dev.vars`, `.dev.vars.*`, `node_modules/`, `dist/`, `.wrangler/`가 절대 노출되거나 커밋되지 않도록 차단한다.
   - 공개 템플릿용 `.env.sample`에는 Cloudflare Account ID 확인 방법 및 API Token 필수 권한(`Account: D1 Edit`, `Account: Cloudflare Pages Edit`, `Account: Account Settings Read`, 커스텀 도메인 사용 시 `Zone: Zone Read`, `Zone: DNS Edit`)을 안내한다.
3. **완전 자동 배포 및 검증:**
   - `wrangler` CLI를 통해 D1 데이터베이스 생성, 원격(`--remote`) 테이블 생성, 프론트엔드 빌드(`npm run build`), Pages 프로젝트 생성 및 1차 배포, `JWT_SECRET` 시크릿 등록 및 재배포까지 순서대로 실행한다.
   - 배포 완료 후 `curl`로 실제 운영 URL의 `/api/vault/status` 엔드포인트를 호출하여 `200 OK` 및 JSON 응답을 검증한 뒤, 최종 접속 URL과 구성 결과를 요약 보고한다.

---

## 1. 프로젝트 개요
- **목표:** 서비스(사이트)별 다중 계정 API 키, OAuth 자격증명, S3/R2 엔드포인트는 물론 **서버용 SSH 키, SSL 인증서(`.pem`, `.crt`), 접속·실행 스니펫(비밀값 포함 가능)**까지 **클라이언트 측에서 암호화(Zero-Knowledge)**하여 Cloudflare D1에 저장하고, 실시간 검색과 원클릭 복사·파일 다운로드로 즉시 꺼내 쓸 수 있는 개인용 통합 금고 웹앱을 구축한다.

---

## 2. 기술 스택 및 디자인 시스템 (Unslop + Graphite Light/Dark 듀얼 테마)

### 2.1 기술 스택
- **Frontend:** Vite + React + TypeScript + Tailwind CSS + Lucide Icons
- **Backend (API):** Cloudflare Pages Functions (`functions/api/[[route]].ts`) + **Hono**
- **Database:** Cloudflare **D1** (SQLite)
- **Security:** 브라우저 내장 **Web Crypto API** (`PBKDF2` + `HKDF` + `AES-256-GCM`) — 외부 암호화 라이브러리 없이 표준 API만 사용

### 2.2 Light / Dark 듀얼 테마 전환
- **테마 토글 위치:**
  1. **잠금/초기 설정 화면 (`LockScreen`):** 헤더 우측 상태 표시 옆에 `Sun / Moon` 전환 버튼을 배치해 잠금 해제 전에도 테마를 바꿀 수 있게 한다.
  2. **메인 워크스페이스 (`SearchBar`):** 상단 검색바 우측(뷰 모드 토글 옆)에 `Sun / Moon` 전환 버튼을 상시 노출한다.
- **상태 유지 및 FOUC 방지:**
  - 사용자가 선택한 테마를 `localStorage('vault-theme')`에 저장하며, 저장된 값이 없을 때는 기본값 `'dark'`(또는 OS 설정 선택)로 동작한다.
  - `index.html` `<head>` 내부에 짧은 인라인 스크립트를 배치해 첫 페인트 전에 `<html>`에 `dark` 또는 `light` 클래스를 즉시 적용하여 화면 깜빡임을 방지한다.
- **구현 방식 (`CSS Variables + Tailwind`):**
  - `tailwind.config.js`에 `darkMode: 'class'`와 CSS 변수 기반 `vault.*` 색상 토큰을 등록하고, `src/index.css`의 `:root`(Light) 및 `html.dark`(Dark)에서 변수를 전환해 모든 컴포넌트가 중복 `dark:` 클래스 없이 일관되게 전환되도록 구현한다.

### 2.3 Unslop 정밀 UI 디자인 가이드라인 (필수 준수)
[unslop](https://github.com/heydamir/unslop) (by Damir Sokolovsky) 원칙을 따라 전형적인 AI 생성 UI의 흔적("AI Slop")을 배제하고, 절제된 하드웨어 보안 콘솔 감각의 고밀도 개발자 도구로 디자인한다.

1. **금지 패턴 (Anti-Patterns):**
   - 휴(hue) 간 그라디언트(`bg-gradient-to-r from-indigo-500 to-purple-600`, `from-sky-500 to-indigo-500` 등), 그라디언트 텍스트, 컬러 글로우/그림자(`shadow-sky-*`, `shadow-indigo-*`), 방사형 배경 워시(`radial-gradient`), `backdrop-blur` 글래스 카드 **절대 사용 금지**.
   - 장식용 `Sparkles` 아이콘, `animate-pulse` / `animate-ping` 루프 모션, `transition-all` catch-all, 대문자 자간 확장 라벨(`uppercase tracking-wider`), 12px 미만 초소형 라벨, 느낌표(`!`)·단문 마침표·장황한 `"..."` 플레이스홀더 금지.
2. **Graphite 듀얼 컬러 팔레트 (CSS 변수 `--v-*` 기반 1px 헤어라인 계층):**
   - **Dark 테마 (`html.dark`):**
     - 사이드바/코드블록: `#0f0f10` / 앱 배경: `#141415` / 카드·모달: `#19191b` / 활성 행·입력: `#232325`
     - 보더: `1px solid rgba(237, 237, 237, 0.08)` (호버 `0.14`)
     - 텍스트: 기본 `#ededed`, 보조 `#a1a1a6`, 비활성·아이콘 `#85858b`
     - 프라이머리 버튼: `#ededed` 배경 + `#141415` 텍스트 / 단일 액센트: `#38bdf8` / 의미색: 성공 `#4cc38a`, 경고·만료 `#e5484d`
     - 깊이감: 그림자 대신 표면 단계와 헤어라인 + 미세 상단 하이라이트(`inset 0 1px 0 rgba(255,255,255,0.08)`) 사용.
   - **Light 테마 (`:root`):**
     - 사이드바/상승면/코드블록: `#f4f4f5` / 앱 배경: `#fafafa` / 카드·모달: `#ffffff`
     - 보더: `1px solid rgba(23, 23, 23, 0.08)` (호버 `0.16`)
     - 텍스트: 기본 `#171717`, 보조 `#525252`, 비활성·아이콘 `#737373`
     - 프라이머리 버튼: `#171717` 배경 + `#fafafa` 텍스트 / 단일 액센트: `#0284c7` (4.5:1 이상 대비) / 의미색: 성공 `#16a34a`, 경고·만료 `#dc2626`
     - 깊이감: 카드 `0 1px 2px rgba(0,0,0,0.05)`, 모달·토스트 `0 8px 24px rgba(0,0,0,0.06)`.
3. **간격, 중첩 반경, 타이포그래피 & 아이콘:**
   - **4px 그리드:** 모든 패딩·간격·고정 높이(`h-7`, `h-8`, `h-9`, `h-10`, `h-14`, `h-16`)를 4px 배수로 정렬. 사이드바 내비게이션 행은 `32px`(`h-8`)로 통일.
   - **중첩 반경(Nested Radius):** 패널·모달 `16px`(`rounded-2xl`) → 카드 `12px`(`rounded-xl`) → 컨트롤·필드 `8px`(`rounded-lg`) → 내부 코드블록·태그·키캡 `4px`(`rounded`).
   - **타이포그래피:** 본문 `IBM Plex Sans` + `Pretendard` (제목 굵기 `400`~`500` 중심, `font-bold` 지양), 키·토큰·URL·스니펫·단축키 키캡(`/`, `⌘K`)·카운터는 `JetBrains Mono` + `tabular-nums` 적용.
   - **아이콘:** Lucide 아이콘 단일 세트, 크기 `16px`(`h-4 w-4`), 스트로크 `1.5`, 고정폭 박스 정렬, 텍스트 역할 색상(`--v-muted`/`--v-secondary`)으로 통일.
   - **모션:** 단일 이징 커브 `cubic-bezier(0.22, 1, 0.36, 1)`, 속성 명시 트랜지션(`transition-colors duration-150`, `active:scale-[0.98]`), 8px 진입 애니메이션만 허용.
   - **브라우저 타이틀 & 파비콘:** `APP_TITLE` 및 무광 그래파이트+모노크롬 자물쇠 SVG 파비콘 적용.

---

## 3. 보안 및 인증 아키텍처 (Zero-Knowledge 하이브리드 구조)
1. **마스터 패스워드 기반 2중 키 파생:**
   - 사용자가 마스터 패스워드를 입력하면 브라우저에서 `PBKDF2 (SHA-256, 100,000 iterations, random 16-byte salt)`로 `MasterKey`를 파생한다.
   - `HKDF`로 `MasterKey`를 두 개의 독립된 키로 분리한다:
     - **`AuthKey` (인증용):** 서버(`/api/vault/setup`, `/api/vault/unlock`)로 전송하여 DB의 해시와 대조 후 `HttpOnly; Secure; SameSite=Strict` JWT 세션 쿠키를 발급받는다. (로컬 HTTP 개발 환경에서는 `Secure` 속성을 요청 프로토콜에 따라 조건부 적용)
     - **`EncryptionKey` (암·복호화용):** `extractable: false` 속성의 `CryptoKey`로 브라우저 메모리(React State/Context)에만 유지하며 **절대 서버로 전송하지 않는다.**
   - TypeScript strict 환경에서 Web Crypto `BufferSource` 타입 오류를 방지하기 위해 Base64 디코딩 유틸(`fromBase64`)은 `Uint8Array<ArrayBuffer>`(`new ArrayBuffer(...)`)를 반환하도록 작성한다.
2. **잠금 해제 시 메모리 복호화 캐싱:**
   - 로그인(잠금 해제) 직후 전체 자격증명 목록을 불러와 브라우저 메모리에서 일괄 복호화해 둔다. 이를 통해 **서버 왕복 없이 0ms 지연시간으로 모든 필드·인증서·메모·스니펫에 대한 실시간 검색**이 가능하도록 구현한다.
3. **자동 잠금 (Auto-Lock):**
   - 15분간 사용자 활동이 없거나 브라우저 새로고침 시 메모리의 `EncryptionKey`와 복호화 캐시를 즉시 폐기하고 잠금 해제 화면으로 전환한다. 사이드바 상단에 남은 자동 잠금 카운트다운(`tabular-nums`)과 라이브 상태 점을 표시한다.

---

## 4. D1 데이터베이스 스키마 (`schema.sql`)

```sql
-- 금고 마스터 인증 및 검증 카나리아 설정 (단일 사용자 1행)
CREATE TABLE IF NOT EXISTS vault_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  salt TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  canary_cipher TEXT NOT NULL,
  canary_iv TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- API 자격증명 및 서버 키/인증서 통합 테이블
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,            -- 예: Cloudflare, Google Cloud, OpenAI, AWS, Production Server
  service_url TEXT,                      -- 예: https://dash.cloudflare.com (선택, 바로가기 링크용)
  category TEXT NOT NULL DEFAULT 'Etc',  -- 예: AI, Cloud, Server/SSH, Trading, Automation, Etc
  account_label TEXT NOT NULL DEFAULT 'default', -- 예: main@example.com, ubuntu@10.0.0.1, Prod Account
  title TEXT NOT NULL,                   -- 예: R2 Storage Key, Main SSH Key, Nginx SSL Cert
  encrypted_payload TEXT NOT NULL,       -- AES-256-GCM 암호문
  iv TEXT NOT NULL,                      -- 12-byte GCM IV (Base64)
  expires_at TEXT,                       -- YYYY-MM-DD (SSL 인증서 및 만료일 있는 키 관리용, NULL 가능)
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
  "fields": [
    { "id": "f1", "label": "API Key", "value": "sk-...", "isSecret": true, "isMultiline": false },
    { "id": "f2", "label": "Private Key (id_ed25519)", "value": "-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----", "isSecret": true, "isMultiline": true }
  ],
  "snippet": "curl -H \"Authorization: Bearer sk-...\" https://api.example.com/v1/models",
  "snippetIsSecret": true,
  "memo": "운영 API 호출용 스니펫"
}
```
> 하위 호환성: 기존 데이터에 `snippetIsSecret` 속성이 없는 경우 보안을 위해 기본값 `true`(마스킹)로 처리한다.

---

## 5. 핵심 기능 및 UI/UX 요구사항

### 5.1 API(사이트) / 서버별 모아보기 + 다중 계정 · 다중 키 계층 뷰
- **좌측 사이드바 (`264px`):**
  - 브랜딩 헤더: `APP_TITLE` 로고, 자동 잠금 카운트다운(`15:00`), 즉시 잠금 버튼
  - 스마트 필터: `전체 항목` / `즐겨찾기` / `만료 임박 (D-30)` (SSL 인증서 및 기간제 토큰 만료 추적)
  - **서비스·서버별 자동 그룹 목록:** 등록된 `service_name`별 총 항목 개수(`tabular-nums`) 표시. 클릭 시 해당 서비스/서버의 모든 계정과 키만 필터링.
  - **카테고리 필터:** `AI`, `Cloud`, `Server/SSH`, `Trading`, `Automation`, `Etc`
- **메인 화면 뷰 모드 전환 (토글 제공):**
  1. **서비스별 그룹 뷰 (기본값):** `service_name` 섹션 헤더(서비스명, 콘솔 바로가기 링크, **`이 서비스에 키 추가`** 버튼) 아래에 **`account_label`별 서브 그룹**으로 묶어서 해당 계정의 모든 API 키·인증서 카드를 나열한다.
  2. **전체 컴팩트 리스트 뷰:** 모든 항목을 밀도 높게 훑어보는 테이블 뷰 (헤더/호버/키보드 포커스 상태 명확히 구분).

### 5.2 원클릭 스마트 Copy, 스니펫 비밀값 마스킹 & 파일 다운로드 UX
- **개별 필드 원클릭 복사:**
  - 모든 필드 우측에 `[눈(보기/숨기기)]` 버튼(비밀값일 때)과 `[복사]` 버튼을 상시 노출한다.
  - 비밀값(`isSecret: true`)이 마스킹된 상태에서도 **눈 아이콘을 누르지 않고 `복사` 버튼만 클릭하면 클립보드에 원본 값이 즉시 복사**된다.
  - 클릭 시 1.5초 동안 긍정 의미색 체크(`Check`) 아이콘과 `"복사됨"` 피드백 표시.
- **접속 · 실행 스니펫 비밀값 마스킹:**
  - `curl` 헤더 토큰이나 `sshpass` 등 스니펫 안에도 API 키·패스워드가 포함되는 경우가 많으므로, `snippetIsSecret !== false`일 때 카드 화면에서 스니펫 본문을 `•••` 형태로 마스킹한다.
  - 우측 `[눈(보기/숨기기)]` 버튼으로 원본을 확인할 수 있으며, **마스킹 상태에서도 스니펫 `[복사]` 버튼 및 카드 하단 `[스니펫]` 퀵 버튼은 원본 스니펫을 즉시 복사**한다.
- **멀티라인(SSH 키 / SSL 인증서) 전용 UX:**
  - `isMultiline: true` 필드는 줄바꿈(`\n`)과 공백을 100% 보존하는 `<textarea>`로 입력받으며, 카드에서는 접힌 미리보기(첫 2줄 + 총 줄 수 표시)와 펼치기 토글을 제공한다.
  - 멀티라인 필드 우측에는 `복사` 버튼 외에 **[저장(`.pem` / `.key` / `.crt` / `.pub` 자동 확장자)]** 버튼을 추가해 바로 키 파일로 내려받을 수 있게 한다.
- **카드 단위 퀵 액션 버튼:**
  - **`.env`:** 한 줄 필드들을 `UPPER_SNAKE_CASE="value"` 형태로 일괄 복사.
  - **`Bearer`:** `API Key` 또는 `Token` 필드가 있을 경우 `Bearer <값>` 형태로 즉시 복사.
  - **`JSON`:** `{ "label": "value" }` 형태로 즉시 복사.
  - **`스니펫`:** `curl` 또는 `ssh` 접속 명령어 원클릭 복사.

### 5.3 초고속 실시간 다중 검색 (`/` 또는 `Cmd/Ctrl + K`)
- **상단 고정 실시간 검색바:** 타이핑하는 즉시(0ms 지연) 메모리 복호화 캐시를 기준으로 실시간 필터링. `X` 버튼 또는 `Esc` 키로 즉시 초기화.
- **전방위 다중 키워드 AND 검색:** 서비스명, 계정명, 키 제목, 필드 라벨, **복호화된 실제 값/URL**, 스니펫, 메모 전체에서 공백으로 구분된 모든 키워드를 포함하는 항목만 필터링하고 일치 텍스트를 하이라이트 표시(단, 마스킹된 필드·스니펫은 원본 보기 전까지 화면 노출 금지).

### 5.4 가변 필드 편집 및 프리셋
- **항목 추가/수정 모달:**
  - `+ 필드 추가` 버튼으로 `라벨(Key)`, `값(Value)`, `비밀값 마스킹`, `멀티라인(줄바꿈 보존)` 옵션을 자유롭게 조합 가능.
  - **`접속 · 실행 스니펫` 영역에도 `[비밀값]` 토글 버튼을 제공**해 스니펫 마스킹 여부를 항목별로 제어 가능(신규 항목 기본값 `true`).
  - **원클릭 필드 프리셋:**
    1. `[단일 API Key]` → `API Key`
    2. `[OAuth (ID + Secret)]` → `Client ID`, `Client Secret`
    3. `[Base URL + API Key]` → `Base URL`, `API Key`
    4. `[Cloudflare R2 / S3]` → `Token Value`, `Access Key ID`, `Secret Access Key`, `S3 Endpoint`
    5. `[Header Auth]` → `Header Name`, `Header Value`
    6. `[SSH 키페어]` → `Private Key (멀티라인/비밀)`, `Public Key (멀티라인)`, `Passphrase (비밀)`
    7. `[SSL 인증서]` → `Certificate / Fullchain (멀티라인)`, `Private Key (멀티라인/비밀)`

### 5.5 기존 마크다운(`.md`) 일괄 임포트 파서 & 백업
- **[마크다운 일괄 가져오기] 모달:** 기존 `.md` 텍스트를 붙여넣으면 `## 서비스명`, `### 계정명`, `#### 하위제목 / - 항목명` + 코드블록을 자동 파싱해 미리보기 후 일괄 암호화 저장. 스니펫 블록 내 토큰·키·인증 헤더(`Bearer`, `Authorization`, `sk-` 등) 패턴을 감지해 `snippetIsSecret`을 자동 설정한다.
- **백업/복원:** 암호화 JSON 백업(`api-vault-backup-YYYYMMDD.json`) 다운로드/복원 및 잠금 해제 상태 Obsidian 보관용 Markdown(`.md`) 내보내기.

---

## 6. 프로젝트 디렉토리 구조 및 API 명세

```text
├── .env                        # 사용자 환경변수 (Git 제외)
├── .env.sample                 # 공개용 환경변수 템플릿 (Cloudflare API 권한 안내 포함)
├── .gitignore                  # .env, .env.*, !.env.sample, .dev.vars, node_modules, dist, .wrangler
├── wrangler.toml               # D1 바인딩 (DB) 및 Pages 설정
├── schema.sql                  # D1 초기화 SQL
├── package.json
├── functions/
│   └── api/
│       └── [[route]].ts        # Hono 기반 백엔드 API
└── src/
    ├── types.ts                # 공통 TypeScript 인터페이스 및 카테고리 정의
    ├── lib/
    │   ├── crypto.ts           # PBKDF2, HKDF, AES-256-GCM 암·복호화 유틸
    │   ├── mdParser.ts         # 기존 .md 문서 자동 파싱기 (스니펫 비밀값 감지 포함)
    │   └── formatter.ts        # .env / Bearer / JSON / Markdown / 키 파일 다운로드 유틸
    ├── context/
    │   ├── VaultContext.tsx    # 메모리 EncryptionKey, 전체 복호화 캐시, 자동 잠금 타이머
    │   └── ThemeContext.tsx    # Graphite Light / Dark 테마 상태 및 localStorage 연동
    ├── components/
    │   ├── HighlightText.tsx   # 다중 키워드 검색 하이라이트
    │   ├── LockScreen.tsx      # 초기 설정 및 잠금 해제 화면 (테마 토글 포함)
    │   ├── Sidebar.tsx         # 서비스/서버별 목록, 카테고리, 만료일 필터, 백업/임포트
    │   ├── SearchBar.tsx       # 상단 고정 실시간 다중 검색바 + 테마 토글 + 뷰 전환
    │   ├── ServiceGroup.tsx    # 서비스/서버 → 계정 → 키 카드 계층형 그룹 컨테이너
    │   ├── CredentialCard.tsx  # 비밀값/멀티라인/스니펫 마스킹, Copy/파일 저장, 퀵 복사 카드
    │   ├── CredentialModal.tsx # 동적 필드 + 스니펫 비밀값 토글 + 프리셋 추가/수정 모달
    │   └── MdImportModal.tsx   # 마크다운 일괄 임포트 모달
    └── App.tsx
```

### API 엔드포인트 (`functions/api/[[route]].ts`)
- `GET /api/vault/status` — 금고 초기화 여부(`initialized: boolean`), `salt`, `canary_cipher`, `canary_iv` 반환
- `POST /api/vault/setup` — 최초 마스터 패스워드 설정 (`vault_config` 1행 삽입 + JWT 쿠키 발급)
- `POST /api/vault/unlock` — `auth_key_hash` 상수 시간 검증 후 JWT 세션 쿠키 발급
- `POST /api/vault/lock` — 세션 쿠키 만료 처리
- *(이하 모든 `/api/credentials*` 라우트는 JWT 쿠키 검증 미들웨어 필수)*
- `GET /api/credentials` — 전체 자격증명 목록 조회 (암호문 상태 그대로 반환)
- `POST /api/credentials` — 새 자격증명 생성
- `POST /api/credentials/bulk` — MD 임포트 및 백업 복원용 다건 일괄 저장 (`db.batch` 청크 + `ON CONFLICT(id) DO UPDATE`)
- `PUT /api/credentials/:id` — 자격증명 수정 (즐겨찾기 토글 등 부분 업데이트 지원)
- `DELETE /api/credentials/:id` — 자격증명 삭제

---

## 7. 단계별 자동 실행 및 배포 절차

1. **환경 설정 및 `.gitignore` / `.env.sample` 생성:**
   - `.env` 파일을 로드하고 기본값(`APP_TITLE`, `PAGES_PROJECT_NAME`, `D1_DATABASE_NAME`, `CUSTOM_DOMAIN`)을 설정한다 (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - `.gitignore` 및 `.env.sample`을 생성한다.
   - `npm install` 시 `wrangler` v4와 `@cloudflare/workers-types` 간 peer dependency 충돌이 나지 않도록 호환 버전(`^5` 등)을 사용한다.
   - `npx wrangler whoami`를 실행하여 Cloudflare 인증 및 계정 ID를 확인한다.
2. **D1 데이터베이스 생성 및 스키마 적용:**
   - `npx wrangler d1 create "${D1_DATABASE_NAME}"`를 실행하고 출력된 `database_id`를 `wrangler.toml`의 `[[d1_databases]]` (`binding = "DB"`)에 기입한다. *(이미 동일 이름의 D1이 존재하면 `npx wrangler d1 list`에서 ID를 조회해 재사용)*
   - `npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote --file=./schema.sql --yes`를 실행하여 프로덕션 D1 테이블을 생성한다.
   - 로컬 개발 환경용으로도 `npx wrangler d1 execute "${D1_DATABASE_NAME}" --local --file=./schema.sql --yes`를 실행한다.
3. **애플리케이션 구현 및 빌드 검증:**
   - Unslop 가이드라인, Light/Dark 듀얼 테마, 스니펫 비밀값 마스킹을 모두 반영해 프론트엔드 및 Hono Pages Functions 코드를 작성한다.
   - `npm run build` (`tsc --noEmit && vite build`)를 실행하여 TypeScript 및 번들링 오류가 0건인지 검증한다.
4. **Cloudflare Pages 프로젝트 생성, 1차 배포, `JWT_SECRET` 등록 및 재배포:**
   - `npx wrangler pages project create "${PAGES_PROJECT_NAME}" --production-branch=main` 실행 (이미 존재하면 무시하고 진행).
   - **1차 배포 실행:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` *(최초 배포 완료 전에는 시크릿 등록 시 프로젝트 미존재 오류가 발생할 수 있으므로 1차 배포 후 시크릿을 등록한다).*
   - 랜덤 32바이트 hex 문자열을 생성해 `openssl rand -hex 32 | tr -d '\n' | npx wrangler pages secret put JWT_SECRET --project-name="${PAGES_PROJECT_NAME}"`로 등록한다.
   - **시크릿 반영 재배포:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"`를 실행하여 `JWT_SECRET`이 바인딩된 운영 배포 URL(`https://${PAGES_PROJECT_NAME}.pages.dev`)을 확정한다.
5. **커스텀 도메인 조건부 연결 (`CUSTOM_DOMAIN` 설정 시에만 실행):**
   - `CUSTOM_DOMAIN` 값이 비어 있지 않은 경우에만 아래 순서로 커스텀 도메인을 연결한다:
     1. 토큰에 Zone/DNS 권한이 있다면 해당 루트 도메인 Zone에서 `${CUSTOM_DOMAIN}` → `${PAGES_PROJECT_NAME}.pages.dev` 프록시 `CNAME` 레코드를 확인/생성한다.
     2. Pages 커스텀 도메인 연결 API를 호출한다:
        ```bash
        if [ -n "${CUSTOM_DOMAIN}" ]; then
          curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/pages/projects/${PAGES_PROJECT_NAME}/domains" \
            -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
            -H "Content-Type: application/json" \
            --data "{\"name\":\"${CUSTOM_DOMAIN}\"}"
        fi
        ```
     3. `CUSTOM_DOMAIN`이 비어 있거나 토큰에 DNS 권한이 없어 자동 바인딩이 거절된 경우 오류로 중단하지 않고, 기본 `*.pages.dev` URL과 대시보드 수동 연결 방법을 최종 리포트에 안내한다.
6. **최종 동작 검증:**
   - 배포된 URL(`https://${PAGES_PROJECT_NAME}.pages.dev/api/vault/status` 및 설정 시 `https://${CUSTOM_DOMAIN}/api/vault/status`)에 `curl` 요청을 보내 D1 연결과 `200 OK` JSON 응답(`{"initialized":false}` 등)을 검증한 뒤 최종 리포트를 출력한다.