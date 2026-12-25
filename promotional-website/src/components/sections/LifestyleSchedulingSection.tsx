"use client";

import React, { useState } from "react";
import { AlarmClock, Bell, CalendarDays, CheckCircle2, Clock } from "lucide-react";
import { weeklyScheduleDemo, type SchedulePreviewItem } from "@/data/goreflexa";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

const days: SchedulePreviewItem["day"][] = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

export function LifestyleSchedulingSection() {
  const [selectedDay, setSelectedDay] = useState<SchedulePreviewItem["day"]>("Mon");
  const [alarmOverrides, setAlarmOverrides] = useState<Record<string, boolean>>({});

  const dayItems = weeklyScheduleDemo.filter((item) => item.day === selectedDay);

  const toggleAlarm = (id: string, current: boolean) => {
    setAlarmOverrides((prev) => ({ ...prev, [id]: !current }));
  };

  return (
    <section
      id="lifestyle-scheduling"
      className="py-22 sm:py-28 bg-[#FAF7F0] border-b border-[#E7E0D5]"
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Explanation */}
          <Reveal className="lg:col-span-5 space-y-6">
            <SectionHeading
              align="left"
              eyebrow="Daily Lifestyle Scheduling"
              title="Design Your Week With Calm Precision"
              description="Plan daily, weekly, and monthly activities inside My Habits, attach built-in habit alarms, and track pending versus completed routines effortlessly."
            />

            <ul className="space-y-4 pt-2 text-sm text-[#263746]">
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Daily, weekly &amp; monthly cadence:</strong>{" "}
                  Assign exact time windows and active weekdays for every routine.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <AlarmClock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Inline Habit Alarms:</strong>{" "}
                  Manage preparation alerts and scheduled alarms directly beside Create Habit.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Clear execution states:</strong>{" "}
                  Review open, pending verification, and completed occurrences without clutter.
                </span>
              </li>
            </ul>
          </Reveal>

          {/* Right Interactive Weekly Schedule Preview */}
          <Reveal className="lg:col-span-7" delay={0.08}>
            <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] shadow-warm-md overflow-hidden">
              <div className="px-6 py-5 bg-[#FFFDF8] border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#48565C]">
                    Interactive Weekly Preview
                  </p>
                  <h3 className="text-lg font-semibold text-[#263746]">
                    My Habits — Weekly Planner
                  </h3>
                </div>
                <span className="px-3.5 py-1 rounded-full bg-[#DCE7DF] text-[#174F4B] text-xs font-semibold">
                  6:00 PM Proof Window Ready
                </span>
              </div>

              {/* Day Switcher */}
              <div
                className="px-6 py-3.5 bg-[#FAF7F0] border-b border-[#E7E0D5] flex items-center gap-1.5 overflow-x-auto"
                role="tablist"
                aria-label="Select weekday schedule"
              >
                {days.map((day) => {
                  const active = selectedDay === day;
                  const count = weeklyScheduleDemo.filter((i) => i.day === day).length;
                  return (
                    <button
                      key={day}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDay(day)}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors shrink-0 cursor-pointer border ${
                        active
                          ? "bg-[#174F4B] text-[#FAF7F0] border-[#174F4B]"
                          : "bg-[#FFFDF8] text-[#48565C] border-[#E7E0D5] hover:border-[#174F4B]/30 hover:text-[#263746]"
                      }`}
                    >
                      {day}{" "}
                      <span
                        className={`ml-1 text-[10px] ${
                          active ? "text-[#DCE7DF]" : "text-[#48565C]"
                        }`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Day Tasks */}
              <div className="p-6 space-y-3">
                {dayItems.map((item) => {
                  const isAlarmOn =
                    alarmOverrides[item.id] !== undefined
                      ? alarmOverrides[item.id]
                      : item.alarmEnabled;

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-[#48565C]">
                            <Clock className="h-3.5 w-3.5 text-[#174F4B]" aria-hidden="true" />
                            {item.time}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFFDF8] border border-[#E7E0D5] text-[11px] font-medium text-[#48565C]">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-sm sm:text-base font-bold text-[#263746]">
                          {item.title}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleAlarm(item.id, isAlarmOn)}
                          aria-pressed={isAlarmOn}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                            isAlarmOn
                              ? "bg-[#DCE7DF] text-[#174F4B] border-[#174F4B]/20"
                              : "bg-[#FFFDF8] text-[#48565C] border-[#E7E0D5] hover:text-[#263746]"
                          }`}
                        >
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isAlarmOn ? "Alarm On" : "Alarm Off"}</span>
                        </button>

                        <span
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                            item.status === "Completed"
                              ? "bg-[#174F4B] text-[#FAF7F0] border-[#174F4B]"
                              : item.status === "Pending"
                              ? "bg-[#DCE7DF]/70 text-[#174F4B] border-[#174F4B]/15"
                              : "bg-[#FFFDF8] text-[#263746] border-[#E7E0D5]"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <p className="pt-2 text-xs text-[#48565C] flex items-center justify-between">
                  <span>Illustrative weekly schedule demonstrating routine states.</span>
                  <span className="font-mono font-semibold text-[#174F4B]">
                    +{dayItems.length * 10} HP possible
                  </span>
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
