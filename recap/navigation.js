addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest('input,textarea,select,[contenteditable]')) return;
  const direction = { ArrowLeft: 'prev', ArrowRight: 'next' }[event.key];
  const link = direction && document.querySelector(`a[rel="${direction}"]`);
  if (link) {
    event.preventDefault();
    location.assign(link.href);
  }
});
