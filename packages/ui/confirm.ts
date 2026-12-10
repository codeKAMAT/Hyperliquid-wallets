import { Alert, Platform } from 'react-native';

/**
 * Error prevention for destructive actions: asks before doing something that can't be undone.
 * Native gets the platform alert with a destructive button; the web gets the browser's dialog.
 */
export function confirmDestructive({ title, message, confirmLabel }: { title: string; message: string; confirmLabel: string }): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
