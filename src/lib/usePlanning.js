import { useEffect, useRef, useState } from 'react';
import { apiFetch } from './apiClient.js';
import { isPlan } from '../../lib/planning-schema.js';

const endpoint = '/api/contributions-history?resource=planning';

export function usePlanning(auth, onAuthFail) {
  const [record, setRecord] = useState(null);
  const [history, setHistory] = useState(null);
  const [pending, setPending] = useState(null);
  const [status, setStatus] = useState('loading');
  const [attempt, retry] = useState(0);
  const fail = useRef(onAuthFail);
  fail.current = onAuthFail;
  const saving = useRef(false);
  const active = useRef(false);
  const owner = !!auth?.feedOwner;
  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(url) {
      const res = await apiFetch(url, { cache: 'no-store', signal });
      if (res.status === 401 && !signal.aborted) fail.current?.();
      if (!res.ok) throw new Error();
      return res.json();
    }
    load(endpoint).then(data => {
      if (!isPlan(data.plan) || !Object.hasOwn(data, 'revision')) throw new Error();
      if (!signal.aborted) { setRecord(data); setStatus('ready'); }
    }).catch(() => { if (!signal.aborted) setStatus('error'); });
    load('/api/contributions-history?resource=networth-history')
      .then(data => { if (!signal.aborted) setHistory(data.history); })
      .catch(() => { if (!signal.aborted) setHistory(null); });
    if (owner) load('/api/fidelity-pending').then(data => {
      if (!signal.aborted && ['transactions', 'bondIncome', 'unmapped'].every(key => Array.isArray(data[key]))) {
        setPending(data);
      }
    }).catch(() => { if (!signal.aborted) setPending(null); });
    return () => { active.current = false; controller.abort(); };
  }, [attempt, owner]);

  async function save(plan) {
    if (!record || saving.current || status === 'conflict') return;
    saving.current = true;
    setStatus('saving');
    try {
      const response = await apiFetch(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, expectedRevision: record.revision }),
      });
      if (!active.current) return;
      if (response.status === 401) { fail.current?.(); return; }
      if (response.status === 409) { setStatus('conflict'); return; }
      if (response.status === 413) { setStatus('tooLarge'); return; }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!isPlan(data.plan) || !data.revision) throw new Error();
      if (active.current) { setRecord(data); setStatus('saved'); }
    } catch { if (active.current) setStatus('saveError'); }
    finally { saving.current = false; }
  }
  function reload() {
    if (saving.current) return;
    setRecord(null);
    setPending(null);
    setHistory(null);
    setStatus('loading');
    retry(n => n + 1);
  }
  return { record, status, save, reload, history, pending: owner ? pending : undefined };
}
