(() => {
  const filters = [...document.querySelectorAll('[data-filter]')];
  const projects = [...document.querySelectorAll('[data-category]')];
  const status = document.getElementById('filter-status');
  filters.forEach(button => button.addEventListener('click', () => {
    const selected = button.dataset.filter;
    filters.forEach(filter => {
      const active = filter === button;
      filter.classList.toggle('active', active);
      filter.setAttribute('aria-pressed', String(active));
    });
    let visible = 0;
    projects.forEach(project => {
      const show = selected === 'all' || selected === project.dataset.category;
      project.hidden = !show;
      if (show) visible++;
    });
    status.textContent = `Showing ${visible} ${visible === 1 ? 'project' : 'projects'}.`;
  }));
})();
