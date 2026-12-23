import { Achievement, UserProgress } from '../signs/types';

const learned = (p: UserProgress) => Object.keys(p.signsLearned);
const letters = (p: UserProgress) => learned(p).filter(id => /^asl-[a-z]$/.test(id)).length;

export const achievements: Achievement[] = [
  { id: 'first-sign', title: 'First sign', description: 'Get your first sign right', condition: p => learned(p).length >= 1 },
  { id: 'alphabet-starter', title: 'A to F', description: 'Finish your first alphabet lesson', condition: p => p.lessonsCompleted.some(l => l.includes('alpha')) },
  { id: 'ten-signs', title: 'Ten signs', description: 'Get 10 different signs right', condition: p => learned(p).length >= 10 },
  { id: 'whole-alphabet', title: 'A to Z', description: 'Get all 26 letters right on camera', condition: p => letters(p) >= 26 },
  { id: 'dedicated-learner', title: 'Fifty goes', description: 'Get signs right 50 times in total', condition: p => Object.values(p.signsLearned).reduce((n, s) => n + s.attempts, 0) >= 50 },
  { id: 'week-warrior', title: 'Seven days', description: 'Practise seven days in a row', condition: p => p.streakDays >= 7 },
  { id: 'course-complete', title: 'Course done', description: 'Finish every lesson in a course', condition: p => p.coursesCompleted.length >= 1 },
];

export function checkAchievements(progress: UserProgress): string[] {
  return achievements.filter(a => !progress.achievements.includes(a.id) && a.condition(progress)).map(a => a.id);
}
