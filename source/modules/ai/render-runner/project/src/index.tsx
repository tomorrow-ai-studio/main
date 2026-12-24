// Gốc Remotion cố định; mã của agent nằm ở ./Video.tsx (export default component).
import { Composition, registerRoot } from "remotion";
import Video from "./Video";

const input = (globalThis as { __STUDIO_INPUT__?: { fps: number; durationInFrames: number; width: number; height: number } }).__STUDIO_INPUT__;

const Root = () => (
  <Composition id="Main" component={Video} fps={30} durationInFrames={150} width={1080} height={1920} {...(input ?? {})} />
);
registerRoot(Root);
