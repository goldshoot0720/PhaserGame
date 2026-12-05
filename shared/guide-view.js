// Keep the player running in its original frame when the guide opens inside a dialog.
if (window.parent !== window && new URLSearchParams(location.search).has('embedded')) {
  document.documentElement.classList.add('embedded-guide');
  for (const link of document.links) {
    const url = new URL(link.href);
    if (url.pathname === location.pathname && url.hash) continue;
    if (link.hasAttribute('download')) continue;
    const label = document.createElement('span');
    label.textContent = link.textContent;
    link.replaceWith(label);
  }
}
