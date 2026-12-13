"use client";

import { Opening, useCurrentPage } from "./current-page";
import { MapDirectory } from "@/components/maps/map-directory";

export function CurrentMaps() {
  const data = useCurrentPage("maps");
  return data ? <MapDirectory {...data.props} /> : <Opening label="maps" />;
}
