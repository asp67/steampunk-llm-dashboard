/* Photo coordinates are in the 1536 × 1024 reference image. */
const Kesselhaus = (() => {
  const width = 1536;
  const originalHeight = 1024;
  const lowerPanelY = 818;
  const manifoldY = 705;
  const singlePad = 36;
  const sessionWell = [167, 852, 294, 94];
  const dualViews = new Set(["dual6", "all12"]);
  const rotaryControls = new Set(["source", "dials"]);
  const meters = [
    { x: 322, y: 447, rx: 147, ry: 155, window: [233, 639, 180, 39], hub: [302, 428, 40, 40] },
    { x: 755, y: 447, rx: 146, ry: 155, window: [667, 638, 180, 41], hub: [735, 428, 40, 40] },
    { x: 1195, y: 445, rx: 146, ry: 155, window: [1106, 636, 177, 42], hub: [1175, 425, 40, 40] }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const footerReadouts = [[1052, 881, 80, 36], [1169, 881, 80, 36], [1286, 881, 79, 36]];
  const controlAxisY = 150;
  const knobScale = 0.745;
  const leverScale = 0.80;
  const knobOuterRadius = 48.5 * knobScale;
  const leverBaseRadiusX = 24 * leverScale;
  const leverBaseOffsetX = 0.8;
  // Exact footprints & immediately adjacent left/right clean metal spans for each original photographed control
  const originalControls = [
    { cx: 265, cy: 137, rx: 57, ry: 50, left: [136, 83, 72, 111], right: [328, 83, 74, 111] },
    { cx: 435, cy: 138, rx: 31, ry: 38, left: [336, 83, 66, 111], right: [474, 83, 68, 111] },
    { cx: 580, cy: 138, rx: 31, ry: 38, left: [476, 83, 68, 111], right: [618, 83, 68, 111] },
    { cx: 758, cy: 135, rx: 66, ry: 55, left: [618, 79, 72, 117], right: [830, 79, 76, 117], topY: 79, h: 117 },
    { cx: 934, cy: 138, rx: 31, ry: 38, left: [832, 83, 72, 111], right: [974, 83, 74, 111] },
    { cx: 1121, cy: 136, rx: 34, ry: 42, left: [1004, 83, 82, 111], right: [1156, 83, 68, 111] },
    { cx: 1280, cy: 137, rx: 57, ry: 50, left: [1156, 83, 70, 111], right: [1338, 83, 68, 111] }
  ];
  const controls = [
    { id: "source", center: 166, label: "Source", title: "SOURCE", positions: ["SYS1", "SYS2", "BOTH"] },
    { id: "idle", center: 394, label: "Idle zero", title: "IDLE ZERO" },
    { id: "reset", center: 616, label: "Reset peaks", title: "RESET MAX" },
    { id: "dials", center: 838, label: "Dial count", title: "GAUGES", positions: ["3", "6", "12"] },
    { id: "simulate", center: 1062, label: "Simulation", title: "SIMULATE" },
    { id: "setup", center: 1286, label: "Setup", title: "SETUP" }
  ];
  let svg;
  let live;
  let currentView;
  let currentTarget = "ep1";
  let lastCaptionsKey = "";
  let metricGroup = 0;
  let lastMetrics = [];

  const slice = (source, dest = source) => {
    const [x, y, w, h] = dest;
    return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${source.join(" ")}"
      preserveAspectRatio="none" overflow="hidden"><use href="#kesselhaus-photo"/></svg>`;
  };
  const rect = ([x, y, w, h], fill, radius = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
  const aperture = ([x, y, w, h], id) =>
    `<svg x="${x}" y="${y}" width="${w}" height="${h}" id="${id}" overflow="visible"></svg>`;

  function mirroredTile(source, [x, y, w, h]) {
    const tile = slice(source, [0, 0, w, h]);
    return `<g transform="translate(${x} ${y})">${tile}
      <g transform="translate(${w*2} 0) scale(-1 1)">${tile}</g>
      <g transform="translate(0 ${h*2}) scale(1 -1)">${tile}</g>
      <g transform="translate(${w*2} ${h*2}) scale(-1 -1)">${tile}</g>
    </g>`;
  }

  function mount({ host, canvas, digits, ticks, bulb, gaugeDefs, makeGauge, bind }) {
    live = { digits, gaugeDefs };
    svg = document.createElementNS(svgNS, "svg");
    svg.classList.add("photo-cabinet");
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "Kesselhaus telemetry console");
    svg.setAttribute("viewBox", `0 0 ${width} ${originalHeight}`);
    svg.innerHTML = `
      <defs>
        <image id="kesselhaus-photo" width="1536" height="1024" href="assets/kesselhaus.png"/>
        <image id="kesselhaus-iron" width="1330" height="652" href="assets/kesselhaus-iron.png"/>
        <pattern id="photo-iron-tile" patternUnits="userSpaceOnUse" x="64" y="206" width="1330" height="532">
          <use href="#kesselhaus-iron"/>
        </pattern>
        <linearGradient id="photo-six-seam-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#000"/>
          <stop offset="1" stop-color="#fff"/>
        </linearGradient>
        <linearGradient id="photo-top-iron-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#fff"/>
          <stop offset="1" stop-color="#000"/>
        </linearGradient>
        <mask id="photo-six-extension-mask" maskUnits="userSpaceOnUse" x="64" y="${691 + singlePad}" width="1330" height="315">
          <rect x="64" y="${691 + singlePad}" width="1330" height="16" fill="url(#photo-six-seam-fade)"/>
          <rect x="64" y="${706 + singlePad}" width="1330" height="300" fill="#fff"/>
        </mask>
        <mask id="photo-single-header-mask" maskUnits="userSpaceOnUse" x="64" y="206" width="1330" height="${34 + singlePad}">
          <rect x="64" y="206" width="1330" height="${12 + singlePad}" fill="#fff"/>
          <rect x="64" y="${218 + singlePad}" width="1330" height="18" fill="url(#photo-top-iron-fade)"/>
          <g fill="#000" filter="url(#photo-feather-2)">
            ${meters.map(({ x }) => `<rect x="${x - 112}" y="${207 + singlePad}" width="224" height="36" rx="8"/>`).join("")}
          </g>
        </mask>
        <filter id="photo-feather-1" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.4"/>
        </filter>
        <filter id="photo-feather-2" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="2.4"/>
        </filter>
        <filter id="photo-feather-3" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="3.1"/>
        </filter>
        <filter id="photo-feather-4" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="4.5"/>
        </filter>
        <filter id="photo-feather-6" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="6.2"/>
        </filter>
        <radialGradient id="photo-hole-fade" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#fff"/>
          <stop offset=".56" stop-color="#fff"/>
          <stop offset=".73" stop-color="#c6c6c6"/>
          <stop offset=".88" stop-color="#525252"/>
          <stop offset="1" stop-color="#000"/>
        </radialGradient>
        <linearGradient id="photo-lr-crossfade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#000"/>
          <stop offset=".18" stop-color="#000"/>
          <stop offset=".82" stop-color="#fff"/>
          <stop offset="1" stop-color="#fff"/>
        </linearGradient>
        <radialGradient id="photo-actuator-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#0f0905" stop-opacity=".78"/>
          <stop offset=".68" stop-color="#0f0905" stop-opacity=".54"/>
          <stop offset=".88" stop-color="#0f0905" stop-opacity=".18"/>
          <stop offset="1" stop-color="#0f0905" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="photo-rotary-rim-fade" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#fff"/>
          <stop offset=".92" stop-color="#fff"/>
          <stop offset=".97" stop-color="#b8b8b8"/>
          <stop offset="1" stop-color="#000"/>
        </radialGradient>
        <mask id="photo-rotary-mask" maskUnits="userSpaceOnUse" x="-48" y="-48" width="96" height="96">
          <circle cx="0" cy="0" r="47" fill="url(#photo-rotary-rim-fade)"/>
        </mask>
        <mask id="photo-switch-socket-mask" maskUnits="userSpaceOnUse" x="-24" y="-24" width="48" height="48">
          <circle cx="0" cy="0" r="23" fill="url(#photo-rotary-rim-fade)"/>
        </mask>
        <radialGradient id="photo-session-slot-fade" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#fff"/>
          <stop offset=".71" stop-color="#fff"/>
          <stop offset=".84" stop-color="#c8c8c8"/>
          <stop offset=".94" stop-color="#4d4d4d"/>
          <stop offset="1" stop-color="#000"/>
        </radialGradient>
        <mask id="photo-session-lamp-mask" maskUnits="userSpaceOnUse" x="-17" y="-17.5" width="34" height="35">
          <ellipse cx="0" cy="-.2" rx="15.3" ry="15.7" fill="url(#photo-session-slot-fade)"/>
        </mask>
        <radialGradient id="photo-slot-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#0d0704" stop-opacity=".76"/>
          <stop offset=".64" stop-color="#0d0704" stop-opacity=".48"/>
          <stop offset=".86" stop-color="#0d0704" stop-opacity=".16"/>
          <stop offset="1" stop-color="#0d0704" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="photo-green-spill" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#7dff6b" stop-opacity=".34"/>
          <stop offset=".55" stop-color="#45c940" stop-opacity=".14"/>
          <stop offset="1" stop-color="#2fa32c" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="photo-field-top-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#0e0906" stop-opacity=".66"/>
          <stop offset=".35" stop-color="#140d09" stop-opacity=".22"/>
          <stop offset="1" stop-color="#140d09" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="photo-field-left-fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#0e0906" stop-opacity=".62"/>
          <stop offset="1" stop-color="#0e0906" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="photo-field-right-fade" x1="1" x2="0" y1="0" y2="0">
          <stop offset="0" stop-color="#0e0906" stop-opacity=".62"/>
          <stop offset="1" stop-color="#0e0906" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="photo-glass-crescent" gradientUnits="userSpaceOnUse" x1="74" y1="72" x2="165" y2="161">
          <stop stop-color="#fffdf3" stop-opacity=".63"/>
          <stop offset=".48" stop-color="#fffef9" stop-opacity=".35"/>
          <stop offset="1" stop-color="#fffaf0" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="photo-glass-edge" gradientUnits="userSpaceOnUse" x1="60" y1="177" x2="159" y2="56">
          <stop stop-color="#fff9e8" stop-opacity="0"/>
          <stop offset=".44" stop-color="#fffcf4" stop-opacity=".5"/>
          <stop offset=".72" stop-color="#fffdf8" stop-opacity=".82"/>
          <stop offset="1" stop-color="#fffdf8" stop-opacity="0"/>
        </linearGradient>
        <clipPath id="photo-control-plaque">
          <path d="M5 7 9 2 108 2 112 7 116 10 116 24 110 29 7 29 1 24 1 10Z"/>
        </clipPath>
        <mask id="photo-plaque-lettering" maskUnits="userSpaceOnUse" x="18" y="2" width="82" height="27">
          <rect x="25" y="6.5" width="68" height="18" rx="6" fill="#fff" filter="url(#photo-feather-2)"/>
        </mask>
        <radialGradient id="photo-lamp-yellow" cx="44%" cy="37%" r="67%">
          <stop stop-color="#fffce1"/>
          <stop offset=".38" stop-color="#fff18e"/>
          <stop offset=".69" stop-color="#f8be3c"/>
          <stop offset="1" stop-color="#8f4211"/>
        </radialGradient>
        <radialGradient id="photo-lamp-spill">
          <stop offset=".22" stop-color="#ffd069" stop-opacity=".65"/>
          <stop offset=".57" stop-color="#e99b31" stop-opacity=".27"/>
          <stop offset="1" stop-color="#d58223" stop-opacity="0"/>
        </radialGradient>
        <clipPath id="photo-rotary-disc"><circle r="47"/></clipPath>
        <clipPath id="photo-switch-socket">
          <path clip-rule="evenodd" d="M -23 0 A 23 23 0 1 0 23 0 A 23 23 0 1 0 -23 0
            M -15 0 A 15 16 0 1 0 15 0 A 15 16 0 1 0 -15 0"/>
        </clipPath>
        <clipPath id="photo-switch-shaft">
          <path d="M -7 6 Q -10 1 -8 -9 L -5 -34 Q -5 -43 2 -43
            Q 10 -43 11 -36 L 7 -15 Q 5 -6 6 1 Q 1 8 -7 6Z"/>
        </clipPath>
        <radialGradient id="photo-switch-well">
          <stop stop-color="#332720"/><stop offset="1" stop-color="#110b07"/>
        </radialGradient>
        <linearGradient id="photo-ledge-metal" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#352a20" stop-opacity=".24"/>
          <stop offset=".17" stop-color="#bf9d74" stop-opacity=".46"/>
          <stop offset=".36" stop-color="#7b624a" stop-opacity=".20"/>
          <stop offset="1" stop-color="#100a05" stop-opacity=".82"/>
        </linearGradient>
        <linearGradient id="photo-ledge-shadow" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#0e0805" stop-opacity=".73"/>
          <stop offset="1" stop-color="#0e0805" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="glass-overlay" cx="47%" cy="37%" r="65%">
          <stop offset="60%" stop-color="#fff5db" stop-opacity="0"/>
          <stop offset="94%" stop-color="#5a4628" stop-opacity=".16"/>
          <stop offset="100%" stop-color="#34251b" stop-opacity=".56"/>
        </radialGradient>
        <linearGradient id="photo-needle-red" gradientUnits="userSpaceOnUse" x1="157" x2="163">
          <stop stop-color="#720e05"/><stop offset=".46" stop-color="#bf1908"/>
          <stop offset=".78" stop-color="#e34826"/><stop offset="1" stop-color="#8f1107"/>
        </linearGradient>
        <linearGradient id="photo-needle-black" gradientUnits="userSpaceOnUse" x1="156" x2="164">
          <stop stop-color="#3c3023"/><stop offset=".48" stop-color="#18130e"/><stop offset="1" stop-color="#080705"/>
        </linearGradient>
        <linearGradient id="photo-digital-glass" x2="0" y2="1">
          <stop stop-color="#120b06"/>
          <stop offset=".45" stop-color="#211309"/>
          <stop offset="1" stop-color="#110905"/>
        </linearGradient>
        <filter id="photo-window-soft" x="-8%" y="-12%" width="116%" height="124%">
          <feGaussianBlur stdDeviation=".9"/>
        </filter>
        <filter id="photo-shell-drop" x="-10%" y="-10%" width="120%" height="122%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#090604" flood-opacity=".62"/>
        </filter>
        <clipPath id="photo-dial-window"><circle cx="160" cy="160" r="115.2"/></clipPath>
        <clipPath id="photo-hub-window"><circle cx="160" cy="160" r="15.3"/></clipPath>
        <filter id="photo-needle-shadow" x="-.15" y="-.15" width="1.3" height="1.3">
          <feDropShadow dx="1.4" dy="2" stdDeviation="1" flood-color="#3b2411" flood-opacity=".56"/>
        </filter>
      </defs>
      <g id="photo-metal" aria-hidden="true"></g>
      <g id="photo-endpoints"></g>
      <g id="photo-meters">
        ${gaugeDefs.map((def, i) => meterMarkup(def, meters[i % 3], ticks, bulb)).join("")}
      </g>
      <g id="photo-footer">
        <g id="photo-session-background"></g>
        <g id="photo-session-ep1"></g><g id="photo-session-ep2"></g>
        <foreignObject x="553" y="864" width="391" height="81">
          <div xmlns="http://www.w3.org/1999/xhtml" id="photo-scope-mount"></div>
        </foreignObject>
        <g id="photo-trace-legend" aria-hidden="true">
          <g id="photo-trace-item-1">
            <path d="M779 873 h14" stroke="#ead19c" stroke-width="1.5"/>
            <text x="796" y="876" id="photo-trace-ep1"></text>
          </g>
          <g id="photo-trace-item-2">
            <path d="M859 873 h14" stroke="#d78a67" stroke-width="1.5" stroke-dasharray="3 2"/>
            <text x="876" y="876" id="photo-trace-ep2"></text>
          </g>
        </g>
        ${footerReadouts.map((area, i) =>
          `<g class="photo-stat">
            <title></title><g filter="url(#photo-window-soft)">${rect(area, "url(#photo-digital-glass)", 3.5)}</g>
            ${aperture([area[0]+5, area[1]+4, area[2]-10, area[3]-8], `photo-stat-${i}`)}
          </g>`).join("")}
        <g id="photo-stat-slots" aria-hidden="true" pointer-events="none"></g>
      </g>
      <g id="photo-controls">
        <g aria-hidden="true" pointer-events="none">
          ${originalControls.map((spec, i) => controlBacking(i, spec)).join("")}
          ${controls.map(actuatorMarkup).join("")}
          ${controls.map(plateMarkup).join("")}
        </g>
        ${controls.map(({ id, center, label }) => {
          const rotary = rotaryControls.has(id);
          const w = rotary ? 80 : 54;
          const h = rotary ? 76 : 74;
          return `<foreignObject x="${center - w/2}" y="${controlAxisY - h/2}" width="${w}" height="${h}">
            <button xmlns="http://www.w3.org/1999/xhtml" id="photo-control-${id}" class="photo-control"
              type="button" aria-label="${label}"></button>
          </foreignObject>`;
        }).join("")}
      </g>`;
    host.prepend(svg);
    svg.querySelector("#photo-scope-mount").appendChild(canvas);
    for (const def of gaugeDefs) makeGauge(def);
    for (const { id } of controls) {
      get(`photo-control-${id}`).addEventListener("click", () => {
        if (id === "reset") pulseReset();
        bind[id]();
      });
    }
    flipActuator("reset", false);
    setSetupOpen(false);
    for (const item of svg.querySelectorAll(".photo-stat")) {
      item.addEventListener("click", cycleMetrics);
      item.addEventListener("keydown", event => {
        if (item.getAttribute("role") === "button" && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          cycleMetrics();
        }
      });
    }
  }

  function plaquePath(w, h) {
    const c = +(h * 0.18).toFixed(2);
    const s = +(c * 0.56).toFixed(2);
    const t = +(c * 0.64).toFixed(2);
    return `M ${c} 0 H ${(w - c).toFixed(2)} L ${(w - s).toFixed(2)} ${t} L ${w} ${c} V ${(h - c).toFixed(2)} L ${(w - s).toFixed(2)} ${(h - t).toFixed(2)} L ${(w - c).toFixed(2)} ${h} H ${c} L ${s} ${(h - t).toFixed(2)} L 0 ${(h - c).toFixed(2)} V ${c} L ${s} ${t} Z`;
  }

  function brassPlaque({ key, cx, cy, w, h, text = "", textId = "", fontSize = 12, letterSpacing = "" }) {
    const x0 = +(cx - w / 2).toFixed(2);
    const y0 = +(cy - h / 2).toFixed(2);
    const capW = +Math.min(w * 0.45, h * (28 / 46)).toFixed(2);
    const midX = +(capW - 1.5).toFixed(2);
    const midW = +Math.max(2, w - 2 * capW + 3).toFixed(2);
    const clipId = `photo-bp-clip-${key}`;
    const maskId = `photo-bp-fade-${key}`;
    const d = plaquePath(w, h);
    const dropY = +(Math.max(1.2, h * 0.085)).toFixed(2);
    const idAttr = textId ? ` id="${textId}"` : "";
    const lsAttr = letterSpacing ? ` style="letter-spacing:${letterSpacing}"` : "";
    return `<g class="photo-brass-plaque" transform="translate(${x0} ${y0})">
      <defs>
        <clipPath id="${clipId}"><path d="${d}"/></clipPath>
        <mask id="${maskId}" maskUnits="userSpaceOnUse" x="${midX}" y="0" width="${midW}" height="${h}">
          <rect x="${midX}" y="0" width="${midW}" height="${h}" fill="url(#photo-lr-crossfade)"/>
        </mask>
      </defs>
      <path d="${d}" transform="translate(0 ${dropY})" fill="#100905" opacity=".62" filter="url(#photo-feather-1)"/>
      <g clip-path="url(#${clipId})">
        ${slice([240, 211, 46, 46], [midX, 0, midW, h])}
        <g mask="url(#${maskId})">${slice([370, 211, 40, 46], [midX, 0, midW, h])}</g>
        ${slice([212, 211, 28, 46], [0, 0, capW, h])}
        ${slice([410, 211, 28, 46], [+(w - capW).toFixed(2), 0, capW, h])}
      </g>
      <path d="${d}" fill="none" stroke="#22160c" stroke-opacity=".55" stroke-width=".8"/>
      <text${idAttr} class="photo-brass-text" x="${(w / 2).toFixed(2)}" y="${(h * 0.52).toFixed(2)}"
        dominant-baseline="central" font-size="${fontSize}"${lsAttr}>${text}</text>
    </g>`;
  }

  function plateMarkup({ id, center, title, positions }) {
    const rotary = rotaryControls.has(id);
    const edge = rotary ? knobOuterRadius : leverBaseOffsetX + leverBaseRadiusX;
    const lampX = rotary ? 17.5 : 16;
    const tagW = id === "source" ? 68 : 46;
    const tagH = 17.5;
    const tagCx = lampX + 8.6 + 6.5 + tagW / 2;
    const rows = positions ? positions.map((label, i) => {
      const y = (i - (positions.length - 1) / 2) * 20.5;
      return `${lampMarkup(lampX, y, i, 0.82)}
        ${brassPlaque({
          key: `pos-${id}-${i}`,
          cx: tagCx,
          cy: y,
          w: tagW,
          h: tagH,
          text: label,
          textId: `photo-pos-${id}-${i}`,
          fontSize: id === "source" ? 11 : 12.2,
          letterSpacing: id === "source" ? ".4px" : ".3px"
        })}`;
    }).join("") : lampMarkup(lampX, 0, 0, 0.84);

    // Title plaque sits centered directly above the switch or rotary knob (y = 89..111 -> cy = 100)
    const titlePlaque = brassPlaque({
      key: `title-${id}`,
      cx: -edge,
      cy: 100 - controlAxisY,
      w: 112,
      h: 22,
      text: title,
      fontSize: 11.4,
      letterSpacing: ".55px"
    });

    return `<g id="photo-plate-${id}" transform="translate(${+(center + edge).toFixed(2)} ${controlAxisY})">
      ${titlePlaque}
      ${rows}
    </g>`;
  }

  function lampMarkup(x, y, position, scale = 0.88) {
    return `<g class="photo-control-lamp" data-position="${position}" data-lit="false" transform="translate(${x} ${y}) scale(${scale})">
      <circle class="photo-control-light" cy="1" r="23" fill="url(#photo-lamp-spill)"/>
      <circle cy="1.4" r="10.2" fill="#100905" opacity=".82"/>
      <circle r="9.8" fill="url(#bulbSocket)" stroke="#170c02" stroke-width="1.1"/>
      <circle r="7.8" fill="#120802"/>
      <circle r="7" fill="url(#bulbOffGlass)" stroke="#241103" stroke-width=".7"/>
      <path d="M-3.2 2.2 -1.8-2.2 0 2 1.8-2.2 3.2 2.2" fill="none" stroke="#874e1c" stroke-opacity=".55" stroke-width=".9"/>
      <g class="photo-control-light">
        <circle r="7.2" fill="url(#photo-lamp-yellow)"/>
        <path d="M-3.2 2 -1.8-2.4 0 1.8 1.8-2.4 3.2 2" fill="none" stroke="#fff9df" stroke-width="1.15"
          stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <ellipse cx="-2.2" cy="-2.5" rx="2.3" ry="1.3" transform="rotate(-28 -2.2 -2.5)" fill="#fff5df" opacity=".42"/>
    </g>`;
  }

  function setLamp(id, position) {
    for (const lamp of get(`photo-plate-${id}`).querySelectorAll(".photo-control-lamp")) {
      lamp.dataset.lit = String(Number(lamp.dataset.position) === position);
    }
  }

  function controlBacking(id, { cx, cy, rx, ry, left, right, topY = 83, h = 111 }) {
    const padX = 24;
    const w = (rx + padX) * 2;
    const x0 = cx - w / 2;
    const holeMask = `photo-clearance-${id}`;
    const blendMask = `photo-lr-blend-${id}`;
    return `<g transform="translate(${x0} ${topY})">
      <defs>
        <mask id="${holeMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">
          <ellipse cx="${w / 2}" cy="${cy - topY}" rx="${rx + 4}" ry="${ry + 2}" fill="#fff" filter="url(#photo-feather-6)"/>
        </mask>
        <mask id="${blendMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">
          <rect width="${w}" height="${h}" fill="url(#photo-lr-crossfade)"/>
        </mask>
      </defs>
      <g mask="url(#${holeMask})">
        ${slice(left, [0, 0, w, h])}
        <g mask="url(#${blendMask})">${slice(right, [0, 0, w, h])}</g>
      </g>
    </g>`;
  }

  function actuatorMarkup({ id, center }) {
    const rotary = rotaryControls.has(id);
    const part = rotary ? `
      <g transform="scale(${knobScale})">
        <circle cy="3.5" r="54.5" fill="url(#photo-actuator-shadow)"/>
        <g mask="url(#photo-rotary-mask)">
          <g clip-path="url(#photo-rotary-disc)">
            <g class="photo-actuator" id="photo-actuator-${id}">${slice([218, 89, 94, 94], [-47, -47, 94, 94])}</g>
          </g>
        </g>
        <circle r="46.4" fill="none" stroke="#291d14" stroke-opacity=".55" stroke-width="1.4"/>
        <path d="M -43 -13 A 45 45 0 0 1 9 -44" fill="none" stroke="#bc9b71" opacity=".36"/>
      </g>
    ` : `
      <g transform="scale(${leverScale})">
        <ellipse cx="1" cy="3.8" rx="29" ry="27.5" fill="url(#photo-actuator-shadow)"/>
        <ellipse rx="22.4" ry="22.4" fill="url(#photo-switch-well)" opacity=".88"/>
        <g mask="url(#photo-switch-socket-mask)">
          <g clip-path="url(#photo-switch-socket)">${slice([411, 117, 46, 46], [-23, -23, 46, 46])}</g>
        </g>
        <g class="photo-actuator photo-lever" id="photo-actuator-${id}">
          <path d="M -6 2 L -1 -35 Q 6 -44 11 -34 L 8 4 Z" transform="translate(2 2.2)" fill="#140b05" opacity=".52" filter="url(#photo-feather-2)"/>
          <g clip-path="url(#photo-switch-shaft)">${slice([422, 96, 26, 52], [-12, -44, 26, 52])}</g>
        </g>
      </g>
    `;
    return `<g transform="translate(${center} ${controlAxisY})">${part}</g>`;
  }

  function rotateActuator(id, angle) {
    get(`photo-actuator-${id}`).style.transform = `rotate(${angle}deg)`;
  }

  function flipActuator(id, up) {
    get(`photo-actuator-${id}`).style.transform = `scaleY(${up ? 1 : -1})`;
  }

  function pulseReset() {
    const lever = get("photo-actuator-reset");
    for (const animation of lever.getAnimations()) animation.cancel();
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 140 : 300;
    setLamp("reset", 0);
    const stroke = lever.animate([
      { transform: "scaleY(-1)" },
      { transform: "scaleY(1)", offset: .36 },
      { transform: "scaleY(1)", offset: .64 },
      { transform: "scaleY(-1)" }
    ], { duration, easing: "ease-in-out" });
    stroke.onfinish = () => {
      flipActuator("reset", false);
      setLamp("reset", -1);
    };
  }

  function setSetupOpen(open) {
    flipActuator("setup", open);
    setLamp("setup", open ? 0 : -1);
    const button = get("photo-control-setup");
    button.setAttribute("aria-controls", "config-page");
    button.setAttribute("aria-expanded", open);
  }

  function meterMarkup(def, photo, ticks, bulb) {
    const { x, y, rx, ry, window: readout, hub } = photo;
    const id = def.id;
    const shell = `photo-shell-${id}`;
    const plaqueEraseMask = `photo-hw-plaque-${id}`;
    const instrument = [x - 190, 202, 380, 507];
    const inside = [x - rx * 160 / 115.2, y - ry * 160 / 115.2, rx * 320 / 115.2, ry * 320 / 115.2];
    const [dx, dy, dw, dh] = readout;
    const readoutInset = def.row === "hw" ? 1.5 : 3;
    const engraving = def.row === "hw" ?
      `<g>
        <defs>
          <mask id="${plaqueEraseMask}" maskUnits="userSpaceOnUse" x="${x - 86}" y="211" width="178" height="48">
            <rect x="${x - 78}" y="215.5" width="160" height="37" rx="7" fill="#fff" filter="url(#photo-feather-3)"/>
          </mask>
        </defs>
        <g mask="url(#${plaqueEraseMask})">${slice([x - 74, 245, 148, 5.5], [x - 84, 213, 172, 42])}</g>
        <text id="np-${id}" class="photo-engraving" x="${x}" y="242" text-anchor="middle" font-size="29"></text>
      </g>` : `<title id="np-${id}"></title>`;
    return `<g id="photo-meter-${id}">
      <defs><mask id="${shell}" maskUnits="userSpaceOnUse" x="${x - 190}" y="202" width="380" height="507">
        <g fill="#fff" filter="url(#photo-feather-4)">
          <rect x="${x - 110}" y="208" width="220" height="53" rx="9"/>
          <ellipse cx="${x}" cy="${y}" rx="171" ry="174"/>
          <rect x="${x - 152}" y="${y - 156}" width="304" height="312" rx="54"/>
          <rect x="${x - 111}" y="617" width="222" height="74" rx="10"/>
        </g>
      </mask></defs>
      <g class="photo-shell" filter="url(#photo-shell-drop)"><g mask="url(#${shell})">${slice(instrument)}</g></g>
      ${engraving}
      <svg x="${inside[0]}" y="${inside[1]}" width="${inside[2]}" height="${inside[3]}"
       viewBox="0 0 320 320" preserveAspectRatio="none">
        <g clip-path="url(#photo-dial-window)">
          ${mirroredTile([x - 56, 521, 112, 51], [44,44,116,116])}
          <circle cx="160" cy="160" r="116" fill="url(#glass-overlay)"/>
          <g id="ticks-${id}">${ticks(def, def.defaultScale)}</g>
          <text id="sub-${id}" x="160" y="236" text-anchor="middle" font-size="${def.row === "hw" ? 23 : 17}"
            font-weight="700" fill="#241709" font-family="Georgia, serif" letter-spacing=".6"></text>
          ${bulb(id)}
          <g id="hand-max-${id}" transform="rotate(-135 160 160)" filter="url(#photo-needle-shadow)">
            <path d="M157.3 166 157.6 150 159.6 57 160.7 57 162.8 150 162.9 166Z" fill="url(#photo-needle-black)"/>
          </g>
          <g id="hand-cur-${id}" transform="rotate(-135 160 160)" filter="url(#photo-needle-shadow)">
            <path d="M157.5 165 158.3 149 159.5 56 160.6 53 162.5 149 162.8 165Z" fill="url(#photo-needle-red)"/>
          </g>
          <g clip-path="url(#photo-hub-window)">${slice(hub, [144, 144, 32, 32])}</g>
          <g class="photo-glass-reflection" aria-hidden="true" pointer-events="none">
            <path d="M52 167 A109 109 0 0 1 168 52 Q83 73 59 163Z"
              fill="url(#photo-glass-crescent)" style="filter:blur(1.7px)"/>
            <path d="M54 162 A106 106 0 0 1 153 54" fill="none" stroke="url(#photo-glass-edge)" stroke-width="2.2"/>
            <ellipse cx="92" cy="90" rx="21" ry="5.8" transform="rotate(-43 92 90)"
              fill="#fffdf5" opacity=".36" style="filter:blur(2.4px)"/>
            <path d="M260 146 A103 103 0 0 1 143 260 Q248 246 260 146Z"
              fill="#fff4dd" opacity=".15" style="filter:blur(1.6px)"/>
          </g>
        </g>
      </svg>
      <g filter="url(#photo-window-soft)">${rect(readout, "url(#photo-digital-glass)", 4)}</g>
      ${aperture([dx+4, dy+readoutInset, dw*.43, dh-2*readoutInset], `seg-cur-${id}`)}
      <path d="M${dx+dw*.47} ${dy+dh-7} l14 -22" stroke="#ad7142" stroke-width="1.5" opacity=".8"/>
      ${aperture([dx+dw*.56, dy+readoutInset, dw*.412, dh-2*readoutInset], `seg-max-${id}`)}
    </g>`;
  }

  function get(id) { return document.getElementById(id); }

  function measurePlaqueText(text, fontSize, lsPx) {
    let w = 0;
    const s = String(text || "");
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "W" || ch === "M") w += fontSize * 0.98;
      else if (ch === "m" || ch === "w") w += fontSize * 0.85;
      else if (ch >= "A" && ch <= "Z") w += fontSize * 0.76;
      else if ("ilI1:.,-_/| ".includes(ch)) w += fontSize * 0.39;
      else w += fontSize * 0.59;
    }
    if (s.length > 1) w += (s.length - 1) * lsPx;
    return w;
  }

  function renderEndpointPlaques(dual, target, tags, captions) {
    const activeIdx = target === "ep2" ? 1 : 0;
    const getCaption = (i) => {
      const fallback = String((tags && tags[i]) || `SYS${i + 1}`).slice(0, 4);
      const raw = captions && captions[i] ? String(captions[i]).trim() : "";
      return raw || fallback;
    };
    const makeBankPlaque = (key, cx, text, textId) => {
      const h = dual ? 23 : 24.5;
      const minW = dual ? 122 : 140;
      const maxW = dual ? 592 : 1240;
      const sidePad = Math.round(h * 1.12);
      const isShort = text.length <= 5;
      let fontSize = isShort ? (dual ? 13.2 : 13.8) : (dual ? 12.8 : 13.6);
      const lsPx = isShort ? 1.6 : 0.7;
      let textW = measurePlaqueText(text, fontSize, lsPx);
      const maxTextW = maxW - sidePad * 2;
      if (textW > maxTextW && textW > 0) {
        fontSize = Math.max(9.4, +(fontSize * (maxTextW / textW)).toFixed(2));
        textW = measurePlaqueText(text, fontSize, lsPx);
      }
      const w = Math.min(maxW, Math.max(minW, Math.ceil(textW + sidePad * 2)));
      return brassPlaque({
        key,
        cx,
        cy: 225.5,
        w,
        h,
        text,
        textId,
        fontSize,
        letterSpacing: `${lsPx}px`
      });
    };

    const sig = `${dual ? "D" : "S"}:${target}:${getCaption(0)}|${getCaption(1)}`;
    if (sig === lastCaptionsKey) return;
    lastCaptionsKey = sig;

    if (dual) {
      get("photo-endpoints").innerHTML = [0, 1].map((i) =>
        makeBankPlaque(`bank-${i}`, i === 0 ? 388 : 1079, getCaption(i), `photo-bank-label-${i}`)
      ).join("");
    } else {
      get("photo-endpoints").innerHTML = makeBankPlaque(
        "bank-single",
        755,
        getCaption(activeIdx),
        "photo-bank-label-single"
      );
    }
  }

  function layout(view, target, tags, captions) {
    const previousView = currentView;
    const dual = dualViews.has(view);
    currentView = view;
    currentTarget = target;
    if (previousView !== view) metricGroup = 0;
    const jointY = { "3": manifoldY + singlePad, "6": 1001 + singlePad, dual6: 532, all12: 738 }[view];
    const footerY = jointY + lowerPanelY - manifoldY;
    const height = footerY + originalHeight - lowerPanelY;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.dataset.view = view;
    svg.closest(".chassis-outer").style.setProperty("--photo-aspect", width / height);
    if (previousView !== view) {
      get("photo-metal").innerHTML = cabinetMarkup(view, jointY);
      get("photo-footer").setAttribute("transform", `translate(0 ${footerY-lowerPanelY})`);
    }
    for (let i=0; i<live.gaugeDefs.length; i++) {
      const def = live.gaugeDefs[i];
      const instrument = get(`photo-meter-${def.id}`);
      const photo = meters[i%3];
      const hardware = def.row === "hw";
      const visible = (dual || def.sys === target) && (!hardware || (view === "6" || view === "all12"));
      instrument.style.display = visible ? "" : "none";
      instrument.setAttribute("aria-hidden", String(!visible));
      if (!visible) continue;
      const column = i % 3;
      const bank = def.sys === "ep1" ? 0 : 1;
      const x = dual ? (bank === 0 ? 176 : 867) + 212 * column : photo.x;
      const top = dual ? (hardware ? 500 : 242) : (hardware ? 719 + singlePad : 208 + singlePad);
      const scale = dual ? (hardware ? .40 : .50) : (hardware ? .54 : 1);
      const imageBody = instrument.querySelector(".photo-shell");
      imageBody.style.display = dual || hardware ? "" : "none";
      instrument.setAttribute("transform", `translate(${x} ${top}) scale(${scale}) translate(${-photo.x} -208)`);
    }
    const activeIdx = target === "ep2" ? 1 : 0;
    const activeTag = String(tags[activeIdx] || `SYS${activeIdx + 1}`).slice(0, 4);
    lastCaptionsKey = "";
    renderEndpointPlaques(dual, target, tags, captions);
    const mount = get("photo-session-background");
    mount.innerHTML = sessionBacking(dual);
    if (dual) {
      for (let i = 0; i < tags.length; i++) {
        const t = String(tags[i] || `SYS${i + 1}`).slice(0, 4);
        get(`photo-sessions-label-ep${i + 1}`).textContent = t;
        get(`photo-trace-ep${i + 1}`).textContent = t;
      }
      get("photo-trace-item-1").removeAttribute("transform");
      get("photo-trace-item-2").style.display = "";
    } else {
      get("photo-sessions-label-single").textContent = activeTag;
      get("photo-trace-ep1").textContent = activeTag;
      get("photo-trace-item-1").setAttribute("transform", "translate(80 0)");
      get("photo-trace-item-2").style.display = "none";
    }

    for (let i = 0; i < 2; i++) {
      const key = `ep${i + 1}`;
      const rack = get(`photo-session-${key}`);
      const visible = dual || target === key;
      rack.style.display = visible ? "" : "none";
      rack.setAttribute("aria-hidden", String(!visible));
      rack.removeAttribute("transform");
      positionSessionSlots(rack, i, dual);
    }
    for (const readout of svg.querySelectorAll(".photo-stat")) {
      readout.setAttribute("role", dual ? "img" : "button");
      if (dual) readout.removeAttribute("tabindex");
      else readout.setAttribute("tabindex", "0");
    }
    renderMetrics(lastMetrics);
  }

  function cabinetMarkup(view, jointY) {
    const shelfTop = 205;
    const dual = dualViews.has(view);
    const railX = 1394;
    const fieldWidth = railX - 64;

    if (!dual) {
      const heroSourceH = manifoldY - 206;
      const heroBottom = manifoldY + singlePad;
      const extH = jointY - heroBottom;
      const singleHeader = `<g mask="url(#photo-single-header-mask)">
          <svg x="64" y="206" width="${fieldWidth}" height="${34 + singlePad}" viewBox="0 0 ${fieldWidth} ${34 + singlePad}" overflow="hidden"><use href="#kesselhaus-iron"/></svg>
          ${rect([64, 206, 22, 34 + singlePad], "url(#photo-field-left-fade)")}
          ${rect([railX - 22, 206, 22, 34 + singlePad], "url(#photo-field-right-fade)")}
        </g>
        ${rect([64, 206, fieldWidth, 24], "url(#photo-field-top-fade)")}`;
      const sixExtension = view === "6"
        ? `<g mask="url(#photo-six-extension-mask)">
             <svg x="64" y="${691 + singlePad}" width="${fieldWidth}" height="${extH + 14}" viewBox="0 ${532 - extH - 14} ${fieldWidth} ${extH + 14}" overflow="hidden"><use href="#kesselhaus-iron"/></svg>
             ${rect([64, 691 + singlePad, 22, extH + 14], "url(#photo-field-left-fade)")}
             ${rect([railX - 22, 691 + singlePad, 22, extH + 14], "url(#photo-field-right-fade)")}
           </g>
           ${slice([0, 666, 64, manifoldY - 666], [0, heroBottom, 64, extH])}
           ${slice([railX, 666, 68, manifoldY - 666], [railX, heroBottom, 68, extH])}
           ${slice([1462, 666, 74, manifoldY - 666], [1462, heroBottom, 74, extH])}`
        : "";
      return [
        slice([0, 0, width, 206]),
        slice([64, 206, fieldWidth, heroSourceH], [64, 206 + singlePad, fieldWidth, heroSourceH]),
        singleHeader,
        slice([0, 206, 64, heroSourceH], [0, 206, 64, heroSourceH + singlePad]),
        slice([railX, 206, 68, heroSourceH], [railX, 206, 68, heroSourceH + singlePad]),
        slice([1462, 206, 74, heroSourceH], [1462, 206, 74, heroSourceH + singlePad]),
        sixExtension,
        slice([0, manifoldY, width, originalHeight - manifoldY], [0, jointY, width, originalHeight - manifoldY]),
        gaugeShelf(shelfTop, jointY)
      ].join("");
    }

    const top = 206;
    const fieldHeight = jointY - top;
    const railSource = [206, manifoldY - 206];
    const ironBackplate = `<svg x="64" y="${top}" width="${fieldWidth}" height="${fieldHeight}" viewBox="0 0 ${fieldWidth} ${fieldHeight}" overflow="hidden"><use href="#kesselhaus-iron"/></svg>
       ${rect([64, top, fieldWidth, 24], "url(#photo-field-top-fade)")}`;
    return [
      slice([0, 0, width, top]),
      ironBackplate,
      rect([64, top, 22, fieldHeight], "url(#photo-field-left-fade)"),
      rect([railX - 22, top, 22, fieldHeight], "url(#photo-field-right-fade)"),
      slice([0, railSource[0], 64, railSource[1]], [0, top, 64, fieldHeight]),
      slice([railX, railSource[0], 68, railSource[1]], [railX, top, 68, fieldHeight]),
      slice([1462, railSource[0], 74, railSource[1]], [1462, top, 74, fieldHeight]),
      slice([0, manifoldY, width, originalHeight-manifoldY], [0, jointY, width, originalHeight-manifoldY]),
      gaugeShelf(shelfTop, jointY)
    ].join("");
  }

  function gaugeShelf(top, edge) {
    // Layer the front lip over the photographed manifold so its risers emerge underneath.
    const left = 73;
    const right = 1390;
    const front = `M${left} ${edge-2} H${right} L${right-13} ${edge+15} H${left+15} Z`;
    return `<g class="photo-gauge-shelf">
      <path d="M${left-2} ${top+13} V${edge+5} L${left+15} ${edge+19} H${right-10}
        L${right+5} ${edge+9} V${top+13}" fill="none" stroke="#100a05" stroke-width="9" opacity=".56"/>
      <path d="M${left} ${edge-2} V${top+13} Q${left} ${top+5} ${left+8} ${top+5}
        H${right-8} Q${right} ${top+5} ${right} ${top+13} V${edge-2}"
        fill="none" stroke="#9c8060" stroke-width="2" opacity=".45"/>
      <path d="M${left+15} ${edge+13} H${right-13} L${right+3} ${edge+29} H${left+3} Z"
        fill="url(#photo-ledge-shadow)"/>
      <path d="${front}" fill="url(#photo-iron-tile)" stroke="#21150b" stroke-width="1.5"/>
      <path d="${front}" fill="url(#photo-ledge-metal)"/>
      <path d="M${left+10} ${edge+1} H${right-10}" fill="none" stroke="#b19268" opacity=".45"/>
    </g>`;
  }

  function sessionBacking(dual) {
    return `<svg x="132" y="842" width="366" height="116" viewBox="0 536 366 116" overflow="hidden">
        <use href="#kesselhaus-iron"/>
      </svg>
      ${dual ? `<path d="M313 853 v65" stroke="#1e150f" stroke-opacity=".62" stroke-width="1.6"/>
        ${brassPlaque({ key: "sess-ep1", cx: 236.4, cy: 936.5, w: 76, h: 17.5, textId: "photo-sessions-label-ep1", fontSize: 10.2, letterSpacing: "1.1px" })}
        ${brassPlaque({ key: "sess-ep2", cx: 389.6, cy: 936.5, w: 76, h: 17.5, textId: "photo-sessions-label-ep2", fontSize: 10.2, letterSpacing: "1.1px" })}`
      : brassPlaque({ key: "sess-single", cx: 313, cy: 936.5, w: 84, h: 17.5, textId: "photo-sessions-label-single", fontSize: 10.4, letterSpacing: "1.2px" })}`;
  }

  function positionSessionSlots(rack, bankIndex, dual) {
    const slots = rack.querySelectorAll(".photo-session-slot");
    const sc = dual ? 0.67 : 0.84;
    const cols = dual ? 6 : 9;
    const x0 = dual ? (bankIndex === 0 ? 177.4 : 330.6) : 186.6;
    const dx = dual ? 23.6 : 31.6;
    const y0 = dual ? 861.5 : 870.5;
    const dy = dual ? 23.0 : 35.5;
    slots.forEach((slot, index) => {
      const gx = x0 + (index % cols) * dx;
      const gy = y0 + Math.floor(index / cols) * dy;
      slot.setAttribute("transform", `translate(${gx.toFixed(1)} ${gy.toFixed(1)}) scale(${sc})`);
    });
  }

  function sessions(key, allowed, running) {
    const rack = get(`photo-session-${key}`);
    const signature = [allowed, running].join("/");
    if (rack.dataset.sessions === signature) return;
    rack.dataset.sessions = signature;
    const socket = [212, 858, 33, 34];
    const lit = [168, 858, 33, 34];
    rack.innerHTML = `<title>${running} active / ${allowed} configured sessions</title>` +
      Array.from({length:18}, (_, index) => {
        const installed = index < allowed;
        const on = index < running;
        return `<g class="photo-session-slot" data-slot="${index + 1}">
          <ellipse cx=".8" cy="2.4" rx="17.2" ry="17.5" fill="url(#photo-slot-shadow)"/>
          ${installed && on ? `<circle r="21" fill="url(#photo-green-spill)"/>` : ""}
          <g mask="url(#photo-session-lamp-mask)" class="${installed && !on ? "photo-lamp-off" : ""}">
            ${slice(installed ? lit : socket, [-16.5, -17, 33, 34])}
          </g>
        </g>`;
      }).join("");
    positionSessionSlots(rack, key === "ep2" ? 1 : 0, dualViews.has(currentView));
  }

  function renderMetrics(metrics) {
    lastMetrics = metrics;
    if (!svg || metrics.length < 6) return;
    const dual = dualViews.has(currentView);
    const shortValue = (value) => {
      const m = String(value ?? "").match(/(-?\d+(?:\.\d+)?)\s*(?:[+/]\s*\d+(?:\.\d+)?[KMG]?\s*)?(GiB|GB|G|MB|M|K|W|%)?(?![A-Za-z])/i);
      if (!m) return "--";
      const numStr = m[1];
      const rawUnit = (m[2] || "").toUpperCase();
      const unit = (rawUnit === "GIB" || rawUnit === "G") ? "GB" : (rawUnit === "MB" ? "M" : rawUnit);
      if (unit === "GB" && Math.abs(parseFloat(numStr)) >= 100 && numStr.includes(".")) {
        return `${Math.round(parseFloat(numStr))}GB`;
      }
      return `${numStr}${unit}`;
    };
    const describe = ({ label, value }) => `${label.replace(/<br\s*\/?>/gi, " ")} ${value}`;

    for (let i = 0; i < 3; i++) {
      const cell = get(`photo-stat-${i}`);
      const readings = dual ? [metrics[i], metrics[i+3]] : [metrics[metricGroup*3 + i]];
      if (dual) {
        const innerWidth = footerReadouts[i][2] - 10;
        cell.innerHTML = readings.map(({ value }, row) => `
          <svg x="8" y="${17 * row - 3}" width="${innerWidth - 8}" height="16.5" data-endpoint="${row+1}">
            ${live.digits(shortValue(value), "amber")}
          </svg>`).join("");
      } else {
        cell.innerHTML = live.digits(shortValue(readings[0].value), "amber");
      }
      const description = readings.map(describe).join(" · ");
      cell.parentElement.querySelector("title").textContent = description;
      cell.parentElement.setAttribute("aria-label", dual ? description : `${description}. Change digital readings`);
    }

    get("photo-stat-slots").innerHTML = dual ? footerReadouts.map(([x, y, w]) => `
      <path d="M ${x+3} ${y+18} h ${w-6}" stroke="#815937" stroke-width=".6" opacity=".7"/>
      ${[1, 2].map((slot, row) =>
        `<text class="photo-stat-index" x="${x+8}" y="${y + 13 + row*17}">${slot}</text>`).join("")}`).join("") : "";
  }

  function cycleMetrics() {
    if (dualViews.has(currentView)) return;
    metricGroup = 1 - metricGroup;
    renderMetrics(lastMetrics);
  }

  function setStatus(status) {
    get("photo-control-setup").setAttribute("aria-label", `Setup · ${status}`);
  }

  function switchState({ source, dialCount, idle, sim, tags }) {
    const posTags = [
      String((tags && tags[0]) || "SYS1").slice(0, 4),
      String((tags && tags[1]) || "SYS2").slice(0, 4),
      "BOTH"
    ];
    for (let i = 0; i < 3; i++) {
      const posEl = get(`photo-pos-source-${i}`);
      if (posEl) posEl.textContent = posTags[i];
    }
    const sourceIndex = source === "ep1" ? 0 : source === "ep2" ? 1 : 2;
    const sourceLabel = posTags[sourceIndex];
    const labels = {
      source: `Source ${sourceLabel}. Change source`,
      dials: `${dialCount} gauges. Change gauge count`,
      idle: `Idle zero ${idle ? "on" : "off"}. Toggle idle zero`,
      simulate: `Simulation ${sim ? "on" : "off"}. Toggle simulation`
    };
    for (const [key,label] of Object.entries(labels)) {
      get(`photo-control-${key}`).setAttribute("aria-label", label);
    }
    get("photo-control-idle").setAttribute("aria-pressed", idle);
    get("photo-control-simulate").setAttribute("aria-pressed", sim);
    rotateActuator("source", [-40, 0, 40][sourceIndex]);
    rotateActuator("dials", { 3: -40, 6: 0, 12: 40 }[dialCount]);
    flipActuator("idle", idle);
    flipActuator("simulate", sim);

    setLamp("source", sourceIndex);
    setLamp("dials", [3, 6, 12].indexOf(dialCount));
    setLamp("idle", idle ? 0 : -1);
    setLamp("simulate", sim ? 0 : -1);
  }

  function setCaptions(tags, captions) {
    if (!svg || !currentView) return;
    renderEndpointPlaques(dualViews.has(currentView), currentTarget, tags, captions);
  }

  return { mount, layout, setCaptions, sessions, renderMetrics, switchState, setStatus, setSetupOpen };
})();

