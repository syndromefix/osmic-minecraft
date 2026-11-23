'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';
import { StatusForm } from '@/components/cabinet/StatusForm';
import { PrivacyForm } from '@/components/cabinet/PrivacyForm';
import { SkinUpload } from '@/components/cabinet/SkinUpload';
import { FriendsPanel } from '@/components/cabinet/FriendsPanel';
import { Orbit } from '@/components/Orbit';
import { NicknameForm } from '@/components/cabinet/NicknameForm';
import { SecurityForm } from '@/components/cabinet/SecurityForm';
import { OrbitHistory } from '@/components/cabinet/OrbitHistory';
import { MyItems } from '@/components/cabinet/MyItems';

export default function Cabinet() {
  const router = useRouter();
  const { ready, active, signOut } = useAccounts();

  useEffect(() => { if (ready && !active) router.replace('/login'); }, [ready, active, router]);

  if (!ready || !active) return <div className="panel h-48 animate-pulse" />;
  const me = active.me;

  return (
    <div className="space-y-6">
      <section className="rise panel flex flex-wrap items-center gap-5 p-6">
        <PlayerHead nick={me.nickname} skinVersion={me.skinVersion} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold"><RankNick nick={me.nickname} rank={me.rank} /></h1>
          <div className="mt-1 flex items-center gap-2"><RankBadge rank={me.rank} /><span className="text-xs text-mute">с {new Date(me.registeredAt).toLocaleDateString('ru-RU')}</span></div>
          <Link href={`/player/${me.nickname}`} className="mt-2 inline-block text-sm text-sky hover:underline">Открыть публичный профиль →</Link>
        </div>
        <div className="text-right">
          <p className="text-3xl font-extrabold"><Orbit amount={me.orbitBalance} size={26} /></p>
          <div className="mt-2 flex gap-2">
            <Link href="/topup" className="btn btn-primary !px-3 !py-1.5 !text-xs">Пополнить</Link>
            <Link href="/shop" className="btn btn-ghost !px-3 !py-1.5 !text-xs">Магазин</Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <StatusForm />
          <NicknameForm />
          <SkinUpload />
          <MyItems />
          <div className="panel p-6">
            <h2 className="font-bold">Аккаунт</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-mute">Почта</dt><dd>{me.email}</dd></div>
              <div className="flex justify-between"><dt className="text-mute">Почта подтверждена</dt><dd>{me.emailVerified ? 'да' : 'нет'}</dd></div>
            </dl>
            <button onClick={() => signOut(active.token)} className="btn btn-ghost mt-5">Выйти из аккаунта</button>
            <p className="mt-4 text-xs text-mute">Пароль и почту можно сменить в блоке «Безопасность».</p>
          </div>
        </div>
        <div className="space-y-4">
          <OrbitHistory />
          <SecurityForm />
          <PrivacyForm />
          <FriendsPanel />
        </div>
      </section>
    </div>
  );
}
