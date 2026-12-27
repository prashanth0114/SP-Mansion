import { Alert, Platform } from 'react-native';

export function confirm(o: { title: string; message: string; action: string; cancel?: string; onConfirm: () => void }) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${o.title}\n\n${o.message}\n\n${o.action}?`)) o.onConfirm();
    return;
  }
  Alert.alert(o.title, o.message, [
    { text: o.cancel ?? 'Cancel', style: 'cancel' },
    { text: o.action, style: 'destructive', onPress: o.onConfirm },
  ]);
}
