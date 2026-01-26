(() => {
  "use strict";

  const supabaseLib = window.Supabase || window.supabase;
  if (!supabaseLib || !window.L) {
    console.error("Supabase or Leaflet failed to load.");
    return;
  }

  const { createClient } = supabaseLib;
  const schemaName = "v03";
  const baseTableName = "device_message";
  const localStorageKeys = {
    url: "movingobject.map-example.supabaseUrl",
    key: "movingobject.map-example.supabaseKey",
    container: "movingobject.map-example.dataContainer",
  };

  const elements = {
    form: document.getElementById("connection-form"),
    supabaseUrlInput: document.getElementById("supabase-url"),
    supabaseKeyInput: document.getElementById("supabase-key"),
    dataContainerInput: document.getElementById("data-container"),
    fetchButton: document.getElementById("fetch-location"),
    fetchMessagesButton: document.getElementById("fetch-messages"),
    statusEl: document.getElementById("status"),
  };

  const state = {
    supabaseClient: null,
    map: null,
    marker: null,
    polyline: null,
  };

  restoreLastConfig();
  renderMap();

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    connectToSupabase();
  });

  function getTableName() {
    const suffix = elements.dataContainerInput.value.trim();
    return `${baseTableName}_${suffix}`;
  }

  function restoreLastConfig() {
    const lastUrl = localStorage.getItem(localStorageKeys.url);
    if (lastUrl) {
      elements.supabaseUrlInput.value = lastUrl;
    }

    const lastContainer = localStorage.getItem(localStorageKeys.container);
    if (lastContainer) {
      elements.dataContainerInput.value = lastContainer;
    }
  }

  function renderMap() {
    state.map = window.L.map("map").setView([0, 0], 2);
    window.L
      .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors",
        maxZoom: 19,
      })
      .addTo(state.map);
  }

  async function connectToSupabase() {
    const supabaseUrl = elements.supabaseUrlInput.value.trim();
    const supabaseKey = elements.supabaseKeyInput.value.trim();
    const dataContainer = elements.dataContainerInput.value.trim();

    if (!supabaseUrl || !supabaseKey || !dataContainer) {
      setStatus("Please enter URL, publishable key, and data container.", true);
      return;
    }

    setStatus("Connecting to Supabase...");
    elements.fetchButton.disabled = true;
    elements.fetchMessagesButton.disabled = true;

    try {
      state.supabaseClient = createClient(supabaseUrl, supabaseKey);
      localStorage.setItem(localStorageKeys.url, supabaseUrl);
      localStorage.setItem(localStorageKeys.container, dataContainer);

      const canSelect = await validateConnection();
      if (!canSelect) {
        state.supabaseClient = null;
        return;
      }

      setStatus("Connected. Fetch data to continue.");
      elements.fetchButton.disabled = false;
      elements.fetchMessagesButton.disabled = false;
    } catch (error) {
      console.error(error);
      setStatus(
        `Failed to connect: ${error?.message ?? "Unknown error."}`,
        true,
      );
    }
  }

  async function validateConnection() {
    const tableName = getTableName();
    setStatus("Running validation query on " + schemaName + "." + tableName);

    const { error } = await state.supabaseClient
      .schema(schemaName)
      .from(tableName)
      .select("*")
      .limit(1);

    if (error) {
      const details = [error.message, error.details, error.hint, error.code]
        .filter(Boolean)
        .join(" | ");
      setStatus(
        `Connection succeeded, but the query failed for ${schemaName}.${tableName}: ${details || "Unknown error"}`,
        true,
      );
      return false;
    }

    return true;
  }

  function setStatus(message, isError = false) {
    elements.statusEl.textContent = message;
    elements.statusEl.classList.toggle("error", Boolean(isError));
    if (isError) {
      console.error(message);
    } else {
      console.log(message);
    }
  }

  window.MapExample = {
    config: { baseTableName, schemaName, localStorageKeys },
    elements,
    helpers: { getTableName, setStatus },
    state,
  };
})();
