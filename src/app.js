(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_KEY = "metro-line-editor:v0.1:network";
  const MAX_HISTORY = 50;
  const PALETTE = [
    "#e53935", "#1e88e5", "#43a047", "#fb8c00",
    "#8e24aa", "#00897b", "#d81b60", "#546e7a",
    "#f9a825", "#3949ab"
  ];

  // ---------- Default & Sample Data ----------
  function createSampleNetwork() {
    return {
      version: "1.0",
      name: "示例城市地铁",
      stations: [
        { id: "st-1", name: "西站", x: 180, y: 360, labelPos: "bottom" },
        { id: "st-2", name: "科技园", x: 320, y: 360, labelPos: "bottom" },
        { id: "st-3", name: "人民广场", x: 500, y: 360, labelPos: "bottom-right" },
        { id: "st-4", name: "市政中心", x: 680, y: 360, labelPos: "bottom" },
        { id: "st-5", name: "东站", x: 860, y: 360, labelPos: "bottom" },
        { id: "st-6", name: "北站", x: 500, y: 140, labelPos: "right" },
        { id: "st-7", name: "体育馆", x: 500, y: 240, labelPos: "right" },
        { id: "st-8", name: "文化宫", x: 500, y: 480, labelPos: "right" },
        { id: "st-9", name: "南站", x: 500, y: 600, labelPos: "right" },
        { id: "st-10", name: "大学城", x: 320, y: 240, labelPos: "top-left" },
        { id: "st-11", name: "会展中心", x: 680, y: 240, labelPos: "top-right" },
        { id: "st-12", name: "机场快线站", x: 820, y: 140, labelPos: "top" }
      ],
      lines: [
        {
          id: "line-1",
          name: "1号线",
          color: "#e53935",
          width: 7,
          loop: false,
          dashed: false,
          stationIds: ["st-1", "st-2", "st-3", "st-4", "st-5"]
        },
        {
          id: "line-2",
          name: "2号线",
          color: "#1e88e5",
          width: 7,
          loop: false,
          dashed: false,
          stationIds: ["st-6", "st-7", "st-3", "st-8", "st-9"]
        },
        {
          id: "line-3",
          name: "3号线",
          color: "#43a047",
          width: 7,
          loop: false,
          dashed: false,
          stationIds: ["st-2", "st-10", "st-7", "st-11", "st-4"]
        },
        {
          id: "line-4",
          name: "机场线",
          color: "#fb8c00",
          width: 6,
          loop: false,
          dashed: true,
          stationIds: ["st-11", "st-12"]
        }
      ]
    };
  }

  function createEmptyNetwork() {
    return {
      version: "1.0",
      name: "新建地铁网络",
      stations: [],
      lines: [
        {
          id: "line-1",
          name: "1号线",
          color: PALETTE[0],
          width: 7,
          loop: false,
          dashed: false,
          stationIds: []
        }
      ]
    };
  }

  function normalizeNetwork(raw) {
    if (!raw || typeof raw !== "object") throw new Error("数据必须是 JSON 对象");
    if (!Array.isArray(raw.stations)) throw new Error("缺少 stations 数组");
    if (!Array.isArray(raw.lines)) throw new Error("缺少 lines 数组");

    const stationIdsSeen = new Set();
    const stations = raw.stations.map((s, idx) => {
      if (!s || typeof s !== "object") throw new Error(`stations[${idx}] 格式无效`);
      const id = String(s.id || `st-${idx + 1}`).trim();
      if (stationIdsSeen.has(id)) throw new Error(`存在重复的站点 ID：${id}`);
      stationIdsSeen.add(id);
      const x = Number(s.x);
      const y = Number(s.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new Error(`站点 ${id} 的坐标无效`);
      }
      return {
        id,
        name: String(s.name || id),
        x,
        y,
        labelPos: s.labelPos || "right"
      };
    });

    const lines = raw.lines.map((l, idx) => {
      if (!l || typeof l !== "object") throw new Error(`lines[${idx}] 格式无效`);
      const id = String(l.id || `line-${idx + 1}`).trim();
      const stationIds = Array.isArray(l.stationIds)
        ? l.stationIds.map(String).filter((sid) => stationIdsSeen.has(sid))
        : [];
      return {
        id,
        name: String(l.name || `${idx + 1}号线`),
        color: /^#[0-9a-fA-F]{3,8}$/.test(String(l.color || "")) ? l.color : PALETTE[idx % PALETTE.length],
        width: Math.min(12, Math.max(4, Number(l.width) || 7)),
        loop: Boolean(l.loop),
        dashed: Boolean(l.dashed),
        hidden: Boolean(l.hidden),
        stationIds
      };
    });

    if (lines.length === 0) {
      lines.push({
        id: "line-1",
        name: "1号线",
        color: PALETTE[0],
        width: 7,
        loop: false,
        dashed: false,
        hidden: false,
        stationIds: []
      });
    }

    return {
      version: "1.0",
      name: String(raw.name || "地铁网络"),
      stations,
      lines
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // ---------- App State ----------
  let network = loadInitialNetwork();
  let activeLineId = network.lines[0]?.id || "";
  let selectedStationId = null;
  let activeTool = "select"; // select | add | connect | delete
  let routingMode = "octilinear"; // octilinear | orthogonal | straight
  let snapSize = 20;
  let showGrid = true;

  // Viewport transform
  let view = { x: 80, y: 20, scale: 1 };
  let isSpaceDown = false;
  let isPanning = false;
  let panStart = { x: 0, y: 0, vx: 0, vy: 0 };

  // Dragging station
  let dragState = null; // { stationId, moved, startSnapshot }
  let hoverWorld = null;

  // History
  let history = [];
  let historyIndex = -1;

  // Counters
  let stationSeq = computeNextSeq(network.stations, "st-");
  let lineSeq = computeNextSeq(network.lines, "line-");

  // ---------- DOM References ----------
  const canvasStage = document.getElementById("canvasStage");
  const canvas = document.getElementById("canvas");
  const viewportGroup = document.getElementById("viewportGroup");
  const gridBg = document.getElementById("gridBg");
  const linesLayer = document.getElementById("linesLayer");
  const previewLayer = document.getElementById("previewLayer");
  const stationsLayer = document.getElementById("stationsLayer");

  const networkNameInput = document.getElementById("networkNameInput");
  const undoBtn = document.getElementById("undoBtn");
  const redoBtn = document.getElementById("redoBtn");
  const routingSelect = document.getElementById("routingSelect");
  const snapSelect = document.getElementById("snapSelect");

  const loadSampleBtn = document.getElementById("loadSampleBtn");
  const importInput = document.getElementById("importInput");
  const exportDropdown = document.getElementById("exportDropdown");
  const exportMenuBtn = document.getElementById("exportMenuBtn");
  const exportJsonBtn = document.getElementById("exportJsonBtn");
  const exportSvgBtn = document.getElementById("exportSvgBtn");
  const exportPngBtn = document.getElementById("exportPngBtn");
  const clearBtn = document.getElementById("clearBtn");

  const toolBtns = document.querySelectorAll(".tool-btn[data-tool]");
  const toggleGridBtn = document.getElementById("toggleGridBtn");
  const fitViewBtn = document.getElementById("fitViewBtn");

  const toolHint = document.getElementById("toolHint");
  const coordDisplay = document.getElementById("coordDisplay");
  const statsDisplay = document.getElementById("statsDisplay");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const toastEl = document.getElementById("toast");

  const tabs = document.querySelectorAll(".tab");
  const lineList = document.getElementById("lineList");
  const addLineBtn = document.getElementById("addLineBtn");
  const deleteLineBtn = document.getElementById("deleteLineBtn");
  const lineNameInput = document.getElementById("lineNameInput");
  const lineColorInput = document.getElementById("lineColorInput");
  const colorPalette = document.getElementById("colorPalette");
  const lineWidthInput = document.getElementById("lineWidthInput");
  const lineWidthValue = document.getElementById("lineWidthValue");
  const lineLoopInput = document.getElementById("lineLoopInput");
  const lineDashedInput = document.getElementById("lineDashedInput");
  const lineStationCount = document.getElementById("lineStationCount");
  const reverseLineBtn = document.getElementById("reverseLineBtn");
  const lineStationsList = document.getElementById("lineStationsList");

  const stationPropsSection = document.getElementById("stationPropsSection");
  const deleteStationBtn = document.getElementById("deleteStationBtn");
  const stationNameInput = document.getElementById("stationNameInput");
  const stationXInput = document.getElementById("stationXInput");
  const stationYInput = document.getElementById("stationYInput");
  const labelPosGrid = document.getElementById("labelPosGrid");
  const stationLinesTags = document.getElementById("stationLinesTags");

  const jsonEditor = document.getElementById("jsonEditor");
  const jsonError = document.getElementById("jsonError");
  const copyJsonBtn = document.getElementById("copyJsonBtn");
  const formatJsonBtn = document.getElementById("formatJsonBtn");
  const applyJsonBtn = document.getElementById("applyJsonBtn");

  // ---------- Persistence & History ----------
  function loadInitialNetwork() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeNetwork(JSON.parse(saved));
    } catch {
      // ignore corrupted storage
    }
    return createSampleNetwork();
  }

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(network));
    } catch {
      // ignore quota errors
    }
  }

  function pushHistory(snapshot) {
    const data = clone(snapshot || network);
    if (historyIndex < history.length - 1) {
      history = history.slice(0, historyIndex + 1);
    }
    history.push(data);
    if (history.length > MAX_HISTORY) history.shift();
    historyIndex = history.length - 1;
    updateHistoryButtons();
  }

  function undo() {
    if (historyIndex <= 0) return;
    historyIndex -= 1;
    network = clone(history[historyIndex]);
    ensureValidSelection();
    saveToStorage();
    render();
    showToast("已撤销");
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex += 1;
    network = clone(history[historyIndex]);
    ensureValidSelection();
    saveToStorage();
    render();
    showToast("已重做");
  }

  function updateHistoryButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
  }

  function commitChange(toastMsg) {
    pushHistory();
    saveToStorage();
    render();
    if (toastMsg) showToast(toastMsg);
  }

  // ---------- Helpers ----------
  function computeNextSeq(items, prefix) {
    let max = 0;
    for (const item of items) {
      if (String(item.id).startsWith(prefix)) {
        const n = parseInt(String(item.id).slice(prefix.length), 10);
        if (Number.isFinite(n) && n > max) max = n;
      }
    }
    return max + 1;
  }

  function snap(value) {
    if (!snapSize) return Math.round(value);
    return Math.round(value / snapSize) * snapSize;
  }

  function findStation(id) {
    return network.stations.find((s) => s.id === id) || null;
  }

  function getActiveLine() {
    return network.lines.find((l) => l.id === activeLineId) || network.lines[0] || null;
  }

  function getStationLines(stationId) {
    return network.lines.filter((l) => l.stationIds.includes(stationId));
  }

  function ensureValidSelection() {
    if (!network.lines.some((l) => l.id === activeLineId)) {
      activeLineId = network.lines[0]?.id || "";
    }
    if (selectedStationId && !findStation(selectedStationId)) {
      selectedStationId = null;
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
  }

  // ---------- Coordinate Mapping ----------
  function clientToWorld(clientX, clientY) {
    const pt = canvas.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = viewportGroup.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const world = pt.matrixTransform(ctm.inverse());
    return { x: world.x, y: world.y };
  }

  function applyViewport() {
    viewportGroup.setAttribute(
      "transform",
      `translate(${view.x.toFixed(1)}, ${view.y.toFixed(1)}) scale(${view.scale.toFixed(3)})`
    );
    gridBg.style.display = showGrid ? "" : "none";
    zoomResetBtn.textContent = `${Math.round(view.scale * 100)}%`;
  }

  function zoomAt(factor, clientX, clientY) {
    const oldScale = view.scale;
    const newScale = Math.min(3, Math.max(0.25, oldScale * factor));
    if (newScale === oldScale) return;

    const svgPt = canvas.createSVGPoint();
    svgPt.x = clientX;
    svgPt.y = clientY;
    const ctm = canvas.getScreenCTM();
    if (!ctm) {
      view.scale = newScale;
      applyViewport();
      return;
    }
    const local = svgPt.matrixTransform(ctm.inverse());
    view.x = local.x - (local.x - view.x) * (newScale / oldScale);
    view.y = local.y - (local.y - view.y) * (newScale / oldScale);
    view.scale = newScale;
    applyViewport();
  }

  function fitView() {
    if (network.stations.length === 0) {
      view = { x: 80, y: 20, scale: 1 };
      applyViewport();
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const s of network.stations) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
    }
    const pad = 100;
    const contentW = Math.max(200, maxX - minX + pad * 2);
    const contentH = Math.max(160, maxY - minY + pad * 2);
    const vbW = 1200;
    const vbH = 760;
    const scale = Math.min(2, Math.max(0.35, Math.min(vbW / contentW, vbH / contentH)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    view.scale = scale;
    view.x = vbW / 2 - cx * scale;
    view.y = vbH / 2 - cy * scale;
    applyViewport();
  }

  // ---------- Routing Algorithms ----------
  function computeSegmentPoints(a, b, mode) {
    if (mode === "straight") return [a, b];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);

    if (adx < 1 || ady < 1) return [a, b];

    if (mode === "orthogonal") {
      if (adx >= ady) {
        return [a, { x: b.x, y: a.y }, b];
      }
      return [a, { x: a.x, y: b.y }, b];
    }

    // octilinear (45° / 90°)
    if (Math.abs(adx - ady) < 1) return [a, b];
    if (adx > ady) {
      const midX = a.x + Math.sign(dx) * (adx - ady);
      return [a, { x: midX, y: a.y }, b];
    }
    const midY = a.y + Math.sign(dy) * (ady - adx);
    return [a, { x: a.x, y: midY }, b];
  }

  function buildLinePathData(line) {
    const stations = line.stationIds.map(findStation).filter(Boolean);
    if (stations.length < 2) return "";
    const pts = [];
    for (let i = 0; i < stations.length - 1; i++) {
      const seg = computeSegmentPoints(stations[i], stations[i + 1], routingMode);
      if (i === 0) pts.push(seg[0]);
      for (let j = 1; j < seg.length; j++) pts.push(seg[j]);
    }
    if (line.loop && stations.length >= 3) {
      const seg = computeSegmentPoints(stations[stations.length - 1], stations[0], routingMode);
      for (let j = 1; j < seg.length; j++) pts.push(seg[j]);
    }
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  }

  function getLabelOffset(pos, radius) {
    const d = radius + 7;
    const map = {
      "top": { dx: 0, dy: -d, anchor: "middle" },
      "bottom": { dx: 0, dy: d + 11, anchor: "middle" },
      "left": { dx: -d - 2, dy: 4, anchor: "end" },
      "right": { dx: d + 2, dy: 4, anchor: "start" },
      "top-left": { dx: -d, dy: -d + 2, anchor: "end" },
      "top-right": { dx: d, dy: -d + 2, anchor: "start" },
      "bottom-left": { dx: -d, dy: d + 10, anchor: "end" },
      "bottom-right": { dx: d, dy: d + 10, anchor: "start" }
    };
    return map[pos] || map.right;
  }

  // ---------- Rendering ----------
  function renderCanvas() {
    linesLayer.innerHTML = "";
    for (const line of network.lines) {
      if (line.hidden) continue;
      const d = buildLinePathData(line);
      if (!d) continue;

      const isActive = line.id === activeLineId;
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", line.color);
      path.setAttribute("stroke-width", String(line.width || 7));
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      if (line.dashed) {
        path.setAttribute("stroke-dasharray", "12 9");
      }
      if (!isActive && network.lines.length > 1) {
        path.setAttribute("opacity", "0.9");
      }
      path.style.cursor = "pointer";
      path.addEventListener("click", (e) => {
        if (activeTool === "select") {
          e.stopPropagation();
          activeLineId = line.id;
          selectedStationId = null;
          render();
        }
      });
      linesLayer.appendChild(path);
    }

    stationsLayer.innerHTML = "";
    for (const station of network.stations) {
      const memberships = getStationLines(station.id);
      const isTransfer = memberships.length >= 2;
      const isSelected = station.id === selectedStationId;
      const strokeColor = memberships.length === 1 ? memberships[0].color : "#0f172a";
      const radius = isTransfer ? 9 : 6;

      const g = document.createElementNS(SVG_NS, "g");
      g.classList.add("station-node");
      g.dataset.id = station.id;

      if (isSelected) {
        const halo = document.createElementNS(SVG_NS, "circle");
        halo.setAttribute("cx", station.x);
        halo.setAttribute("cy", station.y);
        halo.setAttribute("r", String(radius + 6));
        halo.setAttribute("fill", "rgba(37, 99, 235, 0.16)");
        halo.setAttribute("stroke", "#2563eb");
        halo.setAttribute("stroke-width", "1.5");
        g.appendChild(halo);
      }

      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", station.x);
      circle.setAttribute("cy", station.y);
      circle.setAttribute("r", String(radius));
      circle.setAttribute("fill", "#ffffff");
      circle.setAttribute("stroke", strokeColor);
      circle.setAttribute("stroke-width", isTransfer ? "3" : "2.5");
      g.appendChild(circle);

      if (isTransfer) {
        const inner = document.createElementNS(SVG_NS, "circle");
        inner.setAttribute("cx", station.x);
        inner.setAttribute("cy", station.y);
        inner.setAttribute("r", "3");
        inner.setAttribute("fill", "#0f172a");
        g.appendChild(inner);
      }

      const offset = getLabelOffset(station.labelPos, radius);
      const text = document.createElementNS(SVG_NS, "text");
      text.setAttribute("x", String(station.x + offset.dx));
      text.setAttribute("y", String(station.y + offset.dy));
      text.setAttribute("text-anchor", offset.anchor);
      text.setAttribute("font-size", isTransfer ? "13" : "12");
      text.setAttribute("font-weight", isTransfer ? "700" : "500");
      text.setAttribute("fill", "#0f172a");
      text.setAttribute("paint-order", "stroke");
      text.setAttribute("stroke", "#ffffff");
      text.setAttribute("stroke-width", "4");
      text.setAttribute("stroke-linejoin", "round");
      text.textContent = station.name;
      g.appendChild(text);

      g.addEventListener("pointerdown", (e) => onStationPointerDown(e, station));
      stationsLayer.appendChild(g);
    }

    renderPreview();
    applyViewport();
  }

  function renderPreview() {
    previewLayer.innerHTML = "";
    if (!hoverWorld || (activeTool !== "add" && activeTool !== "connect")) return;
    const line = getActiveLine();
    if (!line || line.stationIds.length === 0) return;
    const last = findStation(line.stationIds[line.stationIds.length - 1]);
    if (!last) return;

    const target = { x: snap(hoverWorld.x), y: snap(hoverWorld.y) };
    const pts = computeSegmentPoints(last, target, routingMode);
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
    const previewPath = document.createElementNS(SVG_NS, "path");
    previewPath.setAttribute("d", d);
    previewPath.setAttribute("fill", "none");
    previewPath.setAttribute("stroke", line.color);
    previewPath.setAttribute("stroke-width", String(Math.max(3, (line.width || 7) - 2)));
    previewPath.setAttribute("stroke-dasharray", "6 6");
    previewPath.setAttribute("opacity", "0.55");
    previewPath.setAttribute("pointer-events", "none");
    previewLayer.appendChild(previewPath);

    if (activeTool === "add") {
      const ghost = document.createElementNS(SVG_NS, "circle");
      ghost.setAttribute("cx", String(target.x));
      ghost.setAttribute("cy", String(target.y));
      ghost.setAttribute("r", "6");
      ghost.setAttribute("fill", "rgba(255,255,255,0.75)");
      ghost.setAttribute("stroke", line.color);
      ghost.setAttribute("stroke-width", "2");
      ghost.setAttribute("pointer-events", "none");
      previewLayer.appendChild(ghost);
    }
  }

  function renderInspector() {
    networkNameInput.value = network.name;

    // Stats
    const transferCount = network.stations.filter((s) => getStationLines(s.id).length >= 2).length;
    statsDisplay.textContent = `${network.stations.length} 站 · ${network.lines.length} 线 · ${transferCount} 换乘`;

    // Line List
    lineList.innerHTML = "";
    for (const line of network.lines) {
      const li = document.createElement("li");
      li.className = "line-item" + (line.id === activeLineId ? " active" : "");

      const swatch = document.createElement("span");
      swatch.className = "line-swatch";
      swatch.style.backgroundColor = line.color;

      const name = document.createElement("span");
      name.className = "line-item-name";
      name.textContent = line.name;

      const meta = document.createElement("span");
      meta.className = "line-item-meta";
      meta.textContent = `${line.stationIds.length} 站`;

      const visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = "vis-btn";
      visBtn.title = line.hidden ? "显示线路" : "隐藏线路";
      visBtn.textContent = line.hidden ? "🙈" : "👁";
      visBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        line.hidden = !line.hidden;
        commitChange();
      });

      li.addEventListener("click", () => {
        activeLineId = line.id;
        render();
      });
      li.append(swatch, name, meta, visBtn);
      lineList.appendChild(li);
    }

    // Active line props
    const activeLine = getActiveLine();
    if (activeLine) {
      lineNameInput.value = activeLine.name;
      lineColorInput.value = activeLine.color;
      lineWidthInput.value = String(activeLine.width || 7);
      lineWidthValue.textContent = `${activeLine.width || 7}px`;
      lineLoopInput.checked = Boolean(activeLine.loop);
      lineDashedInput.checked = Boolean(activeLine.dashed);
      lineStationCount.textContent = String(activeLine.stationIds.length);
      deleteLineBtn.disabled = network.lines.length <= 1;

      lineStationsList.innerHTML = "";
      activeLine.stationIds.forEach((sid, idx) => {
        const st = findStation(sid);
        if (!st) return;
        const li = document.createElement("li");
        li.className = "order-item";

        const label = document.createElement("span");
        label.className = "order-item-name";
        label.textContent = `${idx + 1}. ${st.name}`;
        label.addEventListener("click", () => {
          selectedStationId = st.id;
          render();
        });

        const actions = document.createElement("span");
        actions.className = "order-item-actions";

        const up = document.createElement("button");
        up.type = "button";
        up.textContent = "↑";
        up.title = "上移";
        up.disabled = idx === 0;
        up.addEventListener("click", () => {
          [activeLine.stationIds[idx - 1], activeLine.stationIds[idx]] =
            [activeLine.stationIds[idx], activeLine.stationIds[idx - 1]];
          commitChange();
        });

        const down = document.createElement("button");
        down.type = "button";
        down.textContent = "↓";
        down.title = "下移";
        down.disabled = idx === activeLine.stationIds.length - 1;
        down.addEventListener("click", () => {
          [activeLine.stationIds[idx], activeLine.stationIds[idx + 1]] =
            [activeLine.stationIds[idx + 1], activeLine.stationIds[idx]];
          commitChange();
        });

        const rm = document.createElement("button");
        rm.type = "button";
        rm.textContent = "×";
        rm.title = "从该线路移除";
        rm.addEventListener("click", () => {
          activeLine.stationIds.splice(idx, 1);
          commitChange("已从线路移除站点");
        });

        actions.append(up, down, rm);
        li.append(label, actions);
        lineStationsList.appendChild(li);
      });
    }

    // Selected Station Props
    const selected = selectedStationId ? findStation(selectedStationId) : null;
    if (selected) {
      stationPropsSection.hidden = false;
      stationNameInput.value = selected.name;
      stationXInput.value = String(selected.x);
      stationYInput.value = String(selected.y);

      labelPosGrid.querySelectorAll("button[data-pos]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.pos === (selected.labelPos || "right"));
      });

      stationLinesTags.innerHTML = "";
      const memberships = getStationLines(selected.id);
      if (memberships.length === 0) {
        const empty = document.createElement("span");
        empty.style.color = "#94a3b8";
        empty.style.fontSize = "12px";
        empty.textContent = "未加入任何线路";
        stationLinesTags.appendChild(empty);
      } else {
        for (const l of memberships) {
          const tag = document.createElement("span");
          tag.className = "line-tag";
          tag.style.backgroundColor = l.color;
          tag.textContent = l.name;
          stationLinesTags.appendChild(tag);
        }
      }
    } else {
      stationPropsSection.hidden = true;
    }

    // Keep JSON editor synced when JSON tab is active
    const jsonPanel = document.getElementById("panel-json");
    if (jsonPanel.classList.contains("active")) {
      jsonEditor.value = JSON.stringify(network, null, 2);
      jsonError.hidden = true;
    }
  }

  function render() {
    renderCanvas();
    renderInspector();
  }

  // ---------- Tool Management ----------
  const TOOL_HINTS = {
    select: "选择模式：点击或拖动站点；按住空格拖动画布；滚轮缩放",
    add: "加站模式：点击空白处新建站点并连入当前线路；点击已有站点创建换乘",
    connect: "连线模式：依次点击已有站点，将其追加到当前线路",
    delete: "删除模式：点击站点，从所有线路中删除该站点"
  };

  function setTool(tool) {
    activeTool = tool;
    toolBtns.forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === tool));
    canvasStage.classList.remove("tool-select", "tool-add", "tool-connect", "tool-delete");
    canvasStage.classList.add(`tool-${tool}`);
    toolHint.textContent = TOOL_HINTS[tool] || "";
    renderPreview();
  }

  // ---------- Canvas Interactions ----------
  function appendStationToActiveLine(stationId) {
    const line = getActiveLine();
    if (!line) return false;
    const lastId = line.stationIds[line.stationIds.length - 1];
    if (lastId === stationId) return false;
    line.stationIds.push(stationId);
    return true;
  }

  function deleteStationById(stationId) {
    network.stations = network.stations.filter((s) => s.id !== stationId);
    for (const l of network.lines) {
      l.stationIds = l.stationIds.filter((id) => id !== stationId);
    }
    if (selectedStationId === stationId) selectedStationId = null;
    commitChange("已删除站点");
  }

  function onStationPointerDown(e, station) {
    if (e.button !== 0 || isSpaceDown) return;
    e.stopPropagation();

    if (activeTool === "delete") {
      deleteStationById(station.id);
      return;
    }

    if (activeTool === "add" || activeTool === "connect") {
      const added = appendStationToActiveLine(station.id);
      selectedStationId = station.id;
      if (added) {
        commitChange(`已连接「${station.name}」到${getActiveLine().name}`);
      } else {
        render();
      }
      return;
    }

    // select tool: select & begin drag
    selectedStationId = station.id;
    dragState = {
      stationId: station.id,
      moved: false,
      startX: station.x,
      startY: station.y
    };
    render();
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 1 || isSpaceDown) {
      isPanning = true;
      canvasStage.classList.add("is-panning");
      panStart = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === "add") {
      const world = clientToWorld(e.clientX, e.clientY);
      const x = snap(world.x);
      const y = snap(world.y);
      const id = `st-${stationSeq++}`;
      const name = `站点 ${network.stations.length + 1}`;
      network.stations.push({ id, name, x, y, labelPos: "right" });
      appendStationToActiveLine(id);
      selectedStationId = id;
      commitChange(`已添加「${name}」`);
      stationNameInput.focus();
      stationNameInput.select();
      return;
    }

    if (activeTool === "select") {
      selectedStationId = null;
      render();
    }
  });

  window.addEventListener("pointermove", (e) => {
    const world = clientToWorld(e.clientX, e.clientY);
    hoverWorld = world;
    coordDisplay.textContent = `X: ${snap(world.x)}, Y: ${snap(world.y)}`;

    if (isPanning) {
      const ctm = canvas.getScreenCTM();
      const scaleFix = ctm ? 1 / ctm.a : 1;
      view.x = panStart.vx + (e.clientX - panStart.x) * scaleFix;
      view.y = panStart.vy + (e.clientY - panStart.y) * scaleFix;
      applyViewport();
      return;
    }

    if (dragState) {
      const st = findStation(dragState.stationId);
      if (!st) return;
      const nx = snap(world.x);
      const ny = snap(world.y);
      if (nx !== st.x || ny !== st.y) {
        st.x = nx;
        st.y = ny;
        dragState.moved = true;
        renderCanvas();
        stationXInput.value = String(st.x);
        stationYInput.value = String(st.y);
      }
      return;
    }

    if (activeTool === "add" || activeTool === "connect") {
      renderPreview();
    }
  });

  window.addEventListener("pointerup", () => {
    if (isPanning) {
      isPanning = false;
      canvasStage.classList.remove("is-panning");
    }
    if (dragState) {
      if (dragState.moved) {
        commitChange();
      }
      dragState = null;
    }
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomAt(factor, e.clientX, e.clientY);
  }, { passive: false });

  // ---------- Keyboard Shortcuts ----------
  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    const isEditingText = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      if (isEditingText) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      if (isEditingText) return;
      e.preventDefault();
      redo();
      return;
    }
    if (isEditingText) return;

    if (e.code === "Space") {
      isSpaceDown = true;
      canvasStage.classList.add("is-panning");
      e.preventDefault();
      return;
    }

    const key = e.key.toLowerCase();
    if (key === "v") setTool("select");
    else if (key === "a") setTool("add");
    else if (key === "c") setTool("connect");
    else if (key === "d") setTool("delete");
    else if (key === "g") {
      showGrid = !showGrid;
      toggleGridBtn.classList.toggle("active", showGrid);
      applyViewport();
    } else if (key === "f") {
      fitView();
    } else if (key === "escape") {
      selectedStationId = null;
      setTool("select");
      render();
    } else if ((key === "delete" || key === "backspace") && selectedStationId) {
      deleteStationById(selectedStationId);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      isSpaceDown = false;
      if (!isPanning) canvasStage.classList.remove("is-panning");
    }
  });

  // ---------- Export Functions ----------
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function buildExportSvgString() {
    let minX = 0, minY = 0, maxX = 800, maxY = 500;
    if (network.stations.length > 0) {
      minX = Math.min(...network.stations.map((s) => s.x)) - 100;
      minY = Math.min(...network.stations.map((s) => s.y)) - 80;
      maxX = Math.max(...network.stations.map((s) => s.x)) + 120;
      maxY = Math.max(...network.stations.map((s) => s.y)) + 80;
    }
    const width = Math.max(400, Math.round(maxX - minX));
    const height = Math.max(300, Math.round(maxY - minY));

    const svgLines = network.lines
      .filter((l) => !l.hidden)
      .map((l) => {
        const d = buildLinePathData(l);
        if (!d) return "";
        const dash = l.dashed ? ` stroke-dasharray="12 9"` : "";
        return `  <path d="${d}" fill="none" stroke="${l.color}" stroke-width="${l.width || 7}" stroke-linecap="round" stroke-linejoin="round"${dash} />`;
      })
      .filter(Boolean)
      .join("\n");

    const escapeXml = (s) =>
      String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    const svgStations = network.stations
      .map((s) => {
        const memberships = getStationLines(s.id);
        const isTransfer = memberships.length >= 2;
        const r = isTransfer ? 9 : 6;
        const stroke = memberships.length === 1 ? memberships[0].color : "#0f172a";
        const offset = getLabelOffset(s.labelPos, r);
        const inner = isTransfer
          ? `\n    <circle cx="${s.x}" cy="${s.y}" r="3" fill="#0f172a" />`
          : "";
        return `  <g>
    <circle cx="${s.x}" cy="${s.y}" r="${r}" fill="#ffffff" stroke="${stroke}" stroke-width="${isTransfer ? 3 : 2.5}" />${inner}
    <text x="${s.x + offset.dx}" y="${s.y + offset.dy}" text-anchor="${offset.anchor}" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="${isTransfer ? 13 : 12}" font-weight="${isTransfer ? 700 : 500}" fill="#0f172a" paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round">${escapeXml(s.name)}</text>
  </g>`;
      })
      .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">
  <rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff" />
${svgLines}
${svgStations}
</svg>`;
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(network, null, 2)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, `${network.name || "metro-network"}.json`);
    showToast("已导出 JSON");
  }

  function exportSvg() {
    const svgStr = buildExportSvgString();
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, `${network.name || "metro-network"}.svg`);
    showToast("已导出 SVG 矢量图");
  }

  function exportPng() {
    const svgStr = buildExportSvgString();
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const c = document.createElement("canvas");
      c.width = img.width * scale;
      c.height = img.height * scale;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((pngBlob) => {
        if (!pngBlob) return;
        downloadBlob(pngBlob, `${network.name || "metro-network"}.png`);
        showToast("已导出 PNG 高清图 (2x)");
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast("PNG 导出失败");
    };
    img.src = url;
  }

  // ---------- Wire Up UI Controls ----------
  toolBtns.forEach((btn) => btn.addEventListener("click", () => setTool(btn.dataset.tool)));
  toggleGridBtn.addEventListener("click", () => {
    showGrid = !showGrid;
    toggleGridBtn.classList.toggle("active", showGrid);
    applyViewport();
  });
  fitViewBtn.addEventListener("click", fitView);

  zoomInBtn.addEventListener("click", () => {
    const r = canvas.getBoundingClientRect();
    zoomAt(1.2, r.left + r.width / 2, r.top + r.height / 2);
  });
  zoomOutBtn.addEventListener("click", () => {
    const r = canvas.getBoundingClientRect();
    zoomAt(1 / 1.2, r.left + r.width / 2, r.top + r.height / 2);
  });
  zoomResetBtn.addEventListener("click", () => {
    view.scale = 1;
    applyViewport();
  });

  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);

  routingSelect.addEventListener("change", () => {
    routingMode = routingSelect.value;
    renderCanvas();
  });

  snapSelect.addEventListener("change", () => {
    snapSize = Number(snapSelect.value);
  });

  networkNameInput.addEventListener("change", () => {
    network.name = networkNameInput.value.trim() || "地铁网络";
    commitChange();
  });

  // Export Dropdown
  exportMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    exportDropdown.classList.toggle("open");
  });
  document.addEventListener("click", () => exportDropdown.classList.remove("open"));
  exportJsonBtn.addEventListener("click", () => { exportDropdown.classList.remove("open"); exportJson(); });
  exportSvgBtn.addEventListener("click", () => { exportDropdown.classList.remove("open"); exportSvg(); });
  exportPngBtn.addEventListener("click", () => { exportDropdown.classList.remove("open"); exportPng(); });

  loadSampleBtn.addEventListener("click", () => {
    network = createSampleNetwork();
    activeLineId = network.lines[0].id;
    selectedStationId = null;
    stationSeq = computeNextSeq(network.stations, "st-");
    lineSeq = computeNextSeq(network.lines, "line-");
    commitChange("已载入示例地铁网络");
    fitView();
  });

  importInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      network = normalizeNetwork(parsed);
      activeLineId = network.lines[0]?.id || "";
      selectedStationId = null;
      stationSeq = computeNextSeq(network.stations, "st-");
      lineSeq = computeNextSeq(network.lines, "line-");
      commitChange(`已导入「${network.name}」`);
      fitView();
    } catch (err) {
      showToast(`导入失败：${err.message}`);
    } finally {
      e.target.value = "";
    }
  });

  clearBtn.addEventListener("click", () => {
    if (network.stations.length === 0 && network.lines.length <= 1) return;
    if (!window.confirm("确定要清空当前画布吗？（可用 Ctrl+Z 撤销）")) return;
    network = createEmptyNetwork();
    activeLineId = network.lines[0].id;
    selectedStationId = null;
    stationSeq = 1;
    lineSeq = 2;
    commitChange("已清空画布");
    fitView();
  });

  // Lines Inspector
  addLineBtn.addEventListener("click", () => {
    const id = `line-${lineSeq}`;
    const name = `${network.lines.length + 1}号线`;
    const color = PALETTE[network.lines.length % PALETTE.length];
    lineSeq += 1;
    network.lines.push({
      id,
      name,
      color,
      width: 7,
      loop: false,
      dashed: false,
      hidden: false,
      stationIds: []
    });
    activeLineId = id;
    commitChange(`已新建「${name}」`);
  });

  deleteLineBtn.addEventListener("click", () => {
    if (network.lines.length <= 1) return;
    const line = getActiveLine();
    network.lines = network.lines.filter((l) => l.id !== line.id);
    activeLineId = network.lines[0].id;
    commitChange(`已删除「${line.name}」`);
  });

  lineNameInput.addEventListener("change", () => {
    const line = getActiveLine();
    if (!line) return;
    line.name = lineNameInput.value.trim() || line.name;
    commitChange();
  });

  lineColorInput.addEventListener("input", () => {
    const line = getActiveLine();
    if (!line) return;
    line.color = lineColorInput.value;
    renderCanvas();
  });
  lineColorInput.addEventListener("change", () => commitChange());

  // Build color palette swatches
  PALETTE.forEach((hex) => {
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "palette-swatch";
    sw.style.backgroundColor = hex;
    sw.title = hex;
    sw.addEventListener("click", () => {
      const line = getActiveLine();
      if (!line) return;
      line.color = hex;
      commitChange();
    });
    colorPalette.appendChild(sw);
  });

  lineWidthInput.addEventListener("input", () => {
    const line = getActiveLine();
    if (!line) return;
    line.width = Number(lineWidthInput.value);
    lineWidthValue.textContent = `${line.width}px`;
    renderCanvas();
  });
  lineWidthInput.addEventListener("change", () => commitChange());

  lineLoopInput.addEventListener("change", () => {
    const line = getActiveLine();
    if (!line) return;
    line.loop = lineLoopInput.checked;
    commitChange();
  });

  lineDashedInput.addEventListener("change", () => {
    const line = getActiveLine();
    if (!line) return;
    line.dashed = lineDashedInput.checked;
    commitChange();
  });

  reverseLineBtn.addEventListener("click", () => {
    const line = getActiveLine();
    if (!line || line.stationIds.length < 2) return;
    line.stationIds.reverse();
    commitChange("已反转线路站点顺序");
  });

  // Station Inspector
  deleteStationBtn.addEventListener("click", () => {
    if (selectedStationId) deleteStationById(selectedStationId);
  });

  stationNameInput.addEventListener("input", () => {
    const st = selectedStationId ? findStation(selectedStationId) : null;
    if (!st) return;
    st.name = stationNameInput.value;
    renderCanvas();
  });
  stationNameInput.addEventListener("change", () => commitChange());

  stationXInput.addEventListener("change", () => {
    const st = selectedStationId ? findStation(selectedStationId) : null;
    if (!st) return;
    const val = Number(stationXInput.value);
    if (Number.isFinite(val)) {
      st.x = val;
      commitChange();
    }
  });

  stationYInput.addEventListener("change", () => {
    const st = selectedStationId ? findStation(selectedStationId) : null;
    if (!st) return;
    const val = Number(stationYInput.value);
    if (Number.isFinite(val)) {
      st.y = val;
      commitChange();
    }
  });

  labelPosGrid.querySelectorAll("button[data-pos]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const st = selectedStationId ? findStation(selectedStationId) : null;
      if (!st) return;
      st.labelPos = btn.dataset.pos;
      commitChange();
    });
  });

  // Tabs
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      document.getElementById("panel-design").classList.toggle("active", target === "design");
      document.getElementById("panel-json").classList.toggle("active", target === "json");
      if (target === "json") {
        jsonEditor.value = JSON.stringify(network, null, 2);
        jsonError.hidden = true;
      }
    });
  });

  // JSON Panel actions
  copyJsonBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(jsonEditor.value);
      showToast("已复制 JSON 到剪贴板");
    } catch {
      jsonEditor.select();
      document.execCommand("copy");
      showToast("已复制 JSON");
    }
  });

  formatJsonBtn.addEventListener("click", () => {
    try {
      const parsed = JSON.parse(jsonEditor.value);
      jsonEditor.value = JSON.stringify(parsed, null, 2);
      jsonError.hidden = true;
    } catch (err) {
      jsonError.textContent = `JSON 语法错误：${err.message}`;
      jsonError.hidden = false;
    }
  });

  applyJsonBtn.addEventListener("click", () => {
    try {
      const parsed = JSON.parse(jsonEditor.value);
      network = normalizeNetwork(parsed);
      ensureValidSelection();
      stationSeq = computeNextSeq(network.stations, "st-");
      lineSeq = computeNextSeq(network.lines, "line-");
      jsonError.hidden = true;
      commitChange("已应用 JSON 更改");
      fitView();
    } catch (err) {
      jsonError.textContent = `校验失败：${err.message}`;
      jsonError.hidden = false;
    }
  });

  // ---------- Init ----------
  pushHistory();
  setTool("select");
  render();
  fitView();
})();
