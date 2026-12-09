import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('site-header');
const initialState = JSON.stringify({ ready: false, entered: false, view: 'completa', name: null });
const subscribe = callback => {
  window.addEventListener('escala:header-state', callback);
  return () => window.removeEventListener('escala:header-state', callback);
};
const snapshot = () => root.dataset.state || initialState;

const views = [
  { id: 'minha', label: 'Minha escala', icon: 'user' },
  { id: 'completa', label: 'Escala da equipe', icon: 'users' },
];

function Icon({ name, className = '' }) {
  return <svg className={`icon ${className}`} aria-hidden="true"><use href={`/icons.svg#${name}`} /></svg>;
}

function ConsultationMenu({ state }) {
  const [expanded, setExpanded] = useState(false);
  const disclosure = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    const dismissOnOutsidePress = event => {
      if (!disclosure.current?.contains(event.target)) setExpanded(false);
    };
    document.addEventListener('pointerdown', dismissOnOutsidePress);
    return () => document.removeEventListener('pointerdown', dismissOnOutsidePress);
  }, [expanded]);

  function closeAndRestoreFocus() {
    trigger.current.focus();
    setExpanded(false);
  }

  function navigate(action) {
    closeAndRestoreFocus();
    window.dispatchEvent(new CustomEvent('escala:header-action', { detail: action }));
  }

  const current = views.find(view => view.id === state.view);

  return <div className="consultation-switcher" ref={disclosure} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
  }} onKeyDown={event => {
    if (expanded && event.key === 'Escape') {
      event.preventDefault();
      closeAndRestoreFocus();
    }
  }}>
    <button ref={trigger} className="consultation-trigger" type="button" aria-expanded={expanded}
      aria-controls="header-consultations" onClick={() => setExpanded(value => !value)}>
      <span className="consultation-trigger-icon"><Icon name={current.icon} /></span>
      <span className="consultation-trigger-copy">
        <strong>Consultas</strong>
        <small>{current.label}</small>
      </span>
      <Icon name="chevron-down" className="consultation-chevron" />
    </button>

    <nav id="header-consultations" className="consultation-panel" aria-label="Consultas da escala" hidden={!expanded}>
      {views.map(view => <button key={view.id} type="button" className="consultation-option"
        data-aba={view.id} disabled={!state.ready} aria-current={state.view === view.id ? 'true' : undefined}
        onClick={() => navigate(view.id)}>
        <span className="consultation-option-icon"><Icon name={view.icon} /></span>
        <span className="consultation-option-copy">
          <strong>{view.label}</strong>
          {view.id === 'minha' && state.name && <small>{state.name}</small>}
        </span>
        {state.view === view.id && <Icon name="check" className="consultation-check" />}
      </button>)}
      {state.name && <div className="consultation-secondary">
        <button className="consultation-option" type="button" disabled={!state.ready} onClick={() => navigate('nome')}>
          <span className="consultation-option-icon"><Icon name="user" /></span>
          <span className="consultation-option-copy">Escolher outro nome</span>
        </button>
      </div>}
    </nav>
  </div>;
}

function Header() {
  const state = JSON.parse(useSyncExternalStore(subscribe, snapshot));
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const updateDate = () => setToday(new Date());
    const timer = setInterval(updateDate, 60_000);
    document.addEventListener('visibilitychange', updateDate);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateDate);
    };
  }, []);

  const dateIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return <div className="header-main">
    <a className="header-brand" href="/">
      <span className="header-logo"><Icon name="calendar" /></span>
      <div className="header-wordmark">
        <span className="header-eyebrow">AUTO POSTO</span>
        <h1 className="header-title">Escala do Posto<span className="header-brand-dot" aria-hidden="true">.</span></h1>
      </div>
    </a>
    <time className="header-date" dateTime={dateIso}>
      <Icon name="calendar" />
      <span>{today.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </time>
    {state.entered && <ConsultationMenu state={state} />}
  </div>;
}

if (root) createRoot(root).render(<Header />);
