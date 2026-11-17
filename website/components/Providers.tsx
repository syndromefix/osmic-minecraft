'use client';
import { AccountsProvider, useAccounts } from '@/lib/accounts';
import { Header } from './Header';

// key = активный токен: при смене аккаунта всё дерево страницы пересоздаётся,
// данные прошлого аккаунта в интерфейсе не остаются.
function Shell({ children }: { children: React.ReactNode }) {
  const { active } = useAccounts();
  return (
    <>
      <Header />
      <main key={active?.token ?? 'guest'} className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl border-t border-line px-4 py-6 text-xs text-mute">
        © OSMIC. Не является продуктом Mojang / Microsoft.
      </footer>
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AccountsProvider>
      <Shell>{children}</Shell>
    </AccountsProvider>
  );
}
