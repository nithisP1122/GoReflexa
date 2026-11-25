import { HabitCompletion } from '../models/HabitCompletion';
import { Habit } from '../models/Habit';

export const updateHabitStreak = async (habitId: string, userId: string): Promise<{ currentStreak: number; longestStreak: number }> => {
  const completions = await HabitCompletion.find({
    habit: habitId,
    user: userId,
  }).sort({ date: -1 });

  if (completions.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const completionDates = new Set(completions.map((c) => c.date));
  
  // Calculate current streak backwards from today or yesterday
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  let streak = 0;
  let cursor = new Date(now);

  // If not completed today, start checking from yesterday
  if (!completionDates.has(todayStr)) {
    cursor = yesterday;
  }

  while (true) {
    const cursorStr = cursor.toISOString().split('T')[0];
    if (completionDates.has(cursorStr)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  const habit = await Habit.findById(habitId);
  if (!habit) {
    return { currentStreak: streak, longestStreak: streak };
  }

  const longestStreak = Math.max(habit.longestStreak || 0, streak);
  habit.currentStreak = streak;
  habit.longestStreak = longestStreak;
  habit.totalCompletions = completions.length;
  await habit.save();

  return { currentStreak: streak, longestStreak };
};
