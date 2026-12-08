/* Photo coordinates are in the 1536 × 1024 reference image. */
const Kesselhaus = (() => {
  const width = 1536;
  const originalHeight = 1024;
  const lowerPanelY = 818;
  const manifoldY = 705;
  const sessionWell = [167, 852, 294, 94];
  const dualViews = new Set(["dual6", "all12"]);
  const meters = [
    { x: 322, y: 447, rx: 147, ry: 155, window: [233, 639, 180, 39], hub: [302, 428, 40, 40] },
    { x: 755, y: 447, rx: 146, ry: 155, window: [667, 638, 180, 41], hub: [735, 428, 40, 40] },
    { x: 1195, y: 445, rx: 146, ry: 155, window: [1106, 636, 177, 42], hub: [1175, 425, 40, 40] }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const footerReadouts = [[1052, 881, 80, 36], [1169, 881, 80, 36], [1286, 881, 79, 36]];
  const controls = [
    ["source", 212, 85, 106, 106, "Source", "SOURCE"],
    ["idle", 397, 89, 76, 82, "Idle zero", "IDLE ZERO"],
    ["reset", 542, 89, 76, 82, "Reset peaks", "RESET MAX"],
    ["dials", 702, 84, 112, 106, "Dial count", "GAUGES"],
    ["simulate", 895, 89, 76, 82, "Simulation", "SIMULATE"],
    ["metrics", 1083, 89, 76, 82, "Change digital readings", "READOUTS"],
    ["setup", 1227, 84, 106, 106, "Setup", "SETUP"]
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
          `<g class="photo-stat" tabindex="0" role="button" aria-label="Change digital readings">
            <title></title>${rect(area, "url(#photo-digital-glass)", 3)}
            ${aperture([area[0]+5, area[1]+4, area[2]-10, area[3]-8], `photo-stat-${i}`)}
          </g>`).join("")}
        <g id="photo-stat-slots" aria-hidden="true" pointer-events="none"></g>
      </g>
      <g id="photo-controls">
        ${controls.map(([id,x,y,w,h,label]) =>
          `<foreignObject x="${x}" y="${y}" width="${w}" height="${h}">
            <button xmlns="http://www.w3.org/1999/xhtml" id="photo-control-${id}" class="photo-control"
              type="button" aria-label="${label}"></button>
          </foreignObject>`).join("")}
        <g class="photo-control-labels" aria-hidden="true" pointer-events="none">
          ${controls.map(([, x,, w,,, label]) =>
            `<text x="${x + w/2}" y="82">${label}</text>`).join("")}
          <text id="photo-source-state" class="photo-control-state" x="265" y="195"></text>
          <text id="photo-gauge-state" class="photo-control-state" x="758" y="195"></text>
          <text id="photo-idle-state" class="photo-control-state" x="479" y="158"></text>
          <text id="photo-sim-state" class="photo-control-state" x="977" y="158"></text>
          <g id="photo-toggle-indicators"></g>
        </g>
      </g>`;
    host.prepend(svg);
    svg.querySelector("#photo-scope-mount").appendChild(canvas);
    for (const def of gaugeDefs) makeGauge(def);
    for (const [id] of controls) {
      get(`photo-control-${id}`).addEventListener("click", id === "metrics" ? cycleMetrics : bind[id]);
    }
    for (const item of svg.querySelectorAll(".photo-stat")) {
      item.addEventListener("click", cycleMetrics);
      item.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          cycleMetrics();
        }
      });
    }
  }

  function meterMarkup(def, photo, ticks, bulb) {
    const { x, y, rx, ry, window: readout, hub } = photo;
    const id = def.id;
    const shell = `photo-shell-${id}`;
    const instrument = [x - 190, 202, 380, 507];
    const inside = [x - rx * 160 / 115.2, y - ry * 160 / 115.2, rx * 320 / 115.2, ry * 320 / 115.2];
    const [dx, dy, dw, dh] = readout;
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
        </g>
      </svg>
      ${rect(readout, "url(#photo-digital-glass)", 4)}
      ${aperture([dx+4, dy+4, dw*.43, dh-8], `seg-cur-${id}`)}
      <path d="M${dx+dw*.47} ${dy+dh-7} l14 -22" stroke="#ad7142" stroke-width="1.5" opacity=".8"/>
      ${aperture([dx+dw*.56, dy+4, dw*.412, dh-8], `seg-max-${id}`)}
    </g>`;
  }

  function get(id) { return document.getElementById(id); }

  function layout(view, target, tags) {
    const previousView = currentView;
    const dual = dualViews.has(view);
    currentView = view;
    if (previousView !== view) metricGroup = 0;
    const jointY = view === "dual6" ? 535 : 745;
    const footerY = view === "3" ? lowerPanelY : view === "6" ? 1119 : jointY + lowerPanelY - manifoldY;
    const height = footerY + originalHeight - lowerPanelY;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.dataset.view = view;
    svg.closest(".chassis-outer").style.setProperty("--photo-aspect", width / height);
    if (previousView !== view) {
      get("photo-metal").innerHTML = cabinetMarkup(view, jointY, footerY);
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
      const top = dual ? (hardware ? 498 : 238) : (hardware ? 831 : 208);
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
      rack.setAttribute("transform", dual ? `translate(${167 + 149*i} 862) scale(.48)` : "translate(167 851)");
    }
    const metricSwitch = get("photo-control-metrics");
    metricSwitch.setAttribute("aria-label", dual ? "Swap endpoint rows" : "Change digital readings");
    renderMetrics(lastMetrics);
  }

  function cabinetMarkup(view, jointY, footerY) {
    if (view === "3") return `<use href="#kesselhaus-photo"/>`;

    if (view === "6") {
      // Insert this row *after* the unbroken three-gauge manifold and its bend.
      const extensionHeight = footerY - lowerPanelY;
      return [
        slice([0, 0, width, lowerPanelY]),
        rect([64, lowerPanelY, 1398, extensionHeight], "url(#photo-iron-tile)"),
        slice([0, 426, 64, 250], [0, lowerPanelY, 64, extensionHeight]),
        slice([1462, 426, 74, 250], [1462, lowerPanelY, 74, extensionHeight]),
        slice([0, lowerPanelY, width, originalHeight-lowerPanelY], [0, footerY, width, originalHeight-lowerPanelY])
      ].join("");
    }

    const top = 206;
    const fieldHeight = jointY - top;
    const railHeight = manifoldY - top;
    const railX = 1394;
    // The full pipe stays in the uninterrupted right-hand rail and the lower slice.
    return [
      slice([0, 0, width, top]),
      rect([64, top, railX - 64, fieldHeight], "url(#photo-iron-tile)"),
      slice([0, top, 64, railHeight], [0, top, 64, fieldHeight]),
      slice([railX, top, width - railX, railHeight], [railX, top, width - railX, fieldHeight]),
      slice([0, manifoldY, width, originalHeight-manifoldY], [0, jointY, width, originalHeight-manifoldY]),
      ...meters.map(({ x }) => manifoldFlange(x, jointY))
    ].join("");
  }

  function manifoldFlange(x, y) {
    // The original collars plug into a visible flange where they meet the extended plate.
    const cap = `photo-flange-${x}`;
    const profile = "M 3 19 3 8 11 2 61 2 69 8 69 19 61 24 11 24 Z";
    return `<g transform="translate(${x-36} ${y-16})">
      <defs><clipPath id="${cap}"><path d="${profile}"/></clipPath></defs>
      <path d="${profile}" transform="translate(2 3)" fill="#0f0906" opacity=".8"/>
      <g clip-path="url(#${cap})">${slice([x-36, 686, 72, 25], [0, 0, 72, 25])}</g>
      <path d="M 4 8 11 2 61 2 68 8" fill="none" stroke="#ba9366" stroke-width="1.25" opacity=".8"/>
      <path d="M 3 19 11 24 61 24 69 19" fill="none" stroke="#3b2415" stroke-width="1.3"/>
    </g>`;
  }

  function sessionBacking(dual) {
    return `${slice([457, 632, 162, 78], sessionWell)}
      ${rect(sessionWell, "url(#photo-recess-shadow)", 3)}
      ${dual ? `<path d="M313 856 v88" stroke="#271e17" stroke-width="2"/>
        <text class="photo-session-label" id="photo-sessions-label-ep1" x="237" y="937"></text>
        <text class="photo-session-label" id="photo-sessions-label-ep2" x="387" y="937"></text>` : ""}`;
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
        const y = index < 8 ? 24 : 74;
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
    const order = metricGroup ? [1, 0] : [0, 1];
    const shortValue = (value) => String(value).match(/-?\d+(?:\.\d+)?\s*[KMG%]?/i)?.[0].trim() || "--";
    const describe = ({ label, value }) => `${label.replace(/<br\s*\/?>/gi, " ")} ${value}`;

    for (let i = 0; i < 3; i++) {
      const cell = get(`photo-stat-${i}`);
      const item = metrics[metricGroup*3 + i];
      const readings = dual ? order.map((slot) => metrics[slot*3 + i]) : [item];
      if (dual) {
        const innerWidth = footerReadouts[i][2] - 10;
        cell.innerHTML = readings.map(({ value }, row) => `
          <svg x="8" y="${17 * row - 3}" width="${innerWidth - 8}" height="16.5" data-endpoint="${order[row]+1}">
            ${live.digits(shortValue(value), "amber")}
          </svg>`).join("");
      } else {
        cell.innerHTML = live.digits(shortValue(item.value), "amber");
      }
      const description = readings.map(describe).join(" · ");
      cell.parentElement.querySelector("title").textContent = description;
      cell.parentElement.setAttribute("aria-label", `${description}. ${dual ? "Swap endpoint rows" : "Change digital readings"}`);
    }

    get("photo-stat-slots").innerHTML = dual ? footerReadouts.map(([x, y, w]) => `
      <path d="M ${x+3} ${y+18} h ${w-6}" stroke="#815937" stroke-width=".6" opacity=".7"/>
      ${order.map((slot, row) =>
        `<text class="photo-stat-index" x="${x+8}" y="${y + 13 + row*17}">${slot+1}</text>`).join("")}`).join("") : "";
  }

  function cycleMetrics() {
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
    get("photo-source-state").textContent = sourceLabel;
    get("photo-gauge-state").textContent = dialCount;
    get("photo-idle-state").textContent = idle ? "ON" : "OFF";
    get("photo-sim-state").textContent = sim ? "ON" : "OFF";

    const detents = (x, selected) => Array.from({length:3}, (_, i) =>
      `<circle cx="${x + 8*i}" cy="186" r="2" class="photo-detent${i === selected ? " selected" : ""}"/>`).join("");
    get("photo-toggle-indicators").innerHTML = detents(226, sourceIndex) +
      detents(724, [3,6,12].indexOf(dialCount));
  }

  return { mount, layout, sessions, renderMetrics, switchState, setStatus };
})();

