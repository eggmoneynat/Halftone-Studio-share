# Halftone Studio (share)

이미지의 밝은 영역에만 하프톤을 얹는 룩을 브라우저에서 맞추고, 같은 값으로 After Effects 이펙트 스택을 만드는 도구.

- 링크: https://eggmoneynat.github.io/Halftone-Studio-share/ (Chrome 권장)
- 공정 (AE 2026 번들 이펙트): Tint → Levels → Unmult → Fast Box Blur → CC Ball Action (+ 선택: 밝기→점 크기, Fill) → 원본 위 합성
- 사용법: 이미지를 올리고 값을 맞춘 뒤 "AE 값 복사" → AE에서 원본 레이어 선택 → `Halftone_Studio.jsx` 실행 → 붙여넣기
- 이미지는 브라우저 안에서만 처리되고, 어디로도 올라가지 않습니다.

이 저장소는 직원 공유용(-share) 배포본입니다. 원본(-local)은 비공개 작업 저장소에서 관리하며, 수정은 그쪽에서 한 뒤 여기로 반영합니다.
