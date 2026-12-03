# 요가실 예약 (한림대학교 사생위원회)

React + Vite + TypeScript + Supabase로 만든 요가실 예약 사이트입니다.

- `/` 예약 페이지
- `/admin` 관리자 페이지 (예약 목록, 학생증 확인, 예약 취소, 휴관일 관리)

`.env`가 없으면 **미리보기 모드**(가짜 데이터)로 실행되므로, DB 연결 전에도 화면을 바로 확인할 수 있습니다.

## 실행

```bash
npm install
npm run dev
```

## Supabase 연결 순서

1. Supabase에서 새 프로젝트를 만듭니다.
2. **SQL Editor**에 `supabase/schema.sql` 전체를 붙여넣고 Run 합니다.
   - 테이블, 보안 규칙(RLS), 예약 함수, 비공개 Storage 버킷(`id-cards`)이 한 번에 만들어집니다.
3. **Authentication > Users > Add user**로 관리자 계정(이메일/비밀번호)을 만들고, SQL Editor에서 아래를 실행합니다.
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = '관리자이메일@example.com';
   ```
4. **Authentication > Sign In / Providers**에서 `Allow new users to sign up`을 꺼 두면 더 안전합니다.
   (켜져 있어도 admins 테이블에 없는 계정은 아무 데이터도 볼 수 없습니다.)
5. `.env.example`을 복사해 `.env`를 만들고 URL과 anon(publishable) 키를 넣습니다.
6. Netlify 배포 시 같은 두 값을 Site settings > Environment variables에 넣습니다.
   SPA 라우팅용 `public/_redirects`가 포함돼 있습니다.

## 보안 구조 (기존 사이트와 달라진 점)

| | 기존 (Apps Script) | 새 버전 (Supabase) |
|---|---|---|
| 예약 데이터 조회 | 스크립트 URL만 알면 누구나 호출 가능 | 방문자는 테이블 접근 자체가 차단됨 (RLS + 권한 회수) |
| 방문자가 받는 정보 | 응답 내용 그대로 | 찬 시간대 이름, 휴관 사유, 날짜별 예약 개수만 |
| 학생증 사진 | 데이터 URL(base64)로 그대로 전송/저장 | 비공개 버킷, 방문자는 업로드만 가능 (목록/다운로드/덮어쓰기 불가) |
| 사진 열람 | - | 관리자만, 60초짜리 임시 링크로 |
| 규칙 검증 | 브라우저에서만 | DB 함수에서 다시 검증 (지난 날짜, 주말, 휴관일, 지난 시간, 형식, 동시 신청 중복) |
| 관리자 | 구글 시트 공유 | Supabase 로그인 + `admins` 테이블에 등록된 계정만 |

## 시간대·인원 바꾸기

- 시간대: `src/lib/config.ts`의 `SLOTS`와 `supabase/schema.sql`의 `yoga_slots()`를 **같이** 바꾼 뒤 SQL을 다시 실행합니다.
- 최대 인원: `MAX_PEOPLE`과 SQL의 `total_renters between 1 and 20`을 같이 바꿉니다.
