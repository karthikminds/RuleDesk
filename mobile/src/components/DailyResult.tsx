import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { days, type DailyHome } from '../lib/dailyQuiz';
import { supabase } from '../lib/supabase';
import { DailyBoard } from './DailyBoard';
import { Card, s } from './ui';
import { WhatsAppScore } from './WhatsAppScore';

/** Under the score of a Daily quiz: the day streak, WhatsApp, and that day's top 10. */
export function DailyResult({ set, date, score, total, practice }: {
  set: number; date: string; score: number; total: number; practice: boolean;
}) {
  const [home, setHome] = useState<DailyHome | null>(null);
  useEffect(() => {
    let live = true;
    void supabase.rpc('daily_quiz_home').then(({ data }) => { if (live) setHome((data ?? null) as DailyHome | null); });
    return () => { live = false; };
  }, []);
  const today = home?.today === set;
  return (
    <View style={{ marginTop: 12, gap: 12 }}>
      <Card>
        <Text style={[s.body, { marginBottom: 12 }]}>
          {home && today && home.streak > 0
            ? <><Text style={{ fontWeight: '700' }}>{days(home.streak)} in a row.</Text> Tomorrow&apos;s 30 questions open at midnight.</>
            : 'New questions open every day at midnight.'}
        </Text>
        <WhatsAppScore score={score} total={total} date={date} />
      </Card>
      {home && today && <DailyBoard set={set} name={home.board_name} hidden={home.hide_name} />}
      {home && today && practice && <Text style={[s.muted, { fontSize: 13 }]}>Practice mode shows the answers as you go, so this try is not on the top 10.</Text>}
    </View>
  );
}
