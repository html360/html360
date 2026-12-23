import { API_PREFIX } from "../../core/constants";
import { State } from "../../core/state";

export const api = {
  async ping(): Promise<boolean> {
    if (window.location.protocol === "file:") return false;

    try {
      const res = await fetch(`${API_PREFIX}/ping`, { cache: "no-store" });
      return res.status === 204;
    } catch {
      return false;
    }
  },

  async save(state: State, pathname: string): Promise<void> {
    const res = await fetch(`${API_PREFIX}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ pathname, state }),
    });

    if (!res.ok) {
      throw new Error(`Save failed (${res.status})`);
    }
  },
};
