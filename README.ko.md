# 🔐 cf-vault — 개인용 통합 보안 · 메모 · 브라우저 백업 금고

[English](./README.md) | **한국어**

**Cloudflare Pages + D1 기반의 100% 무료 셀프호스팅 Zero-Knowledge 통합 보안 금고 · 암호화 메모 · 브라우저 백업 저장소입니다.**

`.env` 파일, 메모장, 클라우드 문서에 흩어진 API 키와 개인 메모를 더 이상 평문으로 방치하지 마세요. **다중 계정 API 키·SSH 키·SSL 인증서·비밀 마스킹 실행 스니펫**부터 **보안 메모·체크리스트·북마크 링크**까지 브라우저 안에서 즉시 암호화하여 내 Cloudflare 계정에 직접 구축하고 관리할 수 있습니다.

> 💰 **유지비 0원 (완전 무료 구축):** **Cloudflare Pages + D1 무료 티어(Free Tier)**만으로 운영되도록 설계되어 서버 임대료나 월간 구독료, 외부 추적기 없이 평생 개인 전용 금고를 운영할 수 있습니다.  
> 🤖 **AI 에이전트 원클릭 구축:** 이 저장소는 소스 코드가 아닌 **자율 실행형 블루프린트(`SPEC.ko.md` + `.env.sample.ko`)**입니다. `SPEC.ko.md`와 `.env` 파일만 두고 AI 코딩 에이전트(`agy`, Claude Code, Cursor 등)에게 지시하면 코드 생성, D1 DB 구축, `JWT_SECRET` 등록, 배포 및 검증까지 한 번에 완료합니다.

---

![API Vault 미리보기](./assets/preview-ko.png)

---

## ✨ 왜 직접 구축해서 써야 할까요?

| 핵심 장점 | 사용자에게 주는 가치 |
| :--- | :--- |
| **💸 평생 $0 무료 호스팅** | Cloudflare Pages + D1 무료 플랜으로 동작해 VPS 서버 비용이나 패스워드 관리자 유료 구독료가 들지 않습니다. |
| **🛡️ 완전한 Zero-Knowledge 보안** | 암호화 키는 브라우저 메모리 밖으로 절대 나가지 않으며, D1 DB에는 `AES-256-GCM` 암호문과 12바이트 랜덤 IV만 저장됩니다. |
| **🧰 자격증명 + 보안 메모 올인원** | API 키·서버 자격증명 관리와 네이버 메모장/구글 Keep 같은 일상 보안 메모를 하나의 `0ms` 검색 금고로 통합합니다. |
| **⚡ 몇 분 만에 자동 완성** | 복잡한 환경 세팅 없이 `SPEC.ko.md`와 `.env`만으로 AI 에이전트가 빌드·DB 생성·배포·검증을 끝까지 완료합니다. |
| **🌍 7개 언어 & 듀얼 테마** | 잠금 화면부터 설정 화면까지 7개 언어(영어 기본)와 Graphite Light / Dark 테마를 즉시 전환할 수 있습니다. |

---

## 🔐 보안 및 안정성 아키텍처

입력한 마스터 패스워드는 서버로 전송되지 않으며, 어떤 비밀값도 평문으로 DB에 저장되지 않습니다.

```text
마스터 패스워드 + 랜덤 16-byte Salt
   │
   ▼  PBKDF2 (SHA-256, 100,000회 반복 — 브라우저 Web Crypto API)
MasterKey
   ├──► HKDF ──► AuthKey ──► 서버에서 SHA-256 해시 상수 시간 검증
   │                         HttpOnly · Strict · Secure JWT 쿠키 발급 (1시간 유효)
   └──► HKDF ──► EncryptionKey (extractable: false, React 메모리에만 존재)
                             카나리아 검증 및 전체 항목 AES-256-GCM 암·복호화
```

* **DB 평문 저장 Zero:** 자격증명 필드, 비밀값, SSH 키, 인증서, 스니펫, 메모 본문, 체크리스트, 링크, 태그 모두 브라우저에서 JSON으로 묶여 `AES-256-GCM` + 항목별 12바이트 랜덤 IV로 암호화됩니다.
* **추출 불가 메모리 키 (`extractable: false`):** 복호화 키(`CryptoKey`)는 브라우저 메모리에만 머무르며 외부 추출이나 네트워크 전송이 원천 차단됩니다.
* **카나리아 무결성 검증:** 잠금 해제 시 로컬 카나리아 암호문을 먼저 복호화·대조해 잘못된 키로 데이터가 손상되는 것을 방지합니다.
* **15분 자동 잠금 & 일체형 잠금 버튼:** 15분간 활동이 없거나 페이지를 새로고침하면 메모리 내 암호화 키와 복호화 캐시를 즉시 폐기합니다. 사이드바 상단 일체형 잠금 버튼(**`[● 14:59 🔒]`**)으로 남은 시간을 실시간(`tabular-nums`) 확인하고 클릭 한 번에 즉시 잠글 수 있습니다.
* **클립보드 30초 자동 비우기 (선택 기능):** 설정에서 켜 두면 비밀값을 복사한 뒤 30초 후 현재 클립보드에 해당 값이 그대로 남아 있을 때 자동으로 비워 노출 위험을 줄입니다.
* **마스터 패스워드 변경 / 원자적 키 로테이션 (`/api/vault/rotate`):** 설정에서 현재 비밀번호 검증 후 새 16바이트 salt와 키 쌍을 생성하고, 브라우저에서 카나리아와 **전체 항목을 로컬 재암호화**한 뒤 항목 수 일치 검증(`COUNT_MISMATCH`)을 거쳐 D1 `db.batch()`로 원자적 교체합니다.
* **강화된 세션 쿠키:** Cloudflare Pages Secret에 저장된 `JWT_SECRET`으로 서명한 `HttpOnly; SameSite=Strict` (`HTTPS` 시 `Secure`) 세션 쿠키만 허용합니다.

---

## 🚀 전체 기능 상세 안내

### 1. 개발자 자격증명 & 보안 메모 완벽 동급 지원
하나의 **`[새 항목]`** 3탭 모달(**`자격증명`** | **`보안 메모`** | **`마크다운 가져오기`**)에서 용도에 맞게 생성하고, 수정 화면에서도 유형을 자유롭게 전환할 수 있습니다.

![자격증명 및 보안 메모 워크스페이스](./assets/showcase-workspace-ko.png)

* **개발자 자격증명 특화 기능 (API 키 · SSH · SSL · CLI):**
  * **가변 필드 + 개별 마스킹 + 멀티라인:** 필요한 만큼 필드를 추가하고 각 필드마다 **비밀 마스킹(`•••`)**과 **줄바꿈 보존 멀티라인** 옵션을 독립 설정할 수 있습니다.
  * **드래그 앤 드롭 & 버튼 필드 순서 변경:** 드래그 핸들(`GripVertical`) 또는 `↑` / `↓` 버튼으로 입력 필드 순서를 자유롭게 정렬합니다.
  * **내장 시크릿 생성기:** 입력란에서 즉시 랜덤 비밀번호·토큰을 생성합니다 (`20자 기호 포함`, `16자 영숫자`, `32바이트 hex`, `UUID v4`).
  * **실행 스니펫 비밀값 마스킹:** API 토큰이 포함된 `curl`, `ssh` 명령어도 화면에서는 기본 마스킹(`snippetIsSecret`)되며, 눈으로 가린 상태 그대로 원클릭 복사가 가능합니다.
  * **원클릭 스마트 복사 & 키 파일 저장:** 마스킹을 풀지 않고 즉시 복사(`1.5초` 체크 피드백), 카드 단위 **`.env`**, **`Bearer <Token>`**, **`JSON`**, **`스니펫`** 복사, 멀티라인 SSH/SSL 키 **`.pem` / `.key` / `.crt` / `.pub`** 자동 확장자 파일 다운로드를 지원합니다.
  * **리스트 다중 키 복사 (`+N` 팝오버):** 컴팩트 리스트에서도 복사할 필드가 2개 이상이면 `+N` 팝오버로 모든 필드·`.env`·`Bearer`를 바로 복사할 수 있습니다.
  * **만료일 추적 (`D-30`):** SSL 인증서나 기간제 토큰의 만료일(`YYYY-MM-DD`)을 입력하면 `만료 · 임박 (D-30)` 뷰에서 놓치지 않고 관리합니다.
  * **항목 복제 (`CopyPlus`):** 잘 쓰지 않는 고정 프리셋 대신 기존 항목을 버튼 한 번으로 복제해 그룹·구조·태그를 그대로 재사용합니다.

* **보안 메모 특화 기능 (메모 · 체크리스트 · 북마크):**
  * **모듈형 메모 블록 조합:** 암호화된 **메모 본문**(선택적 **비밀 마스킹** 토글 지원), **체크리스트**, **링크 목록**(라벨 + URL 바로 열기/복사), **범용 상세 정보 필드**(키-값 쌍), **코드·스니펫 블록**을 필요에 따라 추가/제거할 수 있습니다.
  * **카드/상세 모달 인라인 체크 저장:** 수정 창을 열지 않고도 카드나 상세 보기 모달에서 체크리스트를 클릭하면 즉시 재암호화되어 D1에 저장됩니다.
  * **빠른 메모 입력 바:** `보안 메모` 뷰 상단에 1줄 빠른 메모 입력 바를 제공해 아이디어나 메모를 즉시 암호화 저장합니다.
  * **개별 메모 `.md` 다운로드:** 개별 메모를 표준 마크다운 파일로 깔끔하게 내려받을 수 있습니다.

### 2. 홈 그룹 대시보드, 통합 그룹화 & 스마트 내비게이션
* **홈 대시보드 (`HomeOverview`):** 항목이 많아져도 끝없는 스크롤 없이 한눈에 탐색할 수 있도록 클릭 가능한 5종 통계 카드(`전체`, `자격증명`, `보안 메모`, `즐겨찾기`, `만료 임박`), **그룹 디렉토리 그리드**(모노그램, 자격증명/메모 개수, 최근 수정 시각, 콘솔 링크, `+` 빠른 추가), **고정 즐겨찾기**를 기본 홈으로 제공합니다.
* **통합 그룹 + 조건부 자유 태그:** 서비스, 서버, 메모 폴더를 통합 **그룹**으로 정리하고, 필요할 때만 자유 **태그**를 붙여 필터링할 수 있습니다 (등록된 태그가 있을 때만 사이드바에 `태그` 섹션 표시).
* **클릭 가능한 홈 로고 & 금고 이름 변경:** 좌측 상단 **`[ShieldCheck + 금고 이름]`**을 클릭하면 언제든 홈으로 돌아옵니다. 금고 이름은 **설정 → 일반**에서 언제든 바꿀 수 있으며 D1(`vault_config.vault_title`)에 저장되어 사이드바, 잠금 화면, 브라우저 탭 제목에 즉시 반영됩니다.

### 3. `0ms` 실시간 검색, 정렬, 고정 헤더 리스트 & 모바일 최적화

![고정 헤더 리스트 상세 보기 및 통합 3탭 편집기](./assets/showcase-editor-ko.png)

* **`0ms` 로컬 다중 키워드 검색:** 잠금 해제 후 메모리 캐시에서 그룹명, 제목, 태그, URL, 필드 라벨·값, 체크리스트, 링크, 스니펫, 메모까지 지연 없이 검색하고 일치 텍스트를 하이라이트합니다. (마스킹된 비밀값은 원본 보기 전까지 화면에 노출하지 않습니다.)
* **5가지 정렬 지원 (자동 저장):** `기본순 (즐겨찾기)`, `최근 수정순`, `최근 생성순`, `이름순 (A-Z)`, `만료 임박순` 정렬을 지원하며 선택 상태를 유지합니다.
* **고정 헤더 테이블, 전체 일시 표기 & 상세 모달:** 리스트 스크롤 시 상단 제목줄(`<thead>`)이 항상 고정되며, `생성`과 `수정` 모두 `YYYY-MM-DD HH:mm` 전체 날짜·시간이 한 줄로 잘림 없이 출력됩니다. 행을 클릭하면 전체 내용을 편하게 열람·복사·체크할 수 있는 **상세 보기 모달**이 열립니다.
* **모바일 완벽 대응:** 좁은 화면에서는 드로어 사이드바(`< lg`), 터치 친화적 모바일 카드 리스트(`md:hidden`), 전체화면 시트 편집 모달(`< sm`)로 자동 전환됩니다.

### 4. 7개 언어 내장 & Graphite Light / Dark 듀얼 테마

![전용 설정 페이지 및 Zero-Knowledge 잠금 화면](./assets/showcase-settings-ko.png)

* **7개 언어 지원:** **영어(`en`, 기본값)**, **한국어(`ko`)**, **Español(`es`)**, **Deutsch(`de`)**, **Français(`fr`)**, **日本語(`ja`)**, **简体中文(`zh-CN`)**을 잠금 화면(초기 설정 전에도 가능)과 설정 페이지에서 즉시 바꿀 수 있습니다.
* **Graphite Light / Dark 테마 (Unslop 정밀 UI):** 불필요한 그라디언트·글로우·블러를 배제하고 1px 헤어라인, `IBM Plex Sans` + `Pretendard` + `JetBrains Mono`(`tabular-nums`), 첫 페인트 전 FOUC 방지 스크립트로 선명한 화면을 제공합니다. 잠금 화면, 상단 바, 설정 또는 단축키 `T`로 즉시 전환됩니다.

### 5. 데이터 백업, 복원 & 전 브라우저 통합 마이그레이션 (`설정` → `데이터 및 백업`)
* **암호화 JSON 백업 및 복원:** 암호문 상태 그대로 백업 파일(`.json`)을 다운로드하고 D1 배치 업서트(`ON CONFLICT(id) DO UPDATE`)로 안전하게 복원합니다.
* **브라우저 비밀번호 백업/복구 (`.csv`):** **Chrome · Edge · Brave · 네이버 웨일 · 삼성 인터넷 · Vivaldi · Opera · Arc · Firefox**에서 내보낸 비밀번호 CSV(`name, url, username, password, note`)를 암호화 저장하고, 필요 시 브라우저가 다시 읽을 수 있는 호환 CSV로 내보내 복구할 수 있습니다.
* **브라우저 즐겨찾기 백업/복구 (`bookmarks.html`):** **Chrome · Edge · Brave · Firefox · Safari · 네이버 웨일 · 삼성 인터넷 · Vivaldi · Opera · Arc** 표준 `bookmarks.html`을 불러와 **폴더 단위로 묶어 링크 노트(`#bookmark`)로 암호화 보관**하며, 언제든 폴더 구조가 보존된 `bookmarks.html`로 내보내 모든 브라우저에 복원합니다.
* **스마트 마크다운(`.md`) 가져오기 및 내보내기:** **`자동 판별` / `전체 자격증명` / `전체 보안 메모`** 파싱과 개별 배지 토글로 `.md` 문서를 일괄 이관하거나 표준 `.md` 파일로 내보냅니다.

---

## 🧩 하이브리드 브라우저 Auto-Fill 확장앱 (`extension/`)

외부 패키지 의존성이 전혀 없는(Zero-Dependency) 순수 Web Crypto 기반 Manifest V3 확장앱입니다. **Chrome · Brave · Edge · 네이버 웨일 · 삼성 인터넷(Windows PC) · Vivaldi · Opera · Arc** 및 **Firefox**(`manifest.firefox.json`)를 지원합니다.

### 주요 브라우저별 지원 현황 (비밀번호 · 즐겨찾기 · 확장앱)

| 브라우저 | 암호 `.csv` 백업·복구 | 즐겨찾기 `.html` 백업·복구 | Auto-Fill 확장앱 (`extension/`) |
| :--- | :---: | :---: | :---: |
| **Chrome · Brave · Arc · Vivaldi · Opera** | ✅ 지원 | ✅ 지원 | ✅ 압축해제 로드 / 스토어 (MV3) |
| **Microsoft Edge** | ✅ 지원 | ✅ 지원 | ✅ 압축해제 로드 / Edge Add-ons |
| **네이버 웨일 (Naver Whale)** | ✅ 지원 | ✅ 지원 | ✅ 압축해제 로드 / 웨일 스토어 |
| **삼성 인터넷 (Windows PC)** | ✅ 지원 | ✅ 지원 | ✅ Chromium MV3 호환 지원 |
| **삼성 인터넷 (Android 모바일)** | ✅ 내보내기·가져오기 | ✅ 북마크 HTML 지원 | ⚠️ 모바일 앱은 데스크톱 MV3 미지원 (웹 금고 원클릭 복사 권장) |
| **Mozilla Firefox** | ✅ 지원 | ✅ 지원 | ✅ `manifest.firefox.json` (`about:debugging`) |
| **Apple Safari** | — | ✅ 지원 | — (웹 금고 및 북마크 HTML 활용) |

### 보안과 안정성을 최우선으로 설계한 5가지 방어 원칙
* **최소 권한 `activeTab` 기본 동작:** 평소 웹서핑 중인 사이트에는 **스크립트를 단 1바이트도 주입하지 않습니다.** 사용자가 로그인 창 앞에서 **`채우기`** 클릭 또는 단축키(`Ctrl+Shift+L` / `⌘⇧L`)를 누른 **현재 탭 1개에 대해서만, 그 순간에만** 실행되어 타 사이트 화면 깨짐·DOM 탈취 위험이 0에 가깝습니다.
* **선택적 인라인 자동 아이콘 (`optional_host_permissions`):** 입력창 옆 심플한 화이트 자물쇠 아이콘을 원할 때만 확장앱 설정에서 스위치를 켜 `https://*/*` 권한을 부여하세요(내 금고 도메인 자동 제외 · SPA 로그인 전환 시 즉시 제거). 끄면 권한을 즉시 회수합니다.
* **웹 로그인 · API 분리 필터 및 키보드 흐름:** 팝업 상단 **`웹 로그인 / API·키 / 전체`** 탭, 전역 팝업 단축키(**`Alt+Shift+V`**), 켜고 끌 수 있는 빠른 채우기(**`Ctrl+Shift+L`**), 일치 개수 배지, **`↑↓ + Enter`** 실행, 포커스된 API 입력창 **`삽입(Insert)`**을 지원합니다.
* **실시간 2FA/TOTP · 브라우저 북마크 직접 동기화 · 저장 알림:** 순수 Web Crypto 기반 **실시간 6자리 TOTP 생성·복사·입력**, 선택 권한(`optional_permissions: ["bookmarks"]`) 기반 **브라우저 북마크 폴더 ↔ 금고 직접 백업/복구**, 확장앱 내 CSV 입출력, 로그인/비밀번호 변경 저장 프롬프트, **제외 사이트 목록**을 제공합니다.
* **메모리 전용 격리 세션 (`chrome.storage.session`):** `TRUSTED_CONTEXTS` 접근 제어로 웹페이지 스크립트의 접근을 원천 차단하며, 15분 무활동 알람(`chrome.alarms`), 잠금 버튼, 브라우저 종료 시 즉시 파기됩니다.
* **엄격한 피싱 차단 · 최상위 프레임 잠금:** `evil-github.com` 같은 유사 도메인을 철저히 차단하고(`new URL()` 호스트 검증), 제3자 숨겨진 `<iframe>`을 배제하며(`frameIds: [0]`), 비암호화 `http://`(localhost 제외)에서는 자동 채우기를 차단합니다. 또한 전체 금고가 아닌 사용자가 선택한 딱 1건만 페이지에 전달합니다.
* **공급망 무의존성 & 엄격한 서버 CORS:** 외부 npm 패키지 **0개**, 난독화·`eval`·원격 코드 로딩 **0%**, 그리고 금고 서버 API도 일반 웹사이트(`https://*`)의 CORS는 `403` 차단하고 오직 확장앱 오리진(`chrome-extension://`, `moz-extension://`)만 허용합니다.

### 브라우저별 설치 및 사용 방법
1. [`cf-vault-extension.zip`](https://github.com/klivekr/cf-vault/raw/main/downloads/cf-vault-extension.zip)을 내려받아 압축을 풀거나, 이 저장소를 클론해 `extension/` 폴더를 준비합니다.
2. 사용 중인 브라우저의 확장 프로그램 관리 창에서 **개발자 모드**를 켠 뒤 **`압축해제된 확장 프로그램을 로드합니다`** 로 `extension/` 폴더를 선택합니다:
   * **Chrome:** `chrome://extensions`
   * **Edge:** `edge://extensions`
   * **Brave:** `brave://extensions`
   * **네이버 웨일:** `whale://extensions`
   * **Vivaldi · Opera · Arc · 삼성 인터넷(PC):** `chrome://extensions` 또는 `opera://extensions`
   * **Firefox:** `manifest.firefox.json` 내용을 `manifest.json`으로 복사한 뒤 `about:debugging#/runtime/this-firefox` → **임시 부가 기능 로드** → `manifest.json` 선택
3. **연결 및 사용:**
   * 확장앱 아이콘 클릭 → 내 금고 주소(`https://my-vault.pages.dev` 등) 입력 및 **해당 금고 도메인 1개에 대한 권한만 허용** → 마스터 패스워드로 잠금 해제
   * 저장해 둔 사이트 로그인 화면에서 **`Ctrl+Shift+L` (`⌘⇧L`)** 또는 팝업의 **`채우기`** 클릭 *(원하면 확장앱 설정에서 **입력창 자동 아이콘** 켜기 가능)*

### 6. 키보드 단축키

| 단축키 | 동작 |
| :--- | :--- |
| `/` 또는 `⌘K` (`Ctrl+K`) | 검색창 즉시 포커스 |
| `Esc` | 검색어 초기화 및 포커스 해제 |
| `N` | 새 항목 추가 모달 열기 |
| `M` | 빠른 보안 메모 추가 모달 열기 |
| `T` | Graphite Dark / Light 테마 전환 |

---

## ⚡ 빠른 시작: Cloudflare 무료 계정으로 3단계 구축

이 저장소는 낡은 의존성 문제 없이 항상 최신 코드로 배포할 수 있도록 **자율 실행형 블루프린트**만 담고 있습니다. 아래 3단계만으로 내 Cloudflare 계정에 바로 띄울 수 있습니다.

### Step 1. 무료 Cloudflare API 토큰 발급 및 `.env` 설정

1. Cloudflare 계정이 없다면 https://dash.cloudflare.com 에서 무료 계정을 만듭니다.
2. 한국어 템플릿 파일을 복사하여 `.env` 파일을 생성합니다:
   ```bash
   cp .env.sample.ko .env
   ```
3. **Cloudflare 대시보드 → Workers & Pages** 우측 사이드바에서 **Account ID**를 복사하고, https://dash.cloudflare.com/profile/api-tokens → **Create Custom Token**에서 아래 권한으로 토큰을 생성합니다:
   * **필수 권한:**
     * `Account` | `D1` | `Edit`
     * `Account` | `Cloudflare Pages` | `Edit`
     * `Account` | `Account Settings` | `Read`
   * **선택 권한 (커스텀 도메인 자동 연결 시):**
     * `Zone` | `Zone` | `Read`
     * `Zone` | `DNS` | `Edit`
4. `.env` 파일을 작성합니다 (도메인이 없다면 `CUSTOM_DOMAIN`을 비워 두세요 — 무료 `*.pages.dev` 주소가 자동 부여됩니다):
   ```env
   CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
   CLOUDFLARE_API_TOKEN=your_cloudflare_api_token

   # 선택 설정
   APP_TITLE="My Vault"
   PAGES_PROJECT_NAME=my-vault
   D1_DATABASE_NAME=my-vault-db
   CUSTOM_DOMAIN=
   ```

### Step 2. AI 에이전트에게 구축·배포 지시

프로젝트 루트에 `SPEC.ko.md`와 `.env` 파일만 준비된 상태에서 AI 코딩 에이전트(`agy`, Claude Code, Cursor 등)에게 아래 문장을 입력하세요:

```text
SPEC.ko.md를 읽고 지시된 대로 구축 및 배포까지 완료해 줘.
```

에이전트가 자동으로 다음을 순서대로 처리합니다:
1. `.gitignore` 구성 및 `.env`·민감 파일 노출 원천 차단
2. Cloudflare D1 데이터베이스 생성 및 원격/로컬 스키마(`schema.sql`) 적용
3. React + Tailwind 프론트엔드 및 Hono Pages Functions 백엔드 코드 생성·빌드 검증
4. Cloudflare Pages 프로젝트 생성, 배포, 랜덤 `JWT_SECRET` 시크릿 등록 및 재배포
5. (`CUSTOM_DOMAIN` 설정 시) 커스텀 도메인 및 DNS CNAME 자동 바인딩
6. 배포 완료 후 `/api/vault/status` API 응답(`curl`) 검증 및 최종 접속 주소 안내

### Step 3. 마스터 패스워드 설정 후 바로 사용

안내받은 URL(`https://<your-project>.pages.dev` 또는 커스텀 도메인)로 접속해 잠금 화면에서 원하는 언어와 테마를 고르고 **마스터 패스워드**를 최초 1회 설정하면 즉시 사용할 수 있습니다.

> ⚠️ **보안 유의사항:** 완전한 Zero-Knowledge 구조이므로 **마스터 패스워드를 분실하면 서버 관리자나 Cloudflare조차 데이터를 복구할 수 없습니다.** 마스터 패스워드는 반드시 오프라인의 안전한 곳에 별도 보관하시고, 설정 메뉴에서 주기적으로 암호화 JSON 백업을 내려받으시기 바랍니다.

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
│   ├── preview.png                  # 영문 히어로 쇼케이스 배너 (홈 + 모바일)
│   ├── preview-ko.png               # 한국어 히어로 쇼케이스 배너 (홈 + 모바일)
│   ├── showcase-workspace-ko.png    # Light 자격증명 + Dark 보안 메모 쇼케이스
│   ├── showcase-editor-ko.png       # 리스트 상세 보기 + 통합 3탭 편집기 쇼케이스
│   ├── showcase-settings-ko.png     # 전용 설정 + 잠금 화면 쇼케이스
│   ├── showcase-*-en.png            # 영문 쇼케이스 배너
│   └── screenshots/{en,ko}/         # 웹페이지·문서 재활용용 개별 원본 스크린샷 (01~09)
├── extension/                       # 무의존성 하이브리드 MV3 Auto-Fill 확장앱 (Chrome·Edge·Brave·웨일·삼성PC·Firefox)
├── downloads/                       # 바로 압축 해제해 설치할 수 있는 cf-vault-extension.zip 패키징 파일
├── .env.sample                      # Cloudflare 환경변수 설정 템플릿 (영문)
├── .env.sample.ko                   # Cloudflare 환경변수 설정 템플릿 (한국어)
├── .gitignore                       # 민감 파일(.env, .dev.vars 등) 및 빌드 산출물 제외 설정
├── README.md                        # 영문 안내 문서
├── README.ko.md                     # 한국어 안내 문서
├── SPEC.md                          # AI 에이전트 자율 구현 및 배포 명세서 (영문)
└── SPEC.ko.md                       # AI 에이전트 자율 구현 및 배포 명세서 (한국어)
```

## 🐛 오류 제보 및 개선 요청

사용 중 버그를 발견하거나 기능을 제안하고 싶다면 [GitHub 이슈 제보 양식](https://github.com/klivekr/cf-vault/issues/new/choose)으로 접수해 주세요. *(공개 이슈에는 마스터 패스워드, `.env` 키, JWT, 복호화된 백업 데이터를 절대 포함하지 마세요.)*

## 📄 License

MIT License
