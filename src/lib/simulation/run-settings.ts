import type { LoadProfile } from "./load-profile";

// How a diagram is run, saved with the project and shown on its share link.
export interface RunSettings {
  profile: LoadProfile;
  // Ids of killed nodes.
  down: string[];
}
