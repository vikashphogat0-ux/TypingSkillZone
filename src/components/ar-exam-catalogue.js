(() => {
  'use strict';
  const root = document.getElementById('ar-exam-catalogue');
  if (!root) return;
  const groupsNode = document.getElementById('ar-exam-groups');
  const cardsNode = document.getElementById('ar-exam-cards');
  const searchNode = document.getElementById('ar-exam-search');
  const countNode = document.getElementById('ar-exam-count');
  const statusNode = document.getElementById('ar-exam-status');
  let groups = [];
  let profiles = [];
  let selectedGroup = 'all';

  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };
  const formatDuration = seconds => {
    if (!seconds) return 'Duration not stated';
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return remainder ? minutes + 'm ' + remainder + 's' : minutes + ' min';
  };
  function renderGroups() {
    groupsNode.replaceChildren();
    const items = [{ slug: 'all', name: 'All popular exams', profile_count: profiles.length }, ...groups];
    items.forEach(group => {
      const button = element('button', 'ar-exam-group' + (selectedGroup === group.slug ? ' is-active' : ''), group.name + ' · ' + Number(group.profile_count || 0));
      button.type = 'button';
      button.setAttribute('aria-pressed', selectedGroup === group.slug ? 'true' : 'false');
      button.addEventListener('click', () => {
        selectedGroup = group.slug;
        renderGroups();
        renderCards();
      });
      groupsNode.append(button);
    });
  }
  function renderCards() {
    const term = String(searchNode.value || '').trim().toLocaleLowerCase();
    const visible = profiles.filter(profile => {
      const groupMatch = selectedGroup === 'all' || (profile.groups || []).some(group => group.slug === selectedGroup);
      const searchMatch = !term || [profile.title, profile.language, profile.slug, ...(profile.groups || []).map(group => group.name)].some(value => String(value || '').toLocaleLowerCase().includes(term));
      return groupMatch && searchMatch;
    });
    countNode.textContent = visible.length + ' examination profiles · ' + groups.length + ' groups';
    cardsNode.replaceChildren();
    if (!visible.length) {
      cardsNode.append(element('p', 'ar-exam-empty', 'No examination profiles match this filter.'));
      return;
    }
    visible.forEach(profile => {
      const card = element('article', 'ar-exam-card');
      const top = element('div', 'ar-exam-card__top');
      top.append(element('span', 'ar-exam-card__group', (profile.groups || []).length > 1 ? (profile.groups.length + ' popular groups') : ((profile.groups || [])[0]?.name || 'Popular exam')));
      top.append(element('span', 'ar-exam-review', profile.verificationStatus === 'verified' ? 'Verified' : 'Review required'));
      const title = element('h3', '', profile.title);
      const language = element('p', 'ar-exam-card__language', profile.language || 'Language not stated');
      const meta = element('div', 'ar-exam-card__meta');
      meta.append(element('span', '', formatDuration(profile.durationSec)));
      meta.append(element('span', '', profile.passageQuantity && profile.passageUnit ? profile.passageQuantity + ' ' + profile.passageUnit : 'Passage quantity not stated'));
      const link = element('a', 'btn btn-outline btn-sm', 'View examination profile');
      link.href = '/exam-profiles/' + encodeURIComponent(profile.slug);
      card.append(top, title, language, meta, link);
      cardsNode.append(card);
    });
  }
  async function load() {
    statusNode.textContent = 'Loading TypingSkillZone examination profiles…';
    try {
      const response = await fetch('/api/popular-exams', { headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Examination catalogue could not be loaded.');
      groups = Array.isArray(data.groups) ? data.groups : [];
      profiles = Array.isArray(data.profiles) ? data.profiles : [];
      renderGroups();
      renderCards();
      statusNode.textContent = 'TypingSkillZone catalogue · ' + Number(data.totalProfiles || profiles.length) + ' profiles · review status shown per profile';
    } catch (error) {
      statusNode.textContent = error.message;
      cardsNode.replaceChildren(element('p', 'ar-exam-empty', 'The additional examination catalogue is temporarily unavailable. Other TypingSkillZone examinations remain available below.'));
    }
  }
  searchNode.addEventListener('input', renderCards);
  load();
})();
