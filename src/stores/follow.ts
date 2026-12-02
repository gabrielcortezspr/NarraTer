import { create } from "zustand";

// "Follow the story" (backlog I10): the camera goes to whoever starts or ends a
// turn. Per viewer, so it lives in localStorage (a convenience, not the scene).

const KEY = "narrater.follow";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

interface FollowStore {
  on: boolean;
  set: (on: boolean) => void;
}

export const useFollowStore = create<FollowStore>((set) => ({
  on: read(),
  set: (on) => {
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      /* only this session */
    }
    set({ on });
  },
}));
