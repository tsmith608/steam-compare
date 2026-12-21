import { Composition } from "remotion";
import { Edit } from "./Edit.jsx";
import { Defilade } from "./episodes/Defilade.jsx";
import { DefiladeV2 } from "./v2/DefiladeV2.jsx";

// The plan arrives as props (src/render.mjs). Duration, size and fps come from the plan.
const meta = ({ props }) => (props.plan ? { durationInFrames: props.plan.excerpt.frames, fps: props.plan.fps, width: props.plan.width, height: props.plan.height } : {});
export const Root = () => (
  <>
  <Composition id="DefiladeV2" component={DefiladeV2} durationInFrames={1800} fps={60} width={1080} height={1920} defaultProps={{ plan: null }} calculateMetadata={meta} />
  <Composition
    id="Defilade"
    component={Defilade}
    durationInFrames={1800}
    fps={60}
    width={1080}
    height={1920}
    defaultProps={{ plan: null }}
    calculateMetadata={meta}
  />
  <Composition
    id="Edit"
    component={Edit}
    durationInFrames={600}
    fps={60}
    width={1080}
    height={1920}
    defaultProps={{ plan: null }}
    calculateMetadata={meta}
  />
  </>
);
