'use client';
import { useMemo, useState } from 'react';
import { RankBadge } from '../NickName';
import { Card, FieldDef, FormBox, Loading, Msg, Row, Table, useAction, useRes } from './ui';

const COLORS: FieldDef[] = [
  { key: 'colorFrom', label: 'Градиент: начало', type: 'color' }, { key: 'colorVia', label: 'Градиент: середина', type: 'color' },
  { key: 'colorTo', label: 'Градиент: конец', type: 'color' }, { key: 'nickColor', label: 'Цвет ника', type: 'color' },
];
const NEW_PRIV = { colorFrom: '#A78BFA', colorVia: '#C4B5FD', colorTo: '#E9D5FF', nickColor: '#DDD6FE' };   // стабильная ссылка: форма не сбрасывается при перерисовке
const rankOf = (r: Row) => ({ code: r.code, name: r.name, kind: 'privilege' as const, colorFrom: r.color_from, colorVia: r.color_via, colorTo: r.color_to, nickColor: r.nick_color });

export function ShopTab({ token }: { token: string }) {
  const privs = useRes<Row[]>(token, '/admin/shop/privileges');
  const pkgs = useRes<Row[]>(token, '/admin/shop/packages');
  const settings = useRes<Record<string, string>>(token, '/admin/settings');
  const { msg, busy, run, call } = useAction(token);
  const [priv, setPriv] = useState<Row | null>(null);
  const privInitial = useMemo(() => priv ? { name: priv.name, priceOrbit: priv.price_orbit, description: priv.description, colorFrom: priv.color_from ?? '', colorVia: priv.color_via ?? '', colorTo: priv.color_to ?? '', nickColor: priv.nick_color ?? '' } : undefined, [priv]);
  const [createKey, setCreateKey] = useState(0);   // сбрасывает форму создания после успеха
  const [pkg, setPkg] = useState<Row | null>(null);
  const act = (fn: () => Promise<unknown>, reload: () => Promise<void>, ok: string) => run(async () => { await fn(); await reload(); }, ok);
  const camelPkg = (r: Row) => ({ code: r.code, name: r.name, orbitAmount: r.orbit_amount, bonusOrbit: r.bonus_orbit, priceMinor: r.price_minor, currency: r.currency, sortOrder: r.sort_order, active: r.active });

  return (
    <div className="space-y-4"><Msg msg={msg} />
      <Card title="Настройки экономики">
        <Loading error={settings.error} data={settings.data} />
        {settings.data && (<div className="grid gap-4 sm:grid-cols-2">
          {([['nickname_change_cost', 'Стоимость смены ника (ORBIT)'], ['nickname_change_cooldown_days', 'Пауза между сменами ника (дней)']] as const).map(([k, l]) => (
            <FormBox key={k} busy={busy} submitLabel="Сохранить" initial={{ value: settings.data![k] }} fields={[{ key: 'value', label: l, type: 'number' }]}
              onSubmit={(v) => act(() => call('/admin/settings', 'PUT', { key: k, value: String(v.value) }), settings.reload, 'Настройка сохранена')} />))}
        </div>)}
      </Card>

      <Card title="Разбан и размут (товары магазина)">
        <p className="text-xs text-mute">Игрок выбирает своё активное наказание и покупает его снятие. «Продаётся» включает товар в магазине; цена задаётся здесь. Запретить выкуп конкретного наказания можно при его выдаче.</p>
        <Loading error={settings.error} data={settings.data} />
        {settings.data && (<div className="grid gap-4 sm:grid-cols-2">
          {([['unban', 'Разбан'], ['unmute', 'Размут']] as const).map(([k, l]) => (
            <FormBox key={k} busy={busy} submitLabel={`Сохранить «${l}»`} initial={{ price: settings.data![`${k}_cost`], enabled: settings.data![`${k}_enabled`] === '1' }}
              fields={[{ key: 'price', label: `Цена: ${l} (ORBIT)`, type: 'number' }, { key: 'enabled', label: 'Продаётся', type: 'checkbox' }]}
              onSubmit={(v) => act(async () => { await call('/admin/settings', 'PUT', { key: `${k}_cost`, value: String(v.price ?? 0) }); await call('/admin/settings', 'PUT', { key: `${k}_enabled`, value: v.enabled ? '1' : '0' }); }, settings.reload, `${l}: сохранено`)} />))}
        </div>)}
      </Card>

      <Card title="Плащ (покупается один раз, потом игрок загружает любые плащи)">
        <Loading error={settings.error} data={settings.data} />
        {settings.data && <FormBox busy={busy} submitLabel="Сохранить цену плаща" initial={{ value: settings.data['cape_price'] }} fields={[{ key: 'value', label: 'Цена плаща (ORBIT, 0 = не продаётся)', type: 'number' }]}
          onSubmit={(v) => act(() => call('/admin/settings', 'PUT', { key: 'cape_price', value: String(v.value ?? 0) }), settings.reload, 'Цена плаща сохранена')} />}
      </Card>

      <Card title="Привилегии в магазине (пустая цена = не продаётся)">
        <Loading error={privs.error} data={privs.data} />
        {privs.data && (<>
          <div className="flex flex-wrap gap-2">{privs.data.map((r) => <RankBadge key={r.code} rank={rankOf(r)} />)}</div>
          <Table rows={privs.data} cols={[['name', 'Привилегия'], ['code', 'Код'], ['weight', 'Уровень'], ['price_orbit', 'Цена'], ['description', 'Описание / особенности']]}
            actions={(r) => r.code === 'player' ? null : <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setPriv(r)}>Изменить</button>} />
        </>)}
        {priv && <FormBox busy={busy} submitLabel="Сохранить" initial={privInitial} onCancel={() => setPriv(null)}
          fields={[{ key: 'name', label: 'Название' }, { key: 'priceOrbit', label: `Цена «${priv.name}» (ORBIT)`, type: 'number' }, ...COLORS, { key: 'description', label: 'Особенности (каждая с новой строки)', type: 'textarea' }]}
          onSubmit={(v) => act(() => call(`/admin/shop/privileges/${priv.code}`, 'PUT', v).then(() => setPriv(null)), privs.reload, 'Сохранено')} />}
      </Card>

      <Card title="Новая привилегия">
        <p className="text-xs text-mute">Появится в магазине (если указана цена), в списке выдачи привилегий игрокам и в фильтре рангов. «Уровень» задаёт порядок: чем больше число, тем выше привилегия; игрок может купить только привилегию выше текущей. Пусто = выше всех существующих.</p>
        <FormBox key={createKey} busy={busy} submitLabel="Создать привилегию" initial={NEW_PRIV}
          fields={[{ key: 'code', label: 'Код (a-z, 0-9, _)', placeholder: 'quasar' }, { key: 'name', label: 'Название', placeholder: 'QUASAR' }, { key: 'weight', label: 'Уровень (число)', type: 'number' }, { key: 'priceOrbit', label: 'Цена (ORBIT, пусто = не продаётся)', type: 'number' }, ...COLORS,
            { key: 'description', label: 'Особенности (каждая с новой строки)', type: 'textarea' }]}
          onSubmit={(v) => act(() => call('/admin/shop/privileges', 'POST', v).then(() => setCreateKey((k) => k + 1)), privs.reload, 'Привилегия создана')} />
      </Card>

      <Card title={pkg ? `Пакет: ${pkg.name ?? 'новый'}` : 'Новый пакет пополнения'}>
        <FormBox busy={busy} submitLabel={pkg?.code ? 'Сохранить' : 'Создать'} initial={pkg ? camelPkg(pkg) : { currency: 'RUB', active: true, sortOrder: 0, bonusOrbit: 0 }} onCancel={pkg ? () => setPkg(null) : undefined}
          fields={[{ key: 'code', label: 'Код', readOnly: !!pkg?.code }, { key: 'name', label: 'Название' }, { key: 'orbitAmount', label: 'ORBIT', type: 'number' }, { key: 'bonusOrbit', label: 'Бонус ORBIT', type: 'number' },
            { key: 'priceMinor', label: 'Цена в копейках/центах', type: 'number' }, { key: 'currency', label: 'Валюта (RUB, USD…)' }, { key: 'sortOrder', label: 'Порядок', type: 'number' }, { key: 'active', label: 'Активен', type: 'checkbox' }]}
          onSubmit={(v) => act(() => pkg?.code ? call(`/admin/shop/packages/${pkg.code}`, 'PUT', v) : call('/admin/shop/packages', 'POST', v), pkgs.reload, 'Сохранено').then(() => setPkg(null))} />
      </Card>
      <Card title="Пакеты пополнения"><Loading error={pkgs.error} data={pkgs.data} />
        {pkgs.data && <Table rows={pkgs.data} cols={[['name', 'Название'], ['orbit_amount', 'ORBIT'], ['bonus_orbit', 'Бонус'], ['price_minor', 'Цена (мин. ед.)'], ['currency', 'Валюта'], ['active', 'Активен']]} actions={(r) => <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setPkg(r)}>Изменить</button>} />}</Card>
    </div>
  );
}
