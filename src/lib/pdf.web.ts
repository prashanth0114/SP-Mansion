/** The browser's print window can save as PDF. expo-print would print the app screen instead. */
export async function exportPdf(html: string, _title: string, _size?: 'A4' | 'A5'): Promise<void> {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.srcdoc = html;
  await new Promise((resolve) => {
    frame.onload = resolve;
    document.body.append(frame);
  });
  const page = frame.contentWindow;
  if (!page) return;
  page.onafterprint = () => frame.remove();
  page.print();
}
