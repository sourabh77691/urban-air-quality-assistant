import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aero-Twin: Urban Air Quality Assistant",
    short_name: "Aero-Twin",
    description:
      "GenAI-powered winter smog bio-dosage digital twin, indoor air quality auditor, and low-emission routine advisor.",
    start_url: "/",
    display: "standalone",
    background_color: "#020617",
    theme_color: "#34d399"
  };
}
