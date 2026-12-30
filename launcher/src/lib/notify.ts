import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';

/** Системное уведомление Windows. Молча ничего не делает, если пользователь запретил уведомления. */
export async function notify(title: string, body: string) {
  try {
    let ok = await isPermissionGranted();
    if (!ok) ok = (await requestPermission()) === 'granted';
    if (ok) sendNotification({ title, body });
  } catch { /* уведомления недоступны */ }
}
