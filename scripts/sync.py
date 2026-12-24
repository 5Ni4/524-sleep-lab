"""Fetch public sleep summaries from Google Health without storing raw data."""
import json
import os
from datetime import datetime, date, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.parse import urlencode
from urllib.error import HTTPError
from zoneinfo import ZoneInfo

JST = ZoneInfo('Asia/Tokyo')
FIRST_DAY = date(2026, 12, 20)
ROOT = Path(__file__).resolve().parent.parent
RECORDS = ROOT / 'site' / 'records.json'
API = 'https://health.googleapis.com/v4/users/me/dataTypes/sleep/dataPoints:reconcile'
TOKEN = 'https://oauth2.googleapis.com/token'

def json_request(url, data=None, token=None):
    body = urlencode(data).encode() if data is not None else None
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    try:
        with urlopen(Request(url, data=body, headers=headers), timeout=25) as response:
            return json.load(response)
    except HTTPError as error:
        raise RuntimeError(f'Google service returned HTTP {error.code}') from None

def fetch(now):
    auth = json_request(TOKEN, {
        'client_id': os.environ['GOOGLE_HEALTH_CLIENT_ID'],
        'client_secret': os.environ['GOOGLE_HEALTH_CLIENT_SECRET'],
        'refresh_token': os.environ['GOOGLE_HEALTH_REFRESH_TOKEN'],
        'grant_type': 'refresh_token',
    })
    token = auth['access_token']
    start_day = max(FIRST_DAY, now.astimezone(JST).date() - timedelta(days=7))
    start = datetime.combine(start_day, datetime.min.time(), JST).astimezone(timezone.utc)
    params = {
        'filter': f'sleep.interval.end_time >= "{start:%Y-%m-%dT%H:%M:%SZ}" AND sleep.interval.end_time < "{now:%Y-%m-%dT%H:%M:%SZ}"',
        'dataSourceFamily': 'users/me/dataSourceFamilies/google-wearables',
        'fields': 'nextPageToken,dataPoints(sleep(interval(startTime,endTime),metadata(mainSleep,nap,processed),summary(minutesAsleep)))',
        'pageSize':25
    }
    rows = []
    for _ in range(50):
        page = json_request(API + '?' + urlencode(params), token=token)
        rows.extend(page.get('dataPoints', []))
        if not page.get('nextPageToken'):
            return rows
        params['pageToken'] = page['nextPageToken']
    raise RuntimeError('Sleep data pagination exceeded limit')

def comment(day, duration):
    if duration < 180:
        options = ['ひとじゃないやん 👽', 'あかんやん 🫠']
    elif duration < 360:
        options = ['あかんやん 🫠', 'まだねむいやん 🥱']
    elif duration < 420:
        options = ['まあまあやん 😐', 'ぼちぼちやん 🙂']
    else:
        options = ['ええやん ✨', 'やればできるやん 👏']
    return options[day.toordinal() % len(options)]

def summarize(points, now):
    # The reconciled feed can contain duplicates and overlapping corrections.
    # Retain one non-overlapping interval per actual sleeping episode.
    candidates = []
    for point in points:
        try:
            s = point['sleep']
            meta = s['metadata']
            if not meta.get('processed'):
                continue
            start, end = (datetime.fromisoformat(s['interval'][k]).astimezone(JST) for k in ('startTime', 'endTime'))
            duration = int(s['summary']['minutesAsleep'])
            if end.date() < FIRST_DAY or end > now or not 0 < duration <= (end-start).total_seconds()/60 + 1:
                continue
        except (KeyError, ValueError, TypeError):
            continue
        kind = 'main' if meta.get('mainSleep') else 'nap' if meta.get('nap') else 'sleep'
        candidates.append((start, end, duration, kind))

    # Prefer the primary session, then the longer measured session, for collisions;
    # touching intervals are separate sessions, not duplicates.
    priority = {'main': 2, 'nap': 1, 'sleep': 0}
    accepted = []
    for entry in sorted(candidates, key=lambda x: (priority[x[3]], x[2], x[1]-x[0], x[1]), reverse=True):
        start, end, duration, kind = entry
        if not any(start < other[1] and end > other[0] for other in accepted):
            accepted.append(entry)

    bydate = {}
    for start, end, duration, kind in sorted(accepted):
        bydate.setdefault(end.date(), []).append({
            'startDate': start.date().isoformat(), 'start': start.strftime('%H:%M'),
            'end': end.strftime('%H:%M'), 'minutes': duration, 'kind': kind,
        })
    result = []
    for day, sessions in sorted(bydate.items()):
        duration = sum(s['minutes'] for s in sessions)
        result.append({
            'date': day.isoformat(), 'startDate': sessions[0]['startDate'],
            'start': sessions[0]['start'], 'end': sessions[-1]['end'],
            'minutes': duration, 'comment': comment(day, duration), 'sessions': sessions,
        })
    return result

def merge(old, new):
    result = {r['date']: r for r in old if date.fromisoformat(r['date']) >= FIRST_DAY}
    for record in new:
        previous = result.get(record['date'], {})
        # Preserve manually published captions for unchanged totals and existing X links.
        if record['minutes'] == previous.get('minutes') and 'comment' in previous:
            record['comment'] = previous['comment']
        if 'post' in previous:
            record['post'] = previous['post']
        # New session data must not be discarded when the previous aggregate is identical.
        result[record['date']] = record
    return sorted(result.values(), key=lambda r:r['date'])

def main():
    now = datetime.now(timezone.utc)
    old = json.loads(RECORDS.read_text())
    result = merge(old, summarize(fetch(now), now))
    if result == old:
        print('No new or changed public summaries.')
        return
    RECORDS.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(f'Updated public archive: {len(result)} days.')

if __name__ == '__main__':
    main()
