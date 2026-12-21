import { Composition } from "remotion";
import { Edit } from "./Edit.jsx";

// The plan arrives as props (src/render.mjs). Duration, size and fps come from the plan.
export const Root = () => (
  <Composition
    id="Edit"
    component={Edit}
    durationInFrames={600}
    fps={60}
    width={1080}
    height={1920}
    defaultProps={{ plan: null }}
    calculateMetadata={({ props }) => (props.plan ? { durationInFrames: props.plan.excerpt.frames, fps: props.plan.fps, width: props.plan.width, height: props.plan.height } : {})}
  />
);
