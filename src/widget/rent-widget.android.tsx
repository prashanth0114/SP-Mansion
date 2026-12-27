import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { RentWidgetProps } from './types';

// The widget body runs on its own: it cannot see anything declared outside the function.
const RentWidget = (props: RentWidgetProps) => {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), background('#0F2A2E'), cornerRadius(24), paddingAll(16)]}>
      <Text color="#9DB8B9" style={{ fontSize: 13, fontWeight: '500' }} maxLines={1}>{props.heading}</Text>
      <Text color="#FFD983" style={{ fontSize: 24, fontWeight: 'bold' }} maxLines={1}>{props.total}</Text>
      <Spacer modifiers={[height(6)]} />
      {props.rows.map((row, i) => (
        <Row key={i} modifiers={[fillMaxWidth()]}>
          <Text color="#EAF3F1" style={{ fontSize: 14, fontWeight: '500' }} maxLines={1}>{row.name}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color={row.late ? '#FF9A80' : '#9DB8B9'} style={{ fontSize: 14 }} maxLines={1}>{`${row.amount} · ${row.when}`}</Text>
        </Row>
      ))}
    </Column>
  );
};

const widget = createWidget<RentWidgetProps>('RentWidget', RentWidget, {
  heading: 'Upcoming rent',
  total: 'Open Illam',
  rows: [],
});

export function updateRentWidget(props: RentWidgetProps) {
  widget.updateSnapshot(props);
}
