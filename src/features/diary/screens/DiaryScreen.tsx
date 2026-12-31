import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { BookLock, CheckCircle2, ChevronLeft, ChevronRight, Plus, Sparkles } from "lucide-react-native";
import CalendarButton from "../../../components/CalendarButton";
import RefreshButton from "../../../components/RefreshButton";
import ScreenHeader from "../../../components/ScreenHeader";
import { hexToRgba } from "../../../theme/themes";
import { useTheme } from "../../../theme/useTheme";
import DiaryEditorOverlay from "../components/DiaryEditorOverlay";
import { getDiaryEntry, listDiaryEntryDates, saveDiaryEntry } from "../data/diaryStore";
import { DiaryEntry } from "../types/diary";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const CALENDAR_BODY_HEIGHT = 298;

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getWeekDates(anchor: Date): Date[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

interface DiaryScreenProps {
  onEditorOpenChange?: (open: boolean) => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
  onEntrySaved?: () => void;
}

export default function DiaryScreen({
  onEditorOpenChange,
  onRegisterBackHandler,
  onEntrySaved,
}: DiaryScreenProps = {}) {
  const theme = useTheme();
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarView, setCalendarView] = useState<"days" | "years" | "months">("days");
  const [yearPageStart, setYearPageStart] = useState(() => new Date().getFullYear() - 4);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [entryVersion, setEntryVersion] = useState(0);
  const editorCloseRef = useRef<(() => void) | null>(null);
  const registerEditorCloseHandler = useCallback((handler: (() => void) | null) => {
    editorCloseRef.current = handler;
  }, []);

  const todayKey = toDateKey(new Date());
  const selectedKey = toDateKey(selectedDate);
  const isToday = selectedKey === todayKey;
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const entryDates = useMemo(() => {
    void entryVersion;
    return new Set(listDiaryEntryDates());
  }, [entryVersion]);
  const selectedHasEntry = entryDates.has(selectedKey);
  const todayEntry = useMemo(() => {
    void entryVersion;
    return editorOpen ? getDiaryEntry(todayKey) : null;
  }, [editorOpen, entryVersion, todayKey]);
  const headerSubtitle = selectedDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  useEffect(() => {
    onEditorOpenChange?.(editorOpen);
  }, [editorOpen, onEditorOpenChange]);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => {
      if (editorOpen) {
        if (editorCloseRef.current) editorCloseRef.current();
        else setEditorOpen(false);
        return true;
      }
      return false;
    });
    return () => onRegisterBackHandler(null);
  }, [editorOpen, onRegisterBackHandler]);

  const goToToday = useCallback(() => {
    const today = new Date();
    setSelectedDate(today);
    setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
  }, []);

  const openEditor = useCallback(() => {
    if (!isToday) return;
    setEditorOpen(true);
  }, [isToday]);

  const closeEditor = useCallback(() => {
    setEditorOpen(false);
  }, []);

  const handleSaveEntry = useCallback(
    (entry: DiaryEntry) => {
      saveDiaryEntry(entry);
      setEntryVersion((v) => v + 1);
      onEntrySaved?.();
    },
    [onEntrySaved],
  );

  const openCalendar = useCallback(() => {
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setYearPageStart(selectedDate.getFullYear() - 4);
    setCalendarView("days");
    setCalendarVisible(true);
  }, [selectedDate]);

  const closeCalendar = useCallback(() => {
    setCalendarVisible(false);
    setCalendarView("days");
  }, []);

  const selectCalendarDate = (day: number) => {
    setSelectedDate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day));
    closeCalendar();
  };

  const shiftCalendarMonth = useCallback((delta: number) => {
    setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }, []);

  const handleCalendarHeaderPress = () => {
    if (calendarView === "days" || calendarView === "months") {
      setYearPageStart(calendarMonth.getFullYear() - 4);
      setCalendarView("years");
    } else {
      setCalendarView("days");
    }
  };

  const handleCalendarPrev = () => {
    if (calendarView === "years") setYearPageStart((y) => y - 12);
    else if (calendarView === "months") {
      setCalendarMonth((m) => new Date(m.getFullYear() - 1, m.getMonth(), 1));
    } else {
      shiftCalendarMonth(-1);
    }
  };

  const handleCalendarNext = () => {
    if (calendarView === "years") setYearPageStart((y) => y + 12);
    else if (calendarView === "months") {
      setCalendarMonth((m) => new Date(m.getFullYear() + 1, m.getMonth(), 1));
    } else {
      shiftCalendarMonth(1);
    }
  };

  const calendarReveal = useSharedValue(0);
  useEffect(() => {
    if (calendarVisible) {
      calendarReveal.set(0);
      calendarReveal.set(
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
      );
    } else {
      calendarReveal.set(0);
    }
  }, [calendarReveal, calendarVisible]);

  const calendarCardStyle = useAnimatedStyle(() => ({
    opacity: calendarReveal.value,
    transform: [
      { translateY: (1 - calendarReveal.value) * 18 },
      { scale: 0.92 + calendarReveal.value * 0.08 },
    ],
  }));

  const calendarSwipeX = useSharedValue(0);
  const calendarSwipeTriggered = useSharedValue(false);

  const handleCalendarSwipeStep = useCallback(
    (delta: number) => {
      if (calendarView === "years") {
        setYearPageStart((y) => y + delta * 12);
      } else if (calendarView === "months") {
        setCalendarMonth((m) => new Date(m.getFullYear() + delta, m.getMonth(), 1));
      } else {
        shiftCalendarMonth(delta);
      }
    },
    [calendarView, shiftCalendarMonth],
  );

  const calendarSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          calendarSwipeTriggered.set(false);
        })
        .onUpdate((event) => {
          calendarSwipeX.set(Math.max(-90, Math.min(90, event.translationX * 0.55)));
        })
        .onEnd((event) => {
          const isQuickFlick = Math.abs(event.velocityX) > 260;
          const isDrag = Math.abs(event.translationX) > 40;
          if (isQuickFlick || isDrag) {
            calendarSwipeTriggered.set(true);
            const delta = (isQuickFlick ? event.velocityX : event.translationX) < 0 ? 1 : -1;
            calendarSwipeX.set(delta > 0 ? 64 : -64);
            calendarSwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
            runOnJS(handleCalendarSwipeStep)(delta);
          } else {
            calendarSwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
          }
        })
        .onFinalize(() => {
          if (!calendarSwipeTriggered.get()) {
            calendarSwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
          }
        }),
    [calendarSwipeTriggered, calendarSwipeX, handleCalendarSwipeStep],
  );

  const calendarGridStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: calendarSwipeX.value }],
    opacity: 1 - Math.min(0.25, Math.abs(calendarSwipeX.value) / 220),
  }));

  const calendarWeeks = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [
      ...Array(firstDay).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
    while (cells.length < 42) cells.push(null);
    const weeks: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }, [calendarMonth]);

  return (
    <View className="flex-1">
      <ScreenHeader
        title="Diary"
        subtitle={headerSubtitle}
        right={
          <>
            <RefreshButton onPress={goToToday} />
            <CalendarButton onPress={openCalendar} />
          </>
        }
      />

      {/* Minimal 7-day weekday strip (no angle braces, calendar icons, or pill containers) */}
      <View className="flex-row items-center px-4 pb-3 pt-1">
        {weekDates.map((date) => {
          const key = toDateKey(date);
          const isTodayItem = key === todayKey;
          const isSelected = key === selectedKey;
          const hasEntry = entryDates.has(key);
          const weekdayLabel = WEEKDAY_LABELS[date.getDay()];
          const dayNumber = String(date.getDate()).padStart(2, "0");

          return (
            <Pressable
              key={key}
              onPress={() => setSelectedDate(date)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${date.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}${isTodayItem ? ", today" : ""}${hasEntry ? ", entry saved" : ", no entry"}`}
              style={{
                flex: 1,
                minHeight: 58,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 8,
              }}
              className="active:opacity-65"
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  fontWeight: isSelected ? "700" : "500",
                  color: isSelected ? theme.ink : hexToRgba(theme.muted, 0.72),
                  includeFontPadding: false,
                }}
              >
                {weekdayLabel}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  marginTop: 4,
                  fontSize: 15,
                  fontWeight: isSelected ? "800" : "500",
                  color: isSelected ? theme.ink : hexToRgba(theme.muted, 0.72),
                  fontVariant: ["tabular-nums"],
                  includeFontPadding: false,
                }}
              >
                {dayNumber}
              </Text>
              <View
                style={{
                  marginTop: 5,
                  width: 5,
                  height: 5,
                  borderRadius: 2.5,
                  backgroundColor: hasEntry ? "#2E9E5B" : "#D94B43",
                }}
              />
            </Pressable>
          );
        })}
      </View>

      {/* Main screen stays private: never renders entered diary text, images, or stickers */}
      <View className="flex-1 items-center justify-center px-8 pb-20">
        <View
          className="mb-7 h-[92px] w-[92px] items-center justify-center rounded-[30px]"
          style={theme.frostedCard}
        >
          {selectedHasEntry ? (
            <CheckCircle2 size={38} color="#2E9E5B" strokeWidth={1.8} />
          ) : (
            <BookLock size={38} color={theme.charcoal} strokeWidth={1.7} />
          )}
        </View>
        <View
          className="mb-3 flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
          style={{
            backgroundColor: hexToRgba(theme.surface, 0.72),
          }}
        >
          <Sparkles size={13} color={theme.charcoal} />
          <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.charcoal }}>
            {selectedHasEntry ? "Private entry saved" : "Made for your thoughts"}
          </Text>
        </View>
        <Text className="text-center text-[23px] font-extrabold leading-7 tracking-tight" style={{ color: theme.ink }}>
          {selectedHasEntry
            ? isToday
              ? "Today's page is saved."
              : "Entry saved."
            : isToday
              ? "Write today's page."
              : "No entry for this day."}
        </Text>
        <Text className="mt-3 max-w-[300px] text-center text-[14px] leading-[22px]" style={{ color: theme.charcoal }}>
          {selectedHasEntry
            ? isToday
              ? "Your entry stays hidden here for privacy. Tap + to edit today's page."
              : "Your private entry for this date is kept hidden here."
            : isToday
              ? "Tap + to open a private page with text formatting, photos, and stickers."
              : "Only today's date can be edited with the + button."}
        </Text>
      </View>

      {/* Floating + button — visible ONLY for today's date */}
      {isToday && !editorOpen ? (
        <Pressable
          onPress={openEditor}
          accessibilityRole="button"
          accessibilityLabel={selectedHasEntry ? "Edit today's diary entry" : "New diary entry"}
          className="absolute right-5 h-14 w-14 items-center justify-center rounded-2xl active:scale-95"
          style={{
            bottom: 108,
            backgroundColor: theme.charcoal,
            shadowColor: "#121212",
            shadowOpacity: 0.25,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 5 },
            elevation: 6,
          }}
        >
          <Plus size={24} color={theme.surface} strokeWidth={2.5} />
        </Pressable>
      ) : null}

      {/* Full-screen center-out expanding entry editor page */}
      {editorOpen ? (
        <DiaryEditorOverlay
          key={todayKey}
          dateKey={todayKey}
          initialEntry={todayEntry}
          onSave={handleSaveEntry}
          onClose={closeEditor}
          onRegisterCloseHandler={registerEditorCloseHandler}
        />
      ) : null}

      <Modal visible={calendarVisible} transparent animationType="fade" onRequestClose={closeCalendar}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <View className="flex-1 justify-center px-5" style={{ backgroundColor: "rgba(18, 18, 18, 0.45)" }}>
            <Pressable
              className="absolute inset-0"
              onPress={closeCalendar}
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
            />
            <GestureDetector gesture={calendarSwipeGesture}>
              <Animated.View style={calendarCardStyle}>
                <View
                  className="overflow-hidden rounded-[26px] border p-5"
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: hexToRgba(theme.surface, 0.96),
                    shadowColor: "#121212",
                    shadowOpacity: 0.25,
                    shadowRadius: 20,
                    shadowOffset: { width: 0, height: 10 },
                    elevation: 12,
                  }}
                >
                  <View className="mb-4 flex-row items-center justify-between">
                    <Pressable
                      className="h-10 w-10 items-center justify-center active:opacity-60"
                      onPress={handleCalendarPrev}
                      accessibilityRole="button"
                      accessibilityLabel={
                        calendarView === "years"
                          ? "Previous years"
                          : calendarView === "months"
                            ? "Previous year"
                            : "Previous month"
                      }
                    >
                      <ChevronLeft size={22} color={theme.charcoal} strokeWidth={2.5} />
                    </Pressable>
                    <Pressable
                      onPress={handleCalendarHeaderPress}
                      accessibilityRole="button"
                      accessibilityLabel="Select year and month"
                      className="items-center px-3 py-1 active:opacity-60"
                    >
                      <Text className="text-[17px] font-extrabold" style={{ color: "#121212" }}>
                        {calendarView === "years"
                          ? `${yearPageStart} – ${yearPageStart + 11}`
                          : calendarView === "months"
                            ? String(calendarMonth.getFullYear())
                            : calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                      </Text>
                      <Text className="mt-0.5 text-[10px]" style={{ color: theme.muted }}>
                        {calendarView === "years"
                          ? "Tap a year"
                          : calendarView === "months"
                            ? "Tap a month"
                            : "Select a date"}
                      </Text>
                    </Pressable>
                    <Pressable
                      className="h-10 w-10 items-center justify-center active:opacity-60"
                      onPress={handleCalendarNext}
                      accessibilityRole="button"
                      accessibilityLabel={
                        calendarView === "years"
                          ? "Next years"
                          : calendarView === "months"
                            ? "Next year"
                            : "Next month"
                      }
                    >
                      <ChevronRight size={22} color={theme.charcoal} strokeWidth={2.5} />
                    </Pressable>
                  </View>

                  <View style={{ height: CALENDAR_BODY_HEIGHT, justifyContent: "center" }}>
                    {calendarView === "years" ? (
                      <Animated.View style={calendarGridStyle}>
                        {[0, 3, 6, 9].map((rowStart) => (
                          <View key={`year-row-${rowStart}`} className="flex-row">
                            {[0, 1, 2].map((offset) => {
                              const year = yearPageStart + rowStart + offset;
                              const isThisYear = year === new Date().getFullYear();
                              return (
                                <Pressable
                                  key={year}
                                  onPress={() => {
                                    setCalendarMonth(new Date(year, calendarMonth.getMonth(), 1));
                                    setCalendarView("months");
                                  }}
                                  style={{ flex: 1, height: 64, alignItems: "center", justifyContent: "center" }}
                                  className="active:opacity-70"
                                >
                                  <View
                                    className="min-w-[78px] items-center justify-center rounded-2xl px-3 py-2.5"
                                    style={isThisYear ? { backgroundColor: theme.charcoal } : undefined}
                                  >
                                    <Text
                                      className="text-[16px] font-bold"
                                      style={{ color: isThisYear ? theme.surface : "#121212" }}
                                    >
                                      {year}
                                    </Text>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>
                        ))}
                      </Animated.View>
                    ) : calendarView === "months" ? (
                      <Animated.View style={calendarGridStyle}>
                        {[0, 3, 6, 9].map((rowStart) => (
                          <View key={`month-row-${rowStart}`} className="flex-row">
                            {[0, 1, 2].map((offset) => {
                              const monthIndex = rowStart + offset;
                              const now = new Date();
                              const isThisMonth =
                                calendarMonth.getFullYear() === now.getFullYear() &&
                                monthIndex === now.getMonth();
                              return (
                                <Pressable
                                  key={MONTH_LABELS[monthIndex]}
                                  onPress={() => {
                                    setCalendarMonth(new Date(calendarMonth.getFullYear(), monthIndex, 1));
                                    setCalendarView("days");
                                  }}
                                  style={{ flex: 1, height: 64, alignItems: "center", justifyContent: "center" }}
                                  className="active:opacity-70"
                                >
                                  <View
                                    className="min-w-[78px] items-center justify-center rounded-2xl px-3 py-2.5"
                                    style={isThisMonth ? { backgroundColor: theme.charcoal } : undefined}
                                  >
                                    <Text
                                      className="text-[16px] font-bold"
                                      style={{ color: isThisMonth ? theme.surface : "#121212" }}
                                    >
                                      {MONTH_LABELS[monthIndex]}
                                    </Text>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>
                        ))}
                      </Animated.View>
                    ) : (
                      <Animated.View style={calendarGridStyle}>
                        <View className="mb-1 flex-row">
                          {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                            <Text
                              key={`${day}-${index}`}
                              className="py-2 text-center text-[10px] font-bold"
                              style={{ flex: 1, color: index === 0 ? "#B24C43" : theme.muted }}
                            >
                              {day}
                            </Text>
                          ))}
                        </View>
                        {calendarWeeks.map((week, weekIndex) => (
                          <View key={`week-${weekIndex}`} className="flex-row">
                            {week.map((day, dayIndex) => {
                              if (day === null) {
                                return <View key={`blank-${weekIndex}-${dayIndex}`} style={{ flex: 1, height: 44 }} />;
                              }
                              const key = toDateKey(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day));
                              const selected = key === selectedKey;
                              const isSunday = dayIndex === 0;
                              return (
                                <Pressable
                                  key={key}
                                  style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
                                  onPress={() => selectCalendarDate(day)}
                                  accessibilityRole="button"
                                  accessibilityLabel={key}
                                >
                                  <View
                                    className="h-9 w-9 items-center justify-center rounded-full"
                                    style={{ backgroundColor: selected ? theme.charcoal : "transparent" }}
                                  >
                                    <Text
                                      className="text-[13px] font-semibold"
                                      style={{ color: selected ? theme.surface : isSunday ? "#B24C43" : "#121212" }}
                                    >
                                      {day}
                                    </Text>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>
                        ))}
                      </Animated.View>
                    )}
                  </View>

                  <View className="mt-4 flex-row justify-between">
                    <Pressable
                      className="rounded-xl px-4 py-3"
                      style={{ backgroundColor: theme.mid }}
                      onPress={() => {
                        goToToday();
                        closeCalendar();
                      }}
                    >
                      <Text className="text-[12px] font-bold" style={{ color: "#121212" }}>Today</Text>
                    </Pressable>
                    <Pressable
                      className="rounded-xl px-5 py-3"
                      style={{ backgroundColor: theme.charcoal }}
                      onPress={closeCalendar}
                    >
                      <Text className="text-[12px] font-bold" style={{ color: theme.surface }}>Done</Text>
                    </Pressable>
                  </View>
                </View>
              </Animated.View>
            </GestureDetector>
          </View>
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}
