import type { View } from "../state/studio";
import { BulbIcon, ChartIcon, GraphIcon, ListIcon, OpenBookIcon, PenIcon, ResearchIcon, ScratchpadIcon, SubwayIcon, TableIcon, TimelineIcon } from "./Icons";

/** The icon of each page, in the sidebar and in Settings. */
export const VIEW_ICONS: Record<View, typeof PenIcon> = {
  manuscript: PenIcon,
  outline: ListIcon,
  brainstorm: BulbIcon,
  analysis: ChartIcon,
  plotgrid: TableIcon,
  storygraph: GraphIcon,
  plotlines: SubwayIcon,
  timeline: TimelineIcon,
  bible: OpenBookIcon,
  scratchpad: ScratchpadIcon,
  research: ResearchIcon,
};
