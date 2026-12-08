/* Photo coordinates are in the 1536 × 1024 reference image. */
const Kesselhaus = (() => {
  const width = 1536;
  const originalHeight = 1024;
  const lowerPanelY = 818;
  const manifoldY = 705;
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
  const controlAxisY = 144;
  const knobOuterRadius = 48.5;
  const leverBaseRadiusX = 24;
  const leverBaseOffsetX = 1;
  const originalControls = [[265, 116], [435, 70], [580, 70], [758, 140], [933, 70], [1121, 87], [1280, 116]];
  const controls = [
    { id: "source", center: 150, label: "Source", title: "SOURCE", positions: ["1", "2", "1+2"] },
    { id: "idle", center: 372, label: "Idle zero", title: "IDLE ZERO" },
    { id: "reset", center: 594, label: "Reset peaks", title: "RESET MAX" },
    { id: "dials", center: 816, label: "Dial count", title: "GAUGES", positions: ["3", "6", "12"] },
    { id: "simulate", center: 1038, label: "Simulation", title: "SIMULATE" },
    { id: "setup", center: 1260, label: "Setup", title: "SETUP" }
  ];
  let svg;
  let live;
  let currentView;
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
        <pattern id="photo-iron-tile" patternUnits="userSpaceOnUse" width="324" height="156">
          ${mirroredTile([457, 632, 162, 78], [0,0,162,78])}
        </pattern>
        <clipPath id="photo-session-lamp-window"><ellipse cx="0" cy="0" rx="15.5" ry="15.9"/></clipPath>
        <linearGradient id="photo-recess-shadow" x2="0" y2="1">
          <stop offset="0" stop-color="#130c0790"/>
          <stop offset=".2" stop-color="#100a0440"/>
          <stop offset=".76" stop-color="#170e063a"/>
          <stop offset="1" stop-color="#1b110880"/>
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
        <linearGradient id="photo-steel-mask" x1="0" x2="1" y1="0" y2="0">
          <stop stop-color="#000"/>
          <stop offset=".085" stop-color="#fff"/>
          <stop offset=".915" stop-color="#fff"/>
          <stop offset="1" stop-color="#000"/>
        </linearGradient>
        <clipPath id="photo-control-plaque">
          <path d="M5 7 9 2 108 2 112 7 116 10 116 24 110 29 7 29 1 24 1 10Z"/>
        </clipPath>
        <mask id="photo-plaque-lettering" maskUnits="userSpaceOnUse" x="30" y="5" width="56" height="22">
          <rect x="30" y="6" width="56" height="20" rx="3" fill="url(#photo-steel-mask)"/>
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
          <stop stop-color="#120b06"/><stop offset=".45" stop-color="#211309"/><stop offset="1" stop-color="#110905"/>
        </linearGradient>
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
        <g id="photo-trace-legend" aria-hidden="true" visibility="hidden">
          <path d="M779 873 h14" stroke="#ead19c" stroke-width="1.5"/>
          <text x="796" y="876" id="photo-trace-ep1"></text>
          <path d="M859 873 h14" stroke="#d78a67" stroke-width="1.5" stroke-dasharray="3 2"/>
          <text x="876" y="876" id="photo-trace-ep2"></text>
        </g>
        ${footerReadouts.map((area, i) =>
          `<g class="photo-stat">
            <title></title>${rect(area, "url(#photo-digital-glass)", 3)}
            ${aperture([area[0]+5, area[1]+4, area[2]-10, area[3]-8], `photo-stat-${i}`)}
          </g>`).join("")}
        <g id="photo-stat-slots" aria-hidden="true" pointer-events="none"></g>
      </g>
      <g id="photo-controls">
        <g aria-hidden="true" pointer-events="none">
          ${originalControls.map(([x, w], i) => controlBacking(i, x, w)).join("")}
          ${controls.map(actuatorMarkup).join("")}
          ${controls.map(plateMarkup).join("")}
        </g>
        ${controls.map(({ id, center, label }) => {
          const rotary = rotaryControls.has(id);
          const w = rotary ? 104 : 62;
          const h = rotary ? 104 : 94;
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

  function plateMarkup({ id, center, title, positions }) {
    const edge = rotaryControls.has(id) ? knobOuterRadius : leverBaseOffsetX + leverBaseRadiusX;
    const lampX = 20;
    const rows = positions ? positions.map((label, i) => {
      const y = (i - (positions.length - 1)/2) * 21;
      return `${lampMarkup(lampX, y, i)}
        <text class="photo-plate-position" x="52" y="${y+4.5}">${label}</text>`;
    }).join("") : lampMarkup(lampX, 0, 0);

    return `<g id="photo-plate-${id}" transform="translate(${center+edge} ${controlAxisY})">
      ${rows}
      <g transform="translate(4 -58) scale(.9 .87)">
        <path d="M5 7 9 2 108 2 112 7 116 10 116 24 110 29 7 29 1 24 1 10Z"
          transform="translate(0 2)" fill="#130d09" opacity=".8"/>
        <g clip-path="url(#photo-control-plaque)">
          ${slice([210, 208, 228, 50], [0, 0, 117, 31])}
          <g mask="url(#photo-plaque-lettering)">${slice([245, 218, 37, 32], [30, 6, 56, 20])}</g>
        </g>
      </g>
      <text class="photo-plate-title" x="56.65" y="-40">${title}</text>
    </g>`;
  }

  function lampMarkup(x, y, position) {
    return `<g class="photo-control-lamp" data-position="${position}" data-lit="false" transform="translate(${x} ${y}) scale(.88)">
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

  function controlBacking(id, center, width) {
    const repairMask = `photo-clearance-${id}`;
    return `<g transform="translate(${center-width/2} 83)">
      <defs><mask id="${repairMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="111">
        <rect width="${width}" height="111" rx="1" fill="url(#photo-steel-mask)"/>
      </mask></defs>
      <g mask="url(#${repairMask})">${slice([991, 83, 96, 111], [0, 0, width, 111])}</g>
    </g>`;
  }

  function actuatorMarkup({ id, center }) {
    const rotary = rotaryControls.has(id);
    const part = rotary ? `
      <circle cy="3" r="${knobOuterRadius}" fill="#130d09" opacity=".8"/>
      <g clip-path="url(#photo-rotary-disc)">
        <g class="photo-actuator" id="photo-actuator-${id}">${slice([218, 89, 94, 94], [-47, -47, 94, 94])}</g>
      </g>
      <circle r="46.75" fill="none" stroke="#291d14" stroke-width="1.5"/>
      <path d="M -43 -13 A 45 45 0 0 1 9 -44" fill="none" stroke="#bc9b71" opacity=".43"/>
    ` : `
      <ellipse cx="${leverBaseOffsetX}" cy="3.5" rx="${leverBaseRadiusX}" ry="23" fill="#140b06" opacity=".77"/>
      <ellipse rx="23" ry="23" fill="url(#photo-switch-well)"/>
      <g clip-path="url(#photo-switch-socket)">${slice([411, 117, 46, 46], [-23, -23, 46, 46])}</g>
      <g class="photo-actuator photo-lever" id="photo-actuator-${id}">
        <path d="M -6 2 L -1 -35 Q 6 -44 11 -34 L 8 4 Z" transform="translate(2 2)" fill="#160c05" opacity=".72"/>
        <g clip-path="url(#photo-switch-shaft)">${slice([422, 96, 26, 52], [-12, -44, 26, 52])}</g>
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
      { transform: "scaleY(1)" },
      { transform: "scaleY(-1)", offset: .36 },
      { transform: "scaleY(-1)", offset: .64 },
      { transform: "scaleY(1)" }
    ], { duration, easing: "ease-in-out" });
    stroke.onfinish = () => setLamp("reset", -1);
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
    const instrument = [x - 190, 202, 380, 507];
    const inside = [x - rx * 160 / 115.2, y - ry * 160 / 115.2, rx * 320 / 115.2, ry * 320 / 115.2];
    const [dx, dy, dw, dh] = readout;
    const readoutInset = def.row === "hw" ? 1.5 : 3;
    const engraving = def.row === "hw" ?
      `<g>
        ${slice([x - 81, 247, 158, 9], [x - 93, 218, 186, 36])}
        <text id="np-${id}" class="photo-engraving" x="${x}" y="242" text-anchor="middle" font-size="29"></text>
      </g>` : `<title id="np-${id}"></title>`;
    return `<g id="photo-meter-${id}">
      <defs><clipPath id="${shell}">
        <rect x="${x-123}" y="205" width="246" height="62" rx="8"/>
        <ellipse cx="${x}" cy="${y}" rx="185" ry="178"/>
        <rect x="${x-124}" y="610" width="248" height="96" rx="11"/>
      </clipPath></defs>
      <g class="photo-shell" clip-path="url(#${shell})">${slice(instrument)}</g>
      ${engraving}
      <svg x="${inside[0]}" y="${inside[1]}" width="${inside[2]}" height="${inside[3]}"
       viewBox="0 0 320 320" preserveAspectRatio="none">
        <g clip-path="url(#photo-dial-window)">
          ${mirroredTile([x - 56, 521, 112, 51], [44,44,116,116])}
          <circle cx="160" cy="160" r="116" fill="url(#glass-overlay)"/>
          <g id="ticks-${id}">${ticks(def, def.defaultScale)}</g>
          <text id="sub-${id}" x="160" y="229" text-anchor="middle" font-size="9" fill="#36271a"
            font-family="Georgia, serif" letter-spacing=".85"></text>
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
      ${rect(readout, "url(#photo-digital-glass)", 4)}
      ${aperture([dx+4, dy+readoutInset, dw*.43, dh-2*readoutInset], `seg-cur-${id}`)}
      <path d="M${dx+dw*.47} ${dy+dh-7} l14 -22" stroke="#ad7142" stroke-width="1.5" opacity=".8"/>
      ${aperture([dx+dw*.56, dy+readoutInset, dw*.412, dh-2*readoutInset], `seg-max-${id}`)}
    </g>`;
  }

  function get(id) { return document.getElementById(id); }

  function layout(view, target, tags) {
    const previousView = currentView;
    const dual = dualViews.has(view);
    currentView = view;
    if (previousView !== view) metricGroup = 0;
    const jointY = { "3": manifoldY, "6": 1001, dual6: 532, all12: 738 }[view];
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
      const top = dual ? (hardware ? 498 : 238) : (hardware ? 719 : 208);
      const scale = dual ? (hardware ? .40 : .50) : (hardware ? .54 : 1);
      const imageBody = instrument.querySelector(".photo-shell");
      imageBody.style.display = dual || hardware ? "" : "none";
      instrument.setAttribute("transform", `translate(${x} ${top}) scale(${scale}) translate(${-photo.x} -208)`);
    }
    get("photo-endpoints").replaceChildren();
    if (dual) {
      for (let i=0;i<2;i++) {
        const label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", i === 0 ? "388" : "1079");
        label.setAttribute("y", "226");
        label.setAttribute("class", "photo-bank-label");
        label.textContent = tags[i];
        get("photo-endpoints").append(label);
      }
    }
    const mount = get("photo-session-background");
    mount.innerHTML = sessionBacking(dual);
    if (dual) {
      for (let i = 0; i < tags.length; i++) {
        get(`photo-sessions-label-ep${i + 1}`).textContent = tags[i];
        get(`photo-trace-ep${i + 1}`).textContent = tags[i];
      }
    }
    get("photo-trace-legend").setAttribute("visibility", dual ? "visible" : "hidden");

    for (let i = 0; i < 2; i++) {
      const key = `ep${i + 1}`;
      const rack = get(`photo-session-${key}`);
      const visible = dual || target === key;
      rack.style.display = visible ? "" : "none";
      rack.setAttribute("aria-hidden", String(!visible));
      rack.setAttribute("transform", dual ? `translate(${167 + 149*i} 869) scale(.49)` : "translate(167 856)");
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
    if (view === "3") {
      return `<use href="#kesselhaus-photo"/>${gaugeShelf(shelfTop, jointY)}`;
    }

    const dual = dualViews.has(view);
    const top = dual ? 206 : manifoldY;
    const fieldHeight = jointY - top;
    const railSource = dual ? [206, manifoldY - 206] : [666, manifoldY - 666];
    const railX = 1394;
    return [
      slice([0, 0, width, top]),
      rect([64, top, railX - 64, fieldHeight], "url(#photo-iron-tile)"),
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
    return `${slice([457, 632, 162, 78], sessionWell)}
      ${rect(sessionWell, "url(#photo-recess-shadow)", 3)}
      ${dual ? `<path d="M313 867 v58" stroke="#271e17" stroke-width="2"/>
        <text class="photo-session-label" id="photo-sessions-label-ep1" x="239" y="924"></text>
        <text class="photo-session-label" id="photo-sessions-label-ep2" x="388" y="924"></text>` : ""}`;
  }

  function sessions(key, allowed, running) {
    const rack = get(`photo-session-${key}`);
    const signature = [allowed, running].join("/");
    if (rack.dataset.sessions === signature) return;
    rack.dataset.sessions = signature;
    const socket = [212, 858, 33, 34];
    const lit = [168, 858, 33, 34];
    rack.innerHTML = `<title>${running} active / ${allowed} configured sessions</title>` +
      Array.from({length:16}, (_, index) => {
        const x = 17 + 37.05 * (index % 8);
        const y = index < 8 ? 23 : 68;
        const installed = index < allowed;
        const on = index < running;
        return `<g class="photo-session-slot" data-slot="${index + 1}" transform="translate(${x} ${y})">
          <ellipse cx="1" cy="2.8" rx="16.1" ry="16.3" fill="#100905" opacity=".8"/>
          <g clip-path="url(#photo-session-lamp-window)" class="${installed && !on ? "photo-lamp-off" : ""}">
            ${slice(installed ? lit : socket, [-16.5, -17, 33, 34])}
          </g>
        </g>`;
      }).join("");
  }

  function renderMetrics(metrics) {
    lastMetrics = metrics;
    if (!svg || metrics.length < 6) return;
    const dual = dualViews.has(currentView);
    const shortValue = (value) => String(value).match(/-?\d+(?:\.\d+)?\s*[KMG%]?/i)?.[0].trim() || "--";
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
    const sourceIndex = source === "ep1" ? 0 : source === "ep2" ? 1 : 2;
    const sourceLabel = sourceIndex === 2 ? "BOTH" : tags[sourceIndex];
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

  return { mount, layout, sessions, renderMetrics, switchState, setStatus, setSetupOpen };
})();

