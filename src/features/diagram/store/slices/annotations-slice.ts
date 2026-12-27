import type { StateCreator } from "zustand";
import type { TopologyGroupData, TopologyNoteData } from "@/lib/topology/types";
import { groupColorPalette } from "@/lib/catalog/group-colors";
import { NOTE_COLOR } from "@/lib/catalog/note-colors";
import { boundsOf, boxOf, isGroup } from "@/lib/topology/placement";
import type { IdCounters } from "../id-counters";
import type { AnnotationsSlice, TopologyState } from "../types";

// Room inside a group for its title and around its contents.
const PAD = 24;
const TITLE = 48;

export const createAnnotationsSlice =
  (
    counters: IdCounters,
  ): StateCreator<
    TopologyState,
    [["temporal", unknown]],
    [],
    AnnotationsSlice
  > =>
  (set, get) => ({
    addGroup: ({ around = [], at } = {}) => {
      const n = counters.next("group");
      const id = `group-${n}`;
      const color = groupColorPalette[(n - 1) % groupColorPalette.length];
      const newGroup = {
        id,
        type: "group-container",
        position: at ?? { x: 160 + n * 20, y: 60 + n * 20 },
        style: { width: 320, height: 220 },
        data: { label: "New Group", color } satisfies TopologyGroupData,
        zIndex: -1,
      };
      const { nodes } = get();
      const inside = nodes.filter(
        (node) => around.includes(node.id) && !isGroup(node),
      );
      if (inside.length === 0) {
        set({ nodes: [newGroup, ...nodes] });
        return id;
      }

      const bounds = boundsOf(inside.map((node) => boxOf(node, nodes)));
      const position = { x: bounds.x - PAD, y: bounds.y - TITLE };
      const members = new Set(inside);
      const moved = nodes.map((node) => {
        if (!members.has(node)) return node;
        const { x, y } = boxOf(node, nodes);
        return {
          ...node,
          parentId: id,
          extent: undefined,
          position: { x: x - position.x, y: y - position.y },
        };
      });
      set({
        nodes: [
          {
            ...newGroup,
            position,
            style: {
              width: bounds.width + PAD * 2,
              height: bounds.height + TITLE + PAD,
            },
          },
          ...moved,
        ],
      });
      return id;
    },
    renameGroup: (id, label) =>
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, label } } : n,
        ),
      }),
    updateGroupColor: (id, color) =>
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, color } } : n,
        ),
      }),
    addNote: (at, width = 200) => {
      const n = counters.next("note");
      const id = `note-${n}`;
      const newNote = {
        id,
        type: "note",
        position: at ?? { x: 200 + n * 20, y: 400 + n * 20 },
        style: { width, height: 140 },
        data: { text: "", color: NOTE_COLOR } satisfies TopologyNoteData,
      };
      set({ nodes: [...get().nodes, newNote] });
      return id;
    },
    updateNoteText: (id, text) =>
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, text } } : n,
        ),
      }),
    updateNoteColor: (id, color) =>
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, color } } : n,
        ),
      }),
    updateNoteInk: (id, ink) =>
      set({
        nodes: get().nodes.map((n) => {
          if (n.id !== id) return n;
          const { ink: _, ...data } = n.data as TopologyNoteData;
          return { ...n, data: ink === "matching" ? data : { ...data, ink } };
        }),
      }),
  });
