// Sean Wei — whzuos.github.io interactive behaviors
// Uses native <dialog closedby="any"> with light-dismiss fallback, theme sync, email copy, and Toronto 4-season ambience.

import { initSeasonalAmbience } from './seasons.js';

const root = document.documentElement;
const themeToggle = document.getElementById('theme-toggle');
const copyBtn = document.getElementById('copy-email-btn');
const dialog = document.getElementById('game-stage');
const stageTitle = document.getElementById('stage-title');
const stageControls = document.getElementById('stage-controls');
const stageRepoLink = document.getElementById('stage-repo-link');
const stageTabLink = document.getElementById('stage-tab-link');
const stageFrame = document.getElementById('stage-frame');
const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function getEffectiveTheme() {
  const explicit = root.getAttribute('data-theme');
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return systemDarkQuery.matches ? 'dark' : 'light';
}

function syncIframeTheme() {
  if (!stageFrame || !stageFrame.contentWindow) return;
  try {
    stageFrame.contentWindow.postMessage({ type: 'sw-theme', theme: getEffectiveTheme() }, '*');
  } catch (_) {}
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('sw-theme', next);
    } catch (_) {}
    syncIframeTheme();
  });
}

systemDarkQuery.addEventListener('change', () => {
  if (!root.hasAttribute('data-theme')) {
    syncIframeTheme();
  }
});

if (copyBtn) {
  let resetTimer = 0;
  copyBtn.addEventListener('click', async () => {
    const email = copyBtn.getAttribute('data-email') || 'swei77506@gmail.com';
    try {
      await navigator.clipboard.writeText(email);
      copyBtn.textContent = 'Copied';
    } catch (_) {
      copyBtn.textContent = email;
    }
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      copyBtn.textContent = 'Copy email';
    }, 1800);
  });
}

function openGameModal(button) {
  if (!dialog || !stageFrame) return;
  const slug = button.getAttribute('data-game-slug');
  const title = button.getAttribute('data-game-title') || 'Game';
  const controls = button.getAttribute('data-game-controls') || '';
  const repo = button.getAttribute('data-game-repo') || 'https://github.com/WHzuoS';
  const gameUrl = `games/${slug}/index.html?embed=1&theme=${encodeURIComponent(getEffectiveTheme())}`;

  stageTitle.textContent = title;
  stageControls.textContent = controls;
  stageRepoLink.href = repo;
  stageTabLink.href = `games/${slug}/`;
  stageFrame.src = gameUrl;

  dialog.showModal();
  stageFrame.addEventListener(
    'load',
    () => {
      syncIframeTheme();
      try {
        stageFrame.focus();
        stageFrame.contentWindow?.focus();
      } catch (_) {}
    },
    { once: true }
  );
}

for (const btn of document.querySelectorAll('.game-launch-btn')) {
  btn.addEventListener('click', () => openGameModal(btn));
}

if (dialog) {
  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    if (stageFrame) {
      stageFrame.src = 'about:blank';
    }
  });

  // Safari fallback for declarative <dialog closedby="any"> light-dismiss
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dialog && isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

initSeasonalAmbience({
  getTheme: getEffectiveTheme,
  isModalOpen: () => Boolean(dialog && dialog.open),
});
