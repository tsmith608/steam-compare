import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
// Use a local Chrome when one is set (e.g. a CI or cloud box); otherwise Remotion downloads its own.
if (process.env.REMOTION_BROWSER) Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
