from copy import deepcopy
from datetime import datetime, timezone

from conftest import create_profile, new_client, signup, snapshot

URL = '/api/friends/ranking'
WEDNESDAY = int(datetime(2026, 12, 9, 12, tzinfo=timezone.utc).timestamp())


def result(client):
    response = client.get(URL)
    assert response.status_code == 200
    return response.json()


def preference(client, enabled):
    response = client.put(URL, json={'enabled': enabled})
    assert response.status_code == 200
    return response.json()


def add_actions(data, timestamp=WEDNESDAY * 1000):
    profile_id = data['profile']['id']
    data['periods'][0].update(phase='ACTIVE', plannedNeeds=30, plannedWants=30, plannedSavings=40)
    data['ledger'].append(dict(id=2, profileId=profile_id, periodNumber=1, type='SAVINGS_DEPOSIT',
                               balanceDelta=-10, savingsDelta=10, unplanned=False, createdAt=timestamp))
    data['attempts'].append(dict(id=1, profileId=profile_id, periodNumber=1, taskId='game_receipt',
                                 outcome='SUCCESS', reward=5, createdAt=timestamp))
    return data


def write(client, profile_id, revision, data, key, mode='append'):
    return client.put(f'/api/profiles/{profile_id}', headers={'Idempotency-Key': key}, json={
        'version': 15, 'expectedRevision': revision, 'snapshot': data, 'mode': mode,
    })


def test_marks_are_atomic_daily_and_shared_across_profiles(monkeypatch, app, client):
    current = WEDNESDAY
    monkeypatch.setattr('server.time.time', lambda: current)
    signup(client)
    first = create_profile(client)['id']
    second = create_profile(client, 'create_profile_0002')['id']
    first_save = add_actions(snapshot(first))
    stale_save = write(client, first, 9, first_save, 'stale_profile_save')
    assert stale_save.status_code == 409
    assert result(client)['actionsToday'] == []

    for _ in range(2):
        assert write(client, first, 1, first_save, 'append_profile_0001').status_code == 200
    assert write(client, second, 1, add_actions(snapshot(second)), 'append_profile_0002').status_code == 200
    board = result(client)
    assert board['enabled'] is False
    assert board['actionsToday'] == ['lesson', 'plan', 'savings']
    assert board['players'][0]['points'] == 3
    assert board['startsOn'] == '2026-12-07'
    assert board['endsOn'] == '2026-12-13'

    current += 86_400
    unchanged = deepcopy(first_save)
    assert write(client, first, 2, unchanged, 'unchanged_profile_save').status_code == 200
    imported = create_profile(client, 'import_profile_0001', add_actions(snapshot(), current * 1000))
    assert write(client, imported['id'], 1, add_actions(snapshot(imported['id']), current * 1000),
                 'replace_profile_0001', mode='replace').status_code == 200
    assert result(client)['actionsToday'] == []
    assert result(client)['players'][0]['points'] == 3

    created = client.post('/api/profiles?creditRanking=true', headers={'Idempotency-Key': 'fresh_profile_0001'},
                          json={'version': 15, 'snapshot': add_actions(snapshot(), current * 1000)})
    assert created.status_code == 201
    assert result(client)['players'][0]['points'] == 6

    current = WEDNESDAY + 5 * 86_400
    board = result(client)
    assert board['startsOn'] == '2026-12-14'
    assert board['players'][0]['points'] == 0


def test_ranking_only_shares_opted_in_accepted_friends(monkeypatch, app, client):
    monkeypatch.setattr('server.time.time', lambda: WEDNESDAY)
    signup(client, 'sam')
    with new_client(app) as friend, new_client(app) as stranger:
        assert stranger.get(URL).status_code == 401
        signup(friend, 'alex')
        signup(stranger, 'pat')
        preference(stranger, True)
        preference(client, True)
        preference(friend, True)
        request = client.post('/api/friends', json={'login': 'alex'}).json()['friends'][0]
        assert [p['login'] for p in result(client)['players']] == ['sam']

        friend.post(f"/api/friends/{request['id']}", json={'action': 'accept'}).raise_for_status()
        assert [(p['login'], p['place']) for p in result(client)['players']] == [('alex', 1), ('sam', 1)]
        assert set(result(client)['players'][0]) == {'login', 'points', 'place', 'character', 'self'}
        assert [p['login'] for p in result(stranger)['players']] == ['pat']
        assert friend.put(URL, headers={'X-CSRF-Token': ''}, json={'enabled': False}).status_code == 403
        assert [p['login'] for p in preference(friend, False)['players']] == ['alex']
        assert [p['login'] for p in result(client)['players']] == ['sam']
        preference(friend, True)
        client.post(f"/api/friends/{request['id']}", json={'action': 'remove'}).raise_for_status()
        assert [p['login'] for p in result(client)['players']] == ['sam']
