import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface AlmsLogoProps {
  size?: number;
  withTile?: boolean;
}

/**
 * Flat vector emblem: two cupped hands holding a ring with a small heart inside.
 * Gold (#C9A227) on deep teal (#0F4C4A). Readable down to 48px.
 */
export function AlmsLogo({ size = 72, withTile = true }: AlmsLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" fill="none">
      {withTile ? (
        <Rect x={0} y={0} width={120} height={120} rx={28} fill="#0F4C4A" />
      ) : null}

      {/* Central ring */}
      <Circle
        cx={60}
        cy={48}
        r={22}
        stroke="#C9A227"
        strokeWidth={6.5}
      />

      {/* Small heart inside the ring */}
      <Path
        d="M60 56.5C60 56.5 49.5 50.2 49.5 44.3C49.5 41.1 52 38.8 55 38.8C57.1 38.8 58.9 40 60 41.7C61.1 40 62.9 38.8 65 38.8C68 38.8 70.5 41.1 70.5 44.3C70.5 50.2 60 56.5 60 56.5Z"
        fill="#C9A227"
      />

      {/* Left cupped hand */}
      <Path
        d="M24 64C24 64 26 84 44 92L56 95C58 95.5 59.5 94 59.5 92V87C59.5 85.2 58.2 83.8 56.5 83.4L46.5 81C38.5 79 34 72.5 33 64C32.7 61.5 30.5 60 28 60.2C25.6 60.5 23.8 62.1 24 64Z"
        fill="#C9A227"
      />

      {/* Right cupped hand */}
      <Path
        d="M96 64C96 64 94 84 76 92L64 95C62 95.5 60.5 94 60.5 92V87C60.5 85.2 61.8 83.8 63.5 83.4L73.5 81C81.5 79 86 72.5 87 64C87.3 61.5 89.5 60 92 60.2C94.4 60.5 96.2 62.1 96 64Z"
        fill="#C9A227"
      />
    </Svg>
  );
}
