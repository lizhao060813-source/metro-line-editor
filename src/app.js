const SVG_NS = "http://www.w3.org/2000/svg";
const GRID_SIZE = 20;
const PALETTE = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa", "#00897b"];

let network = createDefaultNetwork();
let activeLineId = network.lines[0].id;
let stationSeq = 1;
let lineSeq = 2;

const canvas = document.getElementById("canvas");
const linesLayer = document.getElementById("linesLayer");
const stationsLayer = document.getElementById("stationsLayer");
const lineSelect = document.getElementById("lineSelect");
const lineList = document.getElementById("lineList");
const statsEl = document.getElementById("stats");

function createDefaultNetwork() {
  return {
    version: "0.1",
    name: "新建地铁网络",
    stations: [],
    lines: [
      { id: "line-1", name: "1号线", color: PALETTE[0], stationIds: [] }
    ]
  };
}

function snap(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

function getSvgPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = 800 / rect.width;
  const scaleY = 500 / rect.height;
  return {
    x: snap((event.clientX - rect.left) * scaleX),
    y: snap((event.clientY - rect.top) * scaleY)
  };
}

function findStationById(id) {
  return network.stations.find((s) => s.id === id);
}

function getActiveLine() {
  return network.lines.find((l) => l.id === activeLineId) || network.lines[0];
}

function countLineMembership(stationId) {
  return network.lines.filter((l) => l.stationIds.includes(stationId)).length;
}

function appendStationToActiveLine(stationId) {
  const line = getActiveLine();
  if (!line) return;
  const lastId = line.stationIds[line.stationIds.length - 1];
  if (lastId === stationId) return;
  line.stationIds.push(stationId);
}

function render() {
  // Render line selector
  lineSelect.innerHTML = "";
  network.lines.forEach((line) => {
    const option = document.createElement("option");
    option.value = line.id;
    option.textContent = line.name;
    option.selected = line.id === activeLineId;
    lineSelect.appendChild(option);
  });

  // Render sidebar list
  lineList.innerHTML = "";
  network.lines.forEach((line) => {
    const li = document.createElement("li");
    li.className = "line-item";
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.backgroundColor = line.color;
    const label = document.createElement("span");
    label.textContent = `${line.name}（${line.stationIds.length} 站）`;
    li.append(swatch, label);
    lineList.appendChild(li);
  });

  statsEl.textContent = `站点：${network.stations.length} | 线路：${network.lines.length}`;

  // Render lines
  linesLayer.innerHTML = "";
  network.lines.forEach((line) => {
    const points = line.stationIds
      .map(findStationById)
      .filter(Boolean)
      .map((s) => `${s.x},${s.y}`);

    if (points.length >= 2) {
      const polyline = document.createElementNS(SVG_NS, "polyline");
      polyline.setAttribute("points", points.join(" "));
      polyline.setAttribute("fill", "none");
      polyline.setAttribute("stroke", line.color);
      polyline.setAttribute("stroke-width", "6");
      polyline.setAttribute("stroke-linecap", "round");
      polyline.setAttribute("stroke-linejoin", "round");
      linesLayer.appendChild(polyline);
    }
  });

  // Render stations
  stationsLayer.innerHTML = "";
  network.stations.forEach((station) => {
    const isTransfer = countLineMembership(station.id) >= 2;
    const group = document.createElementNS(SVG_NS, "g");
    group.style.cursor = "pointer";

    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", station.x);
    circle.setAttribute("cy", station.y);
    circle.setAttribute("r", isTransfer ? "9" : "6");
    circle.setAttribute("fill", "#ffffff");
    circle.setAttribute("stroke", isTransfer ? "#111827" : "#374151");
    circle.setAttribute("stroke-width", isTransfer ? "3" : "2");

    circle.addEventListener("click", (e) => {
      e.stopPropagation();
      appendStationToActiveLine(station.id);
      render();
    });

    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("x", station.x + 12);
    text.setAttribute("y", station.y + 4);
    text.setAttribute("font-size", "12");
    text.setAttribute("fill", "#111827");
    text.textContent = station.name;

    group.append(circle, text);
    stationsLayer.appendChild(group);
  });
}

canvas.addEventListener("click", (event) => {
  const { x, y } = getSvgPoint(event);
  const id = `st-${stationSeq++}`;
  const defaultName = `站点 ${stationSeq - 1}`;
  const name = window.prompt("请输入站点名称：", defaultName);
  if (name === null) return;

  network.stations.push({
    id,
    name: name.trim() || defaultName,
    x,
    y
  });
  appendStationToActiveLine(id);
  render();
});

lineSelect.addEventListener("change", (event) => {
  activeLineId = event.target.value;
});

document.getElementById("addLineBtn").addEventListener("click", () => {
  const defaultName = `${lineSeq}号线`;
  const name = window.prompt("请输入新线路名称：", defaultName);
  if (name === null) return;

  const id = `line-${lineSeq}`;
  const color = PALETTE[(lineSeq - 1) % PALETTE.length];
  lineSeq += 1;

  network.lines.push({
    id,
    name: name.trim() || defaultName,
    color,
    stationIds: []
  });
  activeLineId = id;
  render();
});

document.getElementById("loadSampleBtn").addEventListener("click", () => {
  network = {
    version: "0.1",
    name: "示例地铁网络",
    stations: [
      { id: "st-1", name: "西站", x: 160, y: 240 },
      { id: "st-2", name: "人民广场", x: 320, y: 240 },
      { id: "st-3", name: "东站", x: 480, y: 240 },
      { id: "st-4", name: "北站", x: 320, y: 120 },
      { id: "st-5", name: "南站", x: 320, y: 360 }
    ],
    lines: [
      { id: "line-1", name: "1号线", color: "#e53935", stationIds: ["st-1", "st-2", "st-3"] },
      { id: "line-2", name: "2号线", color: "#1e88e5", stationIds: ["st-4", "st-2", "st-5"] }
    ]
  };
  activeLineId = "line-1";
  stationSeq = 6;
  lineSeq = 3;
  render();
});

document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(network, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "metro-network.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("importInput").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed.stations) || !Array.isArray(parsed.lines)) {
      throw new Error("无效的线路数据格式");
    }
    network = parsed;
    activeLineId = network.lines[0]?.id || "";
    render();
  } catch (err) {
    window.alert(`导入失败：${err.message}`);
  } finally {
    event.target.value = "";
  }
});

document.getElementById("clearBtn").addEventListener("click", () => {
  if (!window.confirm("确定要清空当前画布吗？")) return;
  network = createDefaultNetwork();
  activeLineId = network.lines[0].id;
  stationSeq = 1;
  lineSeq = 2;
  render();
});

render();
