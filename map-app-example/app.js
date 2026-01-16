(() => {
  "use strict";

  const supabaseLib = window.Supabase || window.supabase;
  if (!supabaseLib || !window.L) {
    console.error("Supabase or Leaflet failed to load.");
    return;
  }

  const { createClient } = supabaseLib;
  const tableName = "v03.device_message_akor";
  const localStorageKeys = {
    url: "movingobject.map-example.supabaseUrl",
    key: "movingobject.map-example.supabaseKey",
  };

  const form = document.getElementById("connection-form");
  const supabaseUrlInput = document.getElementById("supabase-url");
  const supabaseKeyInput = document.getElementById("supabase-key");
  const fetchButton = document.getElementById("fetch-location");
  const statusEl = document.getElementById("status");

  let supabaseClient = null;
  let map;
  let marker;

  restoreLastConfig();
  renderMap();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    connectToSupabase();
  });

  fetchButton.addEventListener("click", () => {
    fetchRandomLocation().catch((error) => {
      console.error(error);
      setStatus(
        `Unexpected error fetching location: ${error?.message ?? "Unknown error"}`,
        true,
      );
    });
  });

  function renderMap() {
    map = window.L.map("map").setView([0, 0], 2);
    window.L
      .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      })
      .addTo(map);
  }

  function restoreLastConfig() {
    const lastUrl = localStorage.getItem(localStorageKeys.url);
    if (lastUrl) {
      supabaseUrlInput.value = lastUrl;
    }
  }

  async function connectToSupabase() {
    const supabaseUrl = supabaseUrlInput.value.trim();
    const supabaseKey = supabaseKeyInput.value.trim();

    if (!supabaseUrl || !supabaseKey) {
      setStatus("Please enter both URL and token.", true);
      return;
    }

    setStatus("Connecting to Supabase...");
    fetchButton.disabled = true;

    try {
      supabaseClient = createClient(supabaseUrl, supabaseKey);
      localStorage.setItem(localStorageKeys.url, supabaseUrl);

      const canSelect = await validateConnection();
      if (!canSelect) {
        supabaseClient = null;
        return;
      }

      setStatus("Connected. Click “Fetch random location” to continue.");
      fetchButton.disabled = false;
    } catch (error) {
      console.error(error);
      setStatus(
        `Failed to connect: ${error?.message ?? "Unknown error."}`,
        true,
      );
    }
  }

  async function validateConnection() {
    const { error } = await supabaseClient
      .from(tableName)
      .select("id", { count: "exact", head: true });

    if (error) {
      setStatus(
        `Connection succeeded, but the query failed: ${error.message ?? "Unknown error"}`,
        true,
      );
      return false;
    }

    return true;
  }

  async function fetchRandomLocation() {
    if (!supabaseClient) {
      setStatus("Connect to Supabase first.", true);
      return;
    }

    setStatus("Fetching a random location…");
    fetchButton.disabled = true;

    try {
      const countQuery = supabaseClient
        .from(tableName)
        .not("lat", "is", null)
        .not("lon", "is", null)
        .select("id", { count: "exact", head: true });

      const { count, error: countError } = await countQuery;

      if (countError) {
        throw countError;
      }

      if (!count) {
        setStatus(
          "The table did not return any rows with both lat and lon.",
          true,
        );
        return;
      }

      const randomIndex = Math.floor(Math.random() * count);

      const { data, error } = await supabaseClient
        .from(tableName)
        .not("lat", "is", null)
        .not("lon", "is", null)
        .select("lat, lon")
        .range(randomIndex, randomIndex);

      if (error) {
        throw error;
      }

      if (!data?.length) {
        setStatus("No data returned for the random row. Try again.", true);
        return;
      }

      const { lat, lon } = data[0];
      const latNum = Number(lat);
      const lonNum = Number(lon);

      if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
        setStatus(
          "The selected row has invalid latitude/longitude values.",
          true,
        );
        return;
      }

      showLocation(latNum, lonNum);
      setStatus(
        `Showing location — latitude: ${latNum.toFixed(6)}, longitude: ${lonNum.toFixed(6)}`,
      );
    } catch (error) {
      console.error(error);
      setStatus(
        `Unable to fetch location: ${error?.message ?? "Unknown error"}`,
        true,
      );
    } finally {
      fetchButton.disabled = false;
    }
  }

  function showLocation(lat, lon) {
    if (!marker) {
      marker = window.L.marker([lat, lon]).addTo(map);
    } else {
      marker.setLatLng([lat, lon]);
    }
    map.setView([lat, lon], 13);
  }

  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("error", Boolean(isError));
  }
})();
