# 🔐 Personal API Key & Secure Notes Vault

[English](./README.md) | **한국어**

**Cloudflare Pages + D1** 기반의 Zero-Knowledge 개인용 통합 보안 금고입니다.  
다양한 서비스의 다중 계정 API 키, OAuth 자격증명, S3/R2 엔드포인트, 서버용 SSH 키, SSL 인증서(`.pem`, `.crt`), 마스킹 가능한 접속 스니펫뿐만 아니라 **보안 메모, 체크리스트, 북마크 링크, 커스텀 상세 필드**까지 브라우저 단에서 암호화하여 안전하게 관리하고 `0ms` 실시간 검색과 원클릭 복사로 즉시 꺼내 쓸 수 있습니다.

> 🤖 **AI 에이전트 자율 구축 지원:** 이 저장소는 `SPEC.ko.md`(또는 `SPEC.md`)와 `.env` 파일만으로 AI 코딩 에이전트(`agy`, Claude Code, Cursor 등)가 코드 작성부터 D1 DB 생성, Cloudflare Pages 프로덕션 배포 및 검증까지 원스톱으로 구축하도록 설계되었습니다.

---

![API Vault Preview](./assets/preview.png)

---

## ✨ 주요 기능

### 1. Zero-Knowledge 클라이언트 암호화
* **2중 키 파생 구조:** 마스터 패스워드에서 브라우저 내장 Web Crypto API(`PBKDF2` + `HKDF`)로 **인증용 키(`AuthKey`)**와 **암·복호화용 키(`EncryptionKey`)**를 분리 파생합니다.
* **평문 저장 Zero:** 자격증명, 비밀값, 인증서, 스니펫, 메모, 체크리스트, 링크 모두 브라우저에서 `AES-256-GCM`으로 암호화된 뒤 Cloudflare D1에 저장됩니다.
* **일체형 자동 잠금, 클립보드 자동 비우기 & 키 로테이션:** 사이드바 일체형 잠금 버튼(`[● 14:59 🔒]`)과 15분 자동 잠금, 30초 후 클립보드 자동 비우기 옵션, 전체 데이터 원자적 재암호화 기반 마스터 패스워드 변경을 지원합니다.

### 2. 자격증명 + 보안 메모 통합 관리 & 홈 그룹 대시보드
* **홈 대시보드 기본 화면:** 항목이 많아져도 스크롤 부담이 없도록 클릭 가능한 요약 카드, **그룹 디렉토리 그리드**(항목 수, 최근 수정 시각, `+` 빠른 추가), **고정 즐겨찾기**를 홈에서 한눈에 보여줍니다.
* **자격증명 & 보안 메모 동급 지원:** 보안 메모에서 **인라인 체크리스트**(카드/상세 보기에서 즉시 체크 저장), **링크 목록**, **범용 상세 정보 필드**, 비밀 마스킹 가능한 **메모·코드 블록**을 모듈형으로 조합해 저장할 수 있습니다.
* **통합 그룹 및 자유 태그:** 서비스, 서버, 메모 폴더를 통합 그룹으로 관리하고 필요할 때만 자유 태그를 붙여 필터링할 수 있습니다.
* **0ms 검색, 정렬 & 고정 헤더 테이블:** 다중 키워드 검색(`/` 또는 `⌘K`), 5종 정렬(`기본순`, `최근 수정순`, `최근 생성순`, `이름순`, `만료 임박순`), 스크롤 고정 헤더(`<thead>`), `YYYY-MM-DD HH:mm` 전체 생성·수정 일시, 행 클릭 **상세 보기 모달**, 모바일 반응형 UI를 제공합니다.

### 3. 개발자 친화적 원클릭 Copy, 편집기 & 마크다운 마이그레이션
* **비밀값 미공개 복사 & 다중 필드 팝오버:** 마스킹(`•••`) 상태에서도 클릭 한 번으로 원본을 복사하며, 리스트에서 복사할 키가 2개 이상인 항목은 `+N` 팝오버로 모든 필드를 즉시 복사할 수 있습니다. (카드 `.env`, `Bearer`, `JSON`, `스니펫` 퀵 복사 포함)
* **드래그 필드 정렬, 시크릿 생성기 & 항목 복제:** 필드 순서 변경(드래그 앤 드롭/`↑↓`), 랜덤 시크릿·UUID 생성기를 내장하며, 고정 프리셋 대신 **항목 복제(`Duplicate`)**로 기존 구성을 손쉽게 재사용할 수 있습니다.
* **키 파일 저장 & 표준 마크다운(`.md`) 내보내기:** 멀티라인 `.pem`/`.key`/`.crt`/`.pub` 다운로드, 자격증명/메모 자동 판별 및 개별 토글이 포함된 마크다운 일괄 가져오기, 암호화 JSON 백업·복원 및 표준 Markdown(`.md`) 내보내기를 지원합니다.

### 4. 7개 언어 다국어(i18n), 커스텀 금고 이름 & 듀얼 테마
* **7개 언어 내장:** 영어(**기본값**), 한국어, 스페인어, 독일어, 프랑스어, 일본어, 중국어 간체(`en`, `ko`, `es`, `de`, `fr`, `ja`, `zh-CN`)를 잠금 화면과 설정에서 즉시 전환할 수 있습니다.
* **전용 설정 페이지:** 금고 이름 변경(D1 영구 동기화), **Graphite Light / Dark** 테마 전환, 데이터 백업/내보내기, 보안 설정을 3탭 전용 페이지에서 관리합니다.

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
