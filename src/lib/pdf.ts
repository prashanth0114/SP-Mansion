import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

const SIZES = { A4: { width: 595, height: 842 }, A5: { width: 420, height: 595 } };
export type PaperSize = keyof typeof SIZES;
const MARGIN = 32;

/** Makes a PDF, then asks what to do with it. Works without a connection. */
export async function exportPdf(html: string, title: string, size: PaperSize = 'A4'): Promise<void> {
  const made = await Print.printToFileAsync({
    html, ...SIZES[size], textZoom: 100, margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
  });
  // The folder is replaced each time so old sheets with names and phone numbers do not pile up.
  const folder = new Directory(Paths.cache, 'export');
  if (folder.exists) folder.delete();
  folder.create();
  const file = new File(made.uri);
  await file.move(new File(folder, `${title.replace(/[\\/:*?"<>|#%\s]+/g, '-')}.pdf`));

  const choice = await new Promise<'print' | 'share' | null>((resolve) => {
    Alert.alert(title, 'The PDF is ready.', [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      { text: 'Print or save', onPress: () => resolve('print') },
      { text: 'Share', onPress: () => resolve('share') },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
  if (choice === 'print') await Print.printAsync({ uri: file.uri });
  if (choice === 'share') await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}
