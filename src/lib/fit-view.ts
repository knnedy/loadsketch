// Leaves about a seventh of the canvas free on each side.
export const FIT_VIEW = { maxZoom: 1, padding: "14.3%" } as const;

export const FIT_VIEW_ANIMATED = { ...FIT_VIEW, duration: 300 } as const;
