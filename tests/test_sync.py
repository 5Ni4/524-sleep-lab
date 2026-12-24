import unittest
from datetime import datetime, timezone
from scripts.sync import summarize, merge

def point(start, end, minutes, main=False, nap=False, processed=True):
    return {"sleep": {
        "interval":{"startTime":start+"+09:00","endTime":end+"+09:00"},
        "metadata":{"mainSleep":main,"nap":nap,"processed":processed},
        "summary":{"minutesAsleep":minutes},
    }}

class SleepSessionTests(unittest.TestCase):
    now = datetime(2026,12,24,12,tzinfo=timezone.utc)
    main = point("2026-12-23T23:30","2026-12-24T03:00",200,main=True)
    second = point("2026-12-24T05:00","2026-12-24T07:00",110)
    nap = point("2026-12-24T12:00","2026-12-24T12:40",35,nap=True)

    def test_split_sleep_and_nap(self):
        [r] = summarize([self.nap,self.main,self.second,self.main],self.now)
        self.assertEqual(r['date'],'2026-12-24')
        self.assertEqual(r['minutes'],345)
        self.assertEqual(r['startDate'],'2026-12-23')
        self.assertEqual(r['start'],'23:30')
        self.assertEqual(r['end'],'12:40')
        self.assertEqual([s['kind'] for s in r['sessions']],['main','sleep','nap'])
        self.assertEqual([s['minutes'] for s in r['sessions']],[200,110,35])

    def test_nap_only(self):
        [r] = summarize([self.nap],self.now)
        self.assertEqual(r['minutes'],35)
        self.assertEqual(r['sessions'][0]['kind'],'nap')

    def test_overlap_and_validation(self):
        duplicate = point("2026-12-24T00:00","2026-12-24T02:00",100,nap=True)
        pending = point("2026-12-24T09:00","2026-12-24T09:40",30,processed=False)
        future = point("2026-12-24T23:00","2026-12-25T02:00",100,main=True)
        too_old = point("2026-12-19T02:00","2026-12-19T04:00",100,main=True)
        invalid = point("2026-12-24T13:00","2026-12-24T13:15",50)
        [r] = summarize([duplicate,pending,future,too_old,invalid,self.main],self.now)
        self.assertEqual(r['minutes'],200)
        self.assertEqual(len(r['sessions']),1)

    def test_merge_preserves_existing_caption_and_post(self):
        record=summarize([self.main],self.now)[0]
        old={k:v for k,v in record.items() if k!='sessions'}
        old.update(comment='既存コメント',post='existing-link')
        [r]=merge([old],[record])
        self.assertEqual(len(r['sessions']),1)
        self.assertEqual(r['comment'],'既存コメント')
        self.assertEqual(r['post'],'existing-link')
        self.assertEqual(merge([r],[]),[r])

    def test_wake_day_grouping(self):
        other=point("2026-12-22T23:00","2026-12-23T01:00",105,main=True)
        records=summarize([self.main,other],self.now)
        self.assertEqual([(r['date'],r['minutes']) for r in records],
                         [('2026-12-23',105),('2026-12-24',200)])

if __name__ == '__main__':
    unittest.main()
