'use client';
import { useState } from 'react';
import { MODES } from '@/lib/modes';
import { Card, FormBox, Loading, Msg, Row, Table, useAction, useRes } from './ui';

export function ContentTab({ token, perms }: { token: string; perms: string[] }) {
  const canA = perms.includes('achievements.manage'), canS = perms.includes('seasons.manage');
  const ach = useRes<Row[]>(token, canA ? '/admin/achievements' : null);
  const seasons = useRes<Row[]>(token, canS ? '/admin/seasons' : null);
  const { msg, busy, run, call } = useAction(token);
  const [edit, setEdit] = useState<Row | null>(null);
  const act = (fn: () => Promise<unknown>, reload: () => Promise<void>, ok: string) => run(async () => { await fn(); await reload(); }, ok);
  const toForm = (r: Row) => ({ code: r.code, name: r.name, description: r.description, rarity: r.rarity, category: r.category, icon: r.icon, secret: r.secret, active: r.active, statMode: r.stat_mode ?? '', statKey: r.stat_key ?? '', threshold: r.threshold });

  return (
    <div className="space-y-4"><Msg msg={msg} />
      {canA && (<>
        <Card title={edit ? `Достижение: ${edit.name}` : 'Новое достижение'}>
          <p className="text-xs text-mute">Автоматическое условие: режим (или *), показатель (wins, kills, games, losses, deaths, playtime_seconds или ключ extra, например beds_broken) и порог. Без условия достижение выдаётся вручную или сервером.</p>
          <FormBox busy={busy} submitLabel={edit ? 'Сохранить' : 'Создать'} initial={edit ? toForm(edit) : { rarity: 'common', category: 'general', icon: '🏆', active: true }} onCancel={edit ? () => setEdit(null) : undefined}
            fields={[{ key: 'code', label: 'Код', readOnly: !!edit }, { key: 'name', label: 'Название' }, { key: 'description', label: 'Описание' }, { key: 'icon', label: 'Иконка (эмодзи)' },
              { key: 'rarity', label: 'Редкость', type: 'select', options: [['common', 'Обычное'], ['rare', 'Редкое'], ['epic', 'Эпическое'], ['legendary', 'Легендарное']] },
              { key: 'category', label: 'Категория', type: 'select', options: [['general', 'Общие'], ['bedwars', 'BedWars'], ['skywars', 'SkyWars'], ['murdermystery', 'Murder Mystery'], ['anarchy', 'Anarchy'], ['vanilla', 'Vanilla'], ['social', 'Социальные'], ['seasonal', 'Сезонные']] },
              { key: 'statMode', label: 'Режим условия', type: 'select', options: [['*', 'Все режимы'], ...MODES.map((m) => [m.code, m.name] as [string, string])] }, { key: 'statKey', label: 'Показатель' }, { key: 'threshold', label: 'Порог', type: 'number' },
              { key: 'secret', label: 'Секретное', type: 'checkbox' }, { key: 'active', label: 'Активно', type: 'checkbox' }]}
            onSubmit={(v) => act(() => edit ? call(`/admin/achievements/${edit.code}`, 'PUT', v) : call('/admin/achievements', 'POST', v), ach.reload, 'Сохранено').then(() => setEdit(null))} />
        </Card>
        <Card title="Выдать достижение вручную">
          <FormBox busy={busy} submitLabel="Выдать" fields={[{ key: 'code', label: 'Достижение', type: 'select', options: (ach.data ?? []).map((a) => [a.code, a.name]) }, { key: 'nick', label: 'Ник игрока' }]}
            onSubmit={(v) => v.code && v.nick && act(() => call(`/admin/achievements/${v.code}/grant/${encodeURIComponent(v.nick)}`), ach.reload, 'Достижение выдано')} />
        </Card>
        <Card title="Достижения"><Loading error={ach.error} data={ach.data} />
          {ach.data && <Table rows={ach.data} cols={[['icon', ''], ['name', 'Название'], ['category', 'Категория'], ['rarity', 'Редкость'], ['stat_mode', 'Режим'], ['stat_key', 'Показатель'], ['threshold', 'Порог'], ['secret', 'Секрет'], ['active', 'Активно']]}
            actions={(r) => <><button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setEdit(r)}>Изменить</button> <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" onClick={() => window.confirm('Удалить достижение у всех игроков?') && act(() => call(`/admin/achievements/${r.code}`, 'DELETE'), ach.reload, 'Удалено')}>Удалить</button></>} />}</Card>
      </>)}
      {canS && (<>
        <Card title="Новый сезон (для лидербордов «Сезон»)">
          <FormBox busy={busy} submitLabel="Создать" fields={[{ key: 'name', label: 'Название' }, { key: 'startsAt', label: 'Начало', type: 'datetime' }, { key: 'endsAt', label: 'Конец', type: 'datetime' }]}
            onSubmit={(v) => act(() => call('/admin/seasons', 'POST', v), seasons.reload, 'Сезон создан')} />
        </Card>
        <Card title="Сезоны"><Loading error={seasons.error} data={seasons.data} />
          {seasons.data && <Table rows={seasons.data} cols={[['name', 'Название'], ['starts_at', 'Начало'], ['ends_at', 'Конец']]} actions={(r) => <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" onClick={() => window.confirm('Удалить сезон?') && act(() => call(`/admin/seasons/${r.id}`, 'DELETE'), seasons.reload, 'Удалено')}>Удалить</button>} />}</Card>
      </>)}
    </div>
  );
}
