from unittest import TestCase
from service import extract, HTTPException

class Extraction(TestCase):
    def parse(self, quote, **changes):
        event = dict(kind='interview', date='2027-01-02', start='14:30', end='15:30', quote=quote)
        event.update(changes)
        return extract({'events':[event],'company':'星河','position':'虚构岗位'}, '【星河】'+quote)

    def test_grounding(self):
        d=self.parse('面试 2027年1月2日 14：30-15:30')
        self.assertEqual(d['company'],'星河')
        self.assertEqual(d['position'],'')
        self.assertEqual(d['events'][0]['start'],'14:30')
        self.assertEqual(d['events'][0]['date'],'2027-01-02')
        self.assertEqual(d['events'][0]['end'],'15:30')

    def test_no_guessing(self):
        d=self.parse('任意一场，1月2日 下午两点左右面试')['events'][0]
        self.assertTrue(d['optional'])
        self.assertEqual((d['date'],d['start'],d['end']),('','',''))

    def test_missing_evidence(self):
        with self.assertRaises(HTTPException):
            extract({'events':[{'kind':'reply','quote':'请回复'}]},'完全无关')

    def test_inverted(self):
        d=self.parse('面试 2027/1/2 15:30-14:30',start='15:30',end='14:30')['events'][0]
        self.assertEqual(d['end'],'')

    def test_numeric_date_and_clock(self):
        row=self.parse('考试信息1｜时间：2026-12-16 19:00-21:00 星期三',date='2026-12-16',start='19:00',end='21:00')['events'][0]
        self.assertEqual((row['date'],row['start'],row['end']),('2026-12-16','19:00','21:00'))

    def test_empty(self):
        with self.assertRaises(HTTPException):
            extract({'events':[]},'申请已收悉')
