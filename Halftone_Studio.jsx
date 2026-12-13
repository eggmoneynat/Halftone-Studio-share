/*  Halftone Studio v02 (LDEP 룩디벨롭 세트 첫 번째) — After Effects 스크립트
    Halftone Studio 페이지(halftone-studio.html, 직원 링크 https://eggmoneynat.github.io/Halftone-Studio-share/)에서 맞춘 값을 그대로 AE에 옮긴다.

    사용법
      1. 테스트 페이지에서 값을 맞추고 "AE 값 복사".
      2. AE에서 원본 레이어 하나 선택 → File > Scripts > Run Script File… → 이 파일.
      3. 창에 붙여넣고 "만들기". (비워 두면 기본값)
      → 원본 위에 "HALFTONE <원본 이름>" 레이어가 생기고, 아래 이펙트가 같은 순서·같은 값으로 들어간다.

    구성 (페이지의 "3단 구성" 체크 = structure: 3)
      2단 (기본): 원본 / HALFTONE 사본 (컬러 + 텍스처 이펙트를 한 레이어에)
      3단:        원본 / HALFTONE 프리컴프 [ TEXTURE 조정 레이어 (Transform → Ball → Transform → Unmult → …)
                                             COLOR 사본 (Tint → Levels → Fast Box Blur) ]
                  컬러와 텍스처를 레이어로 나눠 따로 끄고 켜거나 텍스처만 바꿔 끼우기 좋다. 결과는 2단과 같다.

    이펙트 (AE 2026 번들):
      ① Tint → ② Levels → ③ Unmult → ④ Fast Box Blur
      → [각도 > 0: Transform(회전, Scale 100%)] → ⑤ CC Ball Action → [Transform(되돌림)]
      → ⑥ Fast Box Blur + Levels(Alpha)  (밝기→점 크기, 선택)
      → ⑦ Fill (점 색, 선택)
      레이어 모드·불투명도 = 페이지의 ⑧ 합성 값.
*/
(function Halftone_Studio() {

    var DEFAULT = {
        tint: { on: true, amount: 100 },
        levels: { on: true, inputBlack: 160, inputWhite: 255, gamma: 1, outputBlack: 0, outputWhite: 255 },
        unmult: { on: true },
        blur: { on: true, radius: 31, iterations: 3, dimensions: 1, repeatEdge: true },
        ball: { on: true, gridSpacing: 3, ballSize: 30, angle: 45 },
        sizeByTone: { on: false, radius: 4, iterations: 3, alphaInputBlack: 90, alphaInputWhite: 140 },
        fill: { on: false, color: "#ffffff" },
        composite: { mode: "Normal", opacity: 100 },
        structure: 2
    };

    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) { alert("Halftone Studio: 컴프를 열고 레이어를 하나 선택하세요."); return; }
    if (comp.selectedLayers.length !== 1) { alert("Halftone Studio: 레이어를 하나만 선택하세요."); return; }
    var src = comp.selectedLayers[0];
    if (!(src instanceof AVLayer) || src.adjustmentLayer || src.nullLayer) { alert("Halftone Studio: 영상·이미지·프리컴프 레이어를 선택하세요."); return; }

    // ---------- 값 받기 ----------
    var w = new Window("dialog", "Halftone Studio");
    w.alignChildren = "fill";
    w.add("statictext", undefined, "테스트 페이지에서 복사한 값을 붙여넣으세요. 비워 두면 기본값.");
    var box = w.add("edittext", [0, 0, 460, 160], "", { multiline: true, scrolling: true });
    var g = w.add("group"); g.alignment = "right";
    g.add("button", undefined, "취소", { name: "cancel" });
    g.add("button", undefined, "만들기", { name: "ok" });
    if (w.show() !== 1) return;

    var S = DEFAULT;
    var txt = box.text.replace(/^\s+|\s+$/g, "");
    if (txt) {
        try { S = eval("(" + txt + ")"); }
        catch (e) { alert("Halftone Studio: 붙여넣은 값을 읽지 못했습니다.\n" + e.toString()); return; }
        if (!S || S.ldep !== "halftone") { alert("Halftone Studio: Halftone Studio 페이지에서 복사한 값이 아닙니다."); return; }
        for (var k in DEFAULT) if (!S[k]) S[k] = DEFAULT[k];
    }

    // ---------- 컴프 크기 환산 ----------
    // 페이지는 올린 이미지 크기(imageSize)로 계산한다. Comp size(compSize)가 다르면 px 단위 값을 그 비율로 바꿔
    // 화면 대비 같은 룩이 되게 한다 (이미지를 컴프에 가득 채운다고 봄). Ball Size·Levels 등 비율 값은 그대로.
    var K = 1;
    if (S.imageSize && S.compSize && S.imageSize.width > 0 && S.imageSize.height > 0)
        K = Math.max(S.compSize.width / S.imageSize.width, S.compSize.height / S.imageSize.height);
    // 환산한 값은 소수점 반올림 (사용자 요청). 점 간격(px) = Grid Spacing × 2 + 2 이므로 간격을 K배 한 뒤 Grid Spacing으로 되돌린다
    var GRID = Math.max(1, Math.round(((2 * Math.round(S.ball.gridSpacing) + 2) * K - 2) / 2));

    // ---------- 도우미 ----------
    function addFx(layer, matchName, name) {
        var fx = layer.property("ADBE Effect Parade").addProperty(matchName);
        if (!fx) throw new Error(matchName + " 이펙트를 추가하지 못함");
        if (name) fx.name = name;
        return fx;
    }
    function p(fx, name) {
        var prop = fx.property(name);
        if (!prop) throw new Error(fx.name + ": \"" + name + "\" 항목을 찾지 못함");
        return prop;
    }
    function setv(fx, name, v) { p(fx, name).setValue(v); }
    // Levels 값 단위: 새로 넣은 Levels의 Input White 기본값으로 판단 (1.0이면 0~1, 255면 0~255)
    function levScale(fx, whiteName) { return p(fx, whiteName).value > 1.5 ? 1 : 1 / 255; }
    function hexToRGB(h) { h = String(h).replace("#", ""); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255, 1]; }
    function addBoxBlur(layer, name, radius, iterations, dims, repeatEdge) {
        var b = addFx(layer, "ADBE Box Blur2", name);
        setv(b, "Blur Radius", radius);
        setv(b, "Iterations", iterations);
        setv(b, "Blur Dimensions", dims || 1);
        setv(b, "Repeat Edge Pixels", repeatEdge ? 1 : 0);
        return b;
    }
    var MODES = { "Normal": BlendingMode.NORMAL, "Add": BlendingMode.ADD, "Screen": BlendingMode.SCREEN,
                  "Multiply": BlendingMode.MULTIPLY, "Overlay": BlendingMode.OVERLAY, "Soft Light": BlendingMode.SOFT_LIGHT };

    app.beginUndoGroup("Halftone Studio");
    var L, P, C, T;   // L = 원본 위에 놓이는 결과 레이어, P = 3단의 프리컴프, C = 컬러 이펙트 레이어, T = 텍스처 이펙트 레이어
    try {
        var baseName = "HALFTONE " + src.name.substr(0, 20);
        L = src.duplicate();
        L.name = baseName;
        L.label = 9;
        L.moveBefore(src);
        // 원본 레이어에 이미 있던 이펙트는 그대로 두고 그 뒤에 쌓는다 (원본과 같은 그림에서 시작)
        C = L; T = L;
        // 가장자리 여백 방지용 확장 폭 (아래 Edge Extend 참고)
        var margin = S.ball.on ? (2 * GRID + 2) * 2 + 4 : 0;
        if (S.structure == 3) {
            // 사본을 프리컴프로 (위치·이펙트 그대로 안으로) → 안에 COLOR 사본 + TEXTURE 조정 레이어
            var idx = L.index;
            P = comp.layers.precompose([idx], baseName, true);
            L = comp.layer(idx);
            L.label = 9;
            C = P.layer(1);
            if (margin) {
                // 프리컴프를 사방 margin만큼 키워 텍스처가 프레임 밖까지 그려지게 (보이는 위치는 그대로)
                P.width = P.width + 2 * margin; P.height = P.height + 2 * margin;
                var cp = C.property("ADBE Transform Group").property("ADBE Position");
                var cv = cp.value; cp.setValue([cv[0] + margin, cv[1] + margin]);
                L.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([P.width / 2, P.height / 2]);
            }
            C.name = "COLOR " + src.name.substr(0, 20);
            C.label = 9;
            T = P.layers.addSolid([1, 1, 1], "TEXTURE", P.width, P.height, P.pixelAspect, P.duration);
            T.adjustmentLayer = true;
            T.label = 2;
        }

        if (S.tint.on) {
            var t = addFx(C, "ADBE Tint", "① Tint");
            setv(t, "Amount to Tint", S.tint.amount);
        }
        if (S.levels.on) {
            var lv = addFx(C, "ADBE Easy Levels2", "② Levels");
            var sc = levScale(lv, "Input White");
            setv(lv, "Input Black", S.levels.inputBlack * sc);
            setv(lv, "Input White", S.levels.inputWhite * sc);
            setv(lv, "Gamma", S.levels.gamma);
            setv(lv, "Output Black", S.levels.outputBlack * sc);
            setv(lv, "Output White", S.levels.outputWhite * sc);
        }
        if (S.blur.on) addBoxBlur(C, "④ Fast Box Blur", (K == 1 ? S.blur.radius : Math.round(S.blur.radius * K)), S.blur.iterations, S.blur.dimensions, S.blur.repeatEdge);

        if (S.ball.on) {
            var ang = S.ball.angle || 0;
            // CC Ball Action은 레이어 안에 다 들어가는 칸에만 점을 그려서 프레임 가장자리에 점 하나 간격 미만의 여백이 생긴다
            // (45°면 더 커짐). Motion Tile(Mirror Edges)로 가장자리를 점 2~3개만큼 밖으로 늘려 여백을 프레임 밖으로 민다.
            var ex = addFx(C, "ADBE Tile", "⑤· Edge Extend");
            setv(ex, "Output Width", 100 * (C.width + 2 * margin) / C.width);
            setv(ex, "Output Height", 100 * (C.height + 2 * margin) / C.height);
            setv(ex, "Mirror Edges", 1);
            if (ang) {
                var t1 = addFx(T, "ADBE Geometry2", "⑤a Screen In");
                setv(t1, "ADBE Geometry2-0011", 1);      // Uniform Scale
                setv(t1, "ADBE Geometry2-0003", 100);    // Scale 100% (축소하지 않음, 2026-12-13 사용자 확인)
                setv(t1, "ADBE Geometry2-0007", ang);    // Rotation
            }
            var ba = addFx(T, "CC Ball Action", "⑤ CC Ball Action");
            // AE 실측: 점 간격(px) = Grid Spacing × 2 + 2 (정수만)
            setv(ba, "Grid Spacing", GRID);   // 컴프 크기 환산 포함
            setv(ba, "Ball Size", S.ball.ballSize);
            // 기본 Shading은 -75(입체 공). 페이지는 평평한 점이라 0으로 맞춤
            setv(ba, "CC Ball Action-0010", S.ball.shading == null ? 0 : S.ball.shading);
            if (ang) {
                var t2 = addFx(T, "ADBE Geometry2", "⑤b Screen Out");
                setv(t2, "ADBE Geometry2-0011", 1);
                setv(t2, "ADBE Geometry2-0003", 100);
                setv(t2, "ADBE Geometry2-0007", -ang);
            }
        }
        // Unmult는 Ball Action 뒤에: CC Ball Action은 반투명한 칸에 공을 그리지 않는다.
        // (Tint→Levels→Blur→Ball→Unmult는 Tint→Levels→Unmult→Blur→Ball과 같은 결과)
        if (S.unmult.on) addFx(T, "ADBE Unmult", "③ Unmult");
        if (S.sizeByTone.on) {
            addBoxBlur(T, "⑥ Dot Blur", (K == 1 ? S.sizeByTone.radius : Math.round(S.sizeByTone.radius * K)), S.sizeByTone.iterations, 1, false);
            var al = addFx(T, "ADBE Easy Levels2", "⑥ Dot Size (Alpha)");
            setv(al, "Channel:", 5); // Alpha
            var asc = levScale(al, "Alpha Input White");
            setv(al, "Alpha Input Black", S.sizeByTone.alphaInputBlack * asc);
            setv(al, "Alpha Input White", S.sizeByTone.alphaInputWhite * asc);
        }
        if (S.fill.on) {
            var f = addFx(T, "ADBE Fill", "⑦ Fill");
            setv(f, "Color", hexToRGB(S.fill.color));
        }

        L.blendingMode = MODES[S.composite.mode] || BlendingMode.NORMAL;
        L.property("ADBE Transform Group").property("ADBE Opacity").setValue(S.composite.opacity);
        src.selected = false;
        L.selected = true;
        // 페이지 계산 조건과 AE가 다르면 결과가 달라질 수 있으므로 완료 뒤 한 번에 알려 준다
        var notes = [];
        try {
            var wsNow = String(app.project.workingSpace || "None");
            var wsPage = S.workingSpace || "Rec.709 Gamma 2.4";
            if (wsNow.toLowerCase().indexOf(wsPage === "None" ? "none" : "2.4") < 0 && !(wsPage === "None" && (wsNow === "" || /srgb/i.test(wsNow))))
                notes.push("작업 색 공간: 프로젝트 \"" + wsNow + "\", 페이지 \"" + wsPage + "\" → 밝기가 조금 다를 수 있습니다.");
        } catch (e3) {}
        if (S.compSize && (S.compSize.width != comp.width || S.compSize.height != comp.height))
            notes.push("컴프 크기: AE " + comp.width + "×" + comp.height + ", 페이지 " + S.compSize.width + "×" + S.compSize.height +
                       " → 점 간격·블러 크기가 화면 대비 다르게 보입니다. 페이지의 Comp size를 맞춰 주세요.");
        var sc = src.property("ADBE Transform Group").property("ADBE Scale").value;
        if (src.width != comp.width || src.height != comp.height || Math.abs(sc[0] - 100) > 0.01 || Math.abs(sc[1] - 100) > 0.01)
            notes.push("원본 레이어가 컴프와 크기가 다르거나 Scale이 100%가 아닙니다 (" + src.width + "×" + src.height + ", Scale " +
                       Math.round(sc[0]) + "%). 이펙트는 레이어 원래 크기로 계산되므로 점 크기가 페이지와 다를 수 있습니다.");
        if (notes.length) alert("Halftone Studio: 완료.\n\n참고\n- " + notes.join("\n- "));
    } catch (e) {
        try { if (L) L.remove(); } catch (e2) {}
        try { if (P) P.remove(); } catch (e4) {}
        alert("Halftone Studio: " + e.toString() + "\n\n만들던 레이어는 지웠습니다. 원본은 그대로입니다.");
    }
    app.endUndoGroup();
})();
