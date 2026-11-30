"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import { designSchema, sampleDesigns, type KitchenDesign } from "./designs";

const changeEvent = "vizora:design-studio-change";
const savedDesignsSchema = z.array(designSchema);
const storageKey = (workspaceId: string) => `vizora:design-studio:v1:${workspaceId}`;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

function parseDesigns(raw: string) {
  return savedDesignsSchema.parse(JSON.parse(raw));
}

export function useDesigns(workspaceId: string) {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(storageKey(workspaceId)) ?? "[]";
      } catch {
        return false;
      }
    },
    () => null,
  );

  if (snapshot === null) return { loading: true, designs: sampleDesigns, error: false };

  try {
    if (snapshot === false) throw new Error("Storage unavailable");
    const saved = parseDesigns(snapshot);
    return {
      loading: false,
      designs: [...saved, ...sampleDesigns.filter((sample) => !saved.some(({ id }) => id === sample.id))],
      error: false,
    };
  } catch {
    return { loading: false, designs: sampleDesigns, error: true };
  }
}

export function saveDesign(workspaceId: string, design: KitchenDesign) {
  const key = storageKey(workspaceId);
  const saved = parseDesigns(localStorage.getItem(key) ?? "[]");
  localStorage.setItem(key, JSON.stringify([design, ...saved.filter(({ id }) => id !== design.id)]));
  window.dispatchEvent(new Event(changeEvent));
}
