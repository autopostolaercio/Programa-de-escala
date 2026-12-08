import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('site-header');
const initialState = JSON.stringify({ ready: false, entered: false, view: 'completa', name: null });
const subscribe = callback => {
  window.addEventListener('escala:header-state', callback);
  return () => window.removeEventListener('escala:header-state', callback);
};
const snapshot = () => root.dataset.state || initialState;

function Icon({ name, className = '' }) {
  return <svg className={`icon ${className}`} aria-hidden="true"><use href={`/icons.svg#${name}`} /></svg>;
}

function Header() {
  const state = JSON.parse(useSyncExternalStore(subscribe, snapshot));
  const [expanded, setExpanded] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const menuButton = useRef(null);

  useEffect(() => {
    const updateDate = () => setToday(new Date());
    const timer = setInterval(updateDate, 60_000);
    document.addEventListener('visibilitychange', updateDate);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateDate);
    };
  }, []);

  useEffect(() => {
    const desktop = matchMedia('(min-width: 901px)');
    const closeOnDesktop = () => { if (desktop.matches) setExpanded(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setExpanded(false);
        menuButton.current?.focus();
      }
    };
    const onPointerDown = event => { if (!root.contains(event.target)) setExpanded(false); };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [expanded]);

  function navigate(action) {
    // Keep a visible return target when an action opens the existing dialog.
    if (expanded) menuButton.current?.focus();
    setExpanded(false);
    window.dispatchEvent(new CustomEvent('escala:header-action', { detail: action }));
  }

  const initials = state.name?.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('');
  const context = !state.entered ? 'Portal da equipe' : state.view === 'minha' ? 'Minha escala' : 'Escala da equipe';
  const dateIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return <>
    <div className="header-main">
      <a className="header-brand" href="/" onClick={event => { event.preventDefault(); navigate('inicio'); }} aria-label="Escala do Posto — início">
        <span className="header-logo"><Icon name="calendar" /><span className="header-logo-detail" /></span>
        <div className="header-wordmark"><span className="header-eyebrow">AUTO POSTO</span><h1 className="header-title">Escala do Posto<span className="header-brand-dot">.</span></h1></div>
      </a>

      <button ref={menuButton} className="header-menu-toggle" type="button" aria-expanded={expanded} aria-controls="header-links" aria-label={expanded ? 'Fechar menu de navegação' : 'Abrir menu de navegação'} onClick={() => setExpanded(value => !value)}>
        <Icon name={expanded ? 'close' : 'menu'} />
      </button>

      <div id="header-links" className="header-links" data-open={expanded}>
        <nav className="header-nav" aria-label="Consulta de escalas">
          <button type="button" data-aba="minha" disabled={!state.ready} aria-pressed={state.entered && state.view === 'minha'} onClick={() => navigate('minha')}><Icon name="user" /><span>Minha escala</span></button>
          <button type="button" data-aba="completa" disabled={!state.ready} aria-pressed={state.entered && state.view === 'completa'} onClick={() => navigate('completa')}><Icon name="users" /><span>Equipe</span></button>
        </nav>
        <div className="header-actions">
          {state.entered && <button id="inicio" className="header-profile" type="button" onClick={() => navigate('inicio')} aria-label="Trocar consulta">
            <span className="header-avatar" aria-hidden="true">{initials || <Icon name="user" />}</span>
            <span className="header-profile-copy"><strong>{state.name || 'Sua consulta'}</strong><small>Trocar consulta</small></span><Icon name="chevron-down" />
          </button>}
          <a className="header-admin" href="/admin/"><Icon name="shield" /><span>Administração</span><Icon name="arrow" /></a>
        </div>
      </div>
    </div>
    <div className="header-context">
      <div className="header-context-inner">
        <div className="header-location"><Icon name="grid" /><span>{context}</span><span className="header-context-divider" /><span className="header-motto">Cada turno. Cada pessoa. Tudo em dia.</span></div>
        <time className="header-date" dateTime={dateIso}><Icon name="calendar" /><span className="header-date-full">{today.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span className="header-date-short">{today.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}</span></time>
      </div>
    </div>
  </>;
}

if (root) createRoot(root).render(<Header />);
