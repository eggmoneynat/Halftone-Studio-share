/*  Halftone Studio v02 (LDEP 룩디벨롭 세트 첫 번째) — After Effects 스크립트
    Halftone Studio 페이지(halftone-studio.html, 직원 링크 https://eggmoneynat.github.io/Halftone-Studio-share/)에서 맞춘 값을 그대로 AE에 옮긴다.

    사용법
      1. 테스트 페이지에서 값을 맞추고 "AE 값 복사".
      2. AE에서 원본 레이어 하나 선택 → File > Scripts > Run Script File… → 이 파일.
      3. 창에 붙여넣고 "만들기". (비워 두면 기본값)
      → 원본 위에 "HALFTONE <원본 이름>" 레이어가 생기고, 아래 이펙트가 같은 순서·같은 값으로 들어간다.

    이펙트 (AE 2026 번들):
      ① Tint → ② Levels → ③ Unmult → ④ Fast Box Blur
      → [각도 > 0: Transform(축소·회전)] → ⑤ CC Ball Action → [Transform(되돌림)]
      → ⑥ Fast Box Blur + Levels(Alpha)  (밝기→점 크기, 선택)
      → ⑦ Fill (점 색, 선택)
      레이어 모드·불투명도 = 페이지의 ⑧ 합성 값.
*/
(function Halftone_Studio() {
    var SHRINK = 55; // %, 망점 각도용 (테스트 페이지와 같게)

    var DEFAULT = {
        tint: { on: true, amount: 100 },
        levels: { on: true, inputBlack: 160, inputWhite: 255, gamma: 1, outputBlack: 0, outputWhite: 255 },
        unmult: { on: true },
        blur: { on: true, radius: 31, iterations: 3, dimensions: 1, repeatEdge: false },
        ball: { on: true, gridSpacing: 3, ballSize: 30, angle: 45 },
        sizeByTone: { on: false, radius: 4, iterations: 3, alphaInputBlack: 90, alphaInputWhite: 140 },
        fill: { on: false, color: "#ffffff" },
        composite: { mode: "Normal", opacity: 100 }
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
    try {
        var L = src.duplicate();
        L.name = "HALFTONE " + src.name.substr(0, 20);
        L.label = 9;
        L.moveBefore(src);
        // 원본 레이어에 이미 있던 이펙트는 그대로 두고 그 뒤에 쌓는다 (원본과 같은 그림에서 시작)

        if (S.tint.on) {
            var t = addFx(L, "ADBE Tint", "① Tint");
            setv(t, "Amount to Tint", S.tint.amount);
        }
        if (S.levels.on) {
            var lv = addFx(L, "ADBE Easy Levels2", "② Levels");
            var sc = levScale(lv, "Input White");
            setv(lv, "Input Black", S.levels.inputBlack * sc);
            setv(lv, "Input White", S.levels.inputWhite * sc);
            setv(lv, "Gamma", S.levels.gamma);
            setv(lv, "Output Black", S.levels.outputBlack * sc);
            setv(lv, "Output White", S.levels.outputWhite * sc);
        }
        if (S.blur.on) addBoxBlur(L, "④ Fast Box Blur", S.blur.radius, S.blur.iterations, S.blur.dimensions, S.blur.repeatEdge);

        if (S.ball.on) {
            var ang = S.ball.angle || 0;
            if (ang) {
                var t1 = addFx(L, "ADBE Geometry2", "⑤a Screen In");
                setv(t1, "ADBE Geometry2-0011", 1);      // Uniform Scale
                setv(t1, "ADBE Geometry2-0003", SHRINK); // Scale (Height, Uniform이면 가로세로 같이)
                setv(t1, "ADBE Geometry2-0007", ang);    // Rotation
            }
            var ba = addFx(L, "CC Ball Action", "⑤ CC Ball Action");
            // AE 실측: 점 간격(px) = Grid Spacing × 2 + 2 (정수만). 각도를 주면 축소된 레이어에서 같은 간격이 되게 환산
            var G = Math.round(S.ball.gridSpacing);
            setv(ba, "Grid Spacing", ang ? Math.max(1, Math.round(((2 * G + 2) * SHRINK / 100 - 2) / 2)) : G);
            setv(ba, "Ball Size", S.ball.ballSize);
            // 기본 Shading은 -75(입체 공). 페이지는 평평한 점이라 0으로 맞춤
            setv(ba, "CC Ball Action-0010", S.ball.shading == null ? 0 : S.ball.shading);
            if (ang) {
                var t2 = addFx(L, "ADBE Geometry2", "⑤b Screen Out");
                setv(t2, "ADBE Geometry2-0011", 1);
                setv(t2, "ADBE Geometry2-0003", 10000 / SHRINK);
                setv(t2, "ADBE Geometry2-0007", -ang);
            }
        }
        // Unmult는 Ball Action 뒤에: CC Ball Action은 반투명한 칸에 공을 그리지 않는다.
        // (Tint→Levels→Blur→Ball→Unmult는 Tint→Levels→Unmult→Blur→Ball과 같은 결과)
        if (S.unmult.on) addFx(L, "ADBE Unmult", "③ Unmult");
        if (S.sizeByTone.on) {
            addBoxBlur(L, "⑥ Dot Blur", S.sizeByTone.radius, S.sizeByTone.iterations, 1, false);
            var al = addFx(L, "ADBE Easy Levels2", "⑥ Dot Size (Alpha)");
            setv(al, "Channel:", 5); // Alpha
            var asc = levScale(al, "Alpha Input White");
            setv(al, "Alpha Input Black", S.sizeByTone.alphaInputBlack * asc);
            setv(al, "Alpha Input White", S.sizeByTone.alphaInputWhite * asc);
        }
        if (S.fill.on) {
            var f = addFx(L, "ADBE Fill", "⑦ Fill");
            setv(f, "Color", hexToRGB(S.fill.color));
        }

        L.blendingMode = MODES[S.composite.mode] || BlendingMode.NORMAL;
        L.property("ADBE Transform Group").property("ADBE Opacity").setValue(S.composite.opacity);
        src.selected = false;
        L.selected = true;
    } catch (e) {
        try { if (L) L.remove(); } catch (e2) {}
        alert("Halftone Studio: " + e.toString() + "\n\n만들던 레이어는 지웠습니다. 원본은 그대로입니다.");
    }
    app.endUndoGroup();
})();
