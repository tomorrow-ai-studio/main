// Mẫu; bị ghi đè bằng mã agent khi chạy.
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

export default function Video() {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ background: "#111", color: "white", justifyContent: "center", alignItems: "center", fontSize: 80, opacity: interpolate(frame, [0, 30], [0, 1]) }}>Studio</AbsoluteFill>;
}
