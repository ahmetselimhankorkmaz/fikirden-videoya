import React from 'react';
import {Composition, Still} from 'remotion';
import {AUTO_REEL_DEMO, AutoReel, AutoReelCover, COVER_DEMO, calcAutoReel} from './reel';
import {FPS, H, W} from './theme';

export const Root: React.FC = () => (
  <>
    <Composition id="AutoReel" component={AutoReel} durationInFrames={AUTO_REEL_DEMO.total} fps={FPS} width={W} height={H} defaultProps={AUTO_REEL_DEMO} calculateMetadata={calcAutoReel} />
    <Still id="AutoReelCover" component={AutoReelCover} width={W} height={H} defaultProps={COVER_DEMO} />
  </>
);
