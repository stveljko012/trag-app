import { ArrowUp, Sparkles } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { MileageAnswer, Searching } from '../components/assistant/MockAssistant';
import { SEARCH_MS, SUGGESTIONS } from '../lib/mockAssistant';
import { PageTitle } from '../components/PageTitle';

// MOCK for a screen recording, see lib/mockAssistant.ts.

type Turn = { id: number; prompt: string; status: 'searching' | 'done' };

export function AssistantPage() {
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);
  const searching = turns.some((t) => t.status === 'searching');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function ask(prompt: string) {
    const text = prompt.trim();
    if (!text || searching) return;
    const id = nextId.current++;
    setTurns((t) => [...t, { id, prompt: text, status: 'searching' }]);
    setInput('');
    const timer = window.setTimeout(() => {
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, status: 'done' } : turn)));
    }, SEARCH_MS);
    timers.current.push(timer);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(input);
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6 max-md:p-4">
      <PageTitle>
        <h1 className="text-2xl font-bold tracking-[-0.01em]">Asistent</h1>
      </PageTitle>

      <div className="flex flex-1 flex-col gap-5">
        {turns.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
              <Sparkles size={26} />
            </span>
            <div>
              <div className="text-lg font-semibold">Pitajte bilo šta o voznom parku</div>
              <div className="mt-1 text-sm text-muted">
                Kilometraža, stajanja, lokacije, vozači.
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => ask(s)}
                  className="rounded-full border border-border bg-surface px-3 py-1.5 text-[0.85rem] hover:bg-surface-muted"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn) => (
          <div key={turn.id} className="flex flex-col gap-3">
            <div className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-dark px-4 py-2.5 text-[0.95rem] text-white animate-rise-in">
              {turn.prompt}
            </div>
            {turn.status === 'searching' ? <Searching /> : <MileageAnswer />}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={submit}
        className="sticky bottom-4 flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 pl-4 shadow-float"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Postavite pitanje…"
          className="h-10 min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || searching}
          aria-label="Pošalji"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white transition-colors hover:enabled:bg-primary-hover disabled:opacity-40"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
