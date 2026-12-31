// Applies the saved theme, colors and font before the first paint, so there is no flash. Settings calls it again after a change.
function applyLook() {
  const root = document.documentElement;
  root.dataset.look = localStorage.getItem('diary:look') ?? '';
  root.dataset.theme = localStorage.getItem('diary:theme') ?? '';
  root.dataset.font = localStorage.getItem('diary:font') ?? '';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--top').trim(); // the bar of the browser
}
applyLook();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
