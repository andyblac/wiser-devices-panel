/* Dynamic Wiser devices panel organised by hub and room. */
(() => {
  const VERSION = "__WISER_DEVICES_PANEL_VERSION__";
  const TRANSLATIONS = __WISER_DEVICES_TRANSLATIONS__;
  const pluralFormatters = new Map();
  const relativeTimeFormatters = new Map();
  const numberFormatters = new Map();
  const GROUP_MIN_WIDTH = 400;
  const GROUP_GAP = 16;
  const GROUP_MAX_COLUMNS = 4;
  const PAGE_MAX_WIDTH = 2400;
  const PAGE_MAX_HORIZONTAL_PADDING = 80;
  const ACTIVE_HUB_STORAGE_PREFIX = "wiser-devices-panel:active-hub:";
  const ACTIVE_ROOM_STORAGE_PREFIX = "wiser-devices-panel:active-room:";
  const LEGACY_FLAT_VIEW_SETTING_KEYS = [
    "hidden_sections",
    "hidden_devices",
    "hidden_entities",
    "hidden_history_entities",
    "history_group_by",
    "show_entity_ids",
    "device_order",
    "history_order",
    "section_flow",
  ];
  const activePanelHubs = new Map();
  const activePanelRooms = new Map();
  const FLOW_HORIZONTAL_ICON_PATH =
    "M3 7.45V4.15H7.4V1.49L11.71 5.8L7.4 10.11V7.45H3ZM15.75 12.2H19.05V16.6H21.71L17.4 20.91L13.09 16.6H15.75V12.2Z";
  const FLOW_VERTICAL_ICON_PATH =
    "M5.45 2.2H8.75V6.6H11.41L7.1 10.91L2.79 6.6H5.45V2.2ZM12.2 18.25V14.95H16.6V12.29L20.91 16.6L16.6 20.91V18.25H12.2Z";
  const NATIVE_KEYS = {
    "common.collapse": "ui.components.data-table.collapse",
    "common.close": "ui.common.close",
    "common.cancel": "ui.common.cancel",
    "common.details": "ui.dialogs.more_info_control.details",
    "common.expand": "ui.components.data-table.expand",
    "common.loading": "ui.common.loading",
    "common.no_history": "ui.components.history_charts.no_history_found",
    "common.not_loaded": "ui.panel.config.integrations.integration.not_loaded",
    "common.now": "ui.panel.energy.title.now",
    "common.next": "ui.common.next",
    "common.open": "ui.card.cover.open_cover",
    "common.previous": "ui.common.previous",
    "common.refresh": "ui.common.refresh",
    "common.retry": "ui.panel.app.retry",
    "common.run": "ui.card.service.run",
    "common.save": "ui.common.save",
    "common.stop": "ui.card.cover.stop_cover",
    "common.turn_off": "ui.card.common.turn_off",
    "common.turn_on": "ui.card.common.turn_on",
    "panel.device_one": "ui.panel.config.devices.type.device_heading",
    "panel.device_other": "ui.panel.config.devices.caption",
    "panel.device_configuration": "ui.panel.config.devices.caption",
    "panel.download_diagnostics":
      "ui.panel.config.devices.download_diagnostics",
    "panel.entities": "ui.panel.config.devices.entities.entities",
    "panel.group_type": "ui.components.selectors.selector.type",
    "panel.group_ungrouped": "ui.components.data-table.ungrouped",
    "panel.last_24_hours": "ui.components.date-range-picker.ranges.now-24h",
    "panel.needs_attention":
      "ui.panel.config.integrations.integration_page.attention_entries",
    "panel.type_one": "ui.components.selectors.selector.type",
    "panel.unavailable": "state.default.unavailable",
    "panel.unassigned": "ui.panel.config.automation.editor.unassigned",
  };

  function rememberedPanelHub(panelId) {
    if (!panelId) return undefined;
    try {
      return (
        window.sessionStorage?.getItem(
          `${ACTIVE_HUB_STORAGE_PREFIX}${panelId}`,
        ) || activePanelHubs.get(panelId)
      );
    } catch (_error) {
      return activePanelHubs.get(panelId);
    }
  }

  function rememberPanelHub(panelId, hub) {
    if (!panelId || !hub) return;
    activePanelHubs.set(panelId, hub);
    try {
      window.sessionStorage?.setItem(
        `${ACTIVE_HUB_STORAGE_PREFIX}${panelId}`,
        hub,
      );
    } catch (_error) {
      // The in-memory value still preserves selection while this resource is loaded.
    }
  }

  function rememberedPanelRoom(panelId, hub) {
    if (!panelId || !hub) return undefined;
    const memoryKey = `${panelId}\u0000${hub}`;
    try {
      return (
        window.sessionStorage?.getItem(
          `${ACTIVE_ROOM_STORAGE_PREFIX}${panelId}:${hub}`,
        ) || activePanelRooms.get(memoryKey)
      );
    } catch (_error) {
      return activePanelRooms.get(memoryKey);
    }
  }

  function rememberPanelRoom(panelId, hub, room) {
    if (!panelId || !hub || !room) return;
    activePanelRooms.set(`${panelId}\u0000${hub}`, room);
    try {
      window.sessionStorage?.setItem(
        `${ACTIVE_ROOM_STORAGE_PREFIX}${panelId}:${hub}`,
        room,
      );
    } catch (_error) {
      // The in-memory value still preserves selection while this resource is loaded.
    }
  }

  function languageFor(hass) {
    const language = (
      hass?.locale?.language ||
      hass?.language ||
      (typeof document !== "undefined" ? document.documentElement?.lang : "") ||
      "en-US"
    )
      .replace(/_/g, "-")
      .toLowerCase();
    if (language === "en-gb") return "en-GB";
    if (language === "fr" || language.startsWith("fr-")) return "fr";
    if (language === "de" || language.startsWith("de-")) return "de";
    if (language === "hu" || language.startsWith("hu-")) return "hu";
    return "en-US";
  }

  function localize(key, hass, values = {}) {
    const language = languageFor(hass);
    const nativeKey = NATIVE_KEYS[key];
    const native = nativeKey ? hass?.localize?.(nativeKey) : "";
    const translated =
      native && native !== nativeKey
        ? native
        : TRANSLATIONS[language]?.[key] || TRANSLATIONS["en-US"]?.[key] || key;
    return translated.replace(/\{(\w+)\}/g, (token, name) =>
      String(values[name] ?? token),
    );
  }

  function pluralKey(prefix, count, hass) {
    const language = languageFor(hass);
    if (!pluralFormatters.has(language)) {
      pluralFormatters.set(language, new Intl.PluralRules(language));
    }
    const form =
      pluralFormatters.get(language).select(count) === "one" ? "one" : "other";
    return `${prefix}_${form}`;
  }
  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );
  const unavailable = (state) => !state || state.state === "unavailable";
  const numeric = (state) =>
    state && state.state !== "" && Number.isFinite(Number(state.state));
  function groupColumnCount(width) {
    const panelWidth = Number.isFinite(Number(width)) ? Number(width) : 0;
    const availableWidth = Math.max(
      0,
      Math.min(panelWidth, PAGE_MAX_WIDTH) - PAGE_MAX_HORIZONTAL_PADDING,
    );
    const fittingColumns = Math.floor(
      (availableWidth + GROUP_GAP) / (GROUP_MIN_WIDTH + GROUP_GAP),
    );
    return Math.max(1, Math.min(GROUP_MAX_COLUMNS, fittingColumns));
  }
  function entityName(state, entry, hass) {
    if (state && typeof hass?.formatEntityName === "function") {
      try {
        const formatted = hass.formatEntityName(state, { type: "entity" });
        if (typeof formatted === "string" && formatted.trim()) return formatted;
      } catch (_error) {
        // Fall back to the registry and state values below.
      }
    }
    return (
      entry?.name ||
      entry?.original_name ||
      state?.attributes?.friendly_name ||
      entry?.entity_id ||
      ""
    );
  }
  const deviceClass = (state) => state?.attributes?.device_class || "";
  const domainOf = (entityId) => entityId?.split(".", 1)[0] || "";
  const relativeTime = (value, hass) => {
    const date = value ? new Date(value) : null;
    if (!date || !Number.isFinite(date.getTime())) return "";
    const seconds = Math.max(
      0,
      Math.round((Date.now() - date.getTime()) / 1000),
    );
    const language = languageFor(hass);
    if (!relativeTimeFormatters.has(language)) {
      relativeTimeFormatters.set(
        language,
        new Intl.RelativeTimeFormat(language, { numeric: "auto" }),
      );
    }
    const formatter = relativeTimeFormatters.get(language);
    if (seconds < 60) return formatter.format(0, "second");
    if (seconds < 3600)
      return formatter.format(-Math.floor(seconds / 60), "minute");
    if (seconds < 86400)
      return formatter.format(-Math.floor(seconds / 3600), "hour");
    return formatter.format(-Math.floor(seconds / 86400), "day");
  };

  const sectionFlow = (value) =>
    value === "vertical" ? "vertical" : "horizontal";
  function verticalGroupColumns(items, requestedColumns) {
    const columnCount = Math.max(
      1,
      Math.min(Number(requestedColumns) || 1, items.length || 1),
    );
    const columns = Array.from({ length: columnCount }, () => []);
    let offset = 0;
    let remainingWeight = items.reduce((total, item) => total + item.weight, 0);
    for (
      let column = 0;
      column < columnCount && offset < items.length;
      column += 1
    ) {
      const columnsLeft = columnCount - column;
      const targetWeight = remainingWeight / columnsLeft;
      let columnWeight = 0;
      while (offset < items.length - (columnsLeft - 1)) {
        const next = items[offset];
        const currentDifference = Math.abs(targetWeight - columnWeight);
        const nextDifference = Math.abs(
          targetWeight - (columnWeight + next.weight),
        );
        if (columns[column].length && currentDifference <= nextDifference)
          break;
        columns[column].push(next);
        columnWeight += next.weight;
        offset += 1;
      }
      if (!columns[column].length) {
        columns[column].push(items[offset]);
        columnWeight += items[offset].weight;
        offset += 1;
      }
      remainingWeight -= columnWeight;
    }
    return columns;
  }
  function horizontalGroupColumns(items, requestedColumns) {
    const columnCount = Math.max(
      1,
      Math.min(Number(requestedColumns) || 1, items.length || 1),
    );
    const columns = Array.from({ length: columnCount }, () => []);
    const columnWeights = Array(columnCount).fill(0);
    for (const item of items) {
      const column = columnWeights.indexOf(Math.min(...columnWeights));
      columns[column].push(item);
      columnWeights[column] += item.weight;
    }
    return columns;
  }
  const CHART_CLASSES = new Set([
    "power",
    "energy",
    "temperature",
    "humidity",
    "battery",
    "signal_strength",
    "pressure",
    "current",
    "voltage",
  ]);
  const STATIC_READING =
    /(?:^|[ ._-])(maximum|minimum|max|min|capacity|limit|rating|rated)(?:$|[ ._-])/i;

  function chartable(entry, state) {
    return (
      numeric(state) &&
      CHART_CLASSES.has(deviceClass(state)) &&
      !STATIC_READING.test(`${entry.entity_id} ${entityName(state, entry)}`)
    );
  }

  function chartPoints(values, width = 300, height = 86) {
    if (!values.length) return { points: "", min: null, max: null };
    const numbers = values.map((item) => item.value);
    const min = Math.min(...numbers),
      max = Math.max(...numbers);
    const span = max - min || 1;
    const points = values
      .map((item, index) => {
        const x =
          values.length === 1 ? width : (index / (values.length - 1)) * width;
        const y = height - 5 - ((item.value - min) / span) * (height - 10);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    return { points, min, max };
  }

  class WiserDevicesPanel extends HTMLElement {
    static panelApiVersion = 1;

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `<header>
          <ha-button id="menu" appearance="plain" aria-label="">
            <ha-icon icon="mdi:menu"></ha-icon>
          </ha-button>
          <h1 id="panel-title"></h1>
          <nav id="hub-tabs" class="hub-tabs" role="tablist" aria-label="" hidden></nav>
          <ha-button id="settings" appearance="plain" aria-label="" title="" disabled>
            <ha-icon icon="mdi:cog"></ha-icon>
          </ha-button>
        </header>
        <div id="panel-content"></div>
        <ha-dialog id="config-dialog" width="medium"></ha-dialog>`;
      this._localizeHeader();
      this._entries = [];
      this._devices = [];
      this._room = null;
      this._roomsByHub = new Map();
      this._history = new Map();
      this._optimistic = new Map();
      this._busy = new Set();
      this._loading = true;
      this._historyLoading = false;
      this._diagnosticsBusy = false;
      this._attentionOpen = false;
      this._disabledDevicesOpen = false;
      this._disabledEntitiesOpen = false;
      this._editorOpen = false;
      this._editorDrafts = null;
      this._editorHub = null;
      this._editorRooms = {};
      this._editorError = "";
      this._savingSettings = false;
      this._savingGrouping = false;
      this._draggedDevice = null;
      this._draggedHistoryEntity = null;
      this._draggedHistoryGroup = null;
      this._expandedEditorHistoryGroups = new Set();
      this._sectionFlowControlPromise = null;
      this._sectionStates = new Map();
      this._tabScrollPositions = new Map();
      this._error = "";
      this._query = "";
      this._renderFrame = 0;
      this._groupColumnCount = 1;
      this._resizeObserver = null;
      this._configFingerprint = "";
      this._registryLoaded = false;
      this.shadowRoot.addEventListener("click", (event) => this._click(event));
      this.shadowRoot.addEventListener("keydown", (event) =>
        this._keydown(event),
      );
      this.shadowRoot.addEventListener("change", (event) =>
        this._change(event),
      );
      this.shadowRoot.addEventListener("dragstart", (event) => {
        this._deviceDragStart(event);
        this._historyDragStart(event);
        this._historyGroupDragStart(event);
      });
      this.shadowRoot.addEventListener("dragover", (event) => {
        this._deviceDragOver(event);
        this._historyDragOver(event);
        this._historyGroupDragOver(event);
      });
      this.shadowRoot.addEventListener("drop", (event) => {
        this._deviceDrop(event);
        this._historyDrop(event);
        this._historyGroupDrop(event);
      });
      this.shadowRoot.addEventListener("dragend", () => {
        this._clearDeviceDrag();
        this._clearHistoryDrag();
        this._clearHistoryGroupDrag();
      });
      this.shadowRoot.addEventListener("input", (event) => {
        if (event.target?.id === "search") {
          this._query = event.target.value;
          this._renderSoon();
        }
      });
      this.shadowRoot
        .querySelector?.("#menu")
        ?.addEventListener("click", () => {
          this.dispatchEvent(
            new CustomEvent("hass-toggle-menu", {
              bubbles: true,
              composed: true,
            }),
          );
        });
      this.shadowRoot
        .querySelector?.("#settings")
        ?.addEventListener("click", () => this._openEditor());
      const configDialog = this.shadowRoot.querySelector?.("#config-dialog");
      configDialog?.addEventListener("closed", () => this._closeEditor());
      configDialog?.addEventListener("close-dialog", () => this._closeEditor());
      this.shadowRoot.addEventListener(
        "toggle",
        (event) => this._sectionToggled(event),
        true,
      );
    }

    set panel(value) {
      const config = value?.config || {};
      const fingerprint = JSON.stringify(config);
      const changed = fingerprint !== this._configFingerprint;
      this._config = config;
      this._configFingerprint = fingerprint;
      const hubs = Array.isArray(config.hubs) ? config.hubs : [];
      if (!hubs.includes(this._hub)) {
        const rememberedHub = rememberedPanelHub(config.panel_id);
        this._hub = hubs.includes(rememberedHub) ? rememberedHub : hubs[0];
      }
      if (changed) this._registryLoaded = false;
      if (!this._registryLoaded) this._discover();
    }

    set hass(value) {
      const firstHass = !this._hass;
      const updateAffectsPanel = this._hassUpdateAffectsPanel(
        this._hass,
        value,
      );
      const connectionChanged =
        this._hass?.connection && this._hass.connection !== value?.connection;
      const registryChanged = Boolean(
        this._hass &&
        (this._hass.entities !== value?.entities ||
          this._hass.devices !== value?.devices),
      );
      this._hass = value;
      this._localizeHeader();
      const settings = this.shadowRoot.querySelector?.("#settings");
      if (settings) settings.hidden = !value?.user?.is_admin;
      let optimisticChanged = false;
      for (const [entityId, pending] of this._optimistic) {
        if (
          value?.states?.[entityId]?.state === pending.state ||
          Date.now() - pending.at > 5000
        ) {
          this._optimistic.delete(entityId);
          optimisticChanged = true;
        }
      }
      if (connectionChanged || registryChanged) {
        this._registryLoaded = false;
        this._discover(true);
      } else if (firstHass && !this._registryLoaded && this._config)
        this._discover();
      else if (updateAffectsPanel || optimisticChanged) this._renderSoon();
    }

    connectedCallback() {
      if (typeof ResizeObserver === "function") {
        this._resizeObserver ||= new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect?.width || this.clientWidth;
          const columnCount = groupColumnCount(width);
          this._updateTabScrollControls();
          if (columnCount !== this._groupColumnCount) {
            this._groupColumnCount = columnCount;
            this._renderSoon();
          }
        });
        this._resizeObserver.observe(this);
      }
      this._renderSoon();
    }
    disconnectedCallback() {
      if (this._renderFrame) cancelAnimationFrame(this._renderFrame);
      this._renderFrame = 0;
      this._resizeObserver?.disconnect();
      this._captureSectionState();
    }

    _renderSoon() {
      if (this._renderFrame) return;
      this._renderFrame = requestAnimationFrame(() => {
        this._renderFrame = 0;
        this._render();
      });
    }

    _hassUpdateAffectsPanel(previous, next) {
      if (!previous || !next) return true;
      if (
        previous.language !== next.language ||
        previous.locale !== next.locale ||
        previous.localize !== next.localize ||
        previous.formatEntityName !== next.formatEntityName ||
        previous.formatEntityState !== next.formatEntityState ||
        previous.entities !== next.entities ||
        previous.devices !== next.devices ||
        previous.areas !== next.areas
      )
        return true;
      return this._attentionEntries().some(
        (entry) =>
          previous.states?.[entry.entity_id] !== next.states?.[entry.entity_id],
      );
    }

    async _discover(force = false) {
      if (!this._hass || !this._config || (this._discovering && !force)) return;
      const generation = (this._discoveryGeneration || 0) + 1;
      this._discoveryGeneration = generation;
      this._discovering = true;
      this._loading = !this._entries.length;
      this._error = "";
      this._renderSoon();
      try {
        const [entries, devices] = await Promise.all([
          this._hass.callWS({ type: "config/entity_registry/list" }),
          this._hass.callWS({ type: "config/device_registry/list" }),
        ]);
        if (generation !== this._discoveryGeneration) return;
        this._entries = entries.filter((entry) => entry.platform === "wiser");
        this._devices = devices;
        this._syncRoom();
        this._registryLoaded = true;
        this._loading = false;
        this._loadHistory();
      } catch (error) {
        if (generation !== this._discoveryGeneration) return;
        this._loading = false;
        this._error = this._t("panel.discovery_error", {
          error: error.message || error,
        });
      } finally {
        if (generation === this._discoveryGeneration) this._discovering = false;
        this._renderSoon();
      }
    }

    _hubId(hub = this._hub) {
      return this._config?.hub_ids?.[hub];
    }
    _integrationEntries(includeDisabled = false, hub = this._hub) {
      const hubId = this._hubId(hub);
      return this._entries.filter(
        (entry) =>
          (!hubId || entry.config_entry_id === hubId) &&
          (includeDisabled || !entry.disabled_by),
      );
    }
    _hubEntries(includeDisabled = false, hub = this._hub) {
      return this._deviceEntries(includeDisabled, hub);
    }
    _hubSettings(hub = this._hub) {
      return this._config?.card_configs?.[hub] || {};
    }
    _viewSettings(
      hub = this._hub,
      view = hub === this._hub ? this._room : null,
      groupBy = null,
    ) {
      const settings = this._hubSettings(hub);
      const mode = groupBy || (settings.group_by === "type" ? "type" : "room");
      const viewKey = view || this._rooms(hub, mode)[0]?.key;
      const configured = viewKey && settings.view_configs?.[viewKey];
      return configured && typeof configured === "object" ? configured : {};
    }
    _historyGrouping(settings = this._viewSettings(), groupBy = null) {
      if (
        ["ungrouped", "device", "room", "type"].includes(
          settings.history_group_by,
        )
      ) {
        return settings.history_group_by;
      }
      const mode =
        groupBy || (this._hubSettings().group_by === "type" ? "type" : "room");
      return mode === "type" ? "type" : "device";
    }
    _hiddenSections(hub = this._hub) {
      const settings = this._viewSettings(hub);
      return new Set(
        Array.isArray(settings.hidden_sections) ? settings.hidden_sections : [],
      );
    }
    _hiddenEntities(hub = this._hub) {
      const settings = this._viewSettings(hub);
      return new Set(
        Array.isArray(settings.hidden_entities) ? settings.hidden_entities : [],
      );
    }
    _hiddenHistoryEntities(hub = this._hub) {
      const settings = this._viewSettings(hub);
      return new Set(
        Array.isArray(settings.hidden_history_entities)
          ? settings.hidden_history_entities
          : [],
      );
    }
    _hiddenDevices(hub = this._hub) {
      const settings = this._viewSettings(hub);
      return new Set(
        Array.isArray(settings.hidden_devices) ? settings.hidden_devices : [],
      );
    }
    _configurableDevices(hub = this._hub) {
      const hubDeviceId = this._hubDevice(hub)?.id;
      const entries = this._integrationEntries(false, hub);
      const collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      });
      const devices = this._integrationDevices(hub)
        .filter((device) => device.id !== hubDeviceId && !device.disabled_by)
        .map((device) => ({
          device,
          items: entries
            .filter((entry) => entry.device_id === device.id)
            .map((entry) => ({
              entry,
              state: this._hass?.states?.[entry.entity_id],
            }))
            .filter(({ state }) => state)
            .sort((left, right) =>
              collator.compare(
                entityName(left.state, left.entry, this._hass),
                entityName(right.state, right.entry, this._hass),
              ),
            ),
        }));
      return this._sortDeviceItems(
        devices,
        this._viewSettings(hub).device_order,
        collator,
      );
    }
    _sortDeviceItems(
      items,
      order,
      collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      }),
    ) {
      const rank = new Map(
        (Array.isArray(order) ? order : []).map((id, index) => [id, index]),
      );
      return [...items].sort((left, right) => {
        const leftRank = rank.has(left.device.id)
          ? rank.get(left.device.id)
          : Number.MAX_SAFE_INTEGER;
        const rightRank = rank.has(right.device.id)
          ? rank.get(right.device.id)
          : Number.MAX_SAFE_INTEGER;
        return (
          leftRank - rightRank ||
          collator.compare(
            this._deviceName(left.device),
            this._deviceName(right.device),
          )
        );
      });
    }
    _attentionEntries() {
      const disabledDeviceIds = new Set(
        this._panelDevices(true)
          .filter((device) => device.disabled_by)
          .map((device) => device.id),
      );
      return this._deviceEntries().filter(
        (entry) => !entry.device_id || !disabledDeviceIds.has(entry.device_id),
      );
    }
    _visibleEntities() {
      const language = languageFor(this._hass);
      const query = this._query.trim().toLocaleLowerCase(language);
      const hiddenEntities = this._hiddenEntities();
      return this._hubEntries()
        .map((entry) => ({ entry, state: this._displayState(entry.entity_id) }))
        .filter((item) => item.state)
        .filter(({ entry }) => !hiddenEntities.has(entry.entity_id))
        .filter(({ entry, state }) => {
          const searchable = `${entityName(state, entry, this._hass)} ${entry.entity_id} ${state.state}`;
          return (
            !query || searchable.toLocaleLowerCase(language).includes(query)
          );
        });
    }
    _displayState(entityId) {
      const state = this._hass?.states?.[entityId];
      const pending = this._optimistic.get(entityId);
      return pending && state
        ? {
            ...state,
            state: pending.state,
            last_changed: new Date(pending.at).toISOString(),
          }
        : state;
    }
    _showOptimistic(entityId, value) {
      this._optimistic.set(entityId, { state: String(value), at: Date.now() });
      this._renderSoon();
    }
    _sectionStateKey(hub) {
      const panel = this._config?.panel_id || "default";
      return `wiser-devices-panel:${encodeURIComponent(panel)}:${encodeURIComponent(hub)}:${encodeURIComponent(this._room || "none")}:none:sections:v2`;
    }
    _sectionState(hub = this._hub) {
      const context = `${hub}\u0000${this._room || "none"}\u0000none`;
      if (this._sectionStates.has(context))
        return this._sectionStates.get(context);
      let saved;
      try {
        saved = JSON.parse(
          window.localStorage?.getItem(this._sectionStateKey(hub)) || "null",
        );
      } catch (_error) {
        saved = null;
      }
      const state = {
        closedGroups: new Set(
          Array.isArray(saved?.closed_groups) ? saved.closed_groups : [],
        ),
        chartsOpen: saved?.charts_open !== false,
      };
      this._sectionStates.set(context, state);
      return state;
    }
    _persistSectionState(hub = this._hub) {
      const context = `${hub}\u0000${this._room || "none"}\u0000none`;
      const state = this._sectionStates.get(context);
      if (!hub || !state) return;
      try {
        window.localStorage?.setItem(
          this._sectionStateKey(hub),
          JSON.stringify({
            closed_groups: [...state.closedGroups],
            charts_open: state.chartsOpen,
          }),
        );
      } catch (_error) {
        // Storage can be disabled; the in-memory state still supports hub switching.
      }
    }
    _captureSectionState(hub) {
      const content = this.shadowRoot.querySelector?.("#hub-panel-content");
      const renderedHub = content?.dataset?.hub;
      const renderedRoom = content?.dataset?.room;
      if (!content || !renderedHub || (hub && renderedHub !== hub)) return;
      if (renderedRoom && renderedRoom !== this._room) return;
      const state = this._sectionState(renderedHub);
      let changed = false;
      for (const group of content.querySelectorAll?.("details.entity-group") ||
        []) {
        const wasClosed = state.closedGroups.has(group.dataset.group);
        if (group.open) state.closedGroups.delete(group.dataset.group);
        else state.closedGroups.add(group.dataset.group);
        if (wasClosed === group.open) changed = true;
      }
      const charts = content.querySelector?.("details.charts-section");
      if (charts && state.chartsOpen !== charts.open) {
        state.chartsOpen = charts.open;
        changed = true;
      }
      if (changed) this._persistSectionState(renderedHub);
    }
    _sectionToggled(event) {
      const details = event.target;
      if (!details?.matches?.("details.entity-group, details.charts-section"))
        return;
      const hub = details.closest?.("#hub-panel-content")?.dataset?.hub;
      if (!hub) return;
      const state = this._sectionState(hub);
      if (details.classList.contains("charts-section"))
        state.chartsOpen = details.open;
      else if (details.open) state.closedGroups.delete(details.dataset.group);
      else state.closedGroups.add(details.dataset.group);
      this._persistSectionState(hub);
    }
    _selectHub(hub, focus = false) {
      if (!this._config?.hubs?.includes(hub)) return;
      rememberPanelHub(this._config.panel_id, hub);
      if (focus) this._pendingHubFocus = hub;
      if (this._hub === hub) {
        if (focus) this._renderSoon();
        return;
      }
      this._captureSectionState(this._hub);
      this._hub = hub;
      this._room = null;
      this._syncRoom();
      this._query = "";
      this._closeEditor();
      this._attentionOpen = false;
      this._disabledDevicesOpen = false;
      this._disabledEntitiesOpen = false;
      this._loadHistory();
      this._renderSoon();
    }
    _keydown(event) {
      const tab = event.target.closest?.('[role="tab"][data-action]');
      if (!tab) return;
      const action = tab.dataset.action;
      const isRoom = action === "room";
      const isEditorRoom = action === "editor-room";
      const values =
        isRoom || isEditorRoom
          ? this._rooms(
              isEditorRoom ? tab.dataset.hub : this._hub,
              isEditorRoom
                ? this._editorDrafts?.[tab.dataset.hub]?.group_by
                : undefined,
            ).map((room) => room.key)
          : this._config?.hubs || [];
      const value = isRoom || isEditorRoom ? tab.dataset.room : tab.dataset.hub;
      const index = values.indexOf(value);
      if (index < 0) return;
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % values.length;
      else if (event.key === "ArrowLeft")
        next = (index + values.length - 1) % values.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = values.length - 1;
      else return;
      event.preventDefault();
      if (isRoom) {
        this._selectRoom(values[next], true);
      } else if (isEditorRoom) {
        this._selectEditorRoom(tab.dataset.hub, values[next], true);
      } else if (action === "hub") {
        this._selectHub(values[next], true);
      }
    }
    _clearError() {
      this._error = "";
    }
    async _downloadDiagnostics() {
      const entryId = this._hubId();
      const deviceId = this._activeRoom()?.roomDeviceId;
      if (!entryId || !deviceId || this._diagnosticsBusy) return;
      this._diagnosticsBusy = true;
      this._renderSoon();
      try {
        const diagnosticInfo = await this._hass.callWS({
          type: "diagnostics/get",
          domain: "wiser",
        });
        const path = diagnosticInfo?.handlers?.device
          ? `/api/diagnostics/config_entry/${encodeURIComponent(entryId)}/device/${encodeURIComponent(deviceId)}`
          : diagnosticInfo?.handlers?.config_entry
            ? `/api/diagnostics/config_entry/${encodeURIComponent(entryId)}`
            : null;
        if (!path) throw new Error("Wiser diagnostics are not available");
        const download = await this._hass.callWS({
          type: "auth/sign_path",
          path,
        });
        const link = document.createElement("a");
        link.href = download.path;
        link.download = "";
        link.rel = "noopener";
        link.click();
        link.remove?.();
        this._clearError();
      } catch (error) {
        this._error = this._t("panel.diagnostics_error", {
          error: error.message || error,
        });
      } finally {
        this._diagnosticsBusy = false;
        this._renderSoon();
      }
    }
    _integrationDevices(hub = this._hub) {
      const hubId = this._hubId(hub);
      return this._devices.filter(
        (device) => !hubId || device.config_entries?.includes(hubId),
      );
    }
    _hubDevice(hub = this._hub, devices = this._integrationDevices(hub)) {
      return (
        devices.find(
          (device) =>
            !device.via_device_id &&
            /wiser|drayton|schneider/i.test(
              `${device.manufacturer || ""} ${device.model || ""}`,
            ),
        ) || devices.find((device) => !device.via_device_id)
      );
    }
    _hubGeneration(hub = this._hub) {
      for (const entry of this._hubEntries(true, hub)) {
        const generation = Number(
          this._hass?.states?.[entry.entity_id]?.attributes
            ?.hardware_generation,
        );
        if (Number.isInteger(generation) && generation > 0) return generation;
      }
      return null;
    }
    _hubDevices() {
      const hub = this._hubDevice();
      return hub ? [hub] : [];
    }
    _roomDevices(hub = this._hub, devices = this._integrationDevices(hub)) {
      return devices.filter((device) => this._isRoomDevice(device, hub));
    }

    _areaName(areaId) {
      const areas = this._hass?.areas;
      const area = Array.isArray(areas)
        ? areas.find((item) => item.area_id === areaId || item.id === areaId)
        : areas?.[areaId];
      return area?.name || "";
    }
    _deviceName(device) {
      const name = String(
        device?.name_by_user ||
          device?.name ||
          device?.model ||
          device?.id ||
          "",
      );
      return name.replace(/^Wiser\s+/i, "");
    }
    _isRoomDevice(device, hub = this._hub) {
      const prefix = `${hub} room `;
      return (
        device?.identifiers?.some(
          (identifier) =>
            Array.isArray(identifier) &&
            identifier[0] === "wiser" &&
            typeof identifier[1] === "string" &&
            identifier[1].startsWith(prefix) &&
            /^\d+$/.test(identifier[1].slice(prefix.length)),
        ) || false
      );
    }
    _deviceDisplayName(
      device,
      groupBy = this._hubSettings().group_by,
      hub = this._hub,
    ) {
      if (groupBy === "type" && this._isRoomDevice(device, hub)) {
        return this._areaName(device?.area_id) || this._deviceName(device);
      }
      return this._deviceName(device);
    }
    _deviceMetadata(
      device,
      groupBy = this._hubSettings().group_by,
      hub = this._hub,
    ) {
      const metadata = [];
      if (groupBy === "type") {
        if (!this._isRoomDevice(device, hub))
          metadata.push(
            this._areaName(device?.area_id) || this._t("panel.unassigned"),
          );
      } else metadata.push(device?.model);
      metadata.push(device?.sw_version);
      return metadata.filter(Boolean);
    }
    _deviceTypeGroups(hub = this._hub) {
      const devices = this._integrationDevices(hub);
      const hubId = this._hubDevice(hub, devices)?.id;
      const groups = new Map();
      for (const device of devices) {
        if (device.id === hubId) continue;
        const type = this._isRoomDevice(device, hub)
          ? "Room"
          : String(
              device.model || device.name || this._t("panel.other_type"),
            ).trim();
        const key = `type:${type.toLocaleLowerCase(languageFor(this._hass))}`;
        if (!groups.has(key))
          groups.set(key, {
            key,
            name: type,
            roomDeviceId: null,
            deviceIds: [],
          });
        groups.get(key).deviceIds.push(device.id);
      }
      const collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      });
      return [...groups.values()].sort((left, right) =>
        collator.compare(left.name, right.name),
      );
    }
    _rooms(hub = this._hub, groupBy = this._hubSettings(hub).group_by) {
      if (groupBy === "type") return this._deviceTypeGroups(hub);
      const devices = this._integrationDevices(hub);
      const hubId = this._hubDevice(hub, devices)?.id;
      const roomDevices = this._roomDevices(hub, devices);
      const groups = roomDevices.map((device) => ({
        key: `room:${device.id}`,
        name: this._areaName(device.area_id) || this._deviceName(device),
        areaId: device.area_id || null,
        roomDeviceId: device.id,
        deviceIds: [],
      }));
      const byArea = new Map(
        groups.filter((room) => room.areaId).map((room) => [room.areaId, room]),
      );
      const roomDeviceIds = new Set(roomDevices.map((device) => device.id));
      const unassigned = {
        key: "unassigned",
        name: this._t("panel.unassigned"),
        areaId: null,
        roomDeviceId: null,
        deviceIds: [],
      };
      for (const device of devices) {
        if (device.id === hubId) continue;
        let group = roomDeviceIds.has(device.id)
          ? groups.find((room) => room.roomDeviceId === device.id)
          : byArea.get(device.area_id);
        if (!group) group = unassigned;
        group.deviceIds.push(device.id);
      }
      const collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      });
      groups.sort((left, right) => collator.compare(left.name, right.name));
      if (unassigned.deviceIds.length) groups.push(unassigned);
      return groups;
    }
    _syncRoom() {
      const rooms = this._rooms();
      if (!rooms.some((room) => room.key === this._room)) {
        const rememberedRoom =
          this._roomsByHub.get(this._hub) ||
          rememberedPanelRoom(this._config?.panel_id, this._hub);
        this._room = rooms.some((room) => room.key === rememberedRoom)
          ? rememberedRoom
          : rooms[0]?.key || null;
      }
      if (this._hub && this._room) {
        this._roomsByHub.set(this._hub, this._room);
        rememberPanelRoom(this._config?.panel_id, this._hub, this._room);
      }
    }
    _activeRoom() {
      this._syncRoom();
      return this._rooms().find((room) => room.key === this._room) || null;
    }
    _panelDevices(includeDisabled = false, hub = this._hub) {
      const room = hub === this._hub ? this._activeRoom() : this._rooms(hub)[0];
      const ids = new Set(room?.deviceIds || []);
      const hiddenDevices = this._hiddenDevices(hub);
      return this._integrationDevices(hub).filter(
        (device) =>
          ids.has(device.id) &&
          !hiddenDevices.has(device.id) &&
          (includeDisabled || !device.disabled_by),
      );
    }
    _deviceEntries(includeDisabled = false, hub = this._hub) {
      const deviceIds = new Set(
        this._panelDevices(includeDisabled, hub).map((device) => device.id),
      );
      return this._integrationEntries(includeDisabled, hub).filter(
        (entry) => entry.device_id && deviceIds.has(entry.device_id),
      );
    }
    _selectRoom(room, focus = false) {
      if (!this._rooms().some((item) => item.key === room)) return;
      this._roomsByHub.set(this._hub, room);
      rememberPanelRoom(this._config?.panel_id, this._hub, room);
      if (focus) this._pendingRoomFocus = room;
      if (this._room === room) {
        if (focus) this._renderSoon();
        return;
      }
      this._captureSectionState();
      this._room = room;
      this._query = "";
      this._attentionOpen = false;
      this._disabledDevicesOpen = false;
      this._disabledEntitiesOpen = false;
      this._loadHistory();
      this._renderSoon();
    }
    _chartEntities() {
      if (this._hiddenSections().has("history")) return [];
      const settings = this._viewSettings();
      const hiddenEntities = this._hiddenHistoryEntities();
      const candidates = this._hubEntries()
        .map((entry) => ({
          entry,
          state: this._hass?.states?.[entry.entity_id],
        }))
        .filter(({ entry }) => !hiddenEntities.has(entry.entity_id))
        .filter(({ entry, state }) => chartable(entry, state));
      return this._sortHistoryItems(candidates, settings.history_order);
    }

    _sortHistoryItems(items, order) {
      const rank = new Map(
        (Array.isArray(order) ? order : []).map((id, index) => [id, index]),
      );
      const classes = [
        "power",
        "energy",
        "temperature",
        "humidity",
        "battery",
        "signal_strength",
        "pressure",
        "current",
        "voltage",
      ];
      const collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      });
      return [...items].sort((left, right) => {
        const leftRank = rank.has(left.entry.entity_id)
          ? rank.get(left.entry.entity_id)
          : Number.MAX_SAFE_INTEGER;
        const rightRank = rank.has(right.entry.entity_id)
          ? rank.get(right.entry.entity_id)
          : Number.MAX_SAFE_INTEGER;
        const leftClass = classes.indexOf(deviceClass(left.state));
        const rightClass = classes.indexOf(deviceClass(right.state));
        return (
          leftRank - rightRank ||
          (leftClass < 0 ? classes.length : leftClass) -
            (rightClass < 0 ? classes.length : rightClass) ||
          collator.compare(
            entityName(left.state, left.entry, this._hass),
            entityName(right.state, right.entry, this._hass),
          )
        );
      });
    }

    _configurableHistoryItems(hub = this._hub) {
      return this._sortHistoryItems(
        this._integrationEntries(false, hub)
          .map((entry) => ({
            entry,
            state: this._hass?.states?.[entry.entity_id],
          }))
          .filter(
            ({ entry, state }) =>
              entry.device_id && state && chartable(entry, state),
          ),
        this._viewSettings(hub).history_order,
      );
    }

    async _loadHistory() {
      const candidates = this._chartEntities();
      const generation = (this._historyGeneration || 0) + 1;
      this._historyGeneration = generation;
      this._history = new Map();
      if (!candidates.length || !this._hass?.callApi) {
        this._renderSoon();
        return;
      }
      this._historyLoading = true;
      this._renderSoon();
      const start = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const ids = candidates.map(({ entry }) => entry.entity_id).join(",");
      const path = `history/period/${encodeURIComponent(start)}?filter_entity_id=${encodeURIComponent(ids)}&minimal_response&no_attributes`;
      try {
        const result = await this._hass.callApi("GET", path);
        if (generation !== this._historyGeneration) return;
        for (const series of Array.isArray(result) ? result : []) {
          const id = series[0]?.entity_id;
          const values = series
            .map((item) => ({
              value: Number(item.state),
              time: new Date(item.last_changed || item.last_updated).getTime(),
            }))
            .filter(
              (item) =>
                Number.isFinite(item.value) && Number.isFinite(item.time),
            );
          if (id && values.length) this._history.set(id, values);
        }
      } catch (_error) {
        // History is optional; live entities remain fully usable.
      } finally {
        if (generation === this._historyGeneration)
          this._historyLoading = false;
        this._renderSoon();
      }
    }

    _formatState(state) {
      if (!state) return this._t("common.not_loaded");
      try {
        return this._hass.formatEntityState?.(state) || state.state;
      } catch (_error) {
        return state.state;
      }
    }

    _formatHistoryValue(state, value) {
      if (!Number.isFinite(value)) return "";
      const historicalState = {
        ...state,
        state: String(Number(value.toFixed(2))),
      };
      try {
        const formatted = this._hass.formatEntityState?.(historicalState);
        if (formatted) return formatted;
      } catch (_error) {
        // Fall back to locale-aware numeric formatting below.
      }
      const language = languageFor(this._hass);
      if (!numberFormatters.has(language)) {
        numberFormatters.set(
          language,
          new Intl.NumberFormat(language, { maximumFractionDigits: 2 }),
        );
      }
      const number = numberFormatters.get(language).format(value);
      return `${number}${state.attributes.unit_of_measurement || ""}`;
    }

    _t(key, values = {}) {
      return localize(key, this._hass, values);
    }

    _localizeHeader() {
      const menu = this.shadowRoot.querySelector?.("#menu");
      if (menu) {
        const label = this._t("panel.toggle_sidebar");
        menu.setAttribute("aria-label", label);
        menu.title = label;
      }
      const title = this.shadowRoot.querySelector?.("#panel-title");
      if (title) title.textContent = this._t("panel.wiser_devices");
      const hubs = this.shadowRoot.querySelector?.("#hub-tabs");
      if (hubs) hubs.setAttribute("aria-label", this._t("panel.wiser_hubs"));
      const settings = this.shadowRoot.querySelector?.("#settings");
      if (settings) {
        const label = this._t("panel.settings");
        settings.setAttribute("aria-label", label);
        settings.title = label;
      }
    }

    _plural(prefix, count) {
      return this._t(pluralKey(prefix, count, this._hass), { count });
    }

    _tabScroller(nav, classes, key) {
      return `<div class="tab-scroll ${classes}" data-scroll-key="${esc(key)}">
        <button
          type="button"
          class="tab-scroll-button tab-scroll-previous is-unavailable"
          data-action="scroll-tabs"
          data-direction="-1"
          aria-label="${esc(this._t("common.previous"))}"
          aria-disabled="true"
          disabled
        ><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        ${nav}
        <button
          type="button"
          class="tab-scroll-button tab-scroll-next is-unavailable"
          data-action="scroll-tabs"
          data-direction="1"
          aria-label="${esc(this._t("common.next"))}"
          aria-disabled="true"
          disabled
        ><ha-icon icon="mdi:chevron-right"></ha-icon></button>
      </div>`;
    }

    _updateTabScrollControl(wrapper) {
      const strip = wrapper?.querySelector?.('[role="tablist"]');
      if (!strip) return;
      const overflow = strip.scrollWidth > wrapper.clientWidth + 1;
      wrapper.classList.toggle("has-overflow", overflow);
      const maximum = Math.max(0, strip.scrollWidth - strip.clientWidth);
      const setAvailable = (button, available) => {
        if (!button) return;
        button.classList.toggle("is-unavailable", !available);
        button.disabled = !available;
        button.setAttribute("aria-disabled", String(!available));
      };
      setAvailable(
        wrapper.querySelector?.(".tab-scroll-previous"),
        overflow && strip.scrollLeft > 1,
      );
      setAvailable(
        wrapper.querySelector?.(".tab-scroll-next"),
        overflow && strip.scrollLeft < maximum - 1,
      );
    }

    _updateTabScrollControls(root = this.shadowRoot) {
      for (const wrapper of root?.querySelectorAll?.(".tab-scroll") || []) {
        this._updateTabScrollControl(wrapper);
      }
    }

    _hydrateTabScrollers(root = this.shadowRoot) {
      for (const wrapper of root?.querySelectorAll?.(".tab-scroll") || []) {
        const strip = wrapper.querySelector?.('[role="tablist"]');
        if (!strip || strip.dataset.scrollReady) continue;
        strip.dataset.scrollReady = "true";
        const key = wrapper.dataset.scrollKey;
        strip.addEventListener(
          "scroll",
          () => {
            if (key) this._tabScrollPositions.set(key, strip.scrollLeft);
            this._updateTabScrollControl(wrapper);
          },
          { passive: true },
        );
        requestAnimationFrame(() => {
          if (key && this._tabScrollPositions.has(key)) {
            strip.scrollLeft = this._tabScrollPositions.get(key);
          }
          const selected = strip.querySelector?.(
            '[role="tab"][aria-selected="true"]',
          );
          if (selected) {
            const tabs = Array.from(
              strip.querySelectorAll?.('[role="tab"]') || [],
            );
            if (selected === tabs[0]) {
              strip.scrollLeft = 0;
            } else {
              const start = selected.offsetLeft;
              const end = start + selected.offsetWidth;
              if (start < strip.scrollLeft) strip.scrollLeft = start;
              else if (end > strip.scrollLeft + strip.clientWidth) {
                strip.scrollLeft = end - strip.clientWidth;
              }
            }
          }
          this._updateTabScrollControl(wrapper);
        });
      }
    }

    _summary() {
      const devices = this._panelDevices(true);
      const disabledDevices = devices.filter((device) => device.disabled_by);
      const rooms = this._rooms();
      const deviceIds = new Set(devices.map((device) => device.id));
      const allEntries = this._integrationEntries(true).filter(
        (entry) => entry.device_id && deviceIds.has(entry.device_id),
      );
      const enabledEntries = allEntries.filter((entry) => !entry.disabled_by);
      const enabled = enabledEntries;
      const disabled = allEntries.filter((entry) => entry.disabled_by);
      const disabledDeviceIds = new Set(
        disabledDevices.map((device) => device.id),
      );
      const entities = enabledEntries
        .filter(
          (entry) =>
            !entry.device_id || !disabledDeviceIds.has(entry.device_id),
        )
        .map((entry) => ({
          entry,
          state: this._hass?.states?.[entry.entity_id],
        }))
        .filter(({ state }) => state);
      const offline = entities.filter(({ state }) => unavailable(state));
      const batteries = entities.filter(
        ({ state }) =>
          deviceClass(state) === "battery" &&
          numeric(state) &&
          Number(state.state) < 20,
      );
      return {
        devices,
        disabledDevices,
        rooms,
        enabled,
        disabled,
        offline,
        batteries,
      };
    }

    _editorViewDraft(hub, view = this._editorRooms?.[hub]) {
      return view ? this._editorDrafts?.[hub]?.views?.[view] : undefined;
    }

    _createEditorViewDraft(hub, group, groupBy, devices, historyItems) {
      const settings = this._viewSettings(hub, group.key, groupBy);
      const deviceIds = new Set(group.deviceIds || []);
      const deviceOrder = this._sortDeviceItems(
        devices.filter(({ device }) => deviceIds.has(device.id)),
        settings.device_order,
      ).map(({ device }) => device.id);
      const historyOrder = this._sortHistoryItems(
        historyItems.filter(({ entry }) => deviceIds.has(entry.device_id)),
        settings.history_order,
      ).map(({ entry }) => entry.entity_id);
      const historyGroupBy = this._historyGrouping(settings, groupBy);
      return {
        hidden_sections:
          Array.isArray(settings.hidden_sections) &&
          settings.hidden_sections.includes("history")
            ? ["history"]
            : [],
        hidden_devices: [
          ...(Array.isArray(settings.hidden_devices)
            ? settings.hidden_devices
            : []),
        ],
        hidden_entities: [
          ...(Array.isArray(settings.hidden_entities)
            ? settings.hidden_entities
            : []),
        ],
        hidden_history_entities: [
          ...(Array.isArray(settings.hidden_history_entities)
            ? settings.hidden_history_entities
            : []),
        ],
        history_group_by:
          groupBy === "room" && historyGroupBy === "room"
            ? "device"
            : historyGroupBy,
        show_entity_ids: Boolean(settings.show_entity_ids),
        device_order: deviceOrder,
        history_order: historyOrder,
        section_flow: sectionFlow(settings.section_flow),
      };
    }

    _openEditor() {
      if (
        !this._hass?.user?.is_admin ||
        !this._config?.panel_id ||
        !this._config?.hubs?.length
      )
        return;
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      if (dialog?.open) return;
      this._editorHub = this._config.hubs?.includes(this._hub)
        ? this._hub
        : this._config.hubs?.[0];
      const settings = this._hubSettings(this._editorHub);
      const groupBy = settings.group_by === "type" ? "type" : "room";
      this._tabScrollPositions.delete(`editor-rooms:${this._editorHub}`);
      const devices = this._configurableDevices(this._editorHub);
      const historyItems = this._configurableHistoryItems(this._editorHub);
      const groupsByMode = Object.fromEntries(
        ["room", "type"].map((mode) => [
          mode,
          this._rooms(this._editorHub, mode),
        ]),
      );
      const views = {};
      for (const mode of ["room", "type"]) {
        for (const group of groupsByMode[mode]) {
          views[group.key] = this._createEditorViewDraft(
            this._editorHub,
            group,
            mode,
            devices,
            historyItems,
          );
        }
      }
      this._editorDrafts = { [this._editorHub]: { group_by: groupBy, views } };
      const activeGroups = groupsByMode[groupBy];
      this._editorRooms = {
        [this._editorHub]:
          activeGroups.find((group) => group.key === this._room)?.key ||
          activeGroups[0]?.key ||
          null,
      };
      this._editorError = "";
      this._expandedEditorHistoryGroups.clear();
      this._editorOpen = true;
      this._renderEditor();
      if (!customElements.get("ha-button-toggle-group")) {
        this._ensureSectionFlowControl().then((loaded) => {
          if (loaded && this._editorOpen) this._renderEditor();
        });
      }
    }

    _ensureSectionFlowControl() {
      if (customElements.get("ha-button-toggle-group"))
        return Promise.resolve(true);
      if (this._sectionFlowControlPromise)
        return this._sectionFlowControlPromise;
      this._sectionFlowControlPromise = (async () => {
        await customElements.whenDefined("partial-panel-resolver");
        const resolver = document.createElement("partial-panel-resolver");
        const routeKey = "wiser-calendar-loader";
        const panels = [{ url_path: routeKey, component_name: "calendar" }];
        const routes = resolver.getRoutes?.(panels);
        let route = routes?.routes?.[routeKey];
        let loadRoute =
          typeof route?.load === "function" ? route.load.bind(route) : null;
        if (typeof loadRoute !== "function") {
          resolver.hass = { panels };
          resolver._updateRoutes?.();
          route = resolver.routerOptions?.routes?.[routeKey];
          loadRoute =
            typeof route?.load === "function" ? route.load.bind(route) : null;
        }
        if (typeof loadRoute !== "function")
          throw new Error("Home Assistant calendar route is unavailable");
        await loadRoute();
        await customElements.whenDefined("ha-button-toggle-group");
        return true;
      })().catch(() => {
        this._sectionFlowControlPromise = null;
        return false;
      });
      return this._sectionFlowControlPromise;
    }

    _closeEditor() {
      if (!this._editorOpen) return;
      this._editorOpen = false;
      this._editorDrafts = null;
      this._editorHub = null;
      this._editorRooms = {};
      this._editorError = "";
      this._expandedEditorHistoryGroups.clear();
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      if (dialog) dialog.open = false;
    }

    async _saveEditor() {
      if (!this._editorDrafts || this._savingSettings) return;
      this._savingSettings = true;
      this._editorError = "";
      this._updateEditorState();
      try {
        const hub = this._editorHub;
        const hubDraft = this._editorDrafts[hub];
        const settings = { ...this._hubSettings(hub) };
        const entries = this._integrationEntries(false, hub);
        const historyItems = this._configurableHistoryItems(hub);
        const viewConfigs = {};
        for (const mode of ["room", "type"]) {
          for (const group of this._rooms(hub, mode)) {
            const draft = hubDraft.views[group.key];
            if (!draft) continue;
            const deviceIds = new Set(group.deviceIds || []);
            const entityIds = new Set(
              entries
                .filter((entry) => deviceIds.has(entry.device_id))
                .map((entry) => entry.entity_id),
            );
            const historyEntityIds = new Set(
              historyItems
                .filter(({ entry }) => deviceIds.has(entry.device_id))
                .map(({ entry }) => entry.entity_id),
            );
            const view = {};
            if (draft.hidden_sections?.includes("history"))
              view.hidden_sections = ["history"];
            const hiddenDevices = [...new Set(draft.hidden_devices || [])]
              .filter((id) => deviceIds.has(id))
              .sort();
            if (hiddenDevices.length) view.hidden_devices = hiddenDevices;
            const hiddenEntities = [...new Set(draft.hidden_entities || [])]
              .filter((id) => entityIds.has(id))
              .sort();
            if (hiddenEntities.length) view.hidden_entities = hiddenEntities;
            const hiddenHistoryEntities = [
              ...new Set(draft.hidden_history_entities || []),
            ]
              .filter((id) => historyEntityIds.has(id))
              .sort();
            if (hiddenHistoryEntities.length)
              view.hidden_history_entities = hiddenHistoryEntities;
            if (draft.show_entity_ids) view.show_entity_ids = true;
            const deviceOrder = [...new Set(draft.device_order || [])].filter(
              (id) => deviceIds.has(id),
            );
            for (const id of deviceIds)
              if (!deviceOrder.includes(id)) deviceOrder.push(id);
            if (deviceOrder.length) view.device_order = deviceOrder;
            const historyOrder = [...new Set(draft.history_order || [])].filter(
              (id) => historyEntityIds.has(id),
            );
            for (const id of historyEntityIds)
              if (!historyOrder.includes(id)) historyOrder.push(id);
            if (historyOrder.length) view.history_order = historyOrder;
            const defaultHistoryGrouping = mode === "type" ? "type" : "device";
            if (
              ["ungrouped", "device", "room", "type"].includes(
                draft.history_group_by,
              ) &&
              draft.history_group_by !== defaultHistoryGrouping
            ) {
              view.history_group_by = draft.history_group_by;
            }
            if (sectionFlow(draft.section_flow) === "vertical")
              view.section_flow = "vertical";
            viewConfigs[group.key] = view;
          }
        }
        settings.view_configs = viewConfigs;
        for (const key of LEGACY_FLAT_VIEW_SETTING_KEYS) delete settings[key];
        delete settings.history_grouped;
        delete settings.section_order;
        if (hubDraft.group_by === "type") settings.group_by = "type";
        else delete settings.group_by;
        delete settings.device_configs;
        const configs = { [hub]: settings };
        await this._hass.callWS({
          type: "wiser/panel/configure",
          panel_id: this._config.panel_id,
          configs,
        });
        this._config = {
          ...this._config,
          card_configs: { ...this._config.card_configs, ...configs },
        };
        this._configFingerprint = JSON.stringify(this._config);
        const savedHub = this._editorHub;
        const savedRoom = this._editorRooms?.[savedHub];
        if (this._config.hubs?.includes(savedHub)) {
          this._hub = savedHub;
          rememberPanelHub(this._config.panel_id, savedHub);
          this._room = this._rooms(savedHub).some(
            (room) => room.key === savedRoom,
          )
            ? savedRoom
            : null;
          this._syncRoom();
        }
        this._closeEditor();
        this._loadHistory();
      } catch (error) {
        this._editorError = this._t("panel.settings_save_error", {
          error: error.message || error,
        });
      } finally {
        this._savingSettings = false;
        this._updateEditorState();
      }
    }

    async _toggleGrouping() {
      if (
        this._savingGrouping ||
        !this._hass?.user?.is_admin ||
        !this._config?.panel_id ||
        !this._hub
      )
        return;
      const hub = this._hub;
      const currentGroup = this._activeRoom();
      const currentDeviceIds = new Set(currentGroup?.deviceIds || []);
      const settings = { ...this._hubSettings(hub) };
      const groupBy = settings.group_by === "type" ? "room" : "type";
      if (groupBy === "type") settings.group_by = "type";
      else delete settings.group_by;
      const configs = { [hub]: settings };
      this._savingGrouping = true;
      this._renderSoon();
      try {
        await this._hass.callWS({
          type: "wiser/panel/configure",
          panel_id: this._config.panel_id,
          configs,
        });
        this._config = {
          ...this._config,
          card_configs: { ...this._config.card_configs, ...configs },
        };
        this._configFingerprint = JSON.stringify(this._config);
        if (this._hub === hub) {
          const nextGroup = this._rooms(hub, groupBy).find((group) =>
            group.deviceIds.some((deviceId) => currentDeviceIds.has(deviceId)),
          );
          this._room = nextGroup?.key || null;
          this._tabScrollPositions.delete(`main-rooms:${hub}`);
          this._syncRoom();
          this._query = "";
          this._loadHistory();
        }
        this._error = "";
      } catch (error) {
        this._error = this._t("panel.settings_save_error", {
          error: error.message || error,
        });
      } finally {
        this._savingGrouping = false;
        this._renderSoon();
      }
    }

    _editorHubMarkup(hub, index) {
      const hubDraft = this._editorDrafts?.[hub];
      if (!hubDraft) return "";
      const rooms = this._rooms(hub, hubDraft.group_by);
      const configuredRoom = this._editorRooms?.[hub];
      const activeRoom = rooms.some((room) => room.key === configuredRoom)
        ? configuredRoom
        : rooms[0]?.key || null;
      this._editorRooms[hub] = activeRoom;
      const room = rooms.find((item) => item.key === activeRoom);
      const draft = this._editorViewDraft(hub, activeRoom);
      if (!draft) return "";
      const roomDeviceIds = new Set(room?.deviceIds || []);
      const hiddenDevices = new Set(draft.hidden_devices || []);
      const hiddenEntities = new Set(draft.hidden_entities || []);
      const hiddenHistoryEntities = new Set(
        draft.hidden_history_entities || [],
      );
      const hiddenSections = new Set(draft.hidden_sections || []);
      const roomTabs = rooms.length
        ? this._tabScroller(
            `<nav
        class="editor-hub-tabs editor-room-tabs"
        role="tablist"
        aria-label="${esc(this._t(hubDraft.group_by === "type" ? "panel.device_types" : "panel.wiser_rooms"))}"
      >${rooms
        .map(
          (item, roomIndex) => `<button
        type="button"
        id="editor-room-tab-${index}-${roomIndex}"
        class="editor-hub-tab editor-room-tab"
        role="tab"
        aria-selected="${item.key === activeRoom}"
        tabindex="${item.key === activeRoom ? 0 : -1}"
        data-action="editor-room"
        data-hub="${esc(hub)}"
        data-room="${esc(item.key)}"
      >${esc(item.name)}</button>`,
        )
        .join("")}</nav>`,
            "editor-tab-scroll editor-room-tab-scroll underlined-tab-scroll",
            `editor-rooms:${hub}`,
          )
        : "";
      const roomDeviceItems = this._sortDeviceItems(
        this._configurableDevices(hub),
        draft.device_order,
      ).filter(({ device }) => roomDeviceIds.has(device.id));
      const historyItems = this._sortHistoryItems(
        this._configurableHistoryItems(hub),
        draft.history_order,
      ).filter(({ entry }) => roomDeviceIds.has(entry.device_id));
      const historyRowMarkup = ({ entry, state }, showDeviceLabel = true) => {
        const device = this._devices.find(
          (item) => item.id === entry.device_id,
        );
        const deviceLabel =
          showDeviceLabel && device
            ? this._deviceDisplayName(device, hubDraft.group_by, hub)
            : "";
        const name = entityName(state, entry, this._hass);
        return `<div
          class="history-visibility-row"
          data-history-entity="${esc(entry.entity_id)}"
          data-hub="${esc(hub)}"
        >
          <ha-icon class="history-drag-handle" icon="mdi:drag-vertical" draggable="true"></ha-icon>
          <ha-icon class="history-row-icon" icon="mdi:chart-line"></ha-icon>
          <span>
            ${esc(deviceLabel ? `${deviceLabel} · ${name}` : name)}
            <small>${esc(entry.entity_id)}</small>
          </span>
          <ha-switch
            data-action="visibility-history-entity"
            data-hub="${esc(hub)}"
            data-value="${esc(entry.entity_id)}"
            aria-label="${esc(name)}"
            ${hiddenHistoryEntities.has(entry.entity_id) ? "" : "checked"}
          ></ha-switch>
        </div>`;
      };
      let historyRows;
      const historyGroupMode = draft.history_group_by;
      const groupHistoryByDevice = historyGroupMode === "device";
      if (historyGroupMode !== "ungrouped") {
        const groups = new Map();
        for (const item of historyItems) {
          const label = this._historyGroupingLabel(item, historyGroupMode, hub);
          if (!groups.has(label)) groups.set(label, []);
          groups.get(label).push(item);
        }
        historyRows = Array.from(groups, ([label, items]) => {
          const enabled = items.filter(
            ({ entry }) => !hiddenHistoryEntities.has(entry.entity_id),
          ).length;
          const collapseKey = JSON.stringify([
            hub,
            activeRoom,
            historyGroupMode,
            label,
          ]);
          const expanded = this._expandedEditorHistoryGroups.has(collapseKey);
          return `<section
            class="history-visibility-subsection"
            data-history-group="${esc(label)}"
            data-hub="${esc(hub)}"
          >
            <h4
              data-action="editor-history-group"
              data-history-collapse-key="${esc(collapseKey)}"
            >
              <ha-icon class="history-group-drag-handle" icon="mdi:drag-vertical" draggable="true"></ha-icon>
              <span>${esc(label)}</span>
              <small>${enabled} / ${items.length}</small>
              <ha-switch
                data-action="visibility-history-group"
                data-hub="${esc(hub)}"
                aria-label="${esc(label)}"
                ${enabled ? "checked" : ""}
              ></ha-switch>
              <button
                type="button"
                class="history-group-collapse"
                aria-expanded="${expanded}"
                aria-label="${esc(`${this._t(expanded ? "common.collapse" : "common.expand")} ${label}`)}"
              ><ha-icon icon="mdi:chevron-${expanded ? "up" : "down"}"></ha-icon></button>
            </h4>
            <div
              class="history-visibility-subsection-body"
              data-hub="${esc(hub)}"
              ${expanded ? "" : "hidden"}
            >
              ${items.map((item) => historyRowMarkup(item, !groupHistoryByDevice)).join("")}
            </div>
          </section>`;
        }).join("");
      } else {
        historyRows = historyItems
          .map((item) => historyRowMarkup(item))
          .join("");
      }
      const deviceSections = roomDeviceItems
        .map(({ device, items }) => {
          const deviceName = this._deviceDisplayName(
            device,
            hubDraft.group_by,
            hub,
          );
          const deviceMetadata = this._deviceMetadata(
            device,
            hubDraft.group_by,
            hub,
          ).join(" · ");
          const rows = items
            .map(
              ({ entry, state }) => `<ha-checkbox
            class="visibility-row entity-visibility-row"
            data-action="visibility-entity"
            data-hub="${esc(hub)}"
            data-value="${esc(entry.entity_id)}"
            ${hiddenEntities.has(entry.entity_id) ? "" : "checked"}
          ><span>
            ${esc(entityName(state, entry, this._hass))}
            <small>${esc(entry.entity_id)}</small>
          </span></ha-checkbox>`,
            )
            .join("");
          return `<ha-expansion-panel
            class="entity-visibility-section device-visibility-section"
            data-device="${esc(device.id)}"
            data-hub="${esc(hub)}"
            outlined
          >
            <ha-icon
              class="device-section-drag-handle"
              slot="leading-icon"
              icon="mdi:drag-vertical"
              draggable="true"
            ></ha-icon>
            <div class="entity-section-header" slot="header" role="heading" aria-level="3">
              <ha-icon class="entity-section-icon" icon="mdi:devices"></ha-icon>
              <span class="device-config-name">
                ${esc(deviceName)}
                <small>${esc(deviceMetadata)}</small>
              </span>
              <small>${items.length} ${this._t(pluralKey("panel.entity", items.length, this._hass))}</small>
              <ha-switch
                data-action="visibility-device"
                data-hub="${esc(hub)}"
                data-value="${esc(device.id)}"
                aria-label="${esc(deviceName)}"
                ${hiddenDevices.has(device.id) ? "" : "checked"}
              ></ha-switch>
            </div>
            <div class="visibility-list entity-visibility-list">
              ${rows || `<p class="device-config-empty">${this._t("panel.no_device_entities")}</p>`}
            </div>
          </ha-expansion-panel>`;
        })
        .join("");
      return `<section
        id="editor-hub-panel-${index}"
        class="hub-editor"
        data-hub="${esc(hub)}"
      >
        <div class="standalone-section-toggle grouping-setting">
          <ha-icon icon="mdi:shape-outline"></ha-icon>
          <span>${this._t("panel.group_by")}</span>
          <ha-button-toggle-group class="grouping-options" data-hub="${esc(hub)}" size="s" no-wrap
            aria-label="${esc(this._t("panel.group_by"))}"></ha-button-toggle-group>
        </div>
        ${roomTabs}
        <h2>${esc(room?.name || hub)}</h2>
        <p>${this._t("panel.room_settings_description", { room: room?.name || hub })}</p>
        <div class="standalone-section-toggle entity-id-toggle">
          <ha-icon icon="mdi:identifier"></ha-icon>
          <span>${this._t("panel.show_entity_ids")}</span>
          <ha-switch data-action="show-entity-ids" data-hub="${esc(hub)}"
            aria-label="${esc(this._t("panel.show_entity_ids"))}" ${draft.show_entity_ids ? "checked" : ""}></ha-switch>
        </div>
        <div class="standalone-section-toggle section-flow-setting">
          <ha-icon icon="mdi:view-dashboard-outline"></ha-icon>
          <span>${this._t("panel.section_flow")}</span>
          <ha-button-toggle-group class="section-flow-options" data-hub="${esc(hub)}" size="s" no-wrap
            aria-label="${esc(this._t("panel.section_flow"))}"></ha-button-toggle-group>
        </div>
        <section>
          <h3>${this._t("panel.section_visibility")}</h3>
          <ha-expansion-panel class="entity-visibility-section history-visibility-section" outlined>
            <div class="entity-section-header" slot="header" role="heading" aria-level="3">
              <ha-icon class="entity-section-icon" icon="mdi:chart-line"></ha-icon>
              <span>${this._t("panel.history_section")}</span>
              <small>${historyItems.length} ${this._t(pluralKey("panel.chart", historyItems.length, this._hass))}</small>
              <ha-switch data-action="visibility-section" data-hub="${esc(hub)}" data-value="history"
                aria-label="${esc(this._t("panel.history_section"))}" ${hiddenSections.has("history") ? "" : "checked"}></ha-switch>
            </div>
            <div class="history-visibility-list" data-hub="${esc(hub)}">
              <div class="history-group-by-setting">
                <ha-icon icon="mdi:shape-outline"></ha-icon>
                <span>${this._t("panel.group_by")}</span>
                <ha-button-toggle-group
                  class="history-grouping-options"
                  data-hub="${esc(hub)}"
                  size="s"
                  no-wrap
                  aria-label="${esc(this._t("panel.group_by"))}"
                ></ha-button-toggle-group>
              </div>
              ${historyRows || `<p class="device-config-empty">${this._t("panel.no_history_entities")}</p>`}
            </div>
          </ha-expansion-panel>
        </section>
        <section>
          <h3>${this._t("panel.device_configuration")}</h3>
          <div class="entity-visibility-sections device-visibility-sections" data-hub="${esc(hub)}">
            ${deviceSections || `<p class="device-config-empty">${this._t("panel.no_room_devices")}</p>`}
          </div>
        </section>
      </section>`;
    }

    _editorMarkup() {
      if (!this._editorDrafts) return "";
      const hubEditor = this._editorHubMarkup(this._editorHub, 0);
      return `<div class="config-editor">
          ${hubEditor}
          <p class="editor-error" role="alert">${esc(this._editorError)}</p>
        </div>
        <div class="dialog-actions" id="editor-actions" slot="footer">
          <span class="editor-version">Wiser Devices Panel · ${esc(VERSION)}</span>
          <ha-button appearance="plain" data-action="editor-cancel" ${this._savingSettings ? "disabled" : ""}>
            ${this._t("common.cancel")}
          </ha-button>
          <ha-button data-action="editor-save" ${this._savingSettings ? "disabled" : ""}>
            ${this._t("common.save")}
          </ha-button>
        </div>`;
    }

    _renderEditor() {
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      if (!dialog || !this._editorOpen || !this._editorDrafts) return;
      const editorTitle = this._t("panel.settings_title", {
        hub: this._editorHub,
      });
      dialog.innerHTML = this._editorMarkup();
      dialog.setAttribute("aria-label", editorTitle);
      dialog.setAttribute("header-title", editorTitle);
      dialog.heading = editorTitle;
      for (const checkbox of dialog.querySelectorAll?.(
        "ha-checkbox[data-action]",
      ) || []) {
        checkbox.checked = checkbox.hasAttribute("checked");
      }
      for (const toggle of dialog.querySelectorAll?.(
        "ha-switch[data-action]",
      ) || []) {
        toggle.checked = toggle.hasAttribute("checked");
        toggle.addEventListener("click", (event) => event.stopPropagation());
      }
      for (const toggle of dialog.querySelectorAll?.(
        "ha-button-toggle-group.section-flow-options",
      ) || []) {
        const draft = this._editorViewDraft(toggle.dataset.hub);
        toggle.buttons = [
          {
            label: this._t("panel.flow_horizontal"),
            value: "horizontal",
            iconPath: FLOW_HORIZONTAL_ICON_PATH,
          },
          {
            label: this._t("panel.flow_vertical"),
            value: "vertical",
            iconPath: FLOW_VERTICAL_ICON_PATH,
          },
        ];
        toggle.active = draft?.section_flow || "horizontal";
        toggle.addEventListener("value-changed", (event) => {
          const value = event.detail?.value;
          if (!draft || !["horizontal", "vertical"].includes(value)) return;
          draft.section_flow = value;
          toggle.active = value;
        });
      }
      for (const toggle of dialog.querySelectorAll?.(
        "ha-button-toggle-group.grouping-options",
      ) || []) {
        const hub = toggle.dataset.hub;
        const draft = this._editorDrafts?.[hub];
        toggle.buttons = [
          { label: this._t("panel.group_rooms"), value: "room" },
          { label: this._t("panel.group_type"), value: "type" },
        ];
        toggle.active = draft?.group_by || "room";
        toggle.addEventListener("value-changed", (event) => {
          const value = event.detail?.value;
          if (
            !draft ||
            !["room", "type"].includes(value) ||
            draft.group_by === value
          )
            return;
          draft.group_by = value;
          this._editorRooms[hub] = this._rooms(hub, value)[0]?.key || null;
          this._renderEditor();
        });
      }
      for (const toggle of dialog.querySelectorAll?.(
        "ha-button-toggle-group.history-grouping-options",
      ) || []) {
        const hub = toggle.dataset.hub;
        const hubDraft = this._editorDrafts?.[hub];
        const draft = this._editorViewDraft(hub);
        toggle.buttons =
          hubDraft?.group_by === "room"
            ? [
                { label: this._t("panel.group_ungrouped"), value: "ungrouped" },
                { label: this._t("panel.device_one"), value: "device" },
                { label: this._t("panel.type_one"), value: "type" },
              ]
            : [
                { label: this._t("panel.group_ungrouped"), value: "ungrouped" },
                { label: this._t("panel.room_one"), value: "room" },
                { label: this._t("panel.type_one"), value: "type" },
              ];
        toggle.active =
          draft?.history_group_by ||
          (hubDraft?.group_by === "room" ? "device" : "type");
        toggle.addEventListener("value-changed", (event) => {
          const value = event.detail?.value;
          if (
            !draft ||
            !["ungrouped", "device", "room", "type"].includes(value) ||
            draft.history_group_by === value
          )
            return;
          draft.history_group_by = value;
          this._renderEditor();
          const panel = Array.from(
            this.shadowRoot.querySelectorAll?.(
              "#config-dialog .hub-editor .history-visibility-section",
            ) || [],
          ).find(
            (candidate) =>
              candidate.closest?.(".hub-editor")?.dataset.hub === hub,
          );
          if (panel) panel.expanded = true;
        });
      }
      for (const panel of dialog.querySelectorAll?.(
        "ha-expansion-panel.entity-visibility-section",
      ) || []) {
        panel.expanded = false;
      }
      if (
        !("headerTitle" in (customElements.get("ha-dialog")?.prototype || {}))
      ) {
        dialog.querySelector?.("#editor-actions")?.removeAttribute("slot");
      }
      dialog.open = true;
      this._hydrateTabScrollers(dialog);
    }

    _selectEditorRoom(hub, room, focus = false) {
      const groupBy = this._editorDrafts?.[hub]?.group_by;
      if (
        !this._editorOpen ||
        !this._rooms(hub, groupBy).some((item) => item.key === room)
      )
        return;
      this._editorRooms[hub] = room;
      this._renderEditor();
      if (focus) {
        const tab = Array.from(
          this.shadowRoot.querySelectorAll?.('[data-action="editor-room"]') ||
            [],
        ).find(
          (candidate) =>
            candidate.dataset.hub === hub && candidate.dataset.room === room,
        );
        tab?.focus({ preventScroll: true });
      }
      const container = this.shadowRoot.querySelector?.(".config-editor");
      if (container) container.scrollTop = 0;
    }

    _applyEditorDeviceOrder(hub, visibleOrder) {
      const draft = this._editorViewDraft(hub);
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      const container = Array.from(
        dialog?.querySelectorAll?.(".device-visibility-sections") || [],
      ).find((candidate) => candidate.dataset.hub === hub);
      if (!draft || !container) return;
      const allIds = [...new Set(draft.device_order || [])];
      const configured = [...new Set(draft.device_order || [])].filter((id) =>
        allIds.includes(id),
      );
      for (const id of allIds)
        if (!configured.includes(id)) configured.push(id);
      const visibleIds = new Set(visibleOrder);
      let visibleIndex = 0;
      draft.device_order = configured.map((id) =>
        visibleIds.has(id) ? visibleOrder[visibleIndex++] : id,
      );
      const panels = new Map(
        Array.from(
          container.querySelectorAll?.(".device-visibility-section") || [],
        ).map((panel) => [panel.dataset.device, panel]),
      );
      for (const id of visibleOrder) container.append(panels.get(id));
    }

    _deviceDragStart(event) {
      const handle = event.target.closest?.(".device-section-drag-handle");
      const row = handle?.closest?.(".device-visibility-section");
      if (!row) return;
      this._draggedDevice = {
        hub: row.dataset.hub,
        device: row.dataset.device,
      };
      row.classList.add("dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", row.dataset.device);
      }
    }

    _deviceDropPosition(event) {
      const dragged = this._draggedDevice;
      if (!dragged) return null;
      const directRow = event.target.closest?.(".device-visibility-section");
      const container =
        directRow?.parentElement ||
        event.target.closest?.(".device-visibility-sections");
      if (!container || container.dataset.hub !== dragged.hub) return null;
      const rows = Array.from(
        container.querySelectorAll(".device-visibility-section"),
      ).filter((row) => row.dataset.device !== dragged.device);
      if (!rows.length) return { container, row: null, after: false };
      if (directRow && directRow.dataset.device !== dragged.device) {
        const rect = directRow.getBoundingClientRect();
        return {
          container,
          row: directRow,
          after: event.clientY >= rect.top + rect.height / 2,
        };
      }
      const nextRow = rows.find((row) => {
        const rect = row.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2;
      });
      return nextRow
        ? { container, row: nextRow, after: false }
        : { container, row: rows.at(-1), after: true };
    }

    _deviceDragOver(event) {
      const position = this._deviceDropPosition(event);
      if (!position) return;
      event.preventDefault();
      for (const candidate of position.container.querySelectorAll(
        ".device-visibility-section",
      )) {
        candidate.classList.remove("drop-before", "drop-after");
      }
      position.row?.classList.add(
        position.after ? "drop-after" : "drop-before",
      );
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    }

    _deviceDrop(event) {
      const dragged = this._draggedDevice;
      const position = this._deviceDropPosition(event);
      if (!dragged || !position) return;
      event.preventDefault();
      if (!position.row) {
        this._clearDeviceDrag();
        return;
      }
      const visibleOrder = Array.from(
        position.container.querySelectorAll(".device-visibility-section"),
      )
        .map((candidate) => candidate.dataset.device)
        .filter((device) => device !== dragged.device);
      const targetIndex = visibleOrder.indexOf(position.row.dataset.device);
      visibleOrder.splice(
        Math.max(0, targetIndex + (position.after ? 1 : 0)),
        0,
        dragged.device,
      );
      const currentOrder = Array.from(
        position.container.querySelectorAll(".device-visibility-section"),
        (candidate) => candidate.dataset.device,
      );
      if (
        visibleOrder.some((device, index) => device !== currentOrder[index])
      ) {
        this._applyEditorDeviceOrder(dragged.hub, visibleOrder);
      }
      this._clearDeviceDrag();
    }

    _clearDeviceDrag() {
      this._draggedDevice = null;
      for (const row of this.shadowRoot.querySelectorAll?.(
        ".device-visibility-section",
      ) || []) {
        row.classList.remove("dragging", "drop-before", "drop-after");
      }
    }

    _updateEditorHistoryOrder(hub, visibleOrder) {
      const draft = this._editorViewDraft(hub);
      if (!draft) return false;
      const allIds = [...new Set(draft.history_order || [])];
      const configured = [...new Set(draft.history_order || [])].filter((id) =>
        allIds.includes(id),
      );
      for (const id of allIds)
        if (!configured.includes(id)) configured.push(id);
      const visibleIds = new Set(visibleOrder);
      let visibleIndex = 0;
      draft.history_order = configured.map((id) =>
        visibleIds.has(id) ? visibleOrder[visibleIndex++] : id,
      );
      return true;
    }

    _applyEditorHistoryOrder(hub, visibleOrder, targetContainer = null) {
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      const container = Array.from(
        dialog?.querySelectorAll?.(".history-visibility-list") || [],
      ).find((candidate) => candidate.dataset.hub === hub);
      if (!container || !this._updateEditorHistoryOrder(hub, visibleOrder))
        return;
      const rows = new Map(
        Array.from(
          container.querySelectorAll?.(".history-visibility-row") || [],
        ).map((row) => [row.dataset.historyEntity, row]),
      );
      for (const id of visibleOrder)
        (targetContainer || container).append(rows.get(id));
    }

    _historyDragStart(event) {
      const handle = event.target.closest?.(".history-drag-handle");
      const row = handle?.closest?.(".history-visibility-row");
      if (!row) return;
      this._draggedHistoryEntity = {
        hub: row.dataset.hub,
        entity: row.dataset.historyEntity,
        container: row.parentElement,
      };
      row.classList.add("dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", row.dataset.historyEntity);
      }
    }

    _historyDropPosition(event) {
      const dragged = this._draggedHistoryEntity;
      if (!dragged) return null;
      const directRow = event.target.closest?.(".history-visibility-row");
      const container = dragged.container;
      if (!container || container.dataset.hub !== dragged.hub) return null;
      if (directRow && directRow.parentElement !== container) return null;
      const rows = Array.from(
        container.querySelectorAll(".history-visibility-row"),
      ).filter((row) => row.dataset.historyEntity !== dragged.entity);
      if (!rows.length) return { container, row: null, after: false };
      if (directRow && directRow.dataset.historyEntity !== dragged.entity) {
        const rect = directRow.getBoundingClientRect();
        return {
          container,
          row: directRow,
          after: event.clientY >= rect.top + rect.height / 2,
        };
      }
      const nextRow = rows.find((row) => {
        const rect = row.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2;
      });
      return nextRow
        ? { container, row: nextRow, after: false }
        : { container, row: rows.at(-1), after: true };
    }

    _historyDragOver(event) {
      const position = this._historyDropPosition(event);
      if (!position) return;
      event.preventDefault();
      for (const candidate of position.container.querySelectorAll(
        ".history-visibility-row",
      )) {
        candidate.classList.remove("drop-before", "drop-after");
      }
      position.row?.classList.add(
        position.after ? "drop-after" : "drop-before",
      );
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    }

    _historyDrop(event) {
      const dragged = this._draggedHistoryEntity;
      const position = this._historyDropPosition(event);
      if (!dragged || !position) return;
      event.preventDefault();
      if (!position.row) {
        this._clearHistoryDrag();
        return;
      }
      const visibleOrder = Array.from(
        position.container.querySelectorAll(".history-visibility-row"),
      )
        .map((candidate) => candidate.dataset.historyEntity)
        .filter((entity) => entity !== dragged.entity);
      const targetIndex = visibleOrder.indexOf(
        position.row.dataset.historyEntity,
      );
      visibleOrder.splice(
        Math.max(0, targetIndex + (position.after ? 1 : 0)),
        0,
        dragged.entity,
      );
      const currentOrder = Array.from(
        position.container.querySelectorAll(".history-visibility-row"),
        (candidate) => candidate.dataset.historyEntity,
      );
      if (
        visibleOrder.some((entity, index) => entity !== currentOrder[index])
      ) {
        this._applyEditorHistoryOrder(
          dragged.hub,
          visibleOrder,
          position.container,
        );
      }
      this._clearHistoryDrag();
    }

    _clearHistoryDrag() {
      this._draggedHistoryEntity = null;
      for (const row of this.shadowRoot.querySelectorAll?.(
        ".history-visibility-row",
      ) || []) {
        row.classList.remove("dragging", "drop-before", "drop-after");
      }
    }

    _historyGroupDragStart(event) {
      const handle = event.target.closest?.(".history-group-drag-handle");
      const group = handle?.closest?.(".history-visibility-subsection");
      if (!group) return;
      this._draggedHistoryGroup = {
        hub: group.dataset.hub,
        group: group.dataset.historyGroup,
        container: group.parentElement,
      };
      group.classList.add("dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", group.dataset.historyGroup);
      }
    }

    _historyGroupDropPosition(event) {
      const dragged = this._draggedHistoryGroup;
      if (!dragged) return null;
      const directGroup = event.target.closest?.(
        ".history-visibility-subsection",
      );
      const container = dragged.container;
      if (!container || container.dataset.hub !== dragged.hub) return null;
      if (directGroup && directGroup.parentElement !== container) return null;
      const groups = Array.from(
        container.querySelectorAll(":scope > .history-visibility-subsection"),
      ).filter((group) => group.dataset.historyGroup !== dragged.group);
      if (!groups.length) return { container, group: null, after: false };
      if (directGroup && directGroup.dataset.historyGroup !== dragged.group) {
        const rect = directGroup.getBoundingClientRect();
        return {
          container,
          group: directGroup,
          after: event.clientY >= rect.top + rect.height / 2,
        };
      }
      const nextGroup = groups.find((group) => {
        const rect = group.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2;
      });
      return nextGroup
        ? { container, group: nextGroup, after: false }
        : { container, group: groups.at(-1), after: true };
    }

    _historyGroupDragOver(event) {
      const position = this._historyGroupDropPosition(event);
      if (!position) return;
      event.preventDefault();
      for (const candidate of position.container.querySelectorAll(
        ":scope > .history-visibility-subsection",
      )) {
        candidate.classList.remove("drop-before", "drop-after");
      }
      position.group?.classList.add(
        position.after ? "drop-after" : "drop-before",
      );
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    }

    _historyGroupDrop(event) {
      const dragged = this._draggedHistoryGroup;
      const position = this._historyGroupDropPosition(event);
      if (!dragged || !position) return;
      event.preventDefault();
      if (!position.group) {
        this._clearHistoryGroupDrag();
        return;
      }
      const groups = new Map(
        Array.from(
          position.container.querySelectorAll(
            ":scope > .history-visibility-subsection",
          ),
        ).map((group) => [group.dataset.historyGroup, group]),
      );
      const groupOrder = [...groups.keys()].filter(
        (group) => group !== dragged.group,
      );
      const targetIndex = groupOrder.indexOf(
        position.group.dataset.historyGroup,
      );
      groupOrder.splice(
        Math.max(0, targetIndex + (position.after ? 1 : 0)),
        0,
        dragged.group,
      );
      const visibleOrder = groupOrder.flatMap((group) =>
        Array.from(
          groups.get(group).querySelectorAll(".history-visibility-row"),
          (row) => row.dataset.historyEntity,
        ),
      );
      if (this._updateEditorHistoryOrder(dragged.hub, visibleOrder)) {
        for (const group of groupOrder)
          position.container.append(groups.get(group));
      }
      this._clearHistoryGroupDrag();
    }

    _clearHistoryGroupDrag() {
      this._draggedHistoryGroup = null;
      for (const group of this.shadowRoot.querySelectorAll?.(
        ".history-visibility-subsection",
      ) || []) {
        group.classList.remove("dragging", "drop-before", "drop-after");
      }
    }

    _updateEditorState() {
      const dialog = this.shadowRoot.querySelector?.("#config-dialog");
      if (!dialog || !this._editorOpen) return;
      for (const button of dialog.querySelectorAll?.(
        '[data-action="editor-cancel"], [data-action="editor-save"]',
      ) || []) {
        button.disabled = this._savingSettings;
      }
      const error = dialog.querySelector?.(".editor-error");
      if (error) error.textContent = this._editorError;
    }

    _control(entry, state) {
      const id = esc(entry.entity_id),
        domain = domainOf(entry.entity_id);
      const disabled = this._busy.has(entry.entity_id)
        ? ' disabled aria-busy="true"'
        : "";
      if (unavailable(state)) return "";
      if (["switch", "light"].includes(domain)) {
        const active = state.state === "on";
        const actionLabel = this._t(
          active ? "common.turn_off" : "common.turn_on",
        );
        return `<button
          class="mini toggle ${active ? "active" : ""}"
          data-action="service"
          data-domain="${domain}"
          data-service="turn_${active ? "off" : "on"}"
          data-entity="${id}"
          aria-label="${actionLabel}"
          ${disabled}
        ><ha-icon icon="mdi:power"></ha-icon></button>`;
      }
      if (domain === "cover")
        return `<div class="row-actions">
        <button
          class="mini"
          data-action="service"
          data-domain="cover"
          data-service="open_cover"
          data-entity="${id}"
          aria-label="${this._t("common.open")}"
          ${disabled}
        ><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button
          class="mini"
          data-action="service"
          data-domain="cover"
          data-service="stop_cover"
          data-entity="${id}"
          aria-label="${this._t("common.stop")}"
          ${disabled}
        ><ha-icon icon="mdi:stop"></ha-icon></button>
        <button
          class="mini"
          data-action="service"
          data-domain="cover"
          data-service="close_cover"
          data-entity="${id}"
          aria-label="${this._t("common.close")}"
          ${disabled}
        ><ha-icon icon="mdi:arrow-down"></ha-icon></button>
      </div>`;
      if (domain === "button") {
        return `<button
          class="action-button"
          data-action="service"
          data-domain="button"
          data-service="press"
          data-entity="${id}"
          ${disabled}
        >${this._t("common.run")}</button>`;
      }
      if (domain === "select") {
        const options = Array.isArray(state.attributes.options)
          ? state.attributes.options
          : [];
        const optionMarkup = options
          .map(
            (option) =>
              `<option ${option === state.state ? "selected" : ""}>${esc(option)}</option>`,
          )
          .join("");
        return `<select
          data-action="select"
          data-entity="${id}"
          aria-label="${esc(this._t("common.choose", { name: entityName(state, entry, this._hass) }))}"
          ${disabled}
        >${optionMarkup}</select>`;
      }
      if (["number", "input_number"].includes(domain)) {
        const min = Number(state.attributes.min);
        const max = Number(state.attributes.max);
        const step = Number(state.attributes.step) || 1;
        if (Number.isFinite(min) && Number.isFinite(max) && numeric(state)) {
          return `<label class="range">
            <input
              type="range"
              data-action="number"
              data-domain="${domain}"
              data-entity="${id}"
              aria-label="${esc(entityName(state, entry, this._hass))}"
              min="${min}"
              max="${max}"
              step="${step}"
              value="${Number(state.state)}"
              ${disabled}
            >
            <span>${esc(this._formatState(state))}</span>
          </label>`;
        }
      }
      return `<button class="more" data-action="more" data-entity="${id}">
        ${this._t("common.details")}
      </button>`;
    }

    _entityDetailLink(
      entry,
      state,
      label = entityName(state, entry, this._hass),
    ) {
      const name = entityName(state, entry, this._hass);
      return `<button
        type="button"
        class="detail-link"
        data-action="more"
        data-entity="${esc(entry.entity_id)}"
        aria-label="${esc(`${this._t("common.details")}: ${name}`)}"
      >${esc(label)}</button>`;
    }

    _entityRow({ entry, state }) {
      const alert = unavailable(state);
      const entityId = esc(entry.entity_id);
      return `<article class="entity-row ${alert ? "unavailable" : ""}">
        <button class="entity-main" data-action="more" data-entity="${entityId}">
          <span class="entity-icon">
            <ha-state-icon data-state-icon="${entityId}"></ha-state-icon>
          </span>
          <span class="entity-copy">
            <strong>${esc(entityName(state, entry, this._hass))}</strong>
            ${this._viewSettings().show_entity_ids ? `<small>${entityId}</small>` : ""}
          </span>
          <span class="entity-state">
            <state-display data-state-display="${entityId}"></state-display>
            <small>${esc(relativeTime(state?.last_changed, this._hass))}</small>
          </span>
        </button>
        ${this._control(entry, state)}
      </article>`;
    }

    _chartPresentation(entry, state) {
      const entityLabel = entityName(state, entry, this._hass);
      const device = this._devices.find((item) => item.id === entry.device_id);
      if (!device) return { title: entityLabel, subtitle: "" };
      if (this._hubSettings().group_by !== "type") {
        return {
          title: this._isRoomDevice(device)
            ? entityLabel
            : `${this._deviceName(device)} · ${entityLabel}`,
          subtitle: "",
        };
      }
      const subtitle =
        this._areaName(device.area_id) || this._t("panel.unassigned");
      return { title: entityLabel, subtitle };
    }

    _historyGroupLabel({ entry, state }, groupBy = "type", hub = this._hub) {
      if (groupBy !== "room") return entityName(state, entry, this._hass);
      const device = this._devices.find((item) => item.id === entry.device_id);
      return this._areaName(device?.area_id) || this._t("panel.unassigned");
    }

    _historyDeviceLabel({ entry }, hub = this._hub) {
      const device = this._devices.find((item) => item.id === entry.device_id);
      if (!device) return this._t("panel.other_type");
      if (this._isRoomDevice(device, hub)) return this._t("panel.room_one");
      return this._deviceName(device) || this._t("panel.other_type");
    }

    _historyGroupingLabel(item, historyGroupBy, hub = this._hub) {
      return historyGroupBy === "device"
        ? this._historyDeviceLabel(item, hub)
        : this._historyGroupLabel(item, historyGroupBy, hub);
    }

    _chartCard({ entry, state }, index) {
      const presentation = this._chartPresentation(entry, state);
      const accessibleName = presentation.subtitle
        ? `${presentation.title} (${presentation.subtitle})`
        : presentation.title;
      const history = [...(this._history.get(entry.entity_id) || [])];
      if (numeric(state))
        history.push({ value: Number(state.state), time: Date.now() });
      const sampled =
        history.length > 96
          ? history.filter(
              (_, item) =>
                item % Math.ceil(history.length / 96) === 0 ||
                item === history.length - 1,
            )
          : history;
      const graph = chartPoints(sampled);
      const minimum =
        graph.min === null
          ? this._t(
              this._historyLoading ? "common.loading" : "common.no_history",
            )
          : this._formatHistoryValue(state, graph.min);
      const maximum =
        graph.max === null ? "" : this._formatHistoryValue(state, graph.max);
      return `<article class="chart-card chart-${index % 4}">
            <div class="chart-title">
              <div class="chart-label">
                <ha-state-icon data-state-icon="${esc(entry.entity_id)}"></ha-state-icon>
                <span class="chart-copy">
                  <span class="chart-name">${esc(presentation.title)}</span>
                  ${presentation.subtitle ? `<small>${esc(presentation.subtitle)}</small>` : ""}
                </span>
              </div>
              <strong>
                <state-display data-state-display="${esc(entry.entity_id)}"></state-display>
              </strong>
            </div>
            <svg
              viewBox="0 0 300 86"
              preserveAspectRatio="none"
              role="img"
              aria-label="${esc(this._t("panel.chart_history", { name: accessibleName }))}"
            >
              <defs>
                <linearGradient id="fill-${index}" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="currentColor" stop-opacity=".28"/>
                  <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <path class="grid-line" d="M0 22H300M0 43H300M0 64H300"/>
              ${
                graph.points
                  ? `
                <polygon points="0,86 ${graph.points} 300,86" fill="url(#fill-${index})"/>
                <polyline points="${graph.points}"/>
              `
                  : ""
              }
            </svg>
            <div class="chart-foot">
              <span>${minimum}</span>
              <span>${this._t("common.now")}</span>
              <span>${maximum}</span>
            </div>
          </article>`;
    }

    _charts() {
      const candidates = this._chartEntities();
      if (!candidates.length) return "";
      const settings = this._viewSettings();
      const historyGrouping = this._historyGrouping(settings);
      const grouped = historyGrouping !== "ungrouped";
      let chartMarkup;
      if (grouped) {
        const groups = new Map();
        for (const item of candidates) {
          const label = this._historyGroupingLabel(item, historyGrouping);
          if (!groups.has(label)) groups.set(label, []);
          groups.get(label).push(item);
        }
        let index = 0;
        chartMarkup = Array.from(
          groups,
          ([label, items]) => `<section class="chart-subsection">
          <h3>${esc(label)}</h3>
          <div class="charts">${items.map((item) => this._chartCard(item, index++)).join("")}</div>
        </section>`,
        ).join("");
      } else {
        chartMarkup = `<div class="charts">${candidates
          .map((item, index) => this._chartCard(item, index))
          .join("")}</div>`;
      }
      return `<details class="charts-section" open>
        <summary class="section-heading">
          <div>
            <span class="eyebrow">${this._t("panel.last_24_hours")}</span>
            <h2>${this._t("panel.at_a_glance")}</h2>
          </div>
          <ha-icon class="chevron" icon="mdi:chevron-down"></ha-icon>
        </summary>
        <button
          class="refresh"
          data-action="history"
          aria-label="${esc(this._t("common.refresh"))}"
          title="${esc(this._t("common.refresh"))}"
        >
          <ha-icon icon="mdi:refresh"></ha-icon>
        </button>
        ${chartMarkup}
      </details>`;
    }

    _groups(entities) {
      const settings = this._viewSettings();
      const groupBy = this._hubSettings().group_by;
      const panelDevices = this._panelDevices();
      const grouped = new Map(
        panelDevices.map((device) => [device.id, { device, items: [] }]),
      );
      for (const item of entities)
        grouped.get(item.entry.device_id)?.items.push(item);
      const collator = new Intl.Collator(languageFor(this._hass), {
        sensitivity: "base",
      });
      const renderedGroups = this._sortDeviceItems(
        [...grouped.values()].filter(({ items }) => items.length),
        settings.device_order,
        collator,
      ).map(({ device, items }, order) => {
        const offline = items.filter(({ state }) => unavailable(state)).length;
        const deviceMetadata = this._deviceMetadata(device, groupBy, this._hub);
        const itemMarkup = items
          .sort((a, b) =>
            entityName(a.state, a.entry, this._hass).localeCompare(
              entityName(b.state, b.entry, this._hass),
              languageFor(this._hass),
            ),
          )
          .map((item) => this._entityRow(item))
          .join("");
        const markup = `<details
          class="entity-group device-group"
          data-group="device:${esc(device.id)}"
          style="--group-order:${order}"
          open
        >
          <summary>
            <span class="group-icon"><ha-icon icon="mdi:devices"></ha-icon></span>
            <span>
              <strong>${esc(this._deviceDisplayName(device, groupBy, this._hub))}</strong>
              <small>
                ${esc(deviceMetadata.join(" · "))}
                ${deviceMetadata.length ? " · " : ""}${items.length} ${this._t(pluralKey("panel.entity", items.length, this._hass))}
                ${offline ? ` · ${offline} ${this._t("panel.unavailable")}` : ""}
              </small>
            </span>
            <ha-icon class="chevron" icon="mdi:chevron-down"></ha-icon>
          </summary>
          <div class="entity-list">${itemMarkup}</div>
        </details>`;
        return { markup, weight: items.length + 1 };
      });
      const columns =
        sectionFlow(settings.section_flow) === "vertical"
          ? verticalGroupColumns(renderedGroups, this._groupColumnCount)
          : horizontalGroupColumns(renderedGroups, this._groupColumnCount);
      return columns
        .filter((items) => items.length)
        .map(
          (items) =>
            `<div class="group-column">${items.map((item) => item.markup).join("")}</div>`,
        )
        .join("");
    }

    _hydrateNativeEntityElements() {
      for (const icon of this.shadowRoot.querySelectorAll?.(
        "[data-state-icon]",
      ) || []) {
        icon.stateObj = this._displayState(icon.dataset.stateIcon);
        icon.stateColor = true;
      }
      for (const display of this.shadowRoot.querySelectorAll?.(
        "[data-state-display]",
      ) || []) {
        display.hass = this._hass;
        display.stateObj = this._displayState(display.dataset.stateDisplay);
      }
    }

    _style() {
      return `<style>
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-width: 0;
        overflow: auto;
        overflow-anchor: none;
        color: var(--primary-text-color);
        background: var(--primary-background-color);
        font-family: var(--ha-font-family-body,inherit);
      }
      * {
        box-sizing: border-box;
      }
      header {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 16px;
        height: 64px;
        padding: 0 16px;
        color: var(--app-header-text-color);
        background: var(--app-header-background-color);
      }
      header h1 {
        flex: 0 0 auto;
        margin: 0;
        font-size: 20px;
        font-weight: 400;
      }
      #menu, #settings {
        flex-shrink: 0;
        color: inherit;
      }
      #menu ha-icon, #settings ha-icon {
        color: var(--app-header-text-color, var(--primary-text-color));
      }
      #settings[disabled] ha-icon {
        color: var(--disabled-text-color);
      }
      #panel-content {
        display: flex;
        flex: 1 0 auto;
        flex-direction: column;
        width: 100%;
        min-width: 0;
      }
      #hub-tabs {
        display: flex;
        flex: 1;
        align-self: stretch;
        min-width: 0;
        margin-inline-start: 24px;
        overflow-x: auto;
      }
      :host([nested]) header {
        flex-basis: 56px;
        height: 56px;
      }
      :host([nested]) #menu, :host([nested]) header h1 {
        display: none;
      }
      :host([nested]) #hub-tabs {
        margin-inline-start: 0;
      }
      :host([nested]) #settings {
        display: none;
      }
      :host([nested][single-hub]) header {
        display: none;
      }
      #hub-tabs[hidden] {
        display: none;
      }
      button, select, input {
        font: inherit;
      }
      button:focus-visible, select:focus-visible, summary:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      button:disabled, select:disabled, input:disabled {
        cursor: progress;
        opacity: .65;
      }
      .page {
        width: 100%;
        max-width: 2400px;
        margin: 0 auto;
        padding: 24px clamp(14px,3vw,40px) 56px;
      }
      .hero {
        position: relative;
        overflow: hidden;
        padding: 28px;
        border: 1px solid color-mix(in srgb,var(--primary-color) 24%,var(--divider-color));
        border-radius: 24px;
        background: linear-gradient(
          135deg,
          color-mix(in srgb,var(--primary-color) 13%,var(--card-background-color)) 0%,
          var(--card-background-color) 64%
        );
        box-shadow: var(--ha-card-box-shadow);
      }
      .hero:after {
        position: absolute;
        content: "";
        width: 310px;
        height: 310px;
        right: -90px;
        top: -180px;
        border-radius: 50%;
        background: var(--primary-color);
        opacity: .08;
      }
      .hero-top {
        position: relative;
        z-index: 1;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 20px;
      }
      .eyebrow {
        display: block;
        margin-bottom: 6px;
        color: var(--primary-color);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: .1em;
        text-transform: uppercase;
      }
      .hero h1, .section-heading h2 {
        margin: 0;
        font-weight: 500;
      }
      .hero h1 {
        font-size: clamp(26px,4vw,40px);
      }
      .hub-meta {
        margin: 8px 0 0;
        color: var(--secondary-text-color);
      }
      .hero-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .diagnostics-button {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 0 0 auto;
        min-height: 40px;
        padding: 8px 13px;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        color: var(--primary-text-color);
        background: var(--secondary-background-color);
        cursor: pointer;
      }
      .tab-scroll {
        display: grid;
        grid-template-columns: minmax(0,1fr);
        align-items: stretch;
        min-width: 0;
      }
      .tab-scroll.has-overflow {
        grid-template-columns: 32px minmax(0,1fr) 32px;
      }
      .underlined-tab-scroll {
        border-bottom: 1px solid var(--divider-color);
      }
      .main-room-tab-scroll {
        flex: 1 1 auto;
        min-width: 0;
      }
      .room-navigation {
        display: flex;
        align-items: stretch;
        gap: 8px;
        min-width: 0;
        margin-bottom: 18px;
      }
      .grouping-toggle {
        display: inline-flex;
        flex: 0 0 42px;
        align-items: center;
        justify-content: center;
        width: 42px;
        min-width: 42px;
        height: 42px;
        align-self: center;
        color: var(--primary-text-color);
        --ha-icon-button-size: 42px;
      }
      .tab-scroll-button {
        z-index: 1;
        display: none;
        place-items: center;
        width: 32px;
        min-width: 32px;
        padding: 0;
        border: 0;
        color: var(--primary-text-color);
        background: var(--primary-background-color, var(--card-background-color));
        cursor: pointer;
      }
      .tab-scroll.has-overflow .tab-scroll-button {
        display: grid;
      }
      .tab-scroll-button.is-unavailable {
        opacity: .32;
        cursor: default;
        pointer-events: none;
      }
      .tab-scroll-button:not(.is-unavailable):hover {
        color: var(--primary-color);
        background: var(--secondary-background-color);
      }
      .tab-scroll-button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -3px;
      }
      .hub-tabs {
        display: flex;
        min-width: 0;
        overflow-x: auto;
      }
      .room-tabs::-webkit-scrollbar, .editor-hub-tabs::-webkit-scrollbar {
        display: none;
      }
      .hub-tab {
        flex: 0 0 auto;
        min-height: 48px;
        padding: 0 24px;
        border: 0;
        border-bottom: 2px solid transparent;
        color: var(--secondary-text-color);
        font: inherit;
        background: transparent;
        cursor: pointer;
      }
      .hub-tab[aria-selected="true"] {
        border-bottom-color: currentColor;
        color: var(--app-header-text-color, var(--primary-text-color));
      }
      .hub-tab:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: -4px;
      }
      @media (max-width: 600px) {
        header {
          gap: 8px;
          padding: 0 8px;
        }
        #hub-tabs {
          margin-inline-start: 0;
        }
        header h1 {
          flex: 0 1 auto;
          min-width: 0;
          max-width: 30%;
          font-size: 16px;
        }
        .hub-tab {
          padding: 0 12px;
        }
      }
      .room-tabs {
        display: flex;
        gap: 8px;
        min-width: 0;
        margin: 0;
        padding: 2px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .room-tab {
        flex: 0 0 auto;
        min-height: 38px;
        padding: 0 16px;
        border: 1px solid var(--divider-color);
        border-radius: 20px;
        color: var(--secondary-text-color);
        background: var(--card-background-color);
        cursor: pointer;
      }
      .room-tab[aria-selected="true"] {
        border-color: var(--primary-color);
        color: var(--text-primary-color,white);
        background: var(--primary-color);
      }
      .room-tab:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .metrics {
        position: relative;
        z-index: 1;
        display: grid;
        grid-template-columns: repeat(4,minmax(0,1fr));
        gap: 12px;
        margin-top: 26px;
      }
      .metric {
        min-width: 0;
        padding: 14px;
        border: 1px solid color-mix(in srgb,var(--divider-color) 72%,transparent);
        border-radius: 16px;
        background: color-mix(in srgb,var(--card-background-color) 82%,transparent);
      }
      .metric strong {
        display: block;
        font-size: 24px;
        font-weight: 600;
      }
      .metric span {
        display: block;
        color: var(--secondary-text-color);
        font-size: 12px;
      }
      .metric .metric-title {
        margin-bottom: 4px;
        color: var(--primary-text-color);
        font-size: 16px;
        font-weight: 600;
      }
      .metric-detail {
        min-height: 1em;
        margin-top: 2px;
      }
      .metric.alert strong {
        color: var(--error-color);
      }
      button.metric-toggle {
        width: 100%;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      button.metric-toggle:hover {
        border-color: var(--primary-color);
      }
      button.metric-toggle:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin: 28px 0 18px;
      }
      .search {
        display: flex;
        align-items: center;
        flex: 1;
        max-width: 520px;
        padding: 0 14px;
        border: 1px solid var(--divider-color);
        border-radius: 14px;
        background: var(--card-background-color);
      }
      .search ha-icon {
        color: var(--secondary-text-color);
      }
      .search input {
        width: 100%;
        padding: 13px 10px;
        border: 0;
        outline: 0;
        color: var(--primary-text-color);
        background: transparent;
      }
      .search:focus-within {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      .status-line {
        color: var(--secondary-text-color);
        font-size: 13px;
      }
      .alerts {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(250px,1fr));
        gap: 10px;
        margin: 18px 0;
      }
      .alerts[hidden] {
        display: none;
      }
      .alerts:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 4px;
        border-radius: 14px;
      }
      .alert-card {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 13px 15px;
        border-radius: 14px;
        background: color-mix(in srgb,var(--warning-color,#f6a623) 12%,var(--card-background-color));
        color: var(--primary-text-color);
      }
      .alert-card.error {
        background: color-mix(in srgb,var(--error-color) 12%,var(--card-background-color));
      }
      .alert-card ha-icon {
        color: var(--warning-color,#f6a623);
      }
      .alert-card.error ha-icon {
        color: var(--error-color);
      }
      .config-editor {
        width: 100%;
        max-width: 100%;
        max-height: min(70vh,760px);
        overflow-x: hidden;
        overflow-y: auto;
        color: var(--primary-text-color);
      }
      .config-editor > p {
        margin: 0 0 20px;
        color: var(--secondary-text-color);
      }
      .config-editor h2 {
        margin: 0 0 12px;
        font-size: 18px;
        font-weight: 500;
      }
      .editor-hub-tabs {
        display: flex;
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .editor-tab-scroll {
        position: sticky;
        z-index: 2;
        top: 0;
        margin: 0 0 20px;
        background: var(--primary-background-color, var(--ha-color-surface-default,#fff));
      }
      .editor-hub-tab {
        flex: 0 0 auto;
        min-height: 48px;
        padding: 0 20px;
        border: 0;
        border-bottom: 2px solid transparent;
        color: var(--secondary-text-color);
        background: transparent;
        cursor: pointer;
      }
      .editor-hub-tab[aria-selected="true"] {
        border-bottom-color: var(--primary-color);
        color: var(--primary-text-color);
      }
      .editor-room-tab-scroll {
        position: static;
      }
      .editor-room-tab-scroll.has-overflow .editor-room-tab {
        padding-inline: 12px;
      }
      .hub-editor > p {
        margin: 0 0 20px;
        color: var(--secondary-text-color);
      }
      .hub-editor > section + section {
        margin-top: 24px;
      }
      .hub-editor > section > h3 {
        margin: 0 0 12px;
        font-size: 15px;
        font-weight: 500;
      }
      .entity-visibility-sections {
        display: grid;
        gap: 16px;
        min-width: 0;
      }
      .standalone-section-toggle {
        display: grid;
        grid-template-columns: auto minmax(0,1fr) auto;
        align-items: center;
        gap: 12px;
        min-width: 0;
        padding: 12px 14px;
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-border-radius-md,12px);
      }
      .standalone-section-toggle ha-icon {
        color: var(--primary-color);
      }
      .grouping-setting, .entity-id-toggle, .section-flow-setting {
        margin-bottom: 24px;
      }
      .section-flow-options {
        --button-toggle-icon-size: 22px;
      }
      .entity-visibility-section {
        display: block;
        min-width: 0;
        overflow: hidden;
        transition: opacity .15s ease, box-shadow .15s ease;
        --expansion-panel-content-padding: 0;
        --ha-card-border-radius: var(--ha-border-radius-md,12px);
      }
      .entity-visibility-section.dragging {
        opacity: .45;
      }
      .entity-visibility-section.drop-before {
        box-shadow: inset 0 3px 0 var(--primary-color);
      }
      .entity-visibility-section.drop-after {
        box-shadow: inset 0 -3px 0 var(--primary-color);
      }
      .entity-section-header {
        display: grid;
        grid-template-columns: auto minmax(0,1fr) auto auto;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-width: 0;
        font-size: 15px;
        font-weight: 500;
      }
      .entity-section-icon {
        color: var(--primary-color);
      }
      .entity-section-header small {
        color: var(--secondary-text-color);
        font-size: 12px;
        font-weight: 400;
      }
      .device-visibility-section .entity-section-header {
        grid-template-columns: auto minmax(0,1fr) auto auto;
      }
      .device-config-name {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .device-config-name small {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .device-config-empty {
        margin: 0;
        padding: 16px;
        color: var(--secondary-text-color);
      }
      .device-section-drag-handle {
        color: var(--secondary-text-color);
        cursor: grab;
      }
      .entity-visibility-section.dragging .device-section-drag-handle {
        cursor: grabbing;
      }
      .entity-visibility-section .visibility-list {
        gap: 0;
        border-top: 1px solid var(--divider-color);
      }
      .entity-visibility-section .visibility-row {
        border: 0;
        border-radius: 0;
      }
      .entity-visibility-section .visibility-row + .visibility-row {
        border-top: 1px solid var(--divider-color);
      }
      .history-visibility-list {
        border-top: 1px solid var(--divider-color);
      }
      .history-group-by-setting {
        display: grid;
        grid-template-columns: auto minmax(0,1fr) auto;
        align-items: center;
        gap: 12px;
        padding: 10px 14px;
        border-bottom: 1px solid var(--divider-color);
        font-weight: 500;
      }
      .history-group-by-setting > ha-icon {
        color: var(--primary-color);
      }
      .history-visibility-subsection + .history-visibility-subsection {
        border-top: 1px solid var(--divider-color);
      }
      .history-visibility-subsection > h4 {
        display: grid;
        grid-template-columns: auto minmax(0,1fr) auto auto auto;
        align-items: center;
        gap: 8px;
        margin: 0;
        padding: 10px 14px 8px;
        color: var(--secondary-text-color);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }
      .history-visibility-subsection > h4 small {
        color: var(--secondary-text-color);
        font-size: 11px;
        font-weight: 400;
      }
      .history-group-drag-handle {
        color: var(--secondary-text-color);
        cursor: grab;
      }
      .history-group-collapse {
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        margin: -6px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: var(--secondary-text-color);
        cursor: pointer;
      }
      .history-group-collapse:hover {
        background: color-mix(in srgb, var(--secondary-text-color) 10%, transparent);
      }
      .history-visibility-subsection-body[hidden] {
        display: none;
      }
      .history-visibility-subsection.dragging {
        opacity: .45;
      }
      .history-visibility-subsection.dragging .history-group-drag-handle {
        cursor: grabbing;
      }
      .history-visibility-subsection.drop-before {
        box-shadow: inset 0 3px 0 var(--primary-color);
      }
      .history-visibility-subsection.drop-after {
        box-shadow: inset 0 -3px 0 var(--primary-color);
      }
      .history-visibility-row {
        display: grid;
        grid-template-columns: auto auto minmax(0,1fr) auto;
        align-items: center;
        gap: 10px;
        min-width: 0;
        padding: 10px 14px;
        transition: opacity .15s ease, box-shadow .15s ease;
      }
      .history-visibility-row + .history-visibility-row {
        border-top: 1px solid var(--divider-color);
      }
      .history-visibility-row.dragging {
        opacity: .45;
      }
      .history-visibility-row.drop-before {
        box-shadow: inset 0 3px 0 var(--primary-color);
      }
      .history-visibility-row.drop-after {
        box-shadow: inset 0 -3px 0 var(--primary-color);
      }
      .history-drag-handle {
        color: var(--secondary-text-color);
        cursor: grab;
      }
      .history-visibility-row.dragging .history-drag-handle {
        cursor: grabbing;
      }
      .history-row-icon {
        color: var(--primary-color);
      }
      .history-visibility-row > span {
        min-width: 0;
        overflow: hidden;
      }
      .history-visibility-row small {
        display: block;
        overflow: hidden;
        margin-top: 2px;
        color: var(--secondary-text-color);
        font-size: 11px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .visibility-list {
        display: grid;
        grid-template-columns: 1fr;
        gap: 8px;
        width: 100%;
        min-width: 0;
      }
      .visibility-row {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow: hidden;
        padding: 10px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        cursor: pointer;
      }
      .visibility-row span {
        display: block;
        overflow: hidden;
        min-width: 0;
      }
      .visibility-row small {
        display: block;
        overflow: hidden;
        margin-top: 2px;
        color: var(--secondary-text-color);
        font-size: 11px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .dialog-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        width: 100%;
      }
      .editor-version {
        margin-right: auto;
        color: var(--secondary-text-color);
        font-size: 12px;
      }
      .editor-error:empty { display: none; }
      .editor-error {
        color: var(--error-color) !important;
      }
      .detail-list {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin-top: 4px;
      }
      .detail-link {
        padding: 0;
        border: 0;
        color: var(--primary-color);
        background: transparent;
        text-align: left;
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .section-heading {
        display: flex;
        align-items: end;
        justify-content: space-between;
        margin: 30px 0 14px;
        cursor: pointer;
        list-style: none;
        padding-right: 52px;
      }
      .section-heading::-webkit-details-marker {
        display: none;
      }
      .charts-section {
        position: relative;
      }
      .charts-section[open] > .section-heading .chevron {
        position: absolute;
        top: 12px;
        right: 0;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
      }
      .charts-section:not([open]) .section-heading {
        margin-bottom: 0;
        padding-right: 0;
      }
      .charts-section:not([open]) .chevron {
        transform: rotate(-90deg);
      }
      .refresh {
        position: absolute;
        top: 12px;
        right: 52px;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border: 1px solid var(--divider-color);
        border-radius: 50%;
        color: var(--secondary-text-color);
        background: var(--card-background-color);
        cursor: pointer;
      }
      .refresh ha-icon {
        --mdc-icon-size: 22px;
      }
      .charts-section:not([open]) .refresh {
        display: none;
      }
      .charts {
        display: grid;
        grid-template-columns: repeat(3,minmax(0,1fr));
        gap: 14px;
      }
      .chart-subsection + .chart-subsection {
        margin-top: 24px;
      }
      .chart-subsection > h3 {
        margin: 0 0 10px;
        color: var(--secondary-text-color);
        font-size: 15px;
        font-weight: 500;
      }
      .chart-card {
        padding: 16px;
        border: 1px solid var(--divider-color);
        border-radius: 18px;
        background: var(--card-background-color);
        box-shadow: var(--ha-card-box-shadow);
        color: var(--primary-color);
      }
      .chart-1 {
        color: var(--info-color,#039be5);
      }
      .chart-2 {
        color: var(--warning-color,#f6a623);
      }
      .chart-3 {
        color: var(--success-color,#43a047);
      }
      .chart-title {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        color: var(--primary-text-color);
      }
      .chart-label {
        display: grid;
        grid-template-columns: auto minmax(0,1fr);
        align-items: start;
        gap: 8px;
        min-width: 0;
        font-size: 13px;
      }
      .chart-label ha-state-icon {
        color: currentColor;
      }
      .chart-copy, .chart-name, .chart-copy small {
        display: block;
        min-width: 0;
      }
      .chart-copy small {
        margin-top: 2px;
        color: var(--secondary-text-color);
        font-size: 11px;
      }
      .chart-title strong {
        font-size: 20px;
      }
      .chart-card svg {
        display: block;
        width: 100%;
        height: 96px;
        margin-top: 12px;
        overflow: visible;
      }
      .chart-card polyline {
        fill: none;
        stroke: currentColor;
        stroke-width: 2.5;
        vector-effect: non-scaling-stroke;
      }
      .grid-line {
        fill: none;
        stroke: var(--divider-color);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .chart-foot {
        display: flex;
        justify-content: space-between;
        color: var(--secondary-text-color);
        font-size: 10px;
      }
      .groups {
        display: grid;
        grid-template-columns: repeat(var(--group-columns,1),minmax(0,1fr));
        gap: 16px;
        align-items: start;
        margin-top: 28px;
      }
      .group-column {
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }
      .entity-group {
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--divider-color);
        border-radius: 18px;
        background: var(--card-background-color);
        box-shadow: var(--ha-card-box-shadow);
      }
      .entity-group summary {
        display: grid;
        grid-template-columns: 42px minmax(0,1fr) 24px;
        align-items: center;
        gap: 10px;
        padding: 15px 16px;
        cursor: pointer;
        list-style: none;
      }
      .entity-group summary::-webkit-details-marker {
        display: none;
      }
      .group-icon, .entity-icon {
        display: grid;
        place-items: center;
        border-radius: 12px;
        background: color-mix(in srgb,var(--primary-color) 14%,transparent);
      }
      .group-icon {
        width: 42px;
        height: 42px;
        color: var(--primary-color);
      }
      .entity-group summary strong, .entity-group summary small {
        display: block;
      }
      .entity-group summary small {
        margin-top: 2px;
        color: var(--secondary-text-color);
        font-size: 11px;
      }
      .chevron {
        color: var(--secondary-text-color);
        transition: transform .2s;
      }
      .entity-group:not([open]) .chevron {
        transform: rotate(-90deg);
      }
      .entity-list {
        border-top: 1px solid var(--divider-color);
      }
      .entity-row {
        display: flex;
        align-items: center;
        min-height: 64px;
        padding: 7px 12px;
        border-bottom: 1px solid color-mix(in srgb,var(--divider-color) 65%,transparent);
      }
      .entity-row:last-child {
        border-bottom: 0;
      }
      .entity-row.unavailable {
        opacity: .58;
      }
      .entity-main {
        display: grid;
        grid-template-columns: 40px minmax(0,1fr) auto;
        align-items: center;
        gap: 10px;
        flex: 1;
        min-width: 0;
        padding: 0;
        border: 0;
        color: inherit;
        text-align: left;
        background: transparent;
        cursor: pointer;
      }
      .entity-icon {
        width: 38px;
        height: 38px;
        border-radius: 50%;
      }
      .entity-copy, .entity-state {
        min-width: 0;
      }
      .entity-copy strong, .entity-copy small, .entity-state small {
        display: block;
      }
      .entity-copy strong {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 14px;
      }
      .entity-copy small, .entity-state small {
        margin-top: 2px;
        color: var(--secondary-text-color);
        font-size: 10px;
      }
      .entity-state {
        padding-left: 10px;
        text-align: right;
        font-size: 13px;
      }
      .entity-state state-display {
        display: block;
      }
      .mini, .more, .action-button {
        border: 0;
        border-radius: 10px;
        cursor: pointer;
      }
      .mini {
        display: grid;
        place-items: center;
        width: 38px;
        height: 38px;
        margin-left: 8px;
        color: var(--secondary-text-color);
        background: var(--secondary-background-color);
      }
      .mini.active {
        color: var(--text-primary-color,#fff);
        background: var(--primary-color);
      }
      .row-actions {
        display: flex;
      }
      .row-actions .mini {
        margin-left: 4px;
      }
      .more, .action-button {
        margin-left: 10px;
        padding: 8px 11px;
        color: var(--primary-text-color);
        background: var(--secondary-background-color);
      }
      select {
        max-width: 150px;
        margin-left: 10px;
        padding: 8px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        color: var(--primary-text-color);
        background: var(--secondary-background-color);
      }
      .range {
        display: flex;
        align-items: center;
        gap: 6px;
        max-width: 180px;
        margin-left: 10px;
      }
      .range input {
        min-width: 70px;
        width: 110px;
      }
      .range span {
        min-width: 42px;
        font-size: 11px;
      }
      .message {
        margin: 24px;
        padding: 18px;
        border-radius: 16px;
        background: var(--card-background-color);
      }
      .message.error {
        color: var(--error-color);
      }
      .empty {
        grid-column: 1/-1;
        padding: 40px;
        text-align: center;
        color: var(--secondary-text-color);
      }
      @media (max-width: 1000px) {
        .metrics {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }
        .charts {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }
      }
      @media (max-width: 720px) {
        .page {
          padding-top: 14px;
        }
        .hero {
          padding: 20px;
          border-radius: 18px;
        }
        .hero-top {
          min-height: 44px;
          display: block;
        }
        .hero-actions {
          position: absolute;
          top: 0;
          right: 0;
        }
        .diagnostics-button {
          position: static;
          justify-content: center;
          width: 44px;
          height: 44px;
          min-height: 44px;
          padding: 0;
          border-radius: 50%;
        }
        .diagnostics-label {
          display: none;
        }
        .editor-version { max-width: 42%; }
        .metrics {
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 8px;
        }
        .metric:last-child:nth-child(odd) {
          grid-column: 1/-1;
        }
        .toolbar {
          align-items: stretch;
          flex-direction: column;
        }
        .search {
          max-width: none;
        }
        .charts {
          grid-template-columns: 1fr;
        }
        .groups {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .group-column {
          display: contents;
        }
        .entity-group {
          display: block;
          order: var(--group-order);
        }
        .entity-state small {
          display: none;
        }
        .entity-main {
          grid-template-columns: 38px minmax(0,1fr) auto;
        }
        .row-actions .mini:nth-child(2) {
          display: none;
        }
        .range {
          max-width: 130px;
        }
        .range input {
          width: 75px;
        }
      }
    </style>`;
    }

    _render() {
      const scrollContainer = this.shadowRoot.host;
      const scrollTop = scrollContainer?.scrollTop || 0;
      const search = this.shadowRoot.querySelector?.("#search");
      const searchFocused = Boolean(
        search && this.shadowRoot.activeElement === search,
      );
      const selection = searchFocused
        ? [search.selectionStart, search.selectionEnd]
        : null;
      const activeElement = this.shadowRoot.activeElement;
      const focusedHub =
        this._pendingHubFocus ||
        (activeElement?.dataset?.action === "hub"
          ? activeElement.dataset.hub
          : undefined);
      const focusedRoom =
        this._pendingRoomFocus ||
        (activeElement?.dataset?.action === "room"
          ? activeElement.dataset.room
          : undefined);
      this._captureSectionState();
      if (!this._hass || !this._config) {
        const panelContent =
          this.shadowRoot.querySelector?.("#panel-content") || this.shadowRoot;
        panelContent.innerHTML = `${this._style()}<p class="message">
          ${this._t("panel.loading")}
        </p>`;
        return;
      }
      const entities = this._visibleEntities();
      const sectionState = this._sectionState();
      const summary = this._summary();
      const hubs = this._config.hubs || [];
      const groupBy = this._hubSettings().group_by === "type" ? "type" : "room";
      const rooms = this._rooms();
      const room = this._activeRoom();
      const alertCount = summary.offline.length + summary.batteries.length;
      if (!alertCount) this._attentionOpen = false;
      if (!summary.disabledDevices.length) this._disabledDevicesOpen = false;
      if (!summary.disabled.length) this._disabledEntitiesOpen = false;
      const disabledDeviceLinks = summary.disabledDevices
        .map((device) => {
          const name = this._deviceDisplayName(device, groupBy, this._hub);
          return `<a
          class="detail-link"
          href="/config/devices/device/${encodeURIComponent(device.id)}"
          aria-label="${esc(`${this._t("common.details")}: ${name}`)}"
        >${esc(name)}</a>`;
        })
        .join("");
      const disabledEntityLinks = summary.disabled
        .map((entry) =>
          this._entityDetailLink(entry, this._hass?.states?.[entry.entity_id]),
        )
        .join("");
      const offlineEntityLinks = summary.offline
        .map(({ entry, state }) => this._entityDetailLink(entry, state))
        .join("");
      const batteryEntityLinks = summary.batteries
        .map(({ entry, state }) =>
          this._entityDetailLink(
            entry,
            state,
            `${entityName(state, entry, this._hass)} (${this._formatState(state)})`,
          ),
        )
        .join("");
      const entityGroups = this._groups(entities);
      const roomMetadata = this._t("panel.room_overview", {
        hub: this._hub || "",
        count: summary.devices.length,
      });
      const diagnosticsButton =
        this._hass.user?.is_admin && this._hubId() && room?.roomDeviceId
          ? `<button
            type="button"
            class="diagnostics-button"
            data-action="diagnostics"
            aria-label="${esc(this._t("panel.download_diagnostics"))}"
            ${this._diagnosticsBusy ? 'disabled aria-busy="true"' : ""}
          >
            <ha-icon icon="mdi:download"></ha-icon>
            <span class="diagnostics-label">${this._t("panel.download_diagnostics")}</span>
          </button>`
          : "";
      const heroActions = diagnosticsButton
        ? `<div class="hero-actions">${diagnosticsButton}</div>`
        : "";
      const hubTabs = hubs
        .map(
          (name, index) => `<button
          type="button"
          id="hub-tab-${index}"
          class="hub-tab"
          role="tab"
          aria-controls="hub-panel-content"
          aria-selected="${name === this._hub}"
          tabindex="${name === this._hub ? 0 : -1}"
          data-action="hub"
          data-hub="${esc(name)}"
        >${esc(name)}</button>`,
        )
        .join("");
      const activeHubIndex = Math.max(0, hubs.indexOf(this._hub));
      const hubPanelAttributes =
        hubs.length > 1
          ? ` role="tabpanel" aria-labelledby="hub-tab-${activeHubIndex}"`
          : "";
      const roomTabs = rooms.length
        ? this._tabScroller(
            `<nav
        class="room-tabs"
        role="tablist"
        aria-label="${esc(this._t(groupBy === "type" ? "panel.device_types" : "panel.wiser_rooms"))}"
      >
        ${rooms
          .map(
            (item, index) => `<button
          type="button"
          id="room-tab-${index}"
          class="room-tab"
          role="tab"
          aria-controls="hub-panel-content"
          aria-selected="${item.key === this._room}"
          tabindex="${item.key === this._room ? 0 : -1}"
          data-action="room"
          data-room="${esc(item.key)}"
        >${esc(item.name)}</button>`,
          )
          .join("")}
      </nav>`,
            "main-room-tab-scroll",
            `main-rooms:${this._hub}`,
          )
        : "";
      const groupingToggleLabel = this._t(
        groupBy === "type" ? "panel.group_by_rooms" : "panel.group_by_type",
      );
      const groupingToggle =
        this._hass.user?.is_admin && this._config?.panel_id
          ? `<ha-icon-button
            class="grouping-toggle"
            data-action="toggle-grouping"
            label="${esc(groupingToggleLabel)}"
            aria-label="${esc(groupingToggleLabel)}"
            title="${esc(groupingToggleLabel)}"
            ${this._savingGrouping ? 'disabled aria-busy="true"' : ""}
          ><ha-icon icon="${groupBy === "type" ? "mdi:home-group" : "mdi:shape-outline"}"></ha-icon></ha-icon-button>`
          : "";
      const roomNavigation =
        roomTabs || groupingToggle
          ? `<div class="room-navigation">${roomTabs}${groupingToggle}</div>`
          : "";
      const offlineAlert = summary.offline.length
        ? `<div class="alert-card error">
        <ha-icon icon="mdi:alert-circle-outline"></ha-icon>
        <span>
          <strong>${this._t("panel.unavailable_count", { count: summary.offline.length })}</strong><br>
          <small class="detail-list">${offlineEntityLinks}</small>
        </span>
      </div>`
        : "";
      const batteryAlert = summary.batteries.length
        ? `<div class="alert-card">
        <ha-icon icon="mdi:battery-alert"></ha-icon>
        <span>
          <strong>${this._plural("panel.low_battery", summary.batteries.length)}</strong><br>
          <small class="detail-list">
            ${batteryEntityLinks}
            <span>${this._t("panel.below_twenty_percent")}</span>
          </small>
        </span>
      </div>`
        : "";
      const alerts =
        offlineAlert || batteryAlert
          ? `<div
            id="attention-details"
            class="alerts"
            role="region"
            tabindex="-1"
            aria-label="${esc(this._t("panel.attention_details"))}"
            ${this._attentionOpen ? "" : "hidden"}
          >${offlineAlert}${batteryAlert}</div>`
          : "";
      const disabledDeviceDetails = summary.disabledDevices.length
        ? `<div
            id="disabled-devices-details"
            class="alerts"
            role="region"
            tabindex="-1"
            aria-label="${esc(this._t("panel.disabled_devices_details"))}"
            ${this._disabledDevicesOpen ? "" : "hidden"}
          ><div class="alert-card">
            <ha-icon icon="mdi:devices"></ha-icon>
            <span>
              <strong>${this._plural("panel.disabled_device", summary.disabledDevices.length)}</strong><br>
              <span class="detail-list">${disabledDeviceLinks}</span>
            </span>
          </div></div>`
        : "";
      const disabledEntityDetails = summary.disabled.length
        ? `<div
            id="disabled-entities-details"
            class="alerts"
            role="region"
            tabindex="-1"
            aria-label="${esc(this._t("panel.disabled_entities_details"))}"
            ${this._disabledEntitiesOpen ? "" : "hidden"}
          ><div class="alert-card">
            <ha-icon icon="mdi:cancel"></ha-icon>
            <span>
              <strong>${this._plural("panel.disabled_entity", summary.disabled.length)}</strong><br>
              <span class="detail-list">${disabledEntityLinks}</span>
            </span>
          </div></div>`
        : "";
      const deviceMetric = summary.disabledDevices.length
        ? `<button
            type="button"
            class="metric device-metric metric-toggle"
            data-action="disabled-devices"
            aria-controls="disabled-devices-details"
            aria-expanded="${this._disabledDevicesOpen}"
            aria-label="${esc(this._t(this._disabledDevicesOpen ? "panel.hide_disabled_devices" : "panel.show_disabled_devices"))}"
          >
            <span class="metric-title">${this._t(pluralKey("panel.device", summary.devices.length, this._hass))}</span>
            <strong>${summary.devices.length - summary.disabledDevices.length} / ${summary.disabledDevices.length}</strong>
            <span class="metric-detail">${this._t("panel.enabled_disabled")}</span>
          </button>`
        : `<div class="metric device-metric">
            <span class="metric-title">${this._t(pluralKey("panel.device", summary.devices.length, this._hass))}</span>
            <strong>${summary.devices.length} / 0</strong>
            <span class="metric-detail">${this._t("panel.enabled_disabled")}</span>
          </div>`;
      const entityMetric = summary.disabled.length
        ? `<button
            type="button"
            class="metric metric-toggle"
            data-action="disabled-entities"
            aria-controls="disabled-entities-details"
            aria-expanded="${this._disabledEntitiesOpen}"
            aria-label="${esc(this._t(this._disabledEntitiesOpen ? "panel.hide_disabled_entities" : "panel.show_disabled_entities"))}"
          >
            <span class="metric-title">${this._t("panel.entities")}</span>
            <strong>${summary.enabled.length} / ${summary.disabled.length}</strong>
            <span class="metric-detail">${this._t("panel.enabled_disabled")}</span>
          </button>`
        : `<div class="metric">
            <span class="metric-title">${this._t("panel.entities")}</span>
            <strong>${summary.enabled.length} / 0</strong>
            <span class="metric-detail">${this._t("panel.enabled_disabled")}</span>
          </div>`;
      const attentionMetric = alertCount
        ? `<button
            type="button"
            class="metric metric-toggle alert"
            data-action="attention"
            aria-controls="attention-details"
            aria-expanded="${this._attentionOpen}"
            aria-label="${esc(this._t(this._attentionOpen ? "panel.hide_attention" : "panel.show_attention"))}"
          >
            <span class="metric-title">${this._t("panel.needs_attention")}</span>
            <strong>${alertCount}</strong>
          </button>`
        : `<div class="metric">
            <span class="metric-title">${this._t("panel.needs_attention")}</span>
            <strong>${alertCount}</strong>
          </div>`;
      const content = this._loading
        ? `<p class="message">${this._t("panel.discovering_entities")}</p>`
        : `${this._charts()}
          <div
            class="groups flow-${sectionFlow(this._viewSettings().section_flow)}"
            style="--group-columns:${this._groupColumnCount}"
          >
            ${entityGroups || (!entities.length ? `<p class="empty">${this._t("panel.empty")}</p>` : "")}
          </div>`;

      const panelContent =
        this.shadowRoot.querySelector?.("#panel-content") || this.shadowRoot;
      const hubTabContainer = this.shadowRoot.querySelector?.("#hub-tabs");
      if (hubs.length <= 1) this.setAttribute("single-hub", "");
      else this.removeAttribute("single-hub");
      if (hubTabContainer) {
        hubTabContainer.hidden = hubs.length <= 1;
        hubTabContainer.setAttribute("aria-label", this._t("panel.wiser_hubs"));
        hubTabContainer.innerHTML = hubTabs;
      }
      this._localizeHeader();
      const settingsButton = this.shadowRoot.querySelector?.("#settings");
      if (settingsButton) {
        settingsButton.disabled = !this._config?.panel_id;
      }
      panelContent.innerHTML = `${this._style()}<div class="page">
        ${roomNavigation}
        <div id="hub-panel-content" data-hub="${esc(this._hub)}" data-room="${esc(this._room || "")}"${hubPanelAttributes}>
        <section class="hero">
          <div class="hero-top">
            <div>
              <span class="eyebrow">${this._t("panel.wiser_devices")}</span>
              <h1>${esc(room?.name || this._t("panel.devices_overview"))}</h1>
              <p class="hub-meta">${esc(roomMetadata)}</p>
            </div>
            ${heroActions}
          </div>
          <div class="metrics">
            <div class="metric">
              <span class="metric-title">${this._t(pluralKey(groupBy === "type" ? "panel.type" : "panel.room", summary.rooms.length, this._hass))}</span>
              <strong>${summary.rooms.length}</strong>
            </div>
            ${deviceMetric}
            ${entityMetric}
            ${attentionMetric}
          </div>
        </section>
        ${
          this._error
            ? `<div class="message error" role="alert">
          ${esc(this._error)}
          <button data-action="retry">${this._t("common.retry")}</button>
        </div>`
            : ""
        }
        ${disabledDeviceDetails}
        ${disabledEntityDetails}
        ${alerts}
        <div class="toolbar">
          <label class="search">
            <ha-icon icon="mdi:magnify"></ha-icon>
            <input
              id="search"
              type="search"
              value="${esc(this._query)}"
              aria-label="${esc(this._t("panel.search"))}"
              placeholder="${esc(this._t("panel.search"))}"
            >
          </label>
          <span class="status-line">
            ${
              this._loading
                ? this._t("panel.discovering")
                : this._t("panel.device_entities_shown", {
                    count: entities.length,
                  })
            }
          </span>
        </div>
        ${content}
        </div>
      </div>`;
      this._hydrateNativeEntityElements();
      this._hydrateTabScrollers();
      for (const group of this.shadowRoot.querySelectorAll?.(
        "details.entity-group",
      ) || []) {
        if (sectionState.closedGroups.has(group.dataset.group))
          group.open = false;
      }
      if (!sectionState.chartsOpen) {
        const nextCharts = this.shadowRoot.querySelector?.(
          "details.charts-section",
        );
        if (nextCharts) nextCharts.open = false;
      }
      if (selection) {
        const nextSearch = this.shadowRoot.querySelector("#search");
        nextSearch?.focus({ preventScroll: true });
        nextSearch?.setSelectionRange(...selection);
      }
      if (focusedHub) {
        const nextTab = Array.from(
          this.shadowRoot.querySelectorAll?.(
            '[role="tab"][data-action="hub"]',
          ) || [],
        ).find((tab) => tab.dataset.hub === focusedHub);
        nextTab?.focus({ preventScroll: true });
        this._pendingHubFocus = undefined;
      }
      if (focusedRoom) {
        const nextTab = Array.from(
          this.shadowRoot.querySelectorAll?.(
            '[role="tab"][data-action="room"]',
          ) || [],
        ).find((tab) => tab.dataset.room === focusedRoom);
        nextTab?.focus({ preventScroll: true });
        this._pendingRoomFocus = undefined;
      }
      // Restore the scroll position only after the new DOM has its final shape.
      // Collapsing details above the viewport after restoring scroll allows the
      // browser's scroll anchoring to move the panel on every state update.
      if (scrollContainer) scrollContainer.scrollTop = scrollTop;
    }

    async _click(event) {
      const target = event.target.closest?.("[data-action]");
      if (!target) return;
      const action = target.dataset.action;
      if (action === "scroll-tabs") {
        const strip = target
          .closest?.(".tab-scroll")
          ?.querySelector?.('[role="tablist"]');
        if (!strip) return;
        const direction = Number(target.dataset.direction) || 1;
        const distance = Math.max(160, Math.round(strip.clientWidth * 0.75));
        if (typeof strip.scrollBy === "function") {
          strip.scrollBy({ left: direction * distance, behavior: "smooth" });
        } else {
          strip.scrollLeft += direction * distance;
          this._updateTabScrollControl(target.closest?.(".tab-scroll"));
        }
      } else if (action === "more") {
        this.dispatchEvent(
          new CustomEvent("hass-more-info", {
            detail: { entityId: target.dataset.entity },
            bubbles: true,
            composed: true,
          }),
        );
      } else if (action === "service") {
        const entityId = target.dataset.entity;
        if (this._busy.has(entityId)) return;
        this._busy.add(entityId);
        const optimistic =
          target.dataset.service === "turn_on"
            ? "on"
            : target.dataset.service === "turn_off"
              ? "off"
              : target.dataset.service === "open_cover"
                ? "opening"
                : target.dataset.service === "close_cover"
                  ? "closing"
                  : null;
        if (optimistic) this._showOptimistic(entityId, optimistic);
        else this._renderSoon();
        try {
          await this._hass.callService(
            target.dataset.domain,
            target.dataset.service,
            { entity_id: entityId },
          );
          this._clearError();
        } catch (error) {
          if (optimistic) this._optimistic.delete(entityId);
          this._error = this._t("panel.control_error", {
            error: error.message || error,
          });
          this._renderSoon();
        } finally {
          this._busy.delete(entityId);
          this._renderSoon();
        }
      } else if (action === "hub") {
        this._selectHub(target.dataset.hub);
      } else if (action === "room") {
        this._selectRoom(target.dataset.room);
      } else if (action === "toggle-grouping") {
        await this._toggleGrouping();
      } else if (action === "diagnostics") {
        await this._downloadDiagnostics();
      } else if (action === "editor-room") {
        this._selectEditorRoom(target.dataset.hub, target.dataset.room);
      } else if (action === "editor-history-group") {
        const section = target.closest?.(".history-visibility-subsection");
        const body = section?.querySelector?.(
          ".history-visibility-subsection-body",
        );
        const key = target.dataset.historyCollapseKey;
        if (!section || !body || !key) return;
        const collapseButton = section.querySelector?.(
          ".history-group-collapse",
        );
        const expanded = !this._expandedEditorHistoryGroups.has(key);
        if (expanded) this._expandedEditorHistoryGroups.add(key);
        else this._expandedEditorHistoryGroups.delete(key);
        body.hidden = !expanded;
        collapseButton?.setAttribute("aria-expanded", String(expanded));
        collapseButton?.setAttribute(
          "aria-label",
          `${this._t(expanded ? "common.collapse" : "common.expand")} ${section.dataset.historyGroup}`,
        );
        collapseButton
          ?.querySelector?.("ha-icon")
          ?.setAttribute("icon", `mdi:chevron-${expanded ? "up" : "down"}`);
      } else if (action === "editor-cancel") {
        this._closeEditor();
      } else if (action === "editor-save") {
        await this._saveEditor();
      } else if (
        ["attention", "disabled-devices", "disabled-entities"].includes(action)
      ) {
        const toggles = {
          attention: [
            "#attention-details",
            "_attentionOpen",
            "panel.show_attention",
            "panel.hide_attention",
          ],
          "disabled-devices": [
            "#disabled-devices-details",
            "_disabledDevicesOpen",
            "panel.show_disabled_devices",
            "panel.hide_disabled_devices",
          ],
          "disabled-entities": [
            "#disabled-entities-details",
            "_disabledEntitiesOpen",
            "panel.show_disabled_entities",
            "panel.hide_disabled_entities",
          ],
        };
        const [selector, stateProperty, showKey, hideKey] = toggles[action];
        const details = this.shadowRoot.querySelector(selector);
        if (!details) return;
        this[stateProperty] = details.hidden;
        details.hidden = !this[stateProperty];
        target.setAttribute("aria-expanded", String(this[stateProperty]));
        target.setAttribute(
          "aria-label",
          this._t(this[stateProperty] ? hideKey : showKey),
        );
        if (this[stateProperty]) {
          details.focus({ preventScroll: true });
          details.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } else if (action === "retry") this._discover(true);
      else if (action === "history") {
        event.preventDefault();
        event.stopPropagation();
        this._loadHistory();
      }
    }

    async _change(event) {
      const target = event.target;
      if (target.dataset.action === "show-entity-ids") {
        const draft = this._editorViewDraft(target.dataset.hub);
        if (draft) draft.show_entity_ids = Boolean(target.checked);
        return;
      }
      if (target.dataset.action === "visibility-history-group") {
        const draft = this._editorViewDraft(target.dataset.hub);
        const group = target.closest?.(".history-visibility-subsection");
        if (!draft || !group) return;
        const hidden = new Set(draft.hidden_history_entities || []);
        for (const row of group.querySelectorAll?.(".history-visibility-row") ||
          []) {
          if (target.checked) hidden.delete(row.dataset.historyEntity);
          else hidden.add(row.dataset.historyEntity);
          const toggle = row.querySelector?.(
            '[data-action="visibility-history-entity"]',
          );
          if (toggle) toggle.checked = Boolean(target.checked);
        }
        draft.hidden_history_entities = [...hidden];
        const count = group.querySelector?.("h4 small");
        if (count) {
          const total =
            group.querySelectorAll?.(".history-visibility-row")?.length || 0;
          count.textContent = `${target.checked ? total : 0} / ${total}`;
        }
        return;
      }
      if (
        [
          "visibility-section",
          "visibility-device",
          "visibility-entity",
          "visibility-history-entity",
        ].includes(target.dataset.action)
      ) {
        const draft = this._editorViewDraft(target.dataset.hub);
        if (!draft) return;
        const property = {
          "visibility-section": "hidden_sections",
          "visibility-device": "hidden_devices",
          "visibility-entity": "hidden_entities",
          "visibility-history-entity": "hidden_history_entities",
        }[target.dataset.action];
        const hidden = new Set(draft[property] || []);
        if (target.checked) hidden.delete(target.dataset.value);
        else hidden.add(target.dataset.value);
        draft[property] = [...hidden];
        if (target.dataset.action === "visibility-history-entity") {
          const group = target.closest?.(".history-visibility-subsection");
          if (group) {
            const rows = Array.from(
              group.querySelectorAll?.(".history-visibility-row") || [],
            );
            const enabled = rows.filter(
              (row) => !hidden.has(row.dataset.historyEntity),
            ).length;
            const groupToggle = group.querySelector?.(
              '[data-action="visibility-history-group"]',
            );
            if (groupToggle) groupToggle.checked = enabled > 0;
            const count = group.querySelector?.("h4 small");
            if (count) count.textContent = `${enabled} / ${rows.length}`;
          }
        }
        return;
      }
      if (!["select", "number"].includes(target.dataset.action)) return;
      const entityId = target.dataset.entity;
      if (this._busy.has(entityId)) return;
      this._busy.add(entityId);
      try {
        if (target.dataset.action === "select") {
          this._showOptimistic(entityId, target.value);
          await this._hass.callService("select", "select_option", {
            entity_id: entityId,
            option: target.value,
          });
          this._clearError();
        } else if (target.dataset.action === "number") {
          this._showOptimistic(entityId, target.value);
          await this._hass.callService(target.dataset.domain, "set_value", {
            entity_id: entityId,
            value: Number(target.value),
          });
          this._clearError();
        }
      } catch (error) {
        this._optimistic.delete(entityId);
        this._error = this._t("panel.update_error", {
          error: error.message || error,
        });
        this._renderSoon();
      } finally {
        this._busy.delete(entityId);
        this._renderSoon();
      }
    }
  }

  if (!customElements.get("wiser-devices-panel"))
    customElements.define("wiser-devices-panel", WiserDevicesPanel);
  window.WiserDevicesPanelTest = {
    chartPoints,
    chartable,
    unavailable,
    entityName,
    groupColumnCount,
    verticalGroupColumns,
    horizontalGroupColumns,
    languageFor,
    localize,
  };
  console.info(
    `%c WISER DEVICES PANEL %c ${VERSION} `,
    "color:#39d353;font-weight:bold;background:#101214",
    "color:white;background:#555",
  );
})();
