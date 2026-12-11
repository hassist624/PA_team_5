#!/bin/bash
cd "$(dirname "$0")"
PORT=5500
echo "========================================"
echo " 5조 로컬 서버 (학생/교수/관리자 화면)"
echo " http://localhost:$PORT/login.html"
echo " 학생화면: http://localhost:$PORT/a.html"
echo " 교수화면: http://localhost:$PORT/b.html"
echo " 관리자화면: http://localhost:$PORT/index.html"
echo " 종료: Control+C"
echo "========================================"
# macOS 기본 Python — 추가 설치 없음
if command -v python3 >/dev/null 2>&1; then
  open "http://localhost:$PORT/login.html" 2>/dev/null || true
  python3 -m http.server "$PORT"
else
  echo "python3가 없습니다. 브라우저에서 파일을 직접 열면 A/B 동기화가 안 될 수 있습니다."
  open "login.html"
fi
