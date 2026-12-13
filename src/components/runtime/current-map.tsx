"use client";

import { Opening, useCurrentPage } from "./current-page";
import { MapView } from "./map-view";

export function CurrentMap() {
  const data = useCurrentPage("map");
  return data ? <MapView {...data.props} /> : <Opening label="map" />;
}
