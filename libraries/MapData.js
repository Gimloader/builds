/**
 * @name MapData
 * @description Allows plugins to store and retrieve data from a creative map
 * @author Gimloader Official
 * @version 2.0.0
 * @downloadUrl https://raw.githubusercontent.com/Gimloader/builds/main/libraries/MapData.js
 * @webpage https://gimloader.github.io/libraries/MapData
 * @gamemode 2d
 * @changelog [2.0.0] Redid how state is handled
 * @isLibrary true
 * @signature 0hbzqqufXjoiz6qvX9dwW+rfAbTK6TRSNoFHcd0zCwj7GoEPKW9j7FWgwV4hPJ+ARBDicLurpG6/Vw4HSz7pBw==
 */

// libraries/MapData/src/index.ts
var deviceId = "GimloaderMapDataStore";
var listeners = {};
var state = {};
var stateReady = false;
var gridId = null;
var gridIdReadyRes;
var gridIdReady = new Promise((res) => gridIdReadyRes = res);
api.net.onLoad(() => {
  const codeGrids = api.net.colyseus.state.world.devices.codeGrids;
  let stopItemsRemove;
  let stopItemsAdd;
  let stopListen;
  const stopDeviceRemove = codeGrids.onRemove((_, id) => {
    if (id !== deviceId) return;
    gridId = null;
    gridIdReady = new Promise((res) => gridIdReadyRes = res);
    stopItemsAdd?.();
    stopItemsRemove?.();
    stopListen?.();
  });
  const stopDeviceAdd = codeGrids.onAdd((device, id) => {
    if (id !== deviceId) return;
    gridId = getEarliestGridId();
    if (gridId) {
      stopListen = device.items.get(gridId).listen("json", onJsonChange);
      gridIdReadyRes?.();
    }
    stopItemsRemove = device.items.onRemove((_, id2) => {
      if (id2 !== gridId) return;
      stopListen?.();
      gridId = getEarliestGridId();
      if (gridId) {
        stopListen = device.items.get(gridId).listen("json", onJsonChange);
      } else {
        gridIdReady = new Promise((res) => gridIdReadyRes = res);
      }
    });
    stopItemsAdd = device.items.onAdd((grid, id2) => {
      if (gridId) return;
      gridId = id2;
      gridIdReadyRes?.();
      stopListen?.();
      stopListen = grid.listen("json", onJsonChange);
    }, false);
  });
  stateReady = true;
  api.onStop(stopDeviceRemove, stopDeviceAdd, () => stopItemsRemove?.(), () => stopItemsAdd?.(), () => stopListen?.());
});
function getEarliestGridId() {
  const device = api.net.colyseus.state.world.devices.codeGrids.get(deviceId);
  if (!device || device.items.size === 0) return null;
  let earliestCreated = Infinity;
  let earliestGridId = "";
  for (const [id, grid] of device.items.entries()) {
    if (grid.createdAt < earliestCreated) {
      earliestCreated = grid.createdAt;
      earliestGridId = id;
    }
  }
  return earliestGridId;
}
function onJsonChange(json) {
  if (!json) return;
  try {
    const parsed = JSON.parse(json);
    const jsonState = parsed?.blocks?.blocks?.[0]?.state;
    if (!jsonState) return;
    const oldState = state;
    state = jsonState;
    if (stateReady) {
      for (const id in listeners) {
        for (const key in listeners[id]) {
          if (JSON.stringify(oldState[id]?.[key]) === JSON.stringify(state[id]?.[key])) continue;
          for (const listener of listeners[id][key]) listener.callback(state[id]?.[key]);
        }
      }
    } else {
      for (const id in listeners) {
        for (const key in listeners[id]) {
          for (const listener of listeners[id][key]) {
            if (listener.initial) listener.callback(jsonState[id]?.[key]);
          }
        }
      }
    }
  } catch {
    api.logger.error("Failed to parse code grid JSON:", json);
  }
}
var MapData = class {
  #id;
  #defaultState;
  state;
  constructor(id, defaultState) {
    this.#id = id;
    this.#defaultState = defaultState;
    this.state = new Proxy({}, {
      get: (_, key) => this.getValue(key),
      set: (_, key, value) => {
        this.setValue(key, value);
        return true;
      }
    });
  }
  get ready() {
    return stateReady;
  }
  get canUpdate() {
    const permissions = api.stores.characters.characters.get(api.stores.network.authId)?.permissions;
    if (!permissions) return false;
    return permissions.adding && permissions.manageCodeGrids;
  }
  getValue(key) {
    if (!stateReady) throw new Error("Not in map yet");
    if (state[this.#id] === void 0) return this.#defaultState[key];
    return state[this.#id]?.[key];
  }
  setValue(key, value) {
    if (!stateReady) throw new Error("Not in map yet");
    if (!this.canUpdate) throw new Error("Missing permissions to set value");
    state[this.#id] ??= {};
    state[this.#id][key] = value;
    const keyListeners = listeners[this.#id]?.[key];
    if (keyListeners) {
      for (const listener of keyListeners) {
        if (!listener.local) return;
        listener.callback(value);
      }
    }
    updateData();
  }
  listen(key, callback, options = {}) {
    listeners[this.#id] ??= {};
    listeners[this.#id][key] ??= [];
    const listener = { callback, ...options };
    listeners[this.#id][key].push(listener);
    if (options.initial && stateReady) {
      callback(this.getValue(key));
    }
    return () => {
      const index = listeners[this.#id]?.[key]?.indexOf(listener);
      if (index && index !== -1) listeners[this.#id][key].splice(index, 1);
    };
  }
  destroy() {
    delete listeners[this.#id];
  }
};
var updating = false;
async function updateData() {
  if (updating) return;
  updating = true;
  if (!gridId) {
    confirmDeviceCreated();
    api.net.colyseus.send("CREATE_CODE_GRID", {
      deviceId,
      triggerType: "WHEN_TRIGGERED",
      triggerValue: ""
    });
    await gridIdReady;
  }
  if (!gridId) {
    api.logger.error("Grid ID not available somehow");
    return;
  }
  api.net.colyseus.send("JOIN_CODE_GRID", {
    deviceId,
    gridId
  });
  api.net.colyseus.send("SET_CODE_GRID_JSON", {
    json: JSON.stringify({
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            state,
            type: "math_number",
            id: "block",
            x: 0,
            y: 0,
            fields: {
              NUM: 0
            }
          }
        ]
      }
    }),
    deviceId,
    gridId
  });
  api.net.colyseus.send("LEAVE_CODE_GRID", {
    deviceId,
    gridId
  });
  updating = false;
}
var devicePlaced = false;
function confirmDeviceCreated() {
  if (devicePlaced) return;
  if (api.stores.phaser.scene.worldManager.devices.getDeviceById(deviceId)) return;
  devicePlaced = true;
  api.net.colyseus.send("PLACE_DEVICE", {
    id: deviceId,
    deviceTypeId: "trigger",
    options: JSON.stringify({
      channelToTrigger: "",
      triggerWhenReceivingOnChannel: "",
      visibleInGame: false,
      team: "__ANY_TEAM__",
      scope: "global",
      allowedModeType: "all",
      activeOnGameStart: true,
      activateChannel: "",
      deactivateChannel: "",
      activeScope: "global",
      triggeredByPlayerCollision: false
    }),
    x: 32e3,
    y: 32e3
  });
}
export {
  MapData as default
};
