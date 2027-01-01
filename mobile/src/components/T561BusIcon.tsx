import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';

interface T561BusIconProps {
  muted?: boolean;
}

export function T561BusIcon({ muted = false }: T561BusIconProps) {
  const red = muted ? '#687A73' : '#D62839';
  const outline = '#263746';
  const window = '#DCEBF0';

  return (
    <Svg width={60} height={40} viewBox="0 0 96 72">
      <Path
        d="M14 14c0-4 3-7 8-7h40c5 0 9 2 12 6l12 14c2 2 3 5 3 8v15c0 4-3 7-7 7H15c-4 0-7-3-7-7V21c0-4 2-6 6-7Z"
        fill={red}
        stroke={outline}
        strokeLinejoin="round"
        strokeWidth={2.5}
      />
      <Path
        d="M18 17c0-2 2-4 4-4h11v17H18V17Zm19-4h18v17H37V13Zm22 0h3c3 0 5 1 7 4l10 13H59V13Z"
        fill={window}
        stroke={outline}
        strokeLinejoin="round"
        strokeWidth={1.8}
      />
      <Path d="M35 13v18m22-18v18M11 34h75M15 51h66" fill="none" stroke={outline} strokeWidth={2} />
      <Rect x={37} y={35} width={23} height={12} rx={2} fill="#FFF8F0" />
      <SvgText
        fill={red}
        fontSize={7.5}
        fontWeight="bold"
        textAnchor="middle"
        x={48.5}
        y={43.5}
      >
        T561
      </SvgText>
      <Path d="M81 37h6v8h-6" fill="#FFE18A" stroke={outline} strokeWidth={1.5} />
      <Path d="M8 46H4v6h5" fill="#C7D4D8" stroke={outline} strokeLinejoin="round" strokeWidth={1.5} />
      <Circle cx={25} cy={56} r={8} fill={outline} />
      <Circle cx={25} cy={56} r={3.5} fill="#E8EEF0" />
      <Circle cx={70} cy={56} r={8} fill={outline} />
      <Circle cx={70} cy={56} r={3.5} fill="#E8EEF0" />
    </Svg>
  );
}
