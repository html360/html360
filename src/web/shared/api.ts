import { SaveDto } from "../../core/api-types";
import { API_PREFIX } from "../../core/constants";

export const api = {
  async ping(): Promise<boolean> {
    try {
      const res = await fetch(`${API_PREFIX}/ping`, { cache: "no-store" });
      return res.status === 204;
    } catch {
      return false;
    }
  },

  async save(dto: SaveDto): Promise<void> {
    const res = await fetch(`${API_PREFIX}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify(dto),
    });

    if (!res.ok) {
      throw new Error(`Save failed (${res.status})`);
    }
  },
};
