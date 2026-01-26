(() => {
  "use strict";

  const app = window.MapExample;
  if (!app) {
    console.error("MapExample not initialized.");
    return;
  }

  const { elements, helpers, state } = app;

  elements.fetchButton.addEventListener("click", () => {
    fetchLastLocation().catch((error) => {
      console.error(error);
      helpers.setStatus(
        `Unexpected error fetching location: ${error?.message ?? "Unknown error"}`,
        true,
      );
    });
  });

  elements.fetchMessagesButton.addEventListener("click", () => {
    fetchLastMessages().catch((error) => {
      console.error(error);
      helpers.setStatus(
        `Unexpected error fetching messages: ${error?.message ?? "Unknown error"}`,
        true,
      );
    });
  });

  function applyNotNullFilters(query) {
    if (typeof query.not === "function") {
      return query.not("lat", "is", null).not("lon", "is", null);
    }

    if (typeof query.filter === "function") {
      return query.filter("lat", "not.is", null).filter("lon", "not.is", null);
    }

    if (typeof query.neq === "function") {
      return query.neq("lat", null).neq("lon", null);
    }

    return query;
  }

  /**
   * Fetches the newest device message and updates the marker/popup with its details.
   */
  async function fetchLastLocation() {
    if (!state.supabaseClient) {
      helpers.setStatus("Connect to Supabase first.", true);
      return;
    }

    setButtonsDisabled(true);

    try {
      const schemaName = "v03";
      helpers.setStatus("selecting newest row from " + schemaName + "." + helpers.getTableName());

      // event: the event triggering the message - "gps location" is the scheduled event resulting in tracking data
      // time_generated: when the device generated the message
      // time_received: when the message was received by the gateway service
      // device_name: the name / tag on the GPS device label 
      // latitude, longitude, altitude, speed, satellite_ct, gps_status: GPS data
      // battery_percentage: device battery level
      const { data, error } = await state.supabaseClient
        .schema(schemaName)
        .from(helpers.getTableName())
        .select(
          "time_generated, device_name, event, latitude, longitude, altitude, speed, satellite_ct, gps_status, battery_percentage",
        )
        .order("time_generated", { ascending: false })
        .limit(1);

      if (error) {
        throw error;
      }

      if (!data?.length) {
        helpers.setStatus("No data returned for the newest row.", true);
        return;
      }

      const {
        latitude,
        longitude,
        device_name: deviceName,
        time_generated: timeGenerated,
      } = data[0];
      const latNum = Number(latitude);
      const lonNum = Number(longitude);

      if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
        helpers.setStatus(
          "The newest row has invalid latitude/longitude values.",
          true,
        );
        return;
      }

      const popupHtml = buildPopupContent(data[0]);
      showLocation(latNum, lonNum, popupHtml);
      helpers.setStatus(
        `Showing newest location for device ${deviceName ?? "device"} at ${timeGenerated ?? "unknown time"} \u2014 latitude: ${latNum.toFixed(6)}, longitude: ${lonNum.toFixed(6)}`,
      );
    } catch (error) {
      console.error(error);
      helpers.setStatus(
        `Unable to fetch location: ${error?.message ?? "Unknown error"}`,
        true,
      );
    } finally {
      setButtonsDisabled(false);
    }
  }

  /**
   * Fetches the last 1000 messages from the Supabase device_message table
   * and displays them as a polyline on the map. 
   * The map view is then adjusted to fit the bounds of the polyline.
   * 
   * @async
   * @returns {Promise<void>}
   * 
   * @throws Will catch and log errors from Supabase queries or map operations,
   * displaying error messages via the helpers.setStatus function.
   * 
   * @remarks
   * - Requires state.supabaseClient to be initialized
   * - Disables buttons during the fetch operation
   * - Filters out points with invalid or non-finite coordinates
   * - Reverses the point order to show chronological path progression
   * - Updates UI status messages throughout the operation
   */
  async function fetchLastMessages() {
    if (!state.supabaseClient) {
      helpers.setStatus("Connect to Supabase first.", true);
      return;
    }

    setButtonsDisabled(true);

    try {
      const schemaName = "v03";
      helpers.setStatus(
        "selecting last 1000 rows from " + schemaName + "." + helpers.getTableName(),
      );

      const { data, error } = await state.supabaseClient
        .schema(schemaName)
        .from(helpers.getTableName())
        .select(
          "time_generated, device_name, event, latitude, longitude, altitude, speed, satellite_ct, gps_status, battery_percentage",
        )
        .order("time_generated", { ascending: false })
        .limit(1000);

      if (error) {
        throw error;
      }

      if (!data?.length) {
        helpers.setStatus("No data returned for the last 1000 rows.", true);
        return;
      }

      const points = data
        .map((row) => [Number(row.latitude), Number(row.longitude)])
        .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));

      if (!points.length) {
        helpers.setStatus(
          "The last 1000 rows do not contain valid latitude/longitude values.",
          true,
        );
        return;
      }

      const polyline = showPolyline(points.slice().reverse());
      helpers.setStatus(
        `Showing ${points.length} points as a path from the last 1000 messages.`,
      );

      if (polyline) {
        state.map.fitBounds(polyline.getBounds(), { padding: [20, 20] });
      }
    } catch (error) {
      console.error(error);
      helpers.setStatus(
        `Unable to fetch messages: ${error?.message ?? "Unknown error"}`,
        true,
      );
    } finally {
      setButtonsDisabled(false);
    }
  }

  function showLocation(lat, lon, popupHtml) {
    if (!state.marker) {
      state.marker = window.L.marker([lat, lon]).addTo(state.map);
    } else {
      state.marker.setLatLng([lat, lon]);
    }
    if (popupHtml) {
      state.marker.bindPopup(popupHtml, { maxWidth: 320 }).openPopup();
    }
    state.map.setView([lat, lon], 13);
  }

  function showPolyline(points) {
    if (state.polyline) {
      state.polyline.setLatLngs(points);
    } else {
      state.polyline = window.L.polyline(points, {
        color: "#2563eb",
        weight: 3,
        opacity: 0.85,
      }).addTo(state.map);
    }
    return state.polyline;
  }

  function buildPopupContent(record) {
    const fields = [
      ["Device", record.device_name],
      ["Time", record.time_generated],
      ["Event", record.event],
      ["Latitude", record.latitude],
      ["Longitude", record.longitude],
      ["Altitude", record.altitude],
      ["Speed", record.speed],
      ["Satellites", record.satellite_ct],
      ["GPS status", record.gps_status],
      ["Battery %", record.battery_percentage],
    ];

    const rows = fields
      .filter(([, value]) => value !== null && value !== undefined && value !== "")
      .map(
        ([label, value]) =>
          `<div><strong>${escapeHtml(label)}:</strong> ${escapeHtml(String(value))}</div>`,
      )
      .join("");

    return rows ? `<div>${rows}</div>` : "";
  }

  function escapeHtml(value) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function setButtonsDisabled(disabled) {
    elements.fetchButton.disabled = disabled;
    elements.fetchMessagesButton.disabled = disabled;
  }
})();
