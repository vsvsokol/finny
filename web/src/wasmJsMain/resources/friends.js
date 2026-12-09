(() => {
  'use strict';
  const characterColors = {
    ZVEZDOCHKA: '#fff0bc', ROGATIK: '#ffe0e8', BANTIK: '#d8f0e2',
    PUSHISTIK: '#daebff', LUCHIK: '#ffe4cc'
  };
  const dateShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const plurals = new Intl.PluralRules('ru-RU');

  function quantity(value, words) {
    return words[plurals.select(value)] || words.many;
  }

  function cell(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function avatar(character) {
    character = Object.hasOwn(characterColors, character) ? character : 'PUSHISTIK';
    const image = cell('img', 'finney-avatar');
    image.src = 'friends-art/' + character.toLowerCase() + '.webp';
    image.alt = '';
    image.style.setProperty('--avatar', characterColors[character]);
    return image;
  }

  function mount(container, field, action, close) {
    container.innerHTML = `
      <div class="finney-tabs" role="tablist" aria-label="Разделы друзей">
        <button id="finney-week-tab" type="button" role="tab" aria-selected="true" aria-controls="finney-week">Эта неделя</button>
        <button id="finney-friends-tab" type="button" role="tab" aria-selected="false" aria-controls="finney-list">Мои друзья <span data-count hidden></span></button>
      </div>
      <section id="finney-week" class="finney-week" role="tabpanel" aria-labelledby="finney-week-tab">
        <section class="finney-score" aria-labelledby="finney-score-title">
          <div class="finney-hero">
            <div class="finney-hero-copy">
              <p class="finney-dates"><span aria-hidden="true">✦</span> <span data-dates></span></p>
              <h2 id="finney-score-title">Твой результат</h2>
              <p class="finney-total"><strong data-total>—</strong> <span data-total-label>отметок</span></p>
            </div>
            <img class="finney-mascot" src="friends-art/week.webp" alt="">
          </div>
          <div class="finney-today">
            <div class="finney-today-header">
              <h3>Задания на сегодня</h3>
              <span class="finney-daily-count" data-today>—</span>
            </div>
            <ul class="finney-tasks">
              <li><span class="finney-check" aria-hidden="true"></span><span>Пополнить копилку<span class="finney-sr" data-mark="savings"></span></span></li>
              <li><span class="finney-check" aria-hidden="true"></span><span>Разложить деньги по конвертам<span class="finney-sr" data-mark="plan"></span></span></li>
              <li><span class="finney-check" aria-hidden="true"></span><span>Пройти учебное задание<span class="finney-sr" data-mark="lesson"></span></span></li>
            </ul>
            <button type="button" class="finney-button finney-peach" data-play>К игре <span aria-hidden="true">↗</span></button>
          </div>
        </section>
        <section class="finney-board" aria-labelledby="finney-board-title">
          <div class="finney-board-head">
            <div><h2 id="finney-board-title">Рейтинг друзей</h2><p data-remaining></p></div>
            <span class="finney-medal" aria-hidden="true">★</span>
          </div>
          <div class="finney-cols" aria-hidden="true"><span>Место</span><span>Игрок</span><span>Отметки</span></div>
          <ol class="finney-ranks" data-board></ol>
          <p class="finney-hint" data-hint role="status">Загружаем рейтинг…</p>
          <div class="finney-board-preference" data-sharing hidden>
            <p>Друзья увидят твой ник, питомца и отметки этой недели.</p>
            <button type="button" class="finney-button finney-peach" data-preference>Участвовать в рейтинге</button>
          </div>
          <button type="button" class="finney-button" data-retry hidden>Обновить рейтинг</button>
        </section>
      </section>
      <section id="finney-list" class="finney-friends" role="tabpanel" aria-labelledby="finney-friends-tab" hidden>
        <section class="finney-contacts">
          <h2>Мои друзья</h2>
          <p data-contacts-note></p>
          <ul class="finney-contact-list" data-friends-list></ul>
          <button type="button" class="finney-button" data-retry-friends hidden>Обновить список</button>
          <div class="finney-board-preference" data-privacy hidden>
            <button type="button" class="finney-button" data-hide-ranking>Скрыть мой результат</button>
          </div>
        </section>
        <section class="finney-invites">
          <h2>Добавить друга</h2>
          <form data-invite></form>
          <p class="friends-notice" role="status"></p>
          <div class="finney-requests" data-requests hidden>
            <h3>Входящие запросы</h3>
            <ul class="finney-contact-list" data-incoming></ul>
          </div>
          <div class="finney-requests" data-outgoing hidden>
            <h3>Отправленные запросы</h3>
            <ul class="finney-contact-list" data-sent></ul>
          </div>
        </section>
      </section>`;
    const find = (selector) => container.querySelector(selector);
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    const form = find('[data-invite]');
    const login = field(form, 'Ник друга', 'login', 'text', 'off');
    login.placeholder = 'Например, finny_fox';
    const submit = cell('button', 'finney-button finney-peach', 'Отправить запрос');
    submit.type = 'submit';
    form.append(submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      action('friend-request', { login: login.value.trim() });
    });
    const retry = () => action('friends-refresh');
    find('[data-retry]').onclick = retry;
    find('[data-retry-friends]').onclick = retry;
    find('[data-play]').onclick = close;
    find('[data-preference]').onclick = () => action('ranking-preference', { enabled: true });
    find('[data-hide-ranking]').onclick = () => action('ranking-preference', { enabled: false });
    let rankingKey, friendsKey, lastNotice;

    function selectTab(selected) {
      for (const tab of tabs) {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        find('#' + tab.getAttribute('aria-controls')).hidden = !active;
      }
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        const next = { ArrowLeft: tabs[1 - index], ArrowRight: tabs[1 - index], Home: tabs[0], End: tabs[1] }[event.key];
        if (!next) return;
        event.preventDefault();
        selectTab(next);
        next.focus();
      });
    });
    selectTab(tabs[0]);

    function scoreRow(player) {
      const row = cell('li', player.self ? 'finney-rank is-you' : 'finney-rank');
      const place = cell('span', 'finney-place' + (player.place === 1 ? ' first' : ''), player.place ?? '—');
      const name = cell('span', 'finney-pet-name');
      name.append(avatar(player.character), cell('span', '', player.self ? 'Ты' : player.login));
      const points = cell('span', 'finney-points', player.points);
      row.append(place, name, points);
      return row;
    }

    function updateRanking(ranking, error) {
      const key = JSON.stringify([ranking, error]);
      if (key === rankingKey) return;
      rankingKey = key;
      const player = ranking?.players.find(entry => entry.self);
      const points = player?.points;
      find('[data-total]').textContent = points ?? '—';
      find('[data-total-label]').textContent = quantity(points ?? 0, { one: 'отметка', few: 'отметки', many: 'отметок' });
      const today = ranking?.actionsToday || [];
      find('[data-today]').textContent = ranking ? today.length + ' из 3' : '—';
      for (const mark of container.querySelectorAll('[data-mark]')) {
        const done = today.includes(mark.dataset.mark);
        const check = mark.parentElement.previousElementSibling;
        check.textContent = done ? '✓' : '';
        check.classList.toggle('done', done);
        mark.textContent = ranking ? (done ? ' — выполнено' : ' — осталось') : '';
      }

      let dates = '', remaining = '', hint = error || 'Загружаем рейтинг…';
      const enabled = ranking?.enabled;
      if (ranking) {
        const start = new Date(ranking.startsOn), end = new Date(ranking.endsOn);
        dates = (start.getUTCMonth() === end.getUTCMonth() ? start.getUTCDate() : dateShort.format(start)) + '–' + dateShort.format(end);
        const days = ranking.daysRemaining;
        remaining = days === 0 ? 'Сегодня последний день' : 'До конца недели ' + days + ' ' + quantity(days, { one: 'день', few: 'дня', many: 'дней' });
        if (!enabled) hint = 'Включи участие, чтобы сравнить результат с друзьями.';
        else if (ranking.players.length === 1) hint = 'Здесь появятся друзья, которые включат участие.';
        else if (player.place === 1) hint = ranking.players[1].place === 1 ? 'Ты делишь первое место!' : 'Ты на первом месте!';
        else {
          const gap = ranking.players[0].points - points;
          hint = gap === 1 ? 'Одна отметка до первого места' : gap + ' ' + quantity(gap, { one: 'отметка', few: 'отметки', many: 'отметок' }) + ' до первого места';
        }
      }
      find('[data-dates]').textContent = dates;
      find('[data-remaining]').textContent = remaining;
      find('[data-hint]').textContent = hint;
      find('[data-board]').replaceChildren(...(ranking?.players || []).map(entry => scoreRow(enabled ? entry : { ...entry, place: null })));
      find('[data-retry]').hidden = !error;
      find('[data-sharing]').hidden = !ranking || enabled;
      find('[data-privacy]').hidden = !enabled;
    }

    const controls = {
      incoming: [['Принять', 'accept'], ['Отклонить', 'decline']],
      outgoing: [['Отменить запрос', 'cancel']],
      friend: [['Удалить', 'remove']]
    };

    function contactRow(friend, characters) {
      const row = cell('li', '');
      const name = cell('span', 'finney-request-name', friend.login);
      if (friend.status === 'friend') row.append(avatar(characters.get(friend.login)));
      const buttons = cell('div', 'friend-controls');
      for (const [label, operation] of controls[friend.status]) {
        const style = operation === 'accept' ? ' finney-peach' : operation === 'remove' ? ' finney-remove' : '';
        const button = cell('button', 'finney-button' + style, label);
        button.type = 'button';
        button.setAttribute('aria-label', label + ' · ' + friend.login);
        button.onclick = () => action('friend-change', { id: friend.id, action: operation });
        buttons.append(button);
      }
      row.append(name, buttons);
      return row;
    }

    function updateFriends(state) {
      const notice = state.friendsNotice || '';
      if (notice !== lastNotice) {
        lastNotice = notice;
        find('.friends-notice').textContent = notice;
        if (notice === 'Запрос отправлен.' || notice === 'Вы уже друзья.') login.value = '';
      }
      const characters = new Map((state.ranking?.players || []).map(player => [player.login, player.character]));
      const key = JSON.stringify([state.friends, state.friendsError, Array.from(characters)]);
      if (key === friendsKey) return;
      friendsKey = key;
      const focused = container.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
      const list = state.friends || [];
      const friends = list.filter(entry => entry.status === 'friend');
      const incoming = list.filter(entry => entry.status === 'incoming');
      const sent = list.filter(entry => entry.status === 'outgoing');
      for (const [selector, contacts] of [['[data-friends-list]', friends], ['[data-incoming]', incoming], ['[data-sent]', sent]]) {
        find(selector).replaceChildren(...contacts.map(friend => contactRow(friend, characters)));
      }
      find('[data-contacts-note]').textContent = !state.friends
        ? (state.friendsError ? 'Список друзей пока недоступен.' : 'Загружаем друзей…')
        : friends.length ? '' : 'Здесь появятся подтверждённые друзья.';
      find('[data-retry-friends]').hidden = !!state.friends || !state.friendsError;
      find('[data-requests]').hidden = incoming.length === 0;
      find('[data-outgoing]').hidden = sent.length === 0;
      const count = find('[data-count]');
      count.hidden = incoming.length === 0;
      count.textContent = incoming.length;
      if (focused && !container.contains(document.activeElement)) {
        const same = Array.from(container.querySelectorAll('button')).find(button => button.getAttribute('aria-label') === focused);
        (same || tabs[1]).focus({ preventScroll: true });
      }
    }

    return state => {
      updateRanking(state.ranking, state.rankingError);
      updateFriends(state);
    };
  }

  globalThis.finnyFriends = { mount };
})();
