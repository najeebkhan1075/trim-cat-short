import React from "react";
import { Composition } from "remotion";
import { TrimShort, TRIM_FRAMES } from "./videos/trim/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="TrimShort" component={TrimShort} durationInFrames={TRIM_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
