/* Photo coordinates are in the 1536 × 1024 reference image. */
const Kesselhaus = (() => {
  const width = 1536;
  const originalHeight = 1024;
  const footerTop = 717;
  const meters = [
    { x: 322, y: 447, rx: 147, ry: 155, window: [233, 639, 180, 39], hub: [302, 428, 40, 40] },
    { x: 755, y: 447, rx: 146, ry: 155, window: [667, 638, 180, 41], hub: [735, 428, 40, 40] },
    { x: 1195, y: 445, rx: 146, ry: 155, window: [1106, 636, 177, 42], hub: [1175, 425, 40, 40] }
  ];
  const svgNS = "http://www.w3.org/2000/svg";
  const footerReadouts = [[1052, 881, 80, 36], [1169, 881, 80, 36], [1286, 881, 79, 36]];
  const controls = [
    ["source", 216, 79, 99, 98, "Telemetry source"],
    ["idle", 396, 83, 73, 83, "Idle zero"],
    ["reset", 523, 83, 75, 83, "Reset peaks"],
    ["dials", 699, 80, 107, 100, "Gauge count"],
    ["simulate", 859, 83, 75, 83, "Simulation"],
    ["metrics", 982, 83, 78, 83, "Change digital readings"],
    ["setup", 1191, 80, 112, 99, "Setup"]
  ];
  let svg;
  let live;
  let currentView;
  let currentTarget;
  let activeTags;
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
        <clipPath id="photo-session-lamp-window"><ellipse cx="17.5" cy="18.5" rx="14.9" ry="15.3"/></clipPath>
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
        ${footerReadouts.map((area, i) =>
          `<g class="photo-stat" tabindex="0" role="button" aria-label="Change digital readings">
            <title></title>${rect(area, "url(#photo-digital-glass)", 3)}
            ${aperture([area[0]+5, area[1]+4, area[2]-10, area[3]-8], `photo-stat-${i}`)}
          </g>`).join("")}
      </g>
      <g id="photo-controls">
        ${controls.map(([id,x,y,w,h,label]) =>
          `<foreignObject x="${x}" y="${y}" width="${w}" height="${h}">
            <button xmlns="http://www.w3.org/1999/xhtml" id="photo-control-${id}" class="photo-control"
              type="button" aria-label="${label}" title="${label}"></button>
          </foreignObject>`).join("")}
        <g id="photo-toggle-indicators" pointer-events="none"></g>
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
    const dual = view === "dual6" || view === "all12";
    currentView = view;
    currentTarget = target;
    activeTags = tags;
    if (previousView !== view) metricGroup = 0;
    const bottomY = { "3": footerTop, "6": 1014, dual6: 559, all12: 747 }[view];
    const height = bottomY + originalHeight - footerTop;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.dataset.view = view;
    svg.closest(".chassis-outer").style.setProperty("--photo-aspect", width / height);
    if (previousView !== view) {
      get("photo-metal").innerHTML = view === "3" ? `<use href="#kesselhaus-photo"/>` : [
        slice([0, 0, width, dual ? 206 : footerTop]),
        rect([64, dual ? 206 : footerTop, 1347, bottomY - (dual ? 206 : footerTop)], "url(#photo-iron-tile)"),
        slice([0, 229, 64, 465], [0, dual ? 206 : footerTop, 64, bottomY - (dual ? 206 : footerTop)]),
        slice([1411, 229, 125, 465], [1411, dual ? 206 : footerTop, 125, bottomY - (dual ? 206 : footerTop)]),
        slice([0, footerTop, width, originalHeight-footerTop], [0, bottomY, width, originalHeight-footerTop])
      ].join("");
      get("photo-footer").setAttribute("transform", `translate(0 ${bottomY-footerTop})`);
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
      const x = dual ? (bank === 0 ? 179 : 882) + 225 * column : photo.x;
      const top = dual ? (hardware ? 498 : 238) : (hardware ? 729 : 208);
      const scale = dual ? (hardware ? .40 : .50) : (hardware ? .54 : 1);
      const imageBody = instrument.querySelector(".photo-shell");
      imageBody.style.display = dual || hardware ? "" : "none";
      instrument.setAttribute("transform", `translate(${x} ${top}) scale(${scale}) translate(${-photo.x} -208)`);
    }
    get("photo-endpoints").replaceChildren();
    if (dual) {
      for (let i=0;i<2;i++) {
        const label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", i === 0 ? "402" : "1106");
        label.setAttribute("y", "226");
        label.setAttribute("class", "photo-bank-label");
        label.textContent = tags[i];
        get("photo-endpoints").append(label);
      }
    }
    const originalSocketArea = [158, 851, 346, 103];
    get("photo-session-background").innerHTML = dual ? `${rect(originalSocketArea, "#211910", 4)}
      ${slice([457, 632, 162, 78], [162,855,338,95])}
      <path d="M330 856 v92" stroke="#382d23" stroke-width="1.5"/>
      <text class="photo-session-label" id="photo-sessions-label-ep1" x="244" y="940"></text>
      <text class="photo-session-label" id="photo-sessions-label-ep2" x="416" y="940"></text>` : "";
    if (dual) {
      get("photo-sessions-label-ep1").textContent = tags[0];
      get("photo-sessions-label-ep2").textContent = tags[1];
    }
    get("photo-session-ep1").style.display = dual || target === "ep1" ? "" : "none";
    get("photo-session-ep2").style.display = dual || target === "ep2" ? "" : "none";
    get("photo-session-ep1").setAttribute("transform", dual ? "translate(158 867) scale(.5)" : "translate(158 851)");
    get("photo-session-ep2").setAttribute("transform", dual ? "translate(331 867) scale(.5)" : "translate(158 851)");
    renderMetrics(lastMetrics);
  }

  function sessions(key, allowed, running) {
    const rack = get(`photo-session-${key}`);
    const signature = [allowed, running].join("/");
    if (rack.dataset.sessions === signature) return;
    rack.dataset.sessions = signature;
    const socket = [211, 857, 35, 38];
    const lit = [169, 856, 35, 38];
    rack.innerHTML = `<title>${running} active / ${allowed} configured sessions</title>` +
      Array.from({length:16}, (_, index) => {
        const col = index % 8;
        const row = Math.floor(index / 8);
        const area = [12+42.2*col, 5+53*row, 35, 38];
        if (index >= allowed) return slice(socket, area);
        const on = index < running;
        return `${slice(socket, area)}
          <g transform="translate(${area[0]} ${area[1]})" clip-path="url(#photo-session-lamp-window)"
            class="${on ? "" : "photo-lamp-off"}">
            ${slice(lit, [0, 0, 35, 38])}
          </g>`;
      }).join("");
  }

  function renderMetrics(metrics) {
    lastMetrics = metrics;
    if (!svg || metrics.length < 6) return;
    const start = metricGroup * 3;
    for (let i=0;i<3;i++) {
      const { label, value } = metrics[start+i];
      const short = String(value).match(/-?\d+(?:\.\d+)?\s*[KMG%]?/i)?.[0].trim() || "--";
      const cell = get(`photo-stat-${i}`);
      cell.innerHTML = live.digits(short, "amber");
      const title = cell.parentElement.querySelector("title");
      const prefix = currentView === "all12" || currentView === "dual6" ? `${activeTags[metricGroup]} · ` : "";
      const description = `${prefix}${label.replace(/<br\s*\/?>/gi, " ")} ${value}`;
      title.textContent = description;
      cell.parentElement.setAttribute("aria-label", `${description}. Change digital readings`);
    }
  }

  function cycleMetrics() {
    metricGroup = 1 - metricGroup;
    renderMetrics(lastMetrics);
  }

  function setStatus(status) {
    const setup = get("photo-control-setup");
    setup.title = `Setup · ${status}`;
    setup.setAttribute("aria-label", setup.title);
  }

  function switchState({ source, dialCount, idle, sim, tags }) {
    const labels = {
      source: `Source ${source === "both" ? "both endpoints" : tags[source === "ep2" ? 1 : 0]}. Change source`,
      dials: `${dialCount} gauges. Change gauge count`,
      idle: `Idle zero ${idle ? "on" : "off"}. Toggle idle zero`,
      simulate: `Simulation ${sim ? "on" : "off"}. Toggle simulation`
    };
    for (const [key,label] of Object.entries(labels)) {
      const button = get(`photo-control-${key}`);
      button.title = label;
      button.setAttribute("aria-label", label);
    }
    get("photo-control-idle").setAttribute("aria-pressed", idle);
    get("photo-control-simulate").setAttribute("aria-pressed", sim);
    const positions = [[264, 124, source === "ep1" ? -40 : source === "ep2" ? 0 : 40],
      [751, 122, dialCount === 3 ? -34 : dialCount === 6 ? 0 : 35]];
    get("photo-toggle-indicators").innerHTML = positions.map(([x,y,angle], i) => `
      <defs><clipPath id="photo-knob-${i}"><circle cx="${x}" cy="${y}" r="29"/></clipPath></defs>
      <g clip-path="url(#photo-knob-${i})">
        <g transform="rotate(${angle} ${x} ${y})">${slice([x-41, y-41, 82, 82])}</g>
      </g>`).join("") + (sim ? `<circle cx="920" cy="151" r="5" fill="#ffc16c" opacity=".95"/>` : "") +
      (idle ? `<circle cx="455" cy="151" r="5" fill="#ffc16c" opacity=".95"/>` : "");
  }

  return { mount, layout, sessions, renderMetrics, switchState, setStatus };
})();

