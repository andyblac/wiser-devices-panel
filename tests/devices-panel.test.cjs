const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const elements = {};
  const context = {
    console,
    Intl,
    Date,
    window:{},
    requestAnimationFrame(callback) { callback(); return 1; },
    cancelAnimationFrame() {},
    CustomEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    HTMLElement: class {
      attachShadow() {
        this.shadowRoot = {
          host:this,
          activeElement:null,
          innerHTML:"",
          addEventListener() {},
          querySelector() { return null; },
        };
      }
      dispatchEvent(event) { this.lastEvent = event; }
    },
    customElements:{
      get(name) { return elements[name]; },
      define(name, constructor) { elements[name] = constructor; },
    },
  };
  const languages = ["en-US", "en-GB", "fr", "de"];
  const translations = Object.fromEntries(languages.map(language => [
    language,
    JSON.parse(fs.readFileSync(
      path.join(__dirname, `../src/localize/languages/${language}.json`),
      "utf8",
    )),
  ]));
  const source = fs.readFileSync(path.join(__dirname, "../src/wiser-devices-panel.js"), "utf8")
    .replaceAll("__WISER_DEVICES_TRANSLATIONS__", JSON.stringify(translations));
  vm.runInNewContext(source, context);
  return {Panel:elements["wiser-devices-panel"], helpers:context.window.WiserDevicesPanelTest, context};
}

const state = (entity_id, value, attributes = {}) => ({
  entity_id,
  state:String(value),
  attributes,
  last_changed:"2026-10-01T08:00:00Z",
});

test("registers the Wiser Devices panel custom element", () => {
  const {Panel} = setup();
  assert.equal(typeof Panel, "function");
  assert.equal(Panel.panelApiVersion, 1);
});

test("matches responsive group columns to the available panel width", () => {
  const {helpers} = setup();
  assert.equal(helpers.groupColumnCount(0), 1);
  assert.equal(helpers.groupColumnCount(895), 1);
  assert.equal(helpers.groupColumnCount(896), 2);
  assert.equal(helpers.groupColumnCount(1311), 2);
  assert.equal(helpers.groupColumnCount(1312), 3);
  assert.equal(helpers.groupColumnCount(1727), 3);
  assert.equal(helpers.groupColumnCount(1728), 4);
  assert.equal(helpers.groupColumnCount(4000), 4);
});

test("flows ordered sections horizontally or vertically", () => {
  const {helpers} = setup();
  const groups = [
    ["controls", 9], ["actions", 3], ["environment", 5],
    ["energy", 4], ["heating", 3], ["safety", 5],
    ["sensors", 8], ["diagnostics", 3],
  ].map(([key, weight]) => ({key, weight}));
  assert.deepEqual(
    Array.from(helpers.horizontalGroupColumns(groups, 3), column => (
      Array.from(column, group => group.key)
    )),
    [
      ["controls", "diagnostics"],
      ["actions", "energy", "safety"],
      ["environment", "heating", "sensors"],
    ],
  );
  assert.deepEqual(
    Array.from(helpers.verticalGroupColumns(groups, 3), column => (
      Array.from(column, group => group.key)
    )),
    [
      ["controls", "actions"],
      ["environment", "energy", "heating"],
      ["safety", "sensors", "diagnostics"],
    ],
  );
});

test("localizes panel labels from Home Assistant's language", () => {
  const {helpers} = setup();
  assert.equal(helpers.languageFor({locale:{language:"en-GB"}}), "en-GB");
  assert.equal(helpers.languageFor({language:"fr-FR"}), "fr");
  assert.equal(helpers.languageFor({language:"de-DE"}), "de");
  assert.equal(helpers.localize("panel.needs_attention", {language:"en-GB"}), "Needs attention");
  assert.equal(helpers.localize("panel.at_a_glance", {language:"fr"}), "Vue d’ensemble");
  assert.equal(helpers.localize("panel.at_a_glance", {language:"es"}), "At a glance");
  const nativeKeys = {
    "common.close":"ui.card.cover.close_cover",
    "common.cancel":"ui.common.cancel",
    "common.details":"ui.dialogs.more_info_control.details",
    "common.loading":"ui.init.loading",
    "common.no_history":"ui.components.history_charts.no_history_found",
    "common.not_loaded":"ui.panel.config.integrations.integration.not_loaded",
    "common.now":"ui.panel.energy.title.now",
    "common.next":"ui.common.next",
    "common.open":"ui.card.cover.open_cover",
    "common.previous":"ui.common.previous",
    "common.refresh":"ui.common.refresh",
    "common.retry":"ui.panel.app.retry",
    "common.run":"ui.card.service.run",
    "common.save":"ui.common.save",
    "common.stop":"ui.card.cover.stop_cover",
    "common.turn_off":"ui.card.common.turn_off",
    "common.turn_on":"ui.card.common.turn_on",
    "panel.device_one":"ui.panel.config.devices.type.device_heading",
    "panel.device_other":"ui.panel.config.devices.caption",
    "panel.device_configuration":"ui.panel.config.devices.caption",
    "panel.download_diagnostics":"ui.panel.config.devices.download_diagnostics",
    "panel.entities":"ui.panel.config.devices.entities.entities",
    "panel.last_24_hours":"ui.components.date-range-picker.ranges.now-24h",
    "panel.needs_attention":"ui.panel.config.integrations.integration_page.attention_entries",
    "panel.unavailable":"state.default.unavailable",
    "panel.unassigned":"ui.panel.config.automation.editor.unassigned",
  };
  const nativeHass = {language:"fr", localize:key => `native:${key}`};
  for (const [key, nativeKey] of Object.entries(nativeKeys)) {
    assert.equal(helpers.localize(key, nativeHass), `native:${nativeKey}`);
  }
});

test("uses Home Assistant's native entity name and state formatters", () => {
  const {Panel, helpers} = setup();
  const entity = state("sensor.boiler", 12.5, {friendly_name:"Fallback boiler"});
  let nameType;
  const hass = {
    formatEntityName:(_state, type) => {
      nameType = type;
      return "Native boiler name";
    },
    formatEntityState:stateObject => `Native ${stateObject.state}`,
  };
  assert.equal(
    helpers.entityName(entity, {entity_id:entity.entity_id}, hass),
    "Native boiler name",
  );
  assert.equal(nameType.type, "entity");
  assert.equal(
    helpers.entityName(entity, {entity_id:entity.entity_id, original_name:"Boiler output"}),
    "Boiler output",
  );
  const panel = new Panel();
  panel._hass = {...hass, states:{[entity.entity_id]:entity}};
  assert.equal(panel._formatState(entity), "Native 12.5");
  assert.equal(panel._formatHistoryValue(entity, 10.126), "Native 10.13");

  const icon = {dataset:{stateIcon:entity.entity_id}};
  const display = {dataset:{stateDisplay:entity.entity_id}};
  panel.shadowRoot.querySelectorAll = selector => (
    selector === "[data-state-icon]" ? [icon] : [display]
  );
  panel._hydrateNativeEntityElements();
  assert.equal(icon.stateObj, entity);
  assert.equal(icon.stateColor, true);
  assert.equal(display.stateObj, entity);
  assert.equal(display.hass, panel._hass);
});

test("builds bounded chart geometry for live recorder data", () => {
  const {helpers} = setup();
  const graph = helpers.chartPoints([{value:10}, {value:20}, {value:15}]);
  assert.equal(graph.min, 10);
  assert.equal(graph.max, 20);
  assert.match(graph.points, /^0\.0,81\.0 150\.0,5\.0 300\.0,43\.0$/);
  assert.equal(helpers.chartPoints([]).points, "");
  assert.equal(helpers.chartPoints([]).min, null);
  assert.equal(helpers.chartPoints([]).max, null);
});

test("keeps fixed hub capability values out of history charts", () => {
  const {helpers} = setup();
  const capacity = state("sensor.maximum_boiler_capacity", 30, {
    friendly_name:"Wiser HeatHub Maximum boiler capacity",
    device_class:"power",
  });
  const output = state("sensor.estimated_boiler_output", 12, {
    friendly_name:"Wiser HeatHub Estimated boiler output",
    device_class:"power",
  });
  assert.equal(helpers.chartable({entity_id:capacity.entity_id}, capacity), false);
  assert.equal(helpers.chartable({entity_id:output.entity_id}, output), true);
});

test("does not report an unpressed Home Assistant button as unavailable", () => {
  const {helpers} = setup();
  assert.equal(helpers.unavailable(state("button.boost_all", "unknown")), false);
  assert.equal(helpers.unavailable(state("sensor.offline", "unavailable")), true);
  assert.equal(helpers.unavailable(undefined), true);
});

test("discovers device entities and groups them by Wiser room", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  const requests = [];
  panel._hass = {
    states:{
      "sensor.temperature":state("sensor.temperature", 20, {device_class:"temperature"}),
      "sensor.disabled":state("sensor.disabled", 10),
      "sensor.child":state("sensor.child", 19, {device_class:"temperature"}),
      "sensor.room_offline":state("sensor.room_offline", "unavailable", {friendly_name:"Room sensor"}),
      "sensor.other":state("sensor.other", 5),
    },
    callWS:async ({type}) => {
      requests.push(type);
      return ({
        "config/entity_registry/list":[
          {entity_id:"sensor.temperature", platform:"wiser", config_entry_id:"hub-a", device_id:"device-a"},
          {entity_id:"sensor.disabled", platform:"wiser", config_entry_id:"hub-a", device_id:"device-a", disabled_by:"integration"},
          {entity_id:"sensor.child", platform:"wiser", config_entry_id:"hub-a", device_id:"device-child"},
          {entity_id:"sensor.room_offline", platform:"wiser", config_entry_id:"hub-a", device_id:"room-a"},
          {entity_id:"sensor.other", platform:"wiser", config_entry_id:"hub-b", device_id:"device-b"},
          {entity_id:"sensor.foreign", platform:"other", config_entry_id:"hub-a"},
        ],
        "config/device_registry/list":[
          {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
          {id:"device-child", config_entries:["hub-a"], via_device_id:"device-a", area_id:"living", model:"Smart plug"},
          {id:"room-a", config_entries:["hub-a"], via_device_id:"device-a", area_id:"living", identifiers:[["wiser", "Home room 7"]], model:"Room"},
        ],
      })[type];
    },
  };
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._hass.areas = {living:{area_id:"living", name:"Living room"}};
  panel._loadHistory = () => {};
  await panel._discover();
  assert.deepEqual(requests.sort(), [
    "config/device_registry/list",
    "config/entity_registry/list",
  ]);
  assert.deepEqual(Array.from(panel._hubEntries(), entry => entry.entity_id), ["sensor.child", "sensor.room_offline"]);
  assert.equal(panel._hubEntries(true).length, 2);
  assert.equal(panel._hubDevices().length, 1);
  assert.equal(panel._integrationDevices().length, 3);
  assert.equal(panel._roomDevices().length, 1);
  const summary = panel._summary();
  assert.equal(summary.devices.length, 2);
  assert.equal(summary.disabledDevices.length, 0);
  assert.equal(summary.rooms.length, 1);
  assert.equal(summary.enabled.length, 2);
  assert.equal(summary.disabled.length, 0);
  assert.equal(summary.offline.length, 1);
  assert.equal(summary.offline[0].entry.entity_id, "sensor.room_offline");
});

test("reads the hub hardware generation from entity attributes", () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._hubEntries = () => [
    {entity_id:"sensor.hub_signal"},
    {entity_id:"sensor.other"},
  ];
  panel._hass = {states:{
    "sensor.hub_signal":state("sensor.hub_signal", 80, {hardware_generation:2}),
    "sensor.other":state("sensor.other", 1, {hardware_generation:"unknown"}),
  }};

  assert.equal(panel._hubGeneration(), 2);
  panel._hass.states["sensor.hub_signal"].attributes.hardware_generation = 0;
  assert.equal(panel._hubGeneration(), null);
});

test("discovers when panel configuration arrives before Home Assistant", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  const requests = [];
  panel._loadHistory = () => {};
  panel.panel = {config:{hubs:["Home"], hub_ids:{Home:"hub-a"}}};
  assert.equal(requests.length, 0);

  panel.hass = {
    states:{},
    callWS:async message => {
      requests.push(message.type);
      return [];
    },
  };
  while (panel._discovering) await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(requests.sort(), [
    "config/device_registry/list",
    "config/entity_registry/list",
  ]);
  panel.panel = {config:{hubs:["Home"], hub_ids:{Home:"hub-a"}}};
  assert.equal(requests.length, 2);
});

test("ignores Home Assistant updates unrelated to the selected hub", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const hubState = state("sensor.hub_temperature", 20, {device_class:"temperature"});
  const previous = {
    states:{
      [hubState.entity_id]:hubState,
      "sensor.unrelated":state("sensor.unrelated", 1),
    },
  };
  panel._hass = previous;
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._entries = [
    {entity_id:hubState.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-a"},
  ];
  panel._devices = [
    {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
  ];
  let renders = 0;
  panel._renderSoon = () => { renders += 1; };

  panel.hass = {
    ...previous,
    states:{...previous.states, "sensor.unrelated":state("sensor.unrelated", 2)},
  };

  assert.equal(renders, 0);
});

test("refreshes discovery when Home Assistant registries change", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const entities = {};
  const devices = {};
  panel._hass = {states:{}, entities, devices};
  let forced;
  panel._discover = force => { forced = force; };
  panel._renderSoon = () => assert.fail("registry changes should rediscover before rendering");

  panel.hass = {states:{}, entities:{...entities}, devices};

  assert.equal(forced, true);
});

test("ignores hub states because this panel is scoped to other devices", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const hubState = state("sensor.hub_temperature", 20, {device_class:"temperature"});
  const previous = {states:{[hubState.entity_id]:hubState}};
  panel._hass = previous;
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._entries = [
    {entity_id:hubState.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-a"},
  ];
  panel._devices = [
    {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
  ];
  let renders = 0;
  panel._renderSoon = () => { renders += 1; };

  panel.hass = {
    ...previous,
    states:{...previous.states, [hubState.entity_id]:state(hubState.entity_id, 21, hubState.attributes)},
  };

  assert.equal(renders, 0);
});

test("renders when a child device attention state changes", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const childState = state("switch.smart_plug", "off");
  const previous = {states:{[childState.entity_id]:childState}};
  panel._hass = previous;
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._entries = [
    {entity_id:childState.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-child"},
  ];
  panel._devices = [
    {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
    {id:"device-child", config_entries:["hub-a"], via_device_id:"device-a", model:"Smart plug"},
  ];
  let renders = 0;
  panel._renderSoon = () => { renders += 1; };

  panel.hass = {
    ...previous,
    states:{...previous.states, [childState.entity_id]:state(childState.entity_id, "unavailable")},
  };

  assert.equal(renders, 1);
});

test("switches hub tabs with standard keyboard navigation", () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._config = {hubs:["Home", "Workshop", "Office"]};
  panel._hub = "Home";
  panel._query = "temperature";
  let histories = 0;
  let renders = 0;
  panel._loadHistory = () => { histories += 1; };
  panel._renderSoon = () => { renders += 1; };
  let prevented = false;
  const tab = {dataset:{action:"hub", hub:"Home"}};

  panel._keydown({
    key:"ArrowLeft",
    target:{closest:() => tab},
    preventDefault:() => { prevented = true; },
  });

  assert.equal(panel._hub, "Office");
  assert.equal(panel._query, "");
  assert.equal(panel._pendingHubFocus, "Office");
  assert.equal(histories, 1);
  assert.equal(renders, 1);
  assert.equal(prevented, true);
});

test("toggles attention details from the summary", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  let focusOptions;
  let scrollOptions;
  const details = {
    hidden:true,
    focus:options => { focusOptions = options; },
    scrollIntoView:options => { scrollOptions = options; },
  };
  panel.shadowRoot.querySelector = selector => selector === "#attention-details" ? details : null;
  const attributes = {};
  const target = {
    dataset:{action:"attention"},
    setAttribute:(name, value) => { attributes[name] = value; },
  };

  await panel._click({target:{closest:() => target}});

  assert.equal(details.hidden, false);
  assert.equal(attributes["aria-expanded"], "true");
  assert.equal(focusOptions.preventScroll, true);
  assert.equal(scrollOptions.behavior, "smooth");
  assert.equal(scrollOptions.block, "nearest");

  await panel._click({target:{closest:() => target}});

  assert.equal(details.hidden, true);
  assert.equal(attributes["aria-expanded"], "false");
});

test("uses the config-entry diagnostic exposed on a Wiser room device page", async () => {
  const {Panel, context} = setup();
  const panel = new Panel();
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._activeRoom = () => ({roomDeviceId:"room-a"});
  const requests = [];
  panel._hass = {
    callWS:async message => {
      requests.push(message);
      if (message.type === "diagnostics/get") {
        return {domain:"wiser", handlers:{config_entry:true, device:false}};
      }
      return {path:"/signed-diagnostics"};
    },
  };
  let clicked = 0;
  let removed = 0;
  let link;
  context.document = {
    createElement:tag => {
      assert.equal(tag, "a");
      link = {
        click:() => { clicked += 1; },
        remove:() => { removed += 1; },
      };
      return link;
    },
  };
  let renders = 0;
  panel._renderSoon = () => { renders += 1; };

  await panel._downloadDiagnostics();

  assert.deepEqual(JSON.parse(JSON.stringify(requests)), [
    {type:"diagnostics/get", domain:"wiser"},
    {type:"auth/sign_path", path:"/api/diagnostics/config_entry/hub-a"},
  ]);
  assert.equal(link.href, "/signed-diagnostics");
  assert.equal(link.download, "");
  assert.equal(link.rel, "noopener");
  assert.equal(clicked, 1);
  assert.equal(removed, 1);
  assert.equal(renders, 2);
  assert.equal(panel._diagnosticsBusy, false);
});

test("uses device diagnostics when the Wiser integration exposes them", async () => {
  const {Panel, context} = setup();
  const panel = new Panel();
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._activeRoom = () => ({roomDeviceId:"room-a"});
  const requests = [];
  panel._hass = {callWS:async message => {
    requests.push(message);
    return message.type === "diagnostics/get"
      ? {domain:"wiser", handlers:{config_entry:true, device:true}}
      : {path:"/signed-device-diagnostics"};
  }};
  context.document = {createElement:() => ({click:() => {}, remove:() => {}})};
  panel._renderSoon = () => {};

  await panel._downloadDiagnostics();

  assert.deepEqual(JSON.parse(JSON.stringify(requests.at(-1))), {
    type:"auth/sign_path",
    path:"/api/diagnostics/config_entry/hub-a/device/room-a",
  });
});

test("does not request device diagnostics for the unassigned room", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._activeRoom = () => ({roomDeviceId:null});
  let requested = false;
  panel._hass = {callWS:async () => { requested = true; }};

  await panel._downloadDiagnostics();

  assert.equal(requested, false);
});

test("shows switch changes immediately while Home Assistant confirms the service", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  let release;
  let calls = 0;
  panel._hass = {
    states:{"switch.plug":state("switch.plug", "off")},
    callService:() => {
      calls += 1;
      return new Promise(resolve => { release = resolve; });
    },
  };
  panel._renderSoon = () => {};
  const target = {dataset:{action:"service", domain:"switch", service:"turn_on", entity:"switch.plug"}};
  const request = panel._click({target:{closest:() => target}});
  assert.equal(panel._displayState("switch.plug").state, "on");
  assert.equal(panel._busy.has("switch.plug"), true);
  assert.match(
    panel._control({entity_id:"switch.plug"}, panel._hass.states["switch.plug"]),
    /disabled aria-busy="true"/,
  );
  await panel._click({target:{closest:() => target}});
  assert.equal(calls, 1);
  release();
  await request;
  assert.equal(panel._busy.has("switch.plug"), false);
});

test("clears a stale error after a successful service action", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._error = "Previous failure";
  panel._hass = {callService:async () => {}};
  let renders = 0;
  panel._renderSoon = () => { renders += 1; };
  const target = {
    dataset:{action:"service", domain:"button", service:"press", entity:"button.identify"},
  };

  await panel._click({target:{closest:() => target}});

  assert.equal(panel._error, "");
  assert.equal(renders, 2);
});

test("clears a stale error after a successful value update", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._error = "Previous failure";
  panel._hass = {callService:async () => {}};
  panel._renderSoon = () => {};

  await panel._change({
    target:{dataset:{action:"select", entity:"select.mode"}, value:"Auto"},
  });

  assert.equal(panel._error, "");
});

test("applies per-hub section and entity visibility settings", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const temperature = state("sensor.temperature", 20, {device_class:"temperature"});
  const output = state("switch.output", "off");
  panel._hass = {states:{[temperature.entity_id]:temperature, [output.entity_id]:output}};
  panel._config = {
    hubs:["Home"],
    hub_ids:{Home:"hub-a"},
    card_configs:{Home:{hidden_sections:["history", "environment"], hidden_entities:[output.entity_id]}},
  };
  panel._hub = "Home";
  panel._entries = [
    {entity_id:temperature.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-child"},
    {entity_id:output.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-child"},
  ];
  panel._devices = [
    {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
    {id:"device-child", config_entries:["hub-a"], via_device_id:"device-a", model:"Smart plug"},
  ];

  assert.deepEqual(Array.from(panel._visibleEntities(), item => item.entry.entity_id), [temperature.entity_id]);
  assert.equal(panel._charts(), "");
  assert.match(panel._groups([{entry:panel._entries[1], state:output}]), /Smart plug/);
  assert.doesNotMatch(
    panel._entityRow({entry:panel._entries[0], state:temperature}),
    /<small>sensor\.temperature<\/small>/,
  );
  panel._config.card_configs.Home.show_entity_ids = true;
  assert.match(
    panel._entityRow({entry:panel._entries[0], state:temperature}),
    /<small>sensor\.temperature<\/small>/,
  );
});

test("saves visual visibility settings through the shared panel API", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  let request;
  panel._hass = {callWS:async message => { request = message; }};
  panel._config = {
    panel_id:"registry-panel",
    hubs:["Home", "Workshop"],
    card_configs:{Home:{existing:true}, Workshop:{layout:"compact"}},
  };
  panel._hub = "Home";
  panel._editorOpen = true;
  panel._editorHub = "Workshop";
  panel._editorRooms = {Workshop:null};
  panel._editorDrafts = {
    Home:{
      hidden_sections:["controls"],
      hidden_devices:["device-hidden"],
      hidden_entities:["sensor.hidden"],
      show_entity_ids:true,
      section_flow:"vertical",
    },
    Workshop:{hidden_sections:["history"], hidden_devices:[], hidden_entities:[], show_entity_ids:false},
  };
  panel._loadHistory = () => {};
  panel._renderSoon = () => {};

  await panel._saveEditor();

  assert.deepEqual(JSON.parse(JSON.stringify(request)), {
    type:"wiser/panel/configure",
    panel_id:"registry-panel",
    configs:{
      Home:{
        existing:true,
        hidden_devices:["device-hidden"],
        hidden_entities:["sensor.hidden"],
        show_entity_ids:true,
        section_flow:"vertical",
      },
      Workshop:{layout:"compact", hidden_sections:["history"]},
    },
  });
  assert.equal(panel._config.card_configs.Home.existing, true);
  assert.equal(panel._config.card_configs.Workshop.layout, "compact");
  assert.equal(panel._hub, "Workshop");
  assert.equal(panel._editorOpen, false);
  assert.equal(panel._editorDrafts, null);
});

test("opens the editor at the beginning of its hub and room tabs", () => {
  const {Panel} = setup();
  const panel = new Panel();
  panel._hass = {user:{is_admin:true}};
  panel._config = {
    panel_id:"registry-panel",
    hubs:["Home", "Workshop"],
    card_configs:{Home:{}, Workshop:{}},
  };
  panel._hub = "Home";
  panel._rooms = hub => [{key:`${hub} room`}];
  panel._configurableDevices = () => [];
  panel._renderEditor = () => {};
  panel._tabScrollPositions.set("main-rooms:Home", 120);
  panel._tabScrollPositions.set("editor-hubs", 80);
  panel._tabScrollPositions.set("editor-rooms:Home", 160);
  panel._tabScrollPositions.set("editor-rooms:Workshop", 240);

  panel._openEditor();

  assert.equal(panel._tabScrollPositions.get("main-rooms:Home"), 120);
  assert.equal(panel._tabScrollPositions.has("editor-hubs"), false);
  assert.equal(panel._tabScrollPositions.has("editor-rooms:Home"), false);
  assert.equal(panel._tabScrollPositions.has("editor-rooms:Workshop"), false);
  assert.equal(panel._editorRoom, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(panel._editorRooms)), {
    Home:"Home room",
    Workshop:"Workshop room",
  });
});

test("saves device ordering and removes legacy entity-section ordering", async () => {
  const {Panel} = setup();
  const panel = new Panel();
  let request;
  panel._hass = {callWS:async message => { request = message; }};
  panel._config = {
    panel_id:"registry-panel",
    hubs:["Home"],
    card_configs:{Home:{section_order:["controls", "sensors"]}},
  };
  panel._hub = "Home";
  panel._editorOpen = true;
  panel._editorHub = "Home";
  panel._editorRooms = {Home:null};
  panel._editorDrafts = {Home:{
    hidden_sections:[], hidden_devices:[], hidden_entities:[], show_entity_ids:false,
    section_flow:"horizontal", device_order:["plug", "stat"],
  }};
  panel._configurableDevices = () => [
    {device:{id:"stat"}, items:[]},
    {device:{id:"plug"}, items:[]},
  ];
  panel._loadHistory = () => {};
  panel._renderSoon = () => {};

  await panel._saveEditor();

  assert.deepEqual(JSON.parse(JSON.stringify(request.configs.Home)), {
    device_order:["plug", "stat"],
  });
});

test("reorders room devices while preserving positions belonging to other rooms", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const panels = ["kitchen-room", "kitchen-stat"].map(device => ({dataset:{device}}));
  const container = {
    dataset:{hub:"Home"},
    querySelectorAll:() => panels,
    append(panel) {
      panels.splice(panels.indexOf(panel), 1);
      panels.push(panel);
    },
  };
  panel.shadowRoot.querySelector = selector => selector === "#config-dialog"
    ? {querySelectorAll:() => [container]}
    : null;
  panel._editorDrafts = {Home:{
    device_order:["kitchen-room", "office-room", "kitchen-stat", "office-stat"],
  }};
  panel._configurableDevices = () => [
    "kitchen-room", "office-room", "kitchen-stat", "office-stat",
  ].map(id => ({device:{id}}));

  panel._applyEditorDeviceOrder("Home", ["kitchen-stat", "kitchen-room"]);

  assert.deepEqual(
    Array.from(panel._editorDrafts.Home.device_order),
    ["kitchen-stat", "office-room", "kitchen-room", "office-stat"],
  );
  assert.deepEqual(panels.map(panel => panel.dataset.device), ["kitchen-stat", "kitchen-room"]);
});

test("restores the active hub when Home Assistant recreates the panel after saving", () => {
  const {Panel, context} = setup();
  const values = new Map();
  context.window.sessionStorage = {
    getItem:key => values.get(key) ?? null,
    setItem:(key, value) => values.set(key, value),
  };
  const config = {
    panel_id:"registry-panel",
    hubs:["Home", "Workshop"],
    hub_ids:{Home:"hub-a", Workshop:"hub-b"},
  };
  const first = new Panel();
  first.panel = {config};
  first._loadHistory = () => {};
  first._renderSoon = () => {};
  first._selectHub("Workshop");

  const replacement = new Panel();
  replacement.panel = {config};

  assert.equal(replacement._hub, "Workshop");
});

test("remembers the selected room separately for each hub", () => {
  const {Panel, context} = setup();
  const values = new Map();
  context.window.sessionStorage = {
    getItem:key => values.get(key) ?? null,
    setItem:(key, value) => values.set(key, value),
  };
  const panel = new Panel();
  panel._config = {panel_id:"registry-panel", hubs:["Home", "Workshop"]};
  panel._hub = "Home";
  panel._rooms = (hub = panel._hub) => hub === "Home"
    ? [{key:"kitchen"}, {key:"living"}]
    : [{key:"office"}, {key:"studio"}];
  panel._loadHistory = () => {};
  panel._renderSoon = () => {};

  panel._selectRoom("kitchen");
  panel._selectHub("Workshop");
  panel._selectRoom("studio");
  panel._selectHub("Home");
  assert.equal(panel._room, "kitchen");

  panel._selectHub("Workshop");
  assert.equal(panel._room, "studio");
});

test("builds configuration controls from registry devices and their entities", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const temperature = state("sensor.living_temperature", 20, {friendly_name:"Temperature"});
  const battery = state("sensor.living_battery", 80, {friendly_name:"Battery"});
  panel._hass = {states:{
    [temperature.entity_id]:temperature,
    [battery.entity_id]:battery,
  }};
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}, card_configs:{Home:{}}};
  panel._hub = "Home";
  panel._devices = [
    {id:"hub", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
    {id:"stat", config_entries:["hub-a"], via_device_id:"hub", name:"Living thermostat", model:"RoomStat"},
    {id:"plug", config_entries:["hub-a"], via_device_id:"hub", name:"Smart plug", model:"SmartPlug"},
  ];
  panel._entries = [
    {entity_id:temperature.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"stat"},
    {entity_id:battery.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"stat"},
  ];
  panel._editorDrafts = {Home:{
    hidden_sections:[],
    hidden_devices:["plug"],
    hidden_entities:[], show_entity_ids:false, section_flow:"horizontal",
  }};
  panel._editorHub = "Home";

  const markup = panel._editorHubMarkup("Home", 0);
  assert.match(markup, /class="editor-hub-tabs editor-room-tabs"/);
  assert.match(markup, /data-action="editor-room"[\s\S]*>Unassigned<\/button>/);
  assert.match(markup, /data-action="visibility-device"[\s\S]*data-value="stat"/);
  assert.match(markup, /data-action="visibility-device"[\s\S]*data-value="plug"/);
  assert.doesNotMatch(markup, /section-visibility-panel/);
  assert.match(markup, /class="entity-visibility-section device-visibility-section"[\s\S]*data-device="stat"/);
  assert.match(markup, /class="entity-visibility-section device-visibility-section"[\s\S]*data-device="plug"/);
  assert.equal((markup.match(/class="device-section-drag-handle"/g) || []).length, 2);
  assert.equal((markup.match(/class="entity-section-icon" icon="mdi:devices"/g) || []).length, 2);
  assert.match(markup, /Living thermostat/);
  assert.match(markup, /Smart plug/);
  assert.match(markup, /sensor\.living_temperature/);
  assert.match(markup, /sensor\.living_battery/);
  assert.match(markup, /No enabled entities are available for this device/);
  assert.match(markup, /ha-expansion-panel/);
  assert.doesNotMatch(markup, /data-action="editor-device"/);
});

test("adds accessible labels to search and history charts", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const temperature = state("sensor.device_temperature", 20, {
    device_class:"temperature",
    friendly_name:"Device temperature",
  });
  panel._hass = {states:{[temperature.entity_id]:temperature}};
  panel._config = {hubs:["Home"], hub_ids:{Home:"hub-a"}};
  panel._hub = "Home";
  panel._entries = [
    {entity_id:temperature.entity_id, platform:"wiser", config_entry_id:"hub-a", device_id:"device-child"},
  ];
  panel._devices = [
    {id:"device-a", config_entries:["hub-a"], manufacturer:"Drayton", model:"HubR"},
    {id:"device-child", config_entries:["hub-a"], via_device_id:"device-a", model:"RoomStat"},
  ];
  const charts = panel._charts();
  assert.match(charts, /role="img"/);
  assert.match(charts, /aria-label="24-hour history for Device temperature"/);
  assert.ok(charts.indexOf("</summary>") < charts.indexOf('class="refresh"'));
  assert.match(charts, /class="refresh"[\s\S]*aria-label="Refresh charts"/);

  panel._visibleEntities = () => [];
  panel._summary = () => ({devices:[], disabledDevices:[], rooms:[], enabled:[], disabled:[], offline:[], batteries:[]});
  panel._groups = () => "";
  panel._charts = () => "";
  panel._render();
  assert.match(
    panel.shadowRoot.innerHTML,
    /id="search"[\s\S]*aria-label="Find a device control or sensor…"/,
  );
  assert.match(
    panel._control(
      {entity_id:"number.target_temperature"},
      state("number.target_temperature", 20, {friendly_name:"Target temperature", min:5, max:30}),
    ),
    /aria-label="Target temperature"/,
  );
});

test("allows rendering to resume after the panel reconnects", () => {
  const {Panel, context} = setup();
  const panel = new Panel();
  let cancelled;
  context.cancelAnimationFrame = frame => { cancelled = frame; };
  panel._renderFrame = 42;

  panel.disconnectedCallback();

  assert.equal(cancelled, 42);
  assert.equal(panel._renderFrame, 0);
});

test("restores scroll only after collapsed sections regain their state", () => {
  const {Panel} = setup();
  const panel = new Panel();
  const operations = [];
  let rendered = false;
  let scrollTop = 640;
  const nextGroup = {
    dataset:{group:"device:child"},
    _open:true,
    set open(value) { this._open = value; operations.push(`group:${value}`); },
    get open() { return this._open; },
  };
  const host = {
    get scrollTop() { return scrollTop; },
    set scrollTop(value) { scrollTop = value; operations.push(`scroll:${value}`); },
  };
  Object.defineProperty(panel.shadowRoot, "innerHTML", {
    get:() => "",
    set:() => { rendered = true; },
  });
  panel.shadowRoot.host = host;
  panel.shadowRoot.activeElement = null;
  panel.shadowRoot.querySelector = () => null;
  panel.shadowRoot.querySelectorAll = selector => {
    if (selector === "details.entity-group") return rendered ? [nextGroup] : [];
    return [];
  };
  panel._hass = {states:{}};
  panel._config = {hubs:["Home"]};
  panel._hub = "Home";
  panel._sectionStates.set("Home\u0000none\u0000none", {closedGroups:new Set(["device:child"]), chartsOpen:true});
  panel._visibleEntities = () => [];
  panel._summary = () => ({devices:[], disabledDevices:[], rooms:[], enabled:[], disabled:[], offline:[], batteries:[]});
  panel._hubDevice = () => null;
  panel._groups = () => "";
  panel._charts = () => "";
  panel._hydrateNativeEntityElements = () => {};

  panel._render();

  assert.deepEqual(operations, ["group:false", "scroll:640"]);
});

test("persists collapsed sections per panel and hub", () => {
  const {Panel, context} = setup();
  const values = new Map();
  context.window.localStorage = {
    getItem:key => values.get(key) ?? null,
    setItem:(key, value) => values.set(key, value),
  };
  const first = new Panel();
  first._config = {panel_id:"panel-a", hubs:["Home", "Workshop"]};
  first._hub = "Home";
  const home = first._sectionState("Home");
  home.closedGroups.add("diagnostics");
  home.chartsOpen = false;
  first._persistSectionState("Home");

  const restored = new Panel();
  restored._config = {panel_id:"panel-a", hubs:["Home", "Workshop"]};
  const restoredHome = restored._sectionState("Home");
  const restoredWorkshop = restored._sectionState("Workshop");

  assert.deepEqual(Array.from(restoredHome.closedGroups), ["diagnostics"]);
  assert.equal(restoredHome.chartsOpen, false);
  assert.deepEqual(Array.from(restoredWorkshop.closedGroups), []);
  assert.equal(restoredWorkshop.chartsOpen, true);
});

test("does not rewrite unchanged collapsed state during normal renders", () => {
  const {Panel, context} = setup();
  const panel = new Panel();
  let writes = 0;
  context.window.localStorage = {
    getItem:() => null,
    setItem:() => { writes += 1; },
  };
  panel._config = {panel_id:"panel-a", hubs:["Home"]};
  panel._hub = "Home";
  const group = {dataset:{group:"controls"}, open:true};
  const charts = {open:true};
  const content = {
    dataset:{hub:"Home"},
    querySelectorAll:() => [group],
    querySelector:selector => selector === "details.charts-section" ? charts : null,
  };
  panel.shadowRoot.querySelector = selector => selector === "#hub-panel-content" ? content : null;

  panel._captureSectionState();
  assert.equal(writes, 0);
  group.open = false;
  panel._captureSectionState();
  assert.equal(writes, 1);
});
