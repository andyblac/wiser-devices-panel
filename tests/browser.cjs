const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1100, height: 720 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setContent(`<!doctype html>
      <style>html,body{height:100%;margin:0} wiser-devices-panel{display:block;height:100%}</style>
      <wiser-devices-panel></wiser-devices-panel>`);
    await page.addScriptTag({
      path: path.join(root, "dist/wiser-devices-panel.js"),
    });
    await page.evaluate(() => {
      for (const name of ["ha-icon", "ha-state-icon", "state-display"]) {
        if (!customElements.get(name))
          customElements.define(name, class extends HTMLElement {});
      }
      const makeState = (entity_id, state, friendly_name, attributes = {}) => ({
        entity_id,
        state: String(state),
        attributes: { friendly_name, ...attributes },
        last_changed: "2026-10-07T08:00:00Z",
      });
      const states = Object.fromEntries(
        [
          makeState("sensor.hub_signal", 100, "Hub signal", {
            device_class: "signal_strength",
          }),
          makeState("climate.living_room", "heat", "Living room heating"),
          makeState("sensor.living_temperature", 20.5, "Living temperature", {
            device_class: "temperature",
          }),
          makeState("switch.living_plug", "off", "Living plug"),
          makeState("sensor.kitchen_temperature", 19, "Kitchen temperature", {
            device_class: "temperature",
          }),
          makeState("sensor.unassigned_battery", 15, "Spare valve battery", {
            device_class: "battery",
          }),
          makeState("sensor.office_temperature", 21, "Office temperature", {
            device_class: "temperature",
          }),
        ].map((item) => [item.entity_id, item]),
      );
      const entries = [
        ["sensor.hub_signal", "hub-home", "home-hub"],
        ["climate.living_room", "hub-home", "room-living"],
        ["sensor.living_temperature", "hub-home", "stat-living"],
        ["switch.living_plug", "hub-home", "plug-living"],
        ["sensor.kitchen_temperature", "hub-home", "sensor-kitchen"],
        ["sensor.unassigned_battery", "hub-home", "spare-valve"],
        ["sensor.office_temperature", "hub-office", "stat-office"],
      ].map(([entity_id, config_entry_id, device_id]) => ({
        entity_id,
        config_entry_id,
        device_id,
        platform: "wiser",
      }));
      const devices = [
        {
          id: "home-hub",
          config_entries: ["hub-home"],
          manufacturer: "Drayton",
          model: "HubR",
        },
        {
          id: "room-living",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          area_id: "living",
          name: "Wiser Room",
          model: "Room",
          identifiers: [["wiser", "Home room 1"]],
        },
        {
          id: "stat-living",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          area_id: "living",
          name: "Living thermostat",
          model: "RoomStat",
        },
        {
          id: "plug-living",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          area_id: "living",
          name: "Living smart plug",
          model: "SmartPlug",
        },
        {
          id: "room-kitchen",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          area_id: "kitchen",
          name: "Wiser Room",
          model: "Room",
          identifiers: [["wiser", "Home room 2"]],
        },
        {
          id: "sensor-kitchen",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          area_id: "kitchen",
          name: "Kitchen sensor",
          model: "TemperatureHumiditySensor",
        },
        {
          id: "spare-valve",
          config_entries: ["hub-home"],
          via_device_id: "home-hub",
          name: "Spare valve",
          model: "iTRV",
        },
        {
          id: "office-hub",
          config_entries: ["hub-office"],
          manufacturer: "Drayton",
          model: "HubR",
        },
        {
          id: "room-office",
          config_entries: ["hub-office"],
          via_device_id: "office-hub",
          area_id: "office",
          name: "Wiser Room",
          model: "Room",
          identifiers: [["wiser", "Office room 1"]],
        },
        {
          id: "stat-office",
          config_entries: ["hub-office"],
          via_device_id: "office-hub",
          area_id: "office",
          name: "Office thermostat",
          model: "RoomStat",
        },
      ];
      const panel = document.querySelector("wiser-devices-panel");
      panel.hass = {
        language: "en-GB",
        locale: { language: "en-GB" },
        user: { is_admin: true },
        areas: {
          living: { area_id: "living", name: "Living room" },
          kitchen: { area_id: "kitchen", name: "Kitchen" },
          office: { area_id: "office", name: "Office" },
        },
        states,
        formatEntityName: (state) => state.attributes.friendly_name,
        formatEntityState: (state) => state.state,
        callWS: async ({ type }) =>
          ({
            "config/entity_registry/list": entries,
            "config/device_registry/list": devices,
          })[type],
        callApi: async () => [],
        callService: async () => {},
      };
      panel.panel = {
        config: {
          panel_id: "devices-panel",
          hubs: ["Home", "Office"],
          hub_ids: { Home: "hub-home", Office: "hub-office" },
          card_configs: {},
        },
      };
    });

    const panel = page.locator("wiser-devices-panel");
    await panel.locator(".room-tab").first().waitFor();
    assert.equal(
      await panel.locator("#panel-title").textContent(),
      "Wiser devices",
    );
    assert.equal(
      await panel.locator("#menu").getAttribute("aria-label"),
      "Toggle sidebar",
    );
    assert.equal(
      await panel.locator("#hub-tabs").getAttribute("aria-label"),
      "Wiser hubs",
    );
    assert.equal(
      await panel.locator("#settings").getAttribute("aria-label"),
      "Panel settings",
    );
    const homePageWidth = await panel
      .locator(".page")
      .evaluate((element) => element.getBoundingClientRect().width);
    assert.deepEqual(await panel.locator(".hub-tab").allTextContents(), [
      "Home",
      "Office",
    ]);
    assert.deepEqual(await panel.locator(".room-tab").allTextContents(), [
      "Kitchen",
      "Living room",
      "Unassigned",
    ]);
    assert.equal(
      await panel.locator(".room-tab").first().getAttribute("aria-selected"),
      "true",
    );
    assert.match(await panel.locator(".hero h1").textContent(), /Kitchen/);
    assert.deepEqual(
      await panel
        .locator("details.device-group > summary strong")
        .allTextContents(),
      ["Kitchen sensor"],
    );
    const groupingToggle = panel.locator('[data-action="toggle-grouping"]');
    assert.equal(
      await groupingToggle.getAttribute("aria-label"),
      "Group by type",
    );
    await groupingToggle.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelector(".room-tabs")
          ?.getAttribute("aria-label") === "Wiser device types",
    );
    assert.equal(
      await groupingToggle.getAttribute("aria-label"),
      "Group by rooms",
    );
    assert.equal(
      await panel.locator('.room-tab[aria-selected="true"]').textContent(),
      "Room",
    );
    await groupingToggle.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelector(".room-tabs")
          ?.getAttribute("aria-label") === "Wiser rooms",
    );
    assert.equal(
      await groupingToggle.getAttribute("aria-label"),
      "Group by type",
    );
    assert.equal(
      await panel.locator('.room-tab[aria-selected="true"]').textContent(),
      "Kitchen",
    );
    assert.equal(
      await panel.getByText("Hub signal", { exact: true }).count(),
      0,
    );

    await panel.getByRole("tab", { name: "Living room" }).click();
    await panel
      .locator("details.device-group > summary strong", {
        hasText: "Living thermostat",
      })
      .waitFor();
    assert.deepEqual(
      (
        await panel
          .locator("details.device-group > summary strong")
          .allTextContents()
      ).sort(),
      ["Living smart plug", "Living thermostat", "Room"],
    );
    assert.equal(await panel.locator(".entity-row").count(), 3);
    assert.equal(
      await panel
        .getByRole("img", {
          name: /24-hour history for Living thermostat · Living temperature/,
        })
        .count(),
      1,
    );

    const roomTab = panel.getByRole("tab", { name: "Living room" });
    await roomTab.focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelector('.room-tab[data-room="unassigned"]')
          ?.getAttribute("aria-selected") === "true",
    );
    assert.equal(
      await panel
        .getByRole("tab", { name: "Unassigned" })
        .getAttribute("aria-selected"),
      "true",
    );
    assert.match(await panel.locator(".hero h1").textContent(), /Unassigned/);
    assert.match(
      await panel.locator(".alert-card").textContent(),
      /Spare valve battery/,
    );

    await panel.getByRole("tab", { name: "Kitchen" }).click();

    await panel.locator(".hub-tab", { hasText: "Office" }).click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelector('.hub-tab[data-hub="Office"]')
          ?.getAttribute("aria-selected") === "true",
    );
    assert.deepEqual(await panel.locator(".room-tab").allTextContents(), [
      "Office",
    ]);
    assert.deepEqual(
      await panel
        .locator("details.device-group > summary strong")
        .allTextContents(),
      ["Office thermostat"],
    );
    assert.equal(
      await panel
        .locator(".page")
        .evaluate((element) => element.getBoundingClientRect().width),
      homePageWidth,
    );

    await panel.locator(".hub-tab", { hasText: "Home" }).click();
    assert.equal(
      await panel
        .getByRole("tab", { name: "Kitchen" })
        .getAttribute("aria-selected"),
      "true",
    );
    assert.match(await panel.locator(".hero h1").textContent(), /Kitchen/);
    await panel.locator(".hub-tab", { hasText: "Office" }).click();

    const search = panel.getByRole("searchbox", {
      name: "Find a device control or sensor…",
    });
    await search.fill("does not exist");
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelectorAll(".entity-row").length === 0,
    );
    assert.equal(await panel.locator(".entity-row").count(), 0);
    assert.match(
      await panel.locator(".empty").textContent(),
      /No matching Wiser device entities/,
    );

    await panel.evaluate((element) => element._openEditor());
    const editor = panel.locator("#config-dialog");
    assert.equal(
      await editor.getAttribute("header-title"),
      "Office - Panel settings",
    );
    assert.equal(
      await editor.getAttribute("aria-label"),
      "Office - Panel settings",
    );
    assert.equal(await editor.locator('[data-action="editor-hub"]').count(), 0);
    assert.equal(
      await editor.locator('.hub-editor[data-hub="Home"]').count(),
      0,
    );
    assert.equal(
      await editor.locator('.hub-editor[data-hub="Office"]').count(),
      1,
    );
    const editorRoomTabs = editor.locator(
      '.hub-editor[data-hub="Office"] .editor-room-tab',
    );
    assert.deepEqual(await editorRoomTabs.allTextContents(), ["Office"]);
    assert.equal(
      await editorRoomTabs.first().getAttribute("aria-selected"),
      "true",
    );
    assert.equal(
      await editor
        .locator('.hub-editor[data-hub="Office"] .editor-device-tab')
        .count(),
      0,
    );
    assert.equal(
      await editor
        .locator('.hub-editor[data-hub="Office"] .section-visibility-panel')
        .count(),
      0,
    );
    assert.equal(
      await editor
        .locator('.hub-editor[data-hub="Office"] .device-section-drag-handle')
        .count(),
      2,
    );
    const roomHistoryGrouping = editor.locator(
      '.hub-editor[data-hub="Office"] .history-grouping-options',
    );
    assert.deepEqual(
      await roomHistoryGrouping.evaluate((element) =>
        element.buttons.map((button) => button.label),
      ),
      ["Ungrouped", "Device", "Type"],
    );
    assert.equal(
      await roomHistoryGrouping.evaluate((element) => element.active),
      "device",
    );
    const historyRows = editor.locator(
      '.hub-editor[data-hub="Office"] .history-visibility-row',
    );
    assert.ok((await historyRows.count()) > 0);
    const firstHistorySwitch = historyRows
      .first()
      .locator('[data-action="visibility-history-entity"]');
    const firstHistoryEntity =
      await firstHistorySwitch.getAttribute("data-value");
    await firstHistorySwitch.evaluate((element) => {
      element.checked = false;
      element.dispatchEvent(
        new Event("change", { bubbles: true, composed: true }),
      );
    });
    assert.equal(
      await panel.evaluate(
        (element, entityId) =>
          element
            ._editorViewDraft("Office")
            .hidden_history_entities.includes(entityId),
        firstHistoryEntity,
      ),
      true,
    );
    assert.deepEqual(
      (
        await editor
          .locator(
            '.hub-editor[data-hub="Office"] .device-visibility-section .device-config-name',
          )
          .allTextContents()
      ).map((text) => text.replace(/\s+/g, " ").trim()),
      ["Office thermostat RoomStat", "Room Room"],
    );
    assert.match(
      await editor.locator('.hub-editor[data-hub="Office"]').textContent(),
      /Office temperature/,
    );
    const grouping = editor.locator(
      '.hub-editor[data-hub="Office"] .grouping-options',
    );
    assert.equal(await grouping.evaluate((element) => element.active), "room");
    assert.deepEqual(
      await grouping.evaluate((element) =>
        element.buttons.map((button) => button.label),
      ),
      ["Rooms", "Type"],
    );
    assert.equal(
      await grouping.evaluate((element) =>
        Boolean(
          element
            .closest(".grouping-setting")
            ?.compareDocumentPosition(
              element
                .closest(".hub-editor")
                ?.querySelector(".editor-room-tab-scroll"),
            ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
      true,
    );
    await grouping.evaluate((element) =>
      element.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value: "type" },
        }),
      ),
    );
    await page.waitForFunction(() => {
      const root = document.querySelector("wiser-devices-panel")?.shadowRoot;
      return (
        JSON.stringify(
          Array.from(
            root?.querySelectorAll(
              '#config-dialog .hub-editor[data-hub="Office"] .editor-room-tab',
            ) || [],
            (tab) => tab.textContent.trim(),
          ),
        ) === JSON.stringify(["Room", "RoomStat"])
      );
    });
    assert.deepEqual(
      await editor
        .locator('.hub-editor[data-hub="Office"] .editor-room-tab')
        .allTextContents(),
      ["Room", "RoomStat"],
    );
    await editor.getByRole("tab", { name: "RoomStat" }).click();
    const historyGrouping = editor.locator(
      '.hub-editor[data-hub="Office"] .history-grouping-options',
    );
    assert.equal(
      await historyGrouping.evaluate((element) => element.active),
      "type",
    );
    assert.deepEqual(
      await historyGrouping.evaluate((element) =>
        element.buttons.map((button) => button.label),
      ),
      ["Ungrouped", "Room", "Type"],
    );
    await historyGrouping.evaluate((element) =>
      element.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value: "ungrouped" },
        }),
      ),
    );
    assert.equal(
      await editor
        .locator(
          '.hub-editor[data-hub="Office"] .history-visibility-subsection',
        )
        .count(),
      0,
    );
    await editor
      .locator('.hub-editor[data-hub="Office"] .history-grouping-options')
      .evaluate((element) =>
        element.dispatchEvent(
          new CustomEvent("value-changed", {
            detail: { value: "type" },
          }),
        ),
      );
    const historyGroups = editor.locator(
      '.hub-editor[data-hub="Office"] .history-visibility-subsection',
    );
    assert.ok((await historyGroups.count()) > 0);
    assert.equal(
      await historyGroups.locator(".history-group-drag-handle").count(),
      await historyGroups.count(),
    );
    const firstHistoryGroup = historyGroups.first();
    const firstHistoryGroupBody = firstHistoryGroup.locator(
      ".history-visibility-subsection-body",
    );
    assert.equal(await firstHistoryGroupBody.isHidden(), true);
    await firstHistoryGroup.locator("h4 > span").click();
    assert.equal(await firstHistoryGroupBody.isVisible(), true);
    assert.equal(
      await firstHistoryGroup
        .locator(".history-group-collapse")
        .getAttribute("aria-expanded"),
      "true",
    );
    const firstHistoryGroupRows = firstHistoryGroup.locator(
      ".history-visibility-row",
    );
    const groupedEntityIds = await firstHistoryGroupRows.evaluateAll((rows) =>
      rows.map((row) => row.dataset.historyEntity),
    );
    await firstHistoryGroupRows.evaluateAll((rows) => {
      const dataTransfer = new DataTransfer();
      rows[0].querySelector(".history-drag-handle").dispatchEvent(
        new DragEvent("dragstart", {
          bubbles: true,
          composed: true,
          dataTransfer,
        }),
      );
      const target = rows.at(-1);
      const rect = target.getBoundingClientRect();
      target.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          composed: true,
          clientY: rect.bottom,
          dataTransfer,
        }),
      );
      target.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          composed: true,
          clientY: rect.bottom,
          dataTransfer,
        }),
      );
    });
    assert.deepEqual(
      await firstHistoryGroupRows.evaluateAll((rows) =>
        rows.map((row) => row.dataset.historyEntity),
      ),
      [...groupedEntityIds.slice(1), groupedEntityIds[0]],
    );
    await firstHistoryGroup
      .locator('[data-action="visibility-history-group"]')
      .evaluate((element) => {
        element.checked = false;
        element.dispatchEvent(
          new Event("change", { bubbles: true, composed: true }),
        );
      });
    assert.equal(
      await panel.evaluate(
        (element, entityIds) =>
          entityIds.every((entityId) =>
            element
              ._editorViewDraft("Office")
              .hidden_history_entities.includes(entityId),
          ),
        groupedEntityIds,
      ),
      true,
    );
    await firstHistoryGroup
      .locator('[data-action="visibility-history-group"]')
      .evaluate((element) => {
        element.checked = true;
        element.dispatchEvent(
          new Event("change", { bubbles: true, composed: true }),
        );
      });
    await editor
      .locator('.hub-editor[data-hub="Office"] .grouping-options')
      .evaluate((element) =>
        element.dispatchEvent(
          new CustomEvent("value-changed", { detail: { value: "room" } }),
        ),
      );
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelectorAll(
            '#config-dialog .hub-editor[data-hub="Office"] .editor-room-tab',
          ).length === 1,
    );

    await panel.evaluate(async (element) => {
      element._loadHistory = () => {};
      await element._saveEditor();
    });
    assert.equal(
      await panel
        .locator('.hub-tab[data-hub="Office"]')
        .getAttribute("aria-selected"),
      "true",
    );

    await panel.locator('.hub-tab[data-hub="Home"]').click();
    assert.equal(
      await panel
        .locator("#hub-tabs")
        .evaluate((element) => element.parentElement?.tagName),
      "HEADER",
    );
    assert.equal(
      await panel
        .locator("header")
        .evaluate((element) =>
          Math.round(element.getBoundingClientRect().height),
        ),
      64,
    );
    await panel.evaluate((element) => element.setAttribute("nested", ""));
    assert.equal(
      await panel
        .locator("header")
        .evaluate((element) =>
          Math.round(element.getBoundingClientRect().height),
        ),
      56,
    );
    await page.setViewportSize({ width: 280, height: 700 });
    const roomScroller = panel.locator(".main-room-tab-scroll");
    await page.waitForFunction(() => {
      const tabs = document
        .querySelector("wiser-devices-panel")
        ?.shadowRoot.querySelector(".main-room-tab-scroll .room-tabs");
      return tabs && getComputedStyle(tabs).display === "flex";
    });
    await page.waitForFunction(() =>
      document
        .querySelector("wiser-devices-panel")
        ?.shadowRoot.querySelector(".main-room-tab-scroll")
        ?.classList.contains("has-overflow"),
    );
    await roomScroller.locator(".room-tabs").evaluate((element) => {
      element.scrollLeft = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    const nextTabs = roomScroller.locator(".tab-scroll-next");
    assert.equal(await nextTabs.isVisible(), true);
    assert.equal(await nextTabs.isEnabled(), true);
    assert.equal(
      await roomScroller.locator(".tab-scroll-previous").isDisabled(),
      true,
    );
    await nextTabs.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("wiser-devices-panel")
          ?.shadowRoot.querySelector(".room-tabs")?.scrollLeft > 0,
    );
    assert.equal(
      await roomScroller.locator(".tab-scroll-previous").isEnabled(),
      true,
    );

    await panel.evaluate((element) => {
      element._tabScrollPositions.set("editor-rooms:Home", 240);
      element._openEditor();
    });
    await page.waitForFunction(() => {
      const strip = document
        .querySelector("wiser-devices-panel")
        ?.shadowRoot.querySelector(
          '#config-dialog .hub-editor[data-hub="Home"] .editor-room-tabs',
        );
      return strip?.scrollLeft === 0;
    });
    const reopenedRoomTabs = panel.locator(
      '#config-dialog .hub-editor[data-hub="Home"] .editor-room-tabs',
    );
    assert.equal(
      await reopenedRoomTabs.evaluate((element) => element.scrollLeft),
      0,
    );
    assert.equal(
      await reopenedRoomTabs
        .locator('[role="tab"]')
        .first()
        .getAttribute("aria-selected"),
      "true",
    );
    const editorRoomScroller = panel.locator(
      '#config-dialog .hub-editor[data-hub="Home"] .editor-room-tab-scroll',
    );
    await panel.evaluate((element) => {
      const wrapper = element.shadowRoot.querySelector(
        '#config-dialog .hub-editor[data-hub="Home"] .editor-room-tab-scroll',
      );
      // Force overflow independently of the runner's font metrics.
      wrapper.style.width = "160px";
      element._updateTabScrollControl(wrapper);
    });
    await page.waitForFunction(() =>
      document
        .querySelector("wiser-devices-panel")
        ?.shadowRoot.querySelector(
          '#config-dialog .hub-editor[data-hub="Home"] .editor-room-tab-scroll',
        )
        ?.classList.contains("has-overflow"),
    );
    assert.equal(
      await editorRoomScroller
        .locator(".tab-scroll-previous")
        .evaluate((element) => getComputedStyle(element).width),
      "32px",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
