"use client";

import { useSyncExternalStore } from "react";

// Solved questions live in this browser only (no account needed). One key per bank,
// shared by the list page and the question page through a tiny external store.

const KEY = "nexus:practice:systemverilog:solved";
const EMPTY: ReadonlySet<number> = new Set();
const listeners = new Set<() => void>();
let cache: ReadonlySet<number> | null = null;

function read(): ReadonlySet<number> {
  if (cache) return cache;
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = new Set(Array.isArray(ids) ? ids.filter(Number.isInteger) : []);
  } catch {
    cache = new Set();
  }
  return cache;
}

function write(next: Set<number>) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // Private mode / storage blocked: progress just won't persist.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function toggleSolved(id: number) {
  const next = new Set(read());
  if (next.has(id)) next.delete(id);
  else next.add(id);
  write(next);
}

export function resetSolved() {
  write(new Set());
}

export default function useSolved(): ReadonlySet<number> {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
