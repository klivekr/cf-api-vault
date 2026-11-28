# 🔐 Personal API Key Vault

[English](./README.md) | **한국어**

**Cloudflare Pages + D1** 기반의 Zero-Knowledge 개인용 통합 보안 금고입니다.  
다양한 서비스의 다중 계정 API 키, OAuth 자격증명, S3/R2 엔드포인트, 서버용 SSH 키, SSL 인증서(`.pem`, `.crt`), 접속 스니펫까지 브라우저 단에서 암호화하여 안전하게 관리하고 원클릭으로 복사해 사용할 수 있습니다.

> 🤖 **AI 에이전트 자율 구축 지원:** 이 저장소는 `SPEC.ko.md`(또는 `SPEC.md`)와 `.env` 파일만으로 AI 코딩 에이전트(`agy`, Claude Code, Cursor 등)가 코드 작성부터 D1 DB 생성, Cloudflare Pages 프로덕션 배포 및 검증까지 원스톱으로 구축하도록 설계되었습니다.

---

![API Vault Preview](./assets/preview.png)

---

## ✨ 주요 기능

### 1. Zero-Knowledge 클라이언트 암호화
* **2중 키 파생 구조:** 입력한 마스터 패스워드에서 브라우저 내장 Web Crypto API(`PBKDF2` + `HKDF`)를 통해 **인증용 키(`AuthKey`)**와 **암·복호화용 키(`EncryptionKey`)**를 분리 파생합니다.
* **평문 저장 Zero:** 실제 API 키, 비밀키, 인증서, 스니펫, 메모는 브라우저에서 `AES-256-GCM`으로 암호화된 후 Cloudflare D1에 저장됩니다. `EncryptionKey`는 브라우저 메모리에만 머무르며 서버로 절대 전송되지 않습니다.
* **자동 잠금 (Auto-Lock):** 15분간 활동이 없거나 페이지를 새로고침하면 메모리 내 암호화 키와 복호화 캐시를 즉시 파기합니다.

### 2. 계층형 정리 및 초고속 실시간 검색
* **API(사이트) / 서버별 그룹 뷰:** 하나의 서비스(예: `Cloudflare`, `AWS`, `OpenAI`) 아래 여러 계정과 다중 키 세트를 계층 구조로 깔끔하게 모아볼 수 있습니다.
* **0ms 실시간 다중 키워드 검색 (`/` 또는 `Cmd/Ctrl + K`):** 잠금 해제 시 메모리에 복호화된 데이터를 기준으로 서비스명, 계정명, 필드 라벨, URL, 메모까지 지연 없이 즉시 검색하고 하이라이트합니다.
* **만료일 추적:** SSL 인증서나 기간제 토큰의 만료일을 등록하면 `D-30` 이내 만료 임박 항목을 자동으로 필터링합니다.

### 3. 개발자 친화적 원클릭 Copy & 파일 다운로드
* **즉시 복사 (Masking-Free Copy):** 비밀값이 `••••••`로 가려진 상태에서도 눈 아이콘을 누르지 않고 `복사` 버튼만 클릭하면 클립보드에 원본 값이 즉시 복사됩니다.
* **스니펫 비밀값 마스킹:** 토큰이 포함된 `curl` 명령어나 `ssh` 접속 스니펫도 화면에서는 기본 마스킹되며, 원클릭으로 원본을 복사할 수 있습니다.
* **카드 단위 퀵 복사:** `.env` 포맷, `Bearer <Token>` 헤더, `JSON`, `curl`/`ssh` 코드 스니펫을 버튼 한 번으로 일괄 복사할 수 있습니다.
* **SSH 키 & SSL 인증서 전용 지원:** 줄바꿈(`\n`)이 보존되는 멀티라인 필드와 `.pem` / `.key` / `.crt` 원클릭 파일 다운로드를 지원합니다.
* **기존 마크다운(`.md`) 일괄 마이그레이션:** 기존에 마크다운으로 정리해 둔 API 키 문서를 붙여넣으면 구조를 자동 분석하여 한 번에 암호화 저장합니다.

### 4. 정밀 UI 및 듀얼 테마
* 불필요한 그라데이션과 장식을 배제한 고밀도 개발자 도구 스타일(Unslop UI)과 **Graphite Light / Dark 듀얼 테마** 전환을 지원합니다.

---

## 🚀 빠른 시작 (AI 에이전트 원클릭 구축 및 배포)

이 프로젝트는 소스 코드가 미리 빌드된 형태가 아닌 **AI 에이전트 자율 실행형 블루프린트**입니다. 아래 3단계만으로 본인만의 Cloudflare 계정에 즉시 배포할 수 있습니다.

### Step 1. Cloudflare API 토큰 발급 및 `.env` 설정

1. 한국어 템플릿 파일을 복사하여 `.env` 파일을 생성합니다.
   ```bash
   cp .env.sample.ko .env
   ```
2. [Cloudflare 대시보드](https://dash.cloudflare.com)에서 **Account ID**를 확인하고, [API Tokens](https://dash.cloudflare.com/profile/api-tokens)에서 아래 권한을 가진 Custom Token을 생성합니다.
   * **필수 권한:**
     * `Account` | `D1` | `Edit`
     * `Account` | `Cloudflare Pages` | `Edit`
     * `Account` | `Account Settings` | `Read`
   * **선택 권한 (커스텀 도메인 자동 연결 시):**
     * `Zone` | `Zone` | `Read`
     * `Zone` | `DNS` | `Edit`
3. `.env` 파일을 열어 값을 입력합니다. 도메인이 없다면 `CUSTOM_DOMAIN`은 비워두세요(`*.pages.dev` 기본 도메인으로 자동 배포됩니다).
   ```env
   CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
   CLOUDFLARE_API_TOKEN=your_cloudflare_api_token

   # 선택 설정
   APP_TITLE="My API Vault"
   PAGES_PROJECT_NAME=my-api-vault
   D1_DATABASE_NAME=my-api-vault-db
   CUSTOM_DOMAIN=
   ```

### Step 2. AI 에이전트 실행 지시

프로젝트 루트에 `SPEC.ko.md`와 `.env` 파일이 준비된 상태에서 사용 중인 AI 에이전트(`agy`, Claude Code, Cursor 등)에게 아래 문장을 입력하세요.

```text
SPEC.ko.md를 읽고 지시된 대로 구축 및 배포까지 완료해 줘.
```

에이전트가 자동으로 다음 작업을 수행합니다:
1. `.gitignore` 확인 및 `.env` 등 민감 파일 커밋 차단
2. Cloudflare D1 데이터베이스 생성 및 원격 테이블(`schema.sql`) 초기화
3. 프론트엔드(React + Tailwind) 및 백엔드(Hono Pages Functions) 코드 생성 및 빌드
4. Cloudflare Pages 배포 및 `JWT_SECRET` 시크릿 등록·재배포
5. (`CUSTOM_DOMAIN` 입력 시) 커스텀 도메인 및 DNS CNAME 자동 연결
6. 배포된 URL의 API 상태(`curl`) 최종 검증 및 접속 주소 리포트

### Step 3. 초기 마스터 패스워드 설정

배포 완료 후 출력된 URL(`https://<your-project>.pages.dev` 또는 설정한 커스텀 도메인)로 접속하여 **마스터 패스워드**를 최초 1회 설정하면 즉시 사용할 수 있습니다.

> ⚠️ **주의:** Zero-Knowledge 구조상 마스터 패스워드를 분실하면 D1 데이터베이스에 저장된 암호화 데이터를 복구할 수 없습니다. 마스터 패스워드는 별도의 안전한 곳에 백업해 두세요.

---

## 🛠 기술 스택

* **Frontend:** Vite, React, TypeScript, Tailwind CSS, Lucide Icons
* **Backend:** Cloudflare Pages Functions, Hono
* **Database:** Cloudflare D1 (SQLite)
* **Cryptography:** Web Crypto API (`PBKDF2-SHA256`, `HKDF`, `AES-256-GCM`)

---

## 📁 저장소 구성

```text
├── assets/
│   └── preview.png      # UI 미리보기 스크린샷
├── .env.sample          # Cloudflare 환경변수 설정 템플릿 (영문)
├── .env.sample.ko       # Cloudflare 환경변수 설정 템플릿 (한국어)
├── .gitignore           # 민감 파일 및 빌드 산출물 제외 설정
├── README.md            # 영문 안내 문서
├── README.ko.md         # 한국어 안내 문서
├── SPEC.md              # AI 에이전트 자율 구현 및 배포 명세서 (영문)
└── SPEC.ko.md           # AI 에이전트 자율 구현 및 배포 명세서 (한국어)
```

## 📄 License

MIT License