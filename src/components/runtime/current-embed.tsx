"use client";

import { Opening, useCurrentPage } from "./current-page";
import { EmbedView } from "./embed-view";

export function CurrentEmbed() {
  const data = useCurrentPage("embed");
  return data ? <EmbedView {...data.props} /> : <Opening label="embed" />;
}
