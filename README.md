# 우리동네 카페 — OUR TABLE

> **사진으로 고르고, 편하게 주문하세요.**  
> 테이블 태블릿(손님용)과 카운터 PC(직원·관리자용)가 실시간으로 연동되는 동네 카페 주문·관리 웹앱입니다.

---

## 1. 프로젝트 소개

**OUR TABLE(우리동네 카페)**은 어르신부터 모든 연령대의 손님이 큰 메뉴 사진과 직관적인 버튼으로 쉽게 주문할 수 있고, 카운터 직원과 사장님은 결제 확인·제조 상태·메뉴·테이블·매출 통계를 실시간으로 관리할 수 있는 웹 애플리케이션입니다.

- **선결제 후제조 원칙**: 카운터에서 실제 결제가 확인(`결제 확인`)된 주문만 제조를 시작할 수 있습니다.
- **화면 분리 구조**: 손님용(`/customer/`)과 주인장용(`/owner/`) 진입점을 독립적으로 분리해 운영 안전성을 높였습니다.
- **미리보기 모드 기본 내장**: 별도의 서버나 Firebase 비밀키 없이도 브라우저 `localStorage` + `BroadcastChannel`을 통해 두 탭 간 실시간 동기화를 바로 체험할 수 있습니다.

---

## 2. 전체 폴더 및 파일 구조

```text
Local_Coffee/
├── public/
│   ├── customer/                  # 손님용 테이블 태블릿 웹앱 (A01~A05)
│   │   ├── index.html
│   │   ├── style.css
│   │   └── app.js
│   ├── owner/                     # 주인장·직원용 카운터/관리자 웹앱 (T01~T08)
│   │   ├── index.html
│   │   ├── style.css
│   │   └── app.js
│   ├── shared/                    # 공통 상수, Firebase 설정, API 레이어
│   │   ├── constants.js
│   │   ├── firebase-config.js
│   │   └── api.js
│   └── assets/
│       └── images/                # 메뉴 SVG 일러스트 이미지 8종
├── .env.example                   # 환경변수 예시 파일 (실제 비밀키 제외)
├── .gitignore                     # 민감정보 및 임시 파일 제외 규칙
├── firebase.json                  # Firebase Hosting 및 Firestore 설정
├── firestore.rules                # Firestore 기본 거부 및 역할별 보안 규칙
├── firestore.indexes.json         # Firestore 복합 쿼리 인덱스
├── 동네커피_Our_Table_PRD_v1.2.md # 서비스 기획 및 기술 설계 PRD
└── README.md
```

---

## 3. 화면 접속 경로

- **손님용 화면**: `public/customer/index.html` (배포 시 `/customer/`)
- **주인장용 화면**: `public/owner/index.html` (배포 시 `/owner/`)

---

## 4. 주요 기능

### 손님용 테이블 태블릿 (`A01` ~ `A05`)
- **기기 등록 및 세션 확인**: 테이블별 1회성 등록 코드로 기기 연결 (예: `1003`), 미등록·세션 종료 시 직원 호출 안내
- **사진 중심 메뉴판 (`A01`)**: 카테고리 필터, 큰 사진·가격, 품절 오버레이, 하단 고정 장바구니 바
- **메뉴 상세 (`A02`)**: 필수 온도(`HOT`/`ICE`) 및 추가 옵션 선택, 큰 수량 조절 버튼(`+`/`-`)
- **주문 확인 (`A03`)**: 수정/삭제, 총액 확인, 카운터 결제 안내, 중복 주문 방지(`requestKey`)
- **주문 진행 및 추가 주문 (`A04`, `A05`)**: 결제 대기 → 제조 대기 → 만드는 중 → 수령 대기 → 수령 완료 실시간 표시, 별도 추가 주문

### 주인장·직원용 카운터/관리자 (`T01` ~ `T08`)
- **역할별 로그인 (`T01`)**: 관리자(`admin`)와 직원(`staff`) 권한 분리
- **실시간 주문 관리 (`T02`, `T03`)**: 신규 주문 알림음, 결제 확인, 제조 시작/완료, 수령 완료, 주문 상세·취소(사유 필수)·외부 환불 확인
- **메뉴 관리 (`T04`)**: 직원/관리자 품절 토글, 관리자 메뉴 추가·수정·삭제(손님 화면 즉시 연동)
- **테이블 관리 (`T05`)**: 세션 열기/종료/예외 강제 종료, 기기 코드 재발급, 관리자 테이블 추가·삭제
- **주문 이력 및 Excel (`T06`)**: 기간·테이블·상태 필터 조회 및 `.xlsx` 다운로드(3개 시트: 주문 목록, 메뉴 상세, 기간별 통계)
- **설정 및 대시보드 (`T07`, `T08`)**: 영업 중/종료 전환, 감사 로그(`Audit Logs`), 오늘 주문·결제확인액·인기 메뉴 통계

---

## 5. 사용 기술

- **Frontend**: HTML5, CSS3 (Warm Cream Brown 디자인 시스템), Vanilla JavaScript (ES6+)
- **실시간 동기화 (미리보기 모드)**: `localStorage` + `BroadcastChannel` + `Web Audio API`
- **Excel 내보내기**: SheetJS (`xlsx`) + 오프라인 CSV 폴백
- **Backend / Infra (운영 연동 규격)**: Firebase Hosting, Cloud Firestore, Firebase Authentication, Cloud Functions

---

## 6. 로컬 실행 방법

별도 빌드나 서버 설치 없이 바로 실행할 수 있습니다.

1. 브라우저에서 두 파일을 각각 새 탭으로 엽니다.
   - 손님용: `public/customer/index.html`
   - 주인장용: `public/owner/index.html`
2. 손님 화면에서 **`미리보기: 03번 테이블로 바로 연결 (코드 1003)`**을 클릭합니다.
3. 주인장 화면에서 **`Google 로그인 · 관리자 (김사장)`** 또는 **`직원 (이직원)`**으로 로그인합니다.
4. 손님 탭에서 메뉴를 주문하면 주인장 탭에 즉시 나타나며, 결제 확인 → 제조 시작 → 제조 완료 → 수령 완료 흐름이 양쪽 탭에 실시간 반영됩니다.

---

## 7. Firebase 연결 및 환경설정 방법

실제 운영 환경(Firebase)과 연결하려면 다음을 설정합니다.

1. [Firebase 콘솔](https://console.firebase.google.com/)에서 프로젝트를 생성하고 **Authentication(Google 로그인)**, **Cloud Firestore**, **Hosting**을 활성화합니다.
2. `public/shared/firebase-config.js` 파일의 `FIREBASE_CONFIG`에 프로젝트의 공개 웹 앱 설정값을 입력합니다.
3. `.env.example`을 참고해 서버(Cloud Functions)용 `.env` 파일을 작성합니다. (`.env`는 `.gitignore`에 포함되어 GitHub에 올라가지 않습니다.)
4. `firestore.rules` 및 `firestore.indexes.json`을 프로젝트에 적용해 관리자 인증 및 데이터 접근 규칙을 유지합니다.

---

## 8. 향후 배포 방법

Firebase CLI가 설치된 환경에서 프로젝트 루트(`Local_Coffee/`)에서 아래 명령어를 실행합니다.

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

배포가 완료되면 아래 경로로 접속할 수 있습니다.
- 손님용: `https://<프로젝트-도메인>/customer/`
- 주인장용: `https://<프로젝트-도메인>/owner/`
