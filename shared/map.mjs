export function createMap() {
  const map = L.map("map").setView([47.5, 19.04], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);
  const layer = L.featureGroup().addTo(map);
  let fit = true;
  return {
    clear() { layer.clearLayers(); fit = true; },
    draw(points, label, ranges = [], connectPoints = true) {
      layer.clearLayers();
      if (!points.length) return;
      // Do not draw a line across disjoint saved intervals.
      const segments = ranges.length ? ranges.map(range => points.filter(p =>
        (range.time_from == null || p.tgen >= utcSeconds(range.time_from)) &&
        (range.time_to == null || p.tgen <= utcSeconds(range.time_to)))) : [points];
      for (const segment of segments) {
        if (connectPoints && segment.length > 1) L.polyline(segment.map(p => [p.lat, p.lon])).addTo(layer);
      }
      if (!connectPoints) for (const point of points) L.circleMarker([point.lat, point.lon], { radius: 3 }).addTo(layer);
      const last = points.at(-1);
      const popup = document.createElement("span");
      popup.textContent = label;
      L.marker([last.lat, last.lon]).bindPopup(popup).addTo(layer);
      if (fit) { map.fitBounds(layer.getBounds(), { padding: [20, 20], maxZoom: 14 }); fit = false; }
    },
  };
}

function utcSeconds(value) {
  // PostgreSQL timestamp-without-time-zone values in this API represent UTC.
  return Date.parse(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(value) ? value : value + "Z") / 1000;
}

export function status(message, error = false) {
  const el = document.getElementById("status");
  el.textContent = message;
  el.classList.toggle("error", error);
}
