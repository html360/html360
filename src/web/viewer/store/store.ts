import { PannellumHotSpot } from "../../../core/pannellum";
import { defaultState, State } from "../../../core/state";
import { getElementById } from "../utils/document";
import { createEventEmitter } from "../utils/event-emitter";
import { parseYaw, parsePitch, parseHfov } from "../url/url";
import { UI_LAYER_ID } from "../ui-layer/ui-layer";
import { api } from "../../shared/api";
import { showToast } from "../toast/toast";

export type Store = ReturnType<typeof create>;

export const Store = {
  create,
};

type StoreEvents = {
  setYaw: (value: number) => void;
  setPitch: (value: number) => void;
  setHfov: (value: number) => void;
  addHotspot: (hotspot: PannellumHotSpot) => void;
  removeHotspot: (id: string) => void;
  setIsEditMode: (value: boolean) => void;
  setTitle: (value: string) => void;
  setTabTitle: (value: string) => void;
  setAuthor: (value: string) => void
  setAuthorUrl: (value: string) => void
  setMapLat: (value: number | null) => void
  setMapLng: (value: number | null) => void
  setMapTemplate: (value: string) => void
  setMapUrl: (value: string) => void
  setIsLoaded: (value: boolean) => void
};

function create() {
  const stateElement = getElementById("state");
  let state: State = getState(stateElement);

  const event = createEventEmitter<StoreEvents>();
  const on = event.on;
  const off = event.off;

  const setYaw = (value: number) => {
    state.yaw = value;
    event.emit("setYaw", value);
  };

  const setPitch = (value: number) => {
    state.pitch = value;
    event.emit("setPitch", value);
  };

  const setHfov = (value: number) => {
    state.hfov = value;
    event.emit("setHfov", value);
  };

  const addHotspot = (value: PannellumHotSpot) => {
    state.hotspots = [...state.hotspots, value];
    event.emit("addHotspot", value);
  };

  const removeHotspot = (hotspotId: string) => {
    state.hotspots = state.hotspots.filter((x) => x.id !== hotspotId);
    event.emit("removeHotspot", hotspotId);
  };

  const setIsEditMode = (value: boolean) => {
    state.isEditMode = value;
    event.emit("setIsEditMode", value);
  };

  const setTitle = (value: string) => {
    state.title = value.trim();
    event.emit("setTitle", state.title);
  };

  const setAuthor = (value: string) => {
    state.author = value.trim();
    event.emit("setAuthor", state.author);
  };

  const setMapLat = (value: number | null) => {
    state.map.lat = value;
    event.emit("setMapLat", value);
  };

  const setMapLng = (value: number | null) => {
    state.map.lng = value;
    event.emit("setMapLng", value);
  };

  const setMapTemplate = (value: string) => {
    state.map.template = value;
    event.emit("setMapTemplate", value);
  };

  const setMapUrl = (value: string) => {
    state.map.url = value;
    event.emit("setMapUrl", value);
  };

  const setAuthorUrl = (value: string) => {
    state.authorURL = value.trim();
    event.emit("setAuthorUrl", state.authorURL);
  };

  const setTabTitle = (value: string) => {
    state.tabTitle = value.trim() || state.imgName;
    document.title = state.tabTitle;
    event.emit("setTabTitle", state.tabTitle)
  };

  const setIsLoaded = (value: boolean) => {
    state.isLoaded = value;
    event.emit("setIsLoaded", value);
  };

  const getOrientationUrlParams = () => {
    const result = new URLSearchParams({
      yaw: state.yaw.toFixed(2),
      pitch: state.pitch.toFixed(2),
      hfov: state.hfov.toFixed(2),
    });
    return `?${result.toString()}`;
  };

  const save = async (isReadOnly = false) => {
    try {
      setIsEditMode(false);
      const newState: State = { ...state, isReadOnly };

      if (window.location.protocol !== "file:" && await api.ping()) {
        await api.save({ pathname: window.location.pathname, state: newState });
      } else {
        saveDefault(newState);
      }

      showToast("Saved");

    } catch (error) {
      showToast("Save failed");
      console.error(error);
    }
  };

  const saveDefault = (newState: State) => {
    stateElement.textContent = JSON.stringify(newState);
    const docClone = document.documentElement.cloneNode(true) as HTMLElement;
    docClone.querySelector("#loader")!.removeAttribute("style");
    docClone.querySelector(`#${UI_LAYER_ID}`)?.remove();
    const fullHtml = "<!doctype html>\n" + docClone.outerHTML;
    const blob = new Blob([fullHtml], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    document.body.appendChild(link);
    link.href = blobUrl;
    link.download = newState.htmlFileName;
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  };

  return {
    get state() {
      return state;
    },
    setYaw,
    setPitch,
    setHfov,
    setIsLoaded,
    setIsEditMode,
    setTitle,
    setAuthor,
    setAuthorUrl,
    setTabTitle,
    setMapLat,
    setMapLng,
    setMapTemplate,
    setMapUrl,
    addHotspot,
    removeHotspot,
    getOrientationUrlParams,
    on,
    off,
    save,
  };
}

const getState = (stateElement: HTMLElement): State => {
  try {
    const state = JSON.parse(stateElement.textContent) as State;
    const params = new URLSearchParams(window.location.search);
    state.yaw = parseYaw(params) ?? state.yaw;
    state.pitch = parsePitch(params) ?? state.pitch;
    state.hfov = parseHfov(params) ?? state.hfov;
    return state;
  } catch (error) {
    console.error(error);
    return defaultState;
  }
};
