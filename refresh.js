(() => {
  const button = document.getElementById('refreshJournal');
  const status = document.getElementById('refreshStatus');
  const link = document.getElementById('importFlex');
  const stamp = document.getElementById('lastUpdated') || document.getElementById('updated');
  const hint = 'Dans GitHub, sélectionne Run workflow sur main puis confirme. Le rapport peut être décalé.';
  let baseline, timer, deadline = 0;
  const waiting = () => deadline > Date.now();

  async function check(manual) {
    if (button.disabled) return;
    button.disabled = true;
    if (manual) status.textContent = 'Vérification du dernier import…';
    try {
      const response = await fetch('data/trades.json?ts=' + Date.now(), {cache:'no-store'});
      if (!response.ok) throw Error();
      const payload = await response.json();
      const next = payload.last_updated;
      if (!next || !Array.isArray(payload.trades)) throw Error();
      const displayed = stamp.textContent;
      if (!baseline && displayed.includes('UTC')) baseline = displayed.split(' : ').pop().replace(/^Import du /,'').trim();
      if (baseline && baseline !== next) {
        clearTimeout(timer);
        location.reload();
        return;
      }
      baseline = next;
      if (!displayed || displayed.startsWith('Import du ')) stamp.textContent = 'Import du ' + next;
      if (displayed.startsWith('Erreur')) { location.reload(); return; }
      if (waiting()) status.textContent = hint + ' Vérification automatique en cours…';
      else if (manual || deadline) status.textContent = 'Aucun nouvel import publié. Pour relancer IBKR, clique sur « Importer depuis IBKR ».';
    } catch {
      status.textContent = 'Impossible de vérifier le journal. Réessaie dans un instant.';
    } finally {
      button.disabled = false;
      clearTimeout(timer);
      if (waiting()) timer = setTimeout(() => check(false), 20000);
    }
  }
  button.onclick = () => check(true);
  link.onclick = () => {
    deadline = Date.now() + 15 * 60 * 1000;
    status.textContent = hint;
    check(false);
  };
  window.addEventListener('focus', () => { if (waiting()) check(false); });
  if (stamp.id === 'updated') check(false);
})();