/**
 * @name CustomMusic
 * @description Allows creative maps to use custom music
 * @author Gimloader Official
 * @version 1.0.0
 * @downloadUrl https://raw.githubusercontent.com/Gimloader/builds/main/plugins/CustomMusic.js
 * @webpage https://gimloader.github.io/plugins/CustomMusic
 * @needsLib MapData | https://raw.githubusercontent.com/Gimloader/builds/main/libraries/MapData.js
 * @signature yj+R3DEeNXyDh6mjVh1lbfoI5lLWsi/uXdmnVM6raSwbBrlBnNfh8fc5+gIKCbv3cuYKe3EwddFqmR9Cp2QwCg==
 */

// inject-css:plugins/CustomMusic/src/styles.css
api.UI.addStyles(`.use-custom-music {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    margin-bottom: 8px;
}

.use-custom-music .ant-switch-checked {
    background-color: #00c853 !important;
}

.custom-music-url {
    border: 1px solid #6228ce;
    border-radius: 8px;
    color: white;
    background-color: #3e1982;
    outline: none;
    padding: 4px 10px;
    width: 100%;
}
`);

// plugins/CustomMusic/src/index.tsx
var MapData = api.lib("MapData");
var mapData = new MapData("CustomMusic");
var urlUpdateListeners = /* @__PURE__ */ new Set();
var customUrl = "";
var useCustomMusic = false;
mapData.listen("musicUrl", (url) => {
  customUrl = url ?? "";
  for (const listener of urlUpdateListeners) listener();
}, true);
mapData.listen("useCustomMusic", (use) => {
  useCustomMusic = use ?? false;
  for (const listener of urlUpdateListeners) listener();
}, true);
api.rewriter.swapVar("MapOptionsDevice-", {
  find: /}\({}\),(\w{1,3})=/,
  callback: (getMusicUrl) => {
    return function() {
      if (useCustomMusic && customUrl) return customUrl;
      return getMusicUrl.apply(this, arguments);
    };
  }
});
api.rewriter.exposeVar("useDeviceEditingEssentials-", {
  find: /padding: 0;\n`,(\w{1,3})=/,
  callback: (deviceSetting, initial) => {
    if (!initial) api.UI.forceReactUpdate();
    api.patcher.afterReact(deviceSetting, (_, args, returnVal) => {
      if (args[0].deviceType !== "mapOptions" || args[0].option.key !== "presetMusicId") return;
      returnVal.props.children.push(/* @__PURE__ */ api.React.createElement(MusicSettingWrapper, null));
    });
  }
});
var GimkitSwitch;
api.rewriter.exposeVar("switch-", {
  find: /},(\w{1,3})=\w{1,3}\.forwardRef\(\(/,
  callback: (component) => GimkitSwitch = component
});
function MusicSettingWrapper() {
  const [_, forceUpdate] = api.React.useReducer((x) => x + 1, 0);
  api.React.useEffect(() => {
    urlUpdateListeners.add(forceUpdate);
    return () => void urlUpdateListeners.delete(forceUpdate);
  });
  return /* @__PURE__ */ api.React.createElement(api.React.Fragment, null, /* @__PURE__ */ api.React.createElement("div", { className: "use-custom-music" }, /* @__PURE__ */ api.React.createElement(
    GimkitSwitch,
    {
      checked: useCustomMusic,
      onChange: (checked) => {
        useCustomMusic = checked;
        mapData.setValue("useCustomMusic", useCustomMusic);
        for (const listener of urlUpdateListeners) listener();
      }
    }
  ), "Use custom music URL"), /* @__PURE__ */ api.React.createElement(
    "input",
    {
      type: "text",
      className: "custom-music-url",
      placeholder: "Custom music URL",
      value: customUrl,
      onChange: (e) => {
        customUrl = e.target.value;
        mapData.setValue("musicUrl", customUrl);
        for (const listener of urlUpdateListeners) listener();
      }
    }
  ));
}
