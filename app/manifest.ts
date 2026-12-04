/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Endorsement",
    short_name: "Endorsement",
    description: "NSIB: endorsements created and ongoing, per handler",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf8f1",
    theme_color: "#fbf8f1",
  };
}
