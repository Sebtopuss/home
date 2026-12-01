import { useEffect, useRef, useState } from 'preact/hooks';
import type { ViewModel, ChatMessage } from '../types.ts';
import { api } from '../api.ts';
import { errorText } from '../store.ts';
import { PupAvatar } from '../components/PupAvatar.tsx';
import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';

export function Pup({ v }: { v: ViewModel }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const chatOff = !v.pup.enabled || (v.role === 'guest' && !v.pup.guestChat);
  const napping = !chatOff && v.role === 'guest' && !v.pup.guestChatReady;
  const canChat = !chatOff && !napping;

  useEffect(() => { if (canChat) api.pupThread().then(r => setMessages(r.messages)).catch(() => {}); }, [canChat, v.role]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [messages.length, thinking]);

  async function send(e: Event) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg || thinking) return;
    setText(''); setErr(''); setThinking(true);
    setMessages(m => [...m, { from: 'you', text: msg, at: Date.now() }]);
    try {
      const { reply } = await api.pupChat(msg);
      setMessages(m => [...m, { from: 'pup', text: reply, at: Date.now() }]);
    } catch (x) {
      setErr(errorText(x));
      setMessages(m => m.slice(0, -1));
      setText(msg);
    } finally { setThinking(false); }
  }

  return (
    <main class="screen pup-screen">
      <div class="pup-hero">
        <PupAvatar avatar={v.pup.avatar} size={168} sleepy={napping} />
        {v.pup.mood && <span class="mood">{v.pup.mood}</span>}
        {v.pup.line && <p class="pup-line">“{v.pup.line}”</p>}
      </div>
      <div class="chat" aria-live="polite">
        {canChat && messages.length === 0 && !thinking && <p class="empty center">{t('Say hi to Pup!')}</p>}
        {messages.map(m => <div class={`msg ${m.from}`}>{m.text}</div>)}
        {thinking && <div class="msg pup typing" aria-label={t('Pup is thinking…')}><i /><i /><i /></div>}
        {chatOff && <p class="empty center">{t('Chatting with Pup is switched off.')}</p>}
        {napping && <p class="empty center">{t('Pup is napping. Chat comes back soon.')}</p>}
        <div ref={end} />
      </div>
      {err && <p class="error center" role="alert">{err}</p>}
      {canChat && (
        <form class="compose" onSubmit={send}>
          <input type="text" maxLength={500} enterkeyhint="send" aria-label={t('Say something to Pup…')} placeholder={t('Say something to Pup…')}
            value={text} onInput={e => setText((e.target as HTMLInputElement).value)} />
          <button type="submit" class="icon-btn primary" aria-label={t('Send')} disabled={!text.trim() || thinking}><Icon name="send" /></button>
        </form>
      )}
    </main>
  );
}
