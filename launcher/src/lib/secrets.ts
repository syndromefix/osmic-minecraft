import { invoke } from '@tauri-apps/api/core';

/**
 * Токены сессий хранятся в защищённом хранилище ОС (Windows Credential Manager, macOS Keychain, Linux Secret Service) через Rust-команды.
 * В localStorage/файлах настроек токенов нет.
 */
export const secretSet = (key: string, value: string) =>
  invoke<void>('secret_set', { key, value }).catch((e) => {
    throw new Error(`Не удалось сохранить сессию в защищённом хранилище ОС (${e}). На Linux установите и запустите gnome-keyring или KWallet (Secret Service).`);
  });
export const secretGet = (key: string) => invoke<string | null>('secret_get', { key });
export const secretDelete = (key: string) => invoke<void>('secret_delete', { key });
