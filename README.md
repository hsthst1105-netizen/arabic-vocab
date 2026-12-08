# 아랍어 단어장

폰에서 쓰는 아랍어 단어장 웹앱. 빌드 없이 정적 파일만 있으면 됩니다.

- 처음 단어: `words.js` (아랍어_단어장.xlsx 36개)
- 앱에서 추가·수정·삭제한 단어는 **그 폰의 브라우저에 저장**됩니다 (서버 없음).
  폰을 바꾸거나 브라우저 데이터를 지우기 전에 메뉴 → **백업 파일 저장**.
- 검색: 아랍어(모음 부호 없이 쳐도 찾음) · 뜻 · 발음 · 메모 · 번호
- 메뉴: 정렬 / 엑셀(CSV) 내보내기 / 백업·CSV 불러오기
- 눈 아이콘: 암기 모드 (카드 섞어서 넘기기, 검색 중이면 검색 결과만)

**App:** https://hsthst1105-netizen.github.io/arabic-vocab/
폰에서 열고 → 브라우저 메뉴 → 홈 화면에 추가 / 앱 설치.

## 배포 (GitHub Pages)
Settings → Pages → Source `Deploy from a branch` → Branch `main` / `/ (root)` → Save.
1~2분 뒤 위 주소에서 열립니다. 이후 `main`에 푸시하면 자동 반영.

## 배포 (Cloudflare Pages, 선택)
1. dash.cloudflare.com → Workers & Pages → Create → Pages → Connect to Git → `arabic-vocab`
2. Production branch `main` · Framework preset `None` · Build command 비움 · Build output directory `/`
3. Save and Deploy → `https://<이름>.pages.dev`

## 폰 홈 화면에 추가
- 아이폰(Safari): 공유 버튼 → 홈 화면에 추가
- 안드로이드(Chrome): ⋮ → 홈 화면에 추가 / 앱 설치

## 로컬에서 보기
```
python3 -m http.server 8000
```
→ http://localhost:8000
