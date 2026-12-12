// v0.6.0 빠른 설정 패널
// 타일 상태 · 토글, 밝기(오버레이 투명도), 소리 모드 순환, 다크 모드, 상태 표시줄 아이콘 연동.
// 타일 편집(순서 변경·추가/삭제)은 이번 버전 범위가 아니다. 패널 제스처는 panel-gesture.js 가 맡는다.

const BATTERY_LEVEL = 80;               // 고정값 (알약 안 숫자)
const SIGNAL_LEVEL = 3;                 // 4계단 중 채워진 칸 (고정)
const STATUS_SHOW_SOUND_ICON = true;    // false 로 바꾸면 소리 모드에서는 아이콘을 숨긴다(실제 갤럭시 동작)
const BRIGHTNESS_DEFAULT = 1;           // 100% = 오버레이 없음(v0.5.1과 같은 화면). 참고 스크린샷의 슬라이더 위치는 약 0.62
const BRIGHTNESS_MAX_DIM = 0.5;         // 밝기 0% 일 때 검은 오버레이의 투명도(완전히 검게 되지는 않는다)
const VOLUME_DEFAULT = 0.5;             // 미디어 볼륨 슬라이더 (표시용, 실제 소리는 없음)
const SOUND_MODES = ["sound", "vibrate", "mute"];   // 소리 → 진동 → 무음 순환 (타일에서만)
const SOUND_MODE_LABELS = { sound: "소리", vibrate: "진동", mute: "무음" };

const QS_ICONS = {
    wifi: '<svg viewBox="0 0 24 24"><path d="M2.500 9.200a14 14 0 0 1 19 0"/><path d="M5.700 12.600a9.400 9.400 0 0 1 12.600 0"/><path d="M8.900 16a4.800 4.800 0 0 1 6.200 0"/><circle class="solid" cx="12" cy="19.200" r="1.400"/></svg>',
    bluetooth: '<svg viewBox="0 0 24 24"><path d="M7 7.500l10 9-5 4.500V3l5 4.500-10 9"/></svg>',
    // v0.9.0: 화면 자동 회전 — 켜짐(회전 화살표)과 꺼짐(세로 고정, 잠긴 화면) 아이콘
    rotateOn: '<svg viewBox="0 0 24 24"><path d="M4.500 12a7.500 7.500 0 0 1 12.800-5.300"/><path d="M17.500 3v4h-4"/><path d="M19.500 12a7.500 7.500 0 0 1-12.800 5.300"/><path d="M6.500 21v-4h4"/><rect x="9.500" y="8.500" width="5" height="7" rx="1" transform="rotate(35 12 12)"/></svg>',
    rotateOff: '<svg viewBox="0 0 24 24"><rect x="6" y="3.500" width="12" height="17" rx="2.500"/><path d="M10.500 11V9.800a1.500 1.500 0 0 1 3 0V11"/><rect class="solid" x="9.500" y="11" width="5" height="4.500" rx="1"/></svg>',
    airplane: '<svg viewBox="0 0 24 24"><path class="solid" d="M21 15.500v-1.600l-7.500-4.700V4a1.500 1.500 0 0 0-3 0v5.200L3 13.900v1.600l7.500-2.200v4.300L8.500 19v1.500l3.500-1 3.500 1V19l-2-1.400v-4.300z"/></svg>',
    flashlight: '<svg viewBox="0 0 24 24"><path d="M8.500 3h7l-1 4.500h-5z"/><path d="M9.500 7.500V20a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1V7.500"/><path d="M12 11v2.500"/></svg>',
    nfc: '<svg viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="3"/><path d="M8 16.500v-9l8 9v-9"/></svg>',
    data: '<svg viewBox="0 0 24 24"><path d="M8 20V6M4.500 9.500L8 6l3.500 3.500"/><path d="M16 4v14M12.500 14.500L16 18l3.500-3.500"/></svg>',
    share: '<svg viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="4"/><circle class="solid" cx="8.500" cy="15.500" r="1.200"/><path d="M8.500 11.500a4 4 0 0 1 4 4M8.500 8a7.500 7.500 0 0 1 7.500 7.500"/></svg>',
    battery: '<svg viewBox="0 0 24 24"><rect x="6.500" y="4.500" width="11" height="16" rx="2.500"/><path d="M10 4.500V3h4v1.500"/><path d="M9.500 16.500c0-4 3-6.500 6-6.500 0 4-2 6.500-6 6.500z"/></svg>',
    windows: '<svg viewBox="0 0 24 24"><rect x="3.500" y="5" width="12" height="9" rx="1.500"/><rect x="14" y="9" width="6.500" height="11" rx="1.500"/><path d="M6.500 18h5"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path class="solid" d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle class="solid" cx="6.500" cy="18" r="2.500"/><circle class="solid" cx="16.500" cy="16" r="2.500"/></svg>',
    sound: '<svg viewBox="0 0 24 24"><path class="solid" d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
    vibrate: '<svg viewBox="0 0 24 24"><rect x="8" y="3.500" width="8" height="17" rx="2"/><path d="M4.500 8v8M2 10v4M19.500 8v8M22 10v4"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path class="solid" d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path class="solid" d="M4 20l1-4.500L16 4.500a2.100 2.100 0 0 1 3 3L8.500 19z"/></svg>',
    power: '<svg viewBox="0 0 24 24"><path d="M12 3v8"/><path d="M6.500 6.500a8 8 0 1 0 11 0"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.500" stroke-width="3"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/></svg>',
    nearby: '<svg viewBox="0 0 24 24"><rect x="9" y="8" width="6" height="8" rx="1.500"/><path d="M12 3a9 9 0 0 1 8.500 6M21 15a9 9 0 0 1-8 6M3 9.500A9 9 0 0 1 8 3.500M4 16a9 9 0 0 0 5 4.500"/></svg>',
    smartthings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.200"/><circle cx="12" cy="4.200" r="1.700"/><circle cx="19" cy="8" r="1.700"/><circle cx="19" cy="16" r="1.700"/><circle cx="12" cy="19.800" r="1.700"/><circle cx="5" cy="16" r="1.700"/><circle cx="5" cy="8" r="1.700"/></svg>',
    // v1.0.0-beta3: 전체 화면 버튼 (실제 기기의 시스템 바를 숨기는 Fullscreen API)
    fullscreen: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
    fullscreenExit: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>',
    smartview: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-13.500 5.800M4 12a8 8 0 0 1 13.500-5.800"/><path class="solid" d="M10 8.800l5 3.200-5 3.200z"/></svg>',
    modes: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v9h9"/></svg>',
    signal: '<svg viewBox="0 0 24 24"><rect class="solid" x="3" y="16" width="3.500" height="5" rx="1"/><rect class="solid" x="8.500" y="12" width="3.500" height="9" rx="1"/><rect class="solid" x="14" y="8" width="3.500" height="13" rx="1"/><rect class="solid" x="19.500" y="3" width="3" height="18" rx="1"/></svg>'
};

// 타일 기본값은 참고 스크린샷을 따른다. 아이콘 모양만 보고 붙인 이름은 확인이 필요하다.
const QS_WIDE_TILES = [
    // v0.7.0: 실제 연결 정보를 흉내 내지 않는다. 부제(네트워크·기기 이름, "꺼짐") 없이 제목만 세로 가운데에 둔다.
    { id: "wifi", title: "Wi-Fi", icon: "wifi", on: true },
    { id: "bluetooth", title: "블루투스", icon: "bluetooth", on: true }
];
const QS_ROUND_TILES = [
    { id: "rotate", label: "화면 자동 회전", icon: "rotateOff", iconOn: "rotateOn", on: false },
    { id: "airplane", label: "비행기 모드", icon: "airplane", on: false },
    { id: "flashlight", label: "손전등", icon: "flashlight", on: false },
    { id: "nfc", label: "NFC", icon: "nfc", on: false },
    { id: "data", label: "모바일 데이터", icon: "data", on: true },
    { id: "share", label: "Quick Share", icon: "share", on: false },
    { id: "battery", label: "절전 모드", icon: "battery", on: false },
    { id: "windows", label: "Windows와 연결", icon: "windows", on: false }
];
// 아래 4개는 이번 버전에서 동작이 없는 표시용 타일이다.
const QS_LINK_TILES = [
    { id: "nearby", title: "주변 기기 연결", sub: "", icon: "nearby", bare: true },
    { id: "smartthings", title: "SmartThings", sub: "기기 제어", icon: "smartthings", bare: true },
    // v1.0.0-beta3: 시뮬레이터에서 쓸 일이 없는 Smart View 자리에 전체 화면 버튼
    { id: "fullscreen", title: "전체 화면", sub: "", icon: "fullscreen", bare: false },
    { id: "modes", title: "모드", sub: "", icon: "modes", bare: false }
];

const QuickSettings = (() => {
    const panelEl = document.getElementById("quick-settings-panel");
    const state = {
        tiles: {},
        soundMode: "sound",
        dark: false,
        brightness: BRIGHTNESS_DEFAULT,
        volume: VOLUME_DEFAULT
    };
    [...QS_WIDE_TILES, ...QS_ROUND_TILES].forEach(tile => { state.tiles[tile.id] = tile.on; });

    const iconSpan = name => `<span class="qs-icon">${QS_ICONS[name]}</span>`;

    // ---------- 상태 표시줄 ----------
    const statusSound = document.getElementById("status-sound");
    const statusWifi = document.getElementById("status-wifi");
    const statusSignal = document.getElementById("status-signal");
    const statusBattery = document.getElementById("status-battery");

    function renderSignal() {
        const heights = [5, 8, 11, 14];
        const bars = heights.map((height, index) =>
            `<rect class="solid${index < SIGNAL_LEVEL ? "" : " off"}" x="${2 + index * 5.500}" y="${19 - height}" width="3.500" height="${height}" rx="1"/>`).join("");
        statusSignal.innerHTML = `<svg viewBox="0 0 24 24">${bars}</svg>`;
        statusSignal.setAttribute("aria-label", `통신 신호 ${SIGNAL_LEVEL}/4`);
    }

    function renderStatusBar() {
        if (!statusWifi.firstChild) statusWifi.innerHTML = QS_ICONS.wifi;
        // 소리·진동·무음 아이콘: 현재 모드를 보여 주기만 한다 (탭해도 동작 없음).
        statusSound.dataset.mode = state.soundMode;
        statusSound.innerHTML = QS_ICONS[state.soundMode];
        statusSound.setAttribute("aria-label", SOUND_MODE_LABELS[state.soundMode]);
        statusSound.hidden = !STATUS_SHOW_SOUND_ICON && state.soundMode === "sound";
        statusWifi.hidden = !state.tiles.wifi;
    }

    // ---------- 타일 ----------
    // 타일 하나의 켜짐/꺼짐을 화면에 반영한다(다른 타일에는 영향 없음).
    function applyTile(id, on) {
        state.tiles[id] = on;
        const button = panelEl.querySelector(`[data-tile="${id}"]`);
        if (button) {
            button.setAttribute("aria-pressed", String(on));
            const def = QS_ROUND_TILES.find(tile => tile.id === id);
            if (def && def.iconOn) {                       // 켜짐/꺼짐에 따라 아이콘이 바뀌는 타일(화면 자동 회전)
                button.innerHTML = iconSpan(on ? def.iconOn : def.icon);
            }
        }
    }

    // v0.9.0: 비행기 모드를 켜면 Wi-Fi와 블루투스가 꺼지고, 끄면 켜기 전 상태로 돌아온다.
    // 비행기 모드 중에도 Wi-Fi/블루투스는 직접 다시 켤 수 있다(실제 갤럭시와 같음).
    let beforeAirplane = null;
    function setTile(id, on) {
        applyTile(id, on);
        if (id === "airplane") {
            if (on) {
                beforeAirplane = { wifi: state.tiles.wifi, bluetooth: state.tiles.bluetooth };
                applyTile("wifi", false);
                applyTile("bluetooth", false);
            } else if (beforeAirplane) {
                applyTile("wifi", beforeAirplane.wifi);
                applyTile("bluetooth", beforeAirplane.bluetooth);
                beforeAirplane = null;
            }
        }
        renderStatusBar();
    }

    function renderTiles() {
        const wide = document.getElementById("qs-wide-tiles");
        QS_WIDE_TILES.forEach(tile => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "qs-wide-tile";
            button.dataset.tile = tile.id;
            button.setAttribute("aria-pressed", String(state.tiles[tile.id]));
            button.innerHTML = `<span class="qs-wide-icon">${iconSpan(tile.icon)}</span>
                <span class="qs-wide-text"><span class="qs-wide-title"></span></span>`;
            button.querySelector(".qs-wide-title").textContent = tile.title;
            button.addEventListener("click", () => setTile(tile.id, !state.tiles[tile.id]));
            wide.appendChild(button);
        });

        const round = document.getElementById("qs-round-tiles");
        QS_ROUND_TILES.forEach(tile => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "qs-round-tile";
            button.dataset.tile = tile.id;
            button.setAttribute("aria-label", tile.label);
            button.setAttribute("aria-pressed", String(state.tiles[tile.id]));
            button.innerHTML = iconSpan(state.tiles[tile.id] && tile.iconOn ? tile.iconOn : tile.icon);
            button.addEventListener("click", () => setTile(tile.id, !state.tiles[tile.id]));
            round.appendChild(button);
        });

        const links = document.getElementById("qs-link-tiles");
        QS_LINK_TILES.forEach(tile => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = `qs-wide-tile${tile.bare ? " is-bare" : ""}`;
            button.dataset.link = tile.id;
            button.innerHTML = `<span class="qs-wide-icon">${iconSpan(tile.icon)}</span>
                <span class="qs-wide-text"><span class="qs-wide-title"></span>${tile.sub ? '<span class="qs-wide-sub"></span>' : ""}</span>`;
            button.querySelector(".qs-wide-title").textContent = tile.title;
            if (tile.sub) button.querySelector(".qs-wide-sub").textContent = tile.sub;
            links.appendChild(button);
            if (tile.id === "fullscreen") bindFullscreenTile(button);
        });

        // 헤더: 편집 · 전원 · 설정 (이번 버전에서는 동작 없음)
        document.getElementById("qs-edit").innerHTML = QS_ICONS.pencil;
        document.getElementById("qs-power").innerHTML = QS_ICONS.power;
        document.getElementById("qs-settings").innerHTML = QS_ICONS.gear;
        panelEl.querySelector(".qs-media-label").insertAdjacentHTML("afterbegin", QS_ICONS.note);
    }

    // ---------- 슬라이더 ----------
    function setupSlider(element, initial, iconName, onChange) {
        const fill = element.querySelector(".qs-slider-fill");
        element.querySelector(".qs-slider-icon").innerHTML = QS_ICONS[iconName];
        let dragging = false;

        function set(value) {
            const clamped = Math.min(1, Math.max(0, value));
            fill.style.width = `${(clamped * 100).toFixed(1)}%`;
            element.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));
            onChange(clamped);
        }
        const fromEvent = event => {
            const rect = element.getBoundingClientRect();
            return (event.clientX - rect.left) / rect.width;
        };

        element.addEventListener("pointerdown", event => {
            if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
            dragging = true;
            try { element.setPointerCapture(event.pointerId); } catch (error) { /* 포인터 캡처 미지원 환경 */ }
            set(fromEvent(event));
        });
        element.addEventListener("pointermove", event => { if (dragging) set(fromEvent(event)); });
        const stop = () => { dragging = false; };
        element.addEventListener("pointerup", stop);
        element.addEventListener("pointercancel", stop);
        element.addEventListener("keydown", event => {
            const step = event.key === "ArrowRight" || event.key === "ArrowUp" ? 0.05
                : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -0.05 : 0;
            if (!step) return;
            event.preventDefault();
            set(parseFloat(fill.style.width) / 100 + step);
        });

        fill.style.width = `${initial * 100}%`;
        element.setAttribute("aria-valuenow", String(Math.round(initial * 100)));
    }

    // 밝기: 화면 전체를 덮는 검은 오버레이의 투명도
    const overlay = document.getElementById("brightness-overlay");
    function applyBrightness(value) {
        state.brightness = value;
        overlay.style.opacity = String(((1 - value) * BRIGHTNESS_MAX_DIM).toFixed(3));
    }

    // ---------- 소리 모드 / 다크 모드 ----------
    const soundButton = document.getElementById("qs-sound-button");
    function renderSoundButton() {
        soundButton.dataset.mode = state.soundMode;
        soundButton.innerHTML = iconSpan(state.soundMode);
        soundButton.setAttribute("aria-label", `소리 모드: ${SOUND_MODE_LABELS[state.soundMode]}`);
    }
    function setSoundMode(mode) {
        state.soundMode = mode;
        device.dataset.soundMode = mode;
        renderSoundButton();
        renderStatusBar();
    }
    soundButton.addEventListener("click", () => {
        const next = SOUND_MODES[(SOUND_MODES.indexOf(state.soundMode) + 1) % SOUND_MODES.length];
        setSoundMode(next);
    });

    const darkButton = document.getElementById("qs-dark-button");
    function setDark(on) {
        state.dark = on;
        device.dataset.theme = on ? "dark" : "light";
        darkButton.setAttribute("aria-pressed", String(on));
    }
    darkButton.innerHTML = iconSpan("moon");
    darkButton.addEventListener("click", () => setDark(!state.dark));

    // ---------- 전체 화면 (v1.0.0-beta3) ----------
    // 문서 전체를 전체 화면으로 바꾼다. 안드로이드 Chrome(설치된 PWA 포함)에서는 실제 기기의
    // 상태 표시줄과 내비게이션 바가 함께 숨겨지므로, 시뮬레이터 바만 남는다.
    // 아이폰 Safari는 페이지 전체 화면을 지원하지 않으므로 버튼을 비활성으로 둔다.
    // 요청은 사용자의 클릭(제스처) 안에서만 보내야 브라우저가 허용한다.
    const FULLSCREEN_SUPPORTED = Boolean(document.documentElement.requestFullscreen) && document.fullscreenEnabled !== false;

    function toggleFullscreen() {
        if (!FULLSCREEN_SUPPORTED) return;
        const request = document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen();
        Promise.resolve(request).catch(() => { /* 거부되면 상태는 fullscreenchange 로 다시 맞춘다 */ });
    }

    function renderFullscreenTile() {
        const button = panelEl.querySelector("[data-link='fullscreen']");
        if (!button) return;
        const on = Boolean(document.fullscreenElement);
        button.setAttribute("aria-pressed", String(on));
        button.setAttribute("aria-disabled", String(!FULLSCREEN_SUPPORTED));
        button.classList.toggle("is-disabled", !FULLSCREEN_SUPPORTED);
        button.querySelector(".qs-icon").innerHTML = QS_ICONS[on ? "fullscreenExit" : "fullscreen"];
        button.querySelector(".qs-wide-title").textContent = on ? "전체 화면 끄기" : "전체 화면";
        // 지원하지 않을 때만 안내 문구 줄을 둔다(평소에는 제목만 세로 가운데).
        let sub = button.querySelector(".qs-wide-sub");
        if (!FULLSCREEN_SUPPORTED) {
            if (!sub) {
                button.querySelector(".qs-wide-text").insertAdjacentHTML("beforeend", '<span class="qs-wide-sub"></span>');
                sub = button.querySelector(".qs-wide-sub");
            }
            sub.textContent = "이 기기에서는 지원 안 함";
        } else if (sub) {
            sub.remove();
        }
        button.title = FULLSCREEN_SUPPORTED ? "" : "이 기기 브라우저에서는 전체 화면을 지원하지 않습니다";
    }

    function bindFullscreenTile(button) {
        button.addEventListener("click", toggleFullscreen);
        document.addEventListener("fullscreenchange", renderFullscreenTile);
        renderFullscreenTile();
    }

    // ---------- 초기화 ----------
    renderTiles();
    setupSlider(document.getElementById("qs-brightness"), state.brightness, "sun", applyBrightness);
    setupSlider(document.getElementById("qs-volume"), state.volume, "note", value => { state.volume = value; });
    statusBattery.querySelector(".battery-level").textContent = String(BATTERY_LEVEL);
    statusBattery.setAttribute("aria-label", `배터리 ${BATTERY_LEVEL}%`);
    renderSignal();
    setSoundMode(state.soundMode);
    setDark(false);
    applyBrightness(state.brightness);

    PanelGesture.register("quick", { el: panelEl });

    return { state, setTile, setSoundMode, setDark };
})();
