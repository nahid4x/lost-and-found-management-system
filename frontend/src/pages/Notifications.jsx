import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, User, MessageCircle, Package, Bell, BellOff } from 'lucide-react';
import { Glass, Button, Empty, Skeleton, Reveal } from '../components/ui.jsx';
import { useLive } from '../context/Live.jsx';
import { useToast } from '../context/Toast.jsx';
import { api } from '../lib/api.js';
import { errMsg, timeAgo } from '../lib/util.js';
import { notifText } from '../lib/notifText.js';

const ICON = {
  match: <Sparkles size={20} strokeWidth={1.75} />,
  claim: <User size={20} strokeWidth={1.75} />,
  message: <MessageCircle size={20} strokeWidth={1.75} />,
  item: <Package size={20} strokeWidth={1.75} />,
};
// For a match, open the *other* party's item (the one that matched), not the viewer's own report.
const linkFor = (n) => (n.type === 'match' && (n.payload?.otherItemId || n.payload?.itemId) ? `/items/${n.payload.otherItemId ?? n.payload.itemId}` : n.type === 'message' ? '/messages' : n.payload?.itemId && n.type === 'item' ? `/items/${n.payload.itemId}` : '/claims');

function Toggle({ label, checked, onChange }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export default function Notifications() {
  const { t, i18n } = useTranslation();
  const { refreshCounts, socket } = useLive();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const load = () => api.get('/notify/notifications?limit=50').then((d) => setItems(d.items)).catch((e) => { toast.error(errMsg(e)); setItems([]); });

  // Opening this page counts as reading everything: the red dot on the bell goes away.
  useEffect(() => {
    load()
      .then(() => api.post('/notify/notifications/read', { all: true }))
      .then(() => refreshCounts())
      .catch(() => {});
    api.get('/notify/preferences').then((d) => setPrefs(d.preferences)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A notification that arrives while this page is open is read at once, so the dot does not come back.
  useEffect(() => {
    if (!socket) return undefined;
    const f = (n) => {
      setItems((l) => [n, ...(l ?? [])]);
      api.post('/notify/notifications/read', n.id ? { ids: [n.id] } : { all: true }).then(() => refreshCounts()).catch(() => {});
    };
    socket.on('notification:new', f);
    return () => socket.off('notification:new', f);
  }, [socket]); // eslint-disable-line react-hooks/exhaustive-deps

  const markAll = async () => { await api.post('/notify/notifications/read', { all: true }); setItems((l) => l.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))); refreshCounts(); };
  const markOne = async (n) => { if (n.readAt) return; await api.post('/notify/notifications/read', { ids: [n.id] }).catch(() => {}); setItems((l) => l.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x))); refreshCounts(); };
  const savePref = async (group, key, value) => {
    const prev = prefs; setPrefs((p) => ({ ...p, ...(group === 'emailWhenOnline' ? { emailWhenOnline: value } : { [group]: { ...p[group], [key]: value } }) }));
    try { await api.put('/notify/preferences', group === 'emailWhenOnline' ? { emailWhenOnline: value } : { [group]: { [key]: value } }); } catch (e) { setPrefs(prev); toast.error(errMsg(e)); }
  };

  return (
    <div className="container">
      <Reveal><div className="row"><h1 style={{ margin: 0, fontSize: '2.2rem' }}>{t('notif.title')}</h1><span className="spacer" /><Button size="sm" onClick={markAll}>{t('notif.markAll')}</Button></div></Reveal>
      <div className="grid two" style={{ marginTop: 18, alignItems: 'start' }}>
        <div className="col">
          {!items ? <Skeleton h={200} /> : !items.length ? <Empty icon={<BellOff size={40} strokeWidth={1.5} />} title={t('notif.quietTitle')}>{t('notif.quietText')}</Empty> : items.map((n) => {
            const tx = notifText(n, i18n.language);
            return (
              <Glass key={n.id} pad hover as={Link} to={linkFor(n)} onClick={() => markOne(n)} style={{ color: 'inherit', opacity: n.readAt ? 0.7 : 1, borderLeft: n.readAt ? undefined : '4px solid var(--teal)' }}>
                <div className="row"><span className="notif-ico" aria-hidden>{ICON[n.type] ?? <Bell size={20} strokeWidth={1.75} />}</span><div style={{ flex: 1 }}><strong>{tx.title}</strong><div className="muted small">{tx.body}</div></div><span className="faint small">{timeAgo(n.createdAt)}</span></div>
              </Glass>
            );
          })}
        </div>
        <Glass pad as="section" aria-label={t('notif.prefsLabel')}><h3>{t('notif.prefs')}</h3>
          {!prefs ? <Skeleton h={160} /> : (
            <div className="col">
              <strong className="small muted">{t('notif.inApp')}</strong>
              {['match', 'claim', 'message'].map((k) => <Toggle key={k} label={t(`notif.alert_${k}`)} checked={prefs.inApp[k]} onChange={(v) => savePref('inApp', k, v)} />)}
              <strong className="small muted" style={{ marginTop: 8 }}>{t('notif.email')}</strong>
              {['match', 'claim', 'message'].map((k) => <Toggle key={k} label={t(`notif.email_${k}`)} checked={prefs.email[k]} onChange={(v) => savePref('email', k, v)} />)}
              <Toggle label={t('notif.emailOnline')} checked={prefs.emailWhenOnline} onChange={(v) => savePref('emailWhenOnline', null, v)} />
              <p className="hint">{t('notif.emailHint')}</p>
            </div>
          )}
        </Glass>
      </div>
    </div>
  );
}