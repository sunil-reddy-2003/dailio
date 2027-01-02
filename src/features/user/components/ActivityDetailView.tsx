import { hexToRgba } from "../../../theme/themes";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "../../../theme/useTheme";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  SharedValue,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Polyline,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Undo2,
} from "lucide-react-native";
import {
  DailyRangePoint,
  getDailyTasksRangeStats,
} from "../../dailyTasks/data/dailyTasks";
import {
  ActivityCategory,
  ActivityRecentItem,
  DetailedActivityStats,
} from "../types/user";
import CompletedHeaderBar from "../../../components/CompletedHeaderBar";
import { CARD_NUMBER, DETAIL_TITLE } from "./sharedText";

type FilterMode = "all" | "day" | "week" | "month" | "year" | "custom";

const FILTER_OPTIONS: { id: Exclude<FilterMode, "all">; label: string; chartLabel: string }[] = [
  { id: "day", label: "Today", chartLabel: "Completion breakdown" },
  { id: "week", label: "This week", chartLabel: "Weekly bar chart" },
  { id: "month", label: "This month", chartLabel: "Monthly histogram" },
  { id: "year", label: "This year", chartLabel: "Yearly trend" },
  { id: "custom", label: "Custom", chartLabel: "Custom range trend" },
];

const GOALS_FILTER_OPTIONS: { id: Exclude<FilterMode, "day" | "week">; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
  { id: "custom", label: "Custom" },
];

const DIARY_FILTER_OPTIONS: { id: Exclude<FilterMode, "day">; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
  { id: "custom", label: "Custom" },
];

type CommonTaskFilterMode = "all" | "completed" | "pending";

const COMMON_FILTER_OPTIONS: { id: CommonTaskFilterMode; label: string }[] = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "pending", label: "Pending" },
];

type StreakFilterMode = "all" | "0_50" | "51_100" | "101_150" | "custom";

const STREAK_FILTER_OPTIONS: { id: StreakFilterMode; label: string }[] = [
  { id: "all", label: "All" },
  { id: "0_50", label: "0–50" },
  { id: "51_100", label: "51–100" },
  { id: "101_150", label: "101–150" },
  { id: "custom", label: "Custom" },
];

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const CALENDAR_BODY_HEIGHT = 296;

type ActiveModal = null | "filter_menu" | "custom_date" | "custom_streak" | "date_picker";


function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(key: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function formatShortDate(key: string): string {
  return parseLocalDate(key).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getPresetRange(mode: Exclude<FilterMode, "all" | "custom">): {
  startDate: string;
  endDate: string;
  label: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (mode === "day") {
    const key = toDateKey(today);
    return {
      startDate: key,
      endDate: key,
      label: today.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
      }),
    };
  }
  if (mode === "week") {
    const dayOfWeek = today.getDay();
    const diffToMon = (dayOfWeek + 6) % 7;
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return {
      startDate: toDateKey(start),
      endDate: toDateKey(end),
      label: `${start.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${end.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`,
    };
  }
  if (mode === "month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return {
      startDate: toDateKey(start),
      endDate: toDateKey(end),
      label: today.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    };
  }
  const start = new Date(today.getFullYear(), 0, 1);
  const end = new Date(today.getFullYear(), 11, 31);
  return {
    startDate: toDateKey(start),
    endDate: toDateKey(end),
    label: String(today.getFullYear()),
  };
}

interface ActivityDetailViewProps {
  category: ActivityCategory;
  ownerId: string;
  details: DetailedActivityStats;
  onBack: () => void;
  sharedProgress?: SharedValue<number>;
  closing?: boolean;
}

export default function ActivityDetailView({
  category,
  ownerId,
  details,
  onBack,
  sharedProgress,
  closing,
}: ActivityDetailViewProps) {
  const theme = useTheme();
  // Appears in one step on the last frame, so it never overlaps the moving copy
  const realSharedTextStyle = useAnimatedStyle(() => ({
    opacity: !sharedProgress || sharedProgress.value >= 0.999 ? 1 : 0,
  }));

  const realHeroSubtitleStyle = useAnimatedStyle(() => ({
    opacity: sharedProgress
      ? interpolate(sharedProgress.value, [0, 0.68, 0.9], [0, 0, 1], "clamp")
      : 1,
  }));

const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);  useEffect(() => {
    // go back to the top so the text lines up while closing
    if (closing) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [closing]);

  const isDailyTasks = category === "daily_tasks";
  const isCommonTasks = category === "common_tasks";
  const isGoals = category === "goals";
  const isStreaks = category === "streaks";
  const isDiary = category === "diary";
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [filterMode, setFilterMode] = useState<FilterMode>(() =>
    isGoals || isDiary ? "all" : "day",
  );
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const filterBtnRef = useRef<React.ComponentRef<typeof View>>(null);
  const closingDropdownRef = useRef(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [pickerView, setPickerView] = useState<"days" | "months" | "years">("days");
  const [dropdownAnchor, setDropdownAnchor] = useState({
    top: 96,
    right: 40,
    width: isStreaks ? 76 : 94,
    height: 34,
  });
  const dropdownProgress = useSharedValue(0);

  const closeDropdown = (afterClose?: () => void) => {
    if (closingDropdownRef.current) return;
    closingDropdownRef.current = true;
    const finish = () => {
      closingDropdownRef.current = false;
      setActiveModal(null);
      afterClose?.();
    };
    dropdownProgress.set(
      withTiming(
        0,
        { duration: 170, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(finish)();
        },
      ),
    );
  };

  useEffect(() => {
    if (activeModal !== "filter_menu") return;
    closingDropdownRef.current = false;
    dropdownProgress.set(
      withTiming(1, {
        duration: 240,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );
  }, [activeModal, dropdownProgress]);

  const dropdownCardAnimStyle = useAnimatedStyle(() => ({
    maxHeight: interpolate(
      dropdownProgress.value,
      [0, 1],
      [dropdownAnchor.height, 260],
      "clamp",
    ),
    shadowOpacity: interpolate(dropdownProgress.value, [0, 1], [0.06, 0.2], "clamp"),
  }));

  const dropdownBodyAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dropdownProgress.value, [0.08, 0.85], [0, 1], "clamp"),
    transform: [{ translateY: interpolate(dropdownProgress.value, [0, 1], [-8, 0], "clamp") }],
  }));

  const dropdownChevronAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(dropdownProgress.value, [0, 1], [0, 180], "clamp")}deg` }],
  }));

  const toggleFilterDropdown = () => {
    if (activeModal !== null) {
      closeDropdown();
      return;
    }
    const rootNode = rootRef.current;
    const btnNode = filterBtnRef.current;
    if (!rootNode || !btnNode) {
      dropdownProgress.set(0);
      setActiveModal("filter_menu");
      return;
    }
    rootNode.measureInWindow((rx, ry, rw) => {
      btnNode.measureInWindow((bx, by, bw, bh) => {
        if (rw > 0 && bw > 0 && bh > 0) {
          setDropdownAnchor({
            // Match the exact measured trigger bounds so both edges align pixel-for-pixel.
            top: Math.max(0, by - ry),
            right: Math.max(0, rw - (bx - rx + bw)),
            width: bw,
            height: bh,
          });
        }
        dropdownProgress.set(0);
        setActiveModal("filter_menu");
      });
    });
  };

  useEffect(() => {
    if (activeModal === null) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (activeModal === "date_picker") {
        if (pickerView !== "days") setPickerView("days");
        else setActiveModal("custom_date");
      } else if (activeModal === "custom_date" || activeModal === "custom_streak") {
        setActiveModal(null);
      } else {
        closeDropdown();
      }
      return true;
    });
    return () => sub.remove();
  });
  const [commonFilter, setCommonFilter] = useState<CommonTaskFilterMode>("all");
  const [streakFilter, setStreakFilter] = useState<StreakFilterMode>("all");
  const [streakMin, setStreakMin] = useState(0);
  const [streakMax, setStreakMax] = useState(50);
  const [draftStreakMin, setDraftStreakMin] = useState("0");
  const [draftStreakMax, setDraftStreakMax] = useState("50");
  const [streakCustomError, setStreakCustomError] = useState<string | null>(null);
  const [customStart, setCustomStart] = useState(todayKey);
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [draftStart, setDraftStart] = useState(todayKey);
  const [draftEnd, setDraftEnd] = useState(todayKey);
  const [customError, setCustomError] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<"start" | "end">("start");
  const [pickerMonth, setPickerMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [yearPageStart, setYearPageStart] = useState(
    () => Math.floor(new Date().getFullYear() / 12) * 12,
  );
  const [recentExpanded, setRecentExpanded] = useState(false);

  const activeRange = useMemo(() => {
    if (filterMode === "all") {
      return {
        startDate: "",
        endDate: "",
        label: "All time",
      };
    }
    if (filterMode === "custom") {
      return {
        startDate: customStart,
        endDate: customEnd,
        label:
          customStart === customEnd
            ? formatShortDate(customStart)
            : `${formatShortDate(customStart)} – ${formatShortDate(customEnd)}`,
      };
    }
    return getPresetRange(filterMode);
  }, [customEnd, customStart, filterMode]);

  const dailyRangeStats = useMemo(() => {
    if (!isDailyTasks) return null;
    const mode = filterMode === "all" ? "day" : filterMode;
    const start = filterMode === "all" ? todayKey : activeRange.startDate;
    const end = filterMode === "all" ? todayKey : activeRange.endDate;
    return getDailyTasksRangeStats(start, end, mode, ownerId);
  }, [activeRange.endDate, activeRange.startDate, filterMode, isDailyTasks, ownerId, todayKey]);

  const activeFilterOptions: { id: FilterMode; label: string }[] = isGoals
    ? GOALS_FILTER_OPTIONS
    : isDiary
      ? DIARY_FILTER_OPTIONS
      : FILTER_OPTIONS;
  const currentFilterMeta =
    FILTER_OPTIONS.find((opt) => opt.id === filterMode) ??
    (filterMode === "all"
      ? { id: "all" as const, label: "All time", chartLabel: "All time" }
      : FILTER_OPTIONS[0]);

  const filteredCommonItems = useMemo(() => {
    if (!isCommonTasks) return [];
    if (commonFilter === "completed") {
      return details.commonTasks.items.filter((item) => item.completed);
    }
    if (commonFilter === "pending") {
      return details.commonTasks.items.filter((item) => !item.completed);
    }
    return details.commonTasks.items;
  }, [commonFilter, details.commonTasks.items, isCommonTasks]);

  const filteredAchievedGoals = useMemo(() => {
    if (!isGoals) return [];
    if (filterMode === "all") return details.goals.achievedGoals;
    return details.goals.achievedGoals.filter(
      (g) => g.completedDate >= activeRange.startDate && g.completedDate <= activeRange.endDate,
    );
  }, [activeRange.endDate, activeRange.startDate, details.goals.achievedGoals, filterMode, isGoals]);

  const filteredDiaryEntries = useMemo(() => {
    if (!isDiary) return [];
    if (filterMode === "all") return details.diary.entries;
    return details.diary.entries.filter(
      (entry) => entry.date >= activeRange.startDate && entry.date <= activeRange.endDate,
    );
  }, [activeRange.endDate, activeRange.startDate, details.diary.entries, filterMode, isDiary]);

  const filteredStreakPlants = useMemo(() => {
    if (!isStreaks) return [];
    return details.streaks.plants.filter((p) => {
      if (streakFilter === "all") return true;
      if (streakFilter === "0_50") return p.streak >= 0 && p.streak <= 50;
      if (streakFilter === "51_100") return p.streak >= 51 && p.streak <= 100;
      if (streakFilter === "101_150") return p.streak >= 101 && p.streak <= 150;
      return p.streak >= streakMin && p.streak <= streakMax;
    });
  }, [details.streaks.plants, isStreaks, streakFilter, streakMax, streakMin]);

  const streakFilterLabel = useMemo(() => {
    if (streakFilter === "custom") return `${streakMin}–${streakMax}`;
    return STREAK_FILTER_OPTIONS.find((opt) => opt.id === streakFilter)?.label ?? "All";
  }, [streakFilter, streakMax, streakMin]);

  const commonFilterLabel =
    COMMON_FILTER_OPTIONS.find((opt) => opt.id === commonFilter)?.label ?? "All";

  const activeFilterPillLabel = isStreaks
    ? streakFilterLabel
    : isCommonTasks
      ? commonFilterLabel
      : currentFilterMeta.label;

  const handleSelectCommonFilter = (mode: CommonTaskFilterMode) => {
    setCommonFilter(mode);
    closeDropdown();
  };

  const handleSelectStreakFilter = (mode: StreakFilterMode) => {
    if (mode === "custom") {
      setDraftStreakMin(String(streakMin));
      setDraftStreakMax(String(streakMax));
      setStreakCustomError(null);
      setActiveModal("custom_streak");
      return;
    }
    setStreakFilter(mode);
    closeDropdown();
  };

  const applyCustomStreakRange = () => {
    const minVal = Number(draftStreakMin);
    const maxVal = Number(draftStreakMax);
    if (
      draftStreakMin.trim() === "" ||
      draftStreakMax.trim() === "" ||
      Number.isNaN(minVal) ||
      Number.isNaN(maxVal) ||
      minVal < 0
    ) {
      setStreakCustomError("Enter valid non-negative numbers.");
      return;
    }
    if (maxVal < minVal) {
      setStreakCustomError("Max days cannot be less than min days.");
      return;
    }
    setStreakMin(Math.floor(minVal));
    setStreakMax(Math.floor(maxVal));
    setStreakFilter("custom");
    setActiveModal(null);
  };

  const handleSelectFilter = (mode: FilterMode) => {
    if (mode === "custom") {
      setDraftStart(customStart);
      setDraftEnd(customEnd);
      setCustomError(null);
      setActiveModal("custom_date");
      return;
    }
    setFilterMode(mode);
    closeDropdown();
  };

  const applyCustomRange = () => {
    if (draftEnd < draftStart) {
      setCustomError("End date cannot be earlier than start date.");
      return;
    }
    setCustomStart(draftStart);
    setCustomEnd(draftEnd);
    setFilterMode("custom");
    setActiveModal(null);
  };

  const openDatePicker = (target: "start" | "end") => {
    const base = parseLocalDate(target === "start" ? draftStart : draftEnd);
    setPickerMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setYearPageStart(Math.floor(base.getFullYear() / 12) * 12);
    setPickerView("days");
    setPickerTarget(target);
    setActiveModal("date_picker");
  };

  const calendarWeeks = useMemo(() => {
    const y = pickerMonth.getFullYear();
    const m = pickerMonth.getMonth();
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const cells: (number | null)[] = [
      ...Array(first).fill(null),
      ...Array.from({ length: days }, (_, i) => i + 1),
    ];
    while (cells.length < 42) cells.push(null);
    const weeks: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }, [pickerMonth]);

  const calendarSwipeX = useSharedValue(0);
  const calendarSwipeTriggered = useSharedValue(false);

  const handleCalendarSwipeStep = useCallback(
    (delta: number) => {
      if (pickerView === "years") {
        setYearPageStart((y) => y + delta * 12);
      } else if (pickerView === "months") {
        setPickerMonth((m) => new Date(m.getFullYear() + delta, m.getMonth(), 1));
      } else {
        setPickerMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
      }
    },
    [pickerView],
  );

  const stepCalendarWithAnim = useCallback(
    (delta: number) => {
      calendarSwipeX.set(delta > 0 ? 52 : -52);
      calendarSwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
      handleCalendarSwipeStep(delta);
    },
    [calendarSwipeX, handleCalendarSwipeStep],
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

  let title = "Activity";
  let heroValue = "0";
  let heroSubtitle = "";
  let tiles: { label: string; value: string }[] = [];
  let recent: ActivityRecentItem[] = [];
  let emptyRecent = "No activity yet.";

  switch (category) {
    case "daily_tasks": {
      const s = dailyRangeStats!;
      title = "Daily tasks";
      heroValue = String(s.completed);
      heroSubtitle = activeRange.label;
      tiles = [
        { label: "Completed", value: String(s.completed) },
        { label: "Pending", value: String(s.pending) },
        { label: "Total tasks", value: String(s.total) },
        { label: "Completion rate", value: `${s.rate}%` },
      ];
      recent = s.recent;
      emptyRecent = "No tasks scheduled in this period.";
      break;
    }
    case "common_tasks": {
      const filteredCompleted = filteredCommonItems.filter((item) => item.completed).length;
      const filteredPending = filteredCommonItems.length - filteredCompleted;
      const filteredTotal = filteredCommonItems.length;
      const filteredRate = filteredTotal > 0 ? Math.round((filteredCompleted / filteredTotal) * 100) : 0;
      title = "Common tasks";
      heroValue = String(commonFilter === "pending" ? filteredPending : filteredCompleted);
      heroSubtitle =
        commonFilter === "all"
          ? "completed"
          : commonFilter === "completed"
            ? "completed filter"
            : "pending filter";
      tiles = [
        { label: "Completed", value: String(filteredCompleted) },
        { label: "Pending", value: String(filteredPending) },
        { label: "Total tasks", value: String(filteredTotal) },
        { label: "Completion rate", value: `${filteredRate}%` },
      ];
      recent = filteredCommonItems.slice(0, 12).map((item) => ({
        id: item.id,
        title: item.title,
        meta: item.completed ? "Completed" : "Pending",
      }));
      emptyRecent =
        commonFilter === "all"
          ? "No common tasks yet."
          : `No ${commonFilter} common tasks.`;
      break;
    }
    case "goals": {
      const g = details.goals;
      title = "Goals";
      heroValue = String(filteredAchievedGoals.length);
      heroSubtitle = activeRange.label;
      tiles = [
        { label: "Active now", value: String(g.active) },
        { label: "Paused now", value: String(g.paused) },
        { label: "Achieved", value: String(filteredAchievedGoals.length) },
        { label: "Total goals", value: String(g.total) },
      ];
      recent =
        filterMode === "all"
          ? g.recent
          : filteredAchievedGoals
              .slice()
              .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
              .map((goal) => ({
                id: goal.id,
                title: goal.name,
                meta: `Achieved · ${goal.durationDays}d · ${formatShortDate(goal.completedDate)}`,
              }));
      emptyRecent =
        filterMode === "all" ? "No goals yet." : "No goals achieved in this period.";
      break;
    }
    case "streaks": {
      const filteredBest = filteredStreakPlants.reduce((max, p) => Math.max(max, p.streak), 0);
      const filteredCheckedIn = filteredStreakPlants.filter((p) => p.checkedInToday).length;
      const filteredRemaining = Math.max(0, filteredStreakPlants.length - filteredCheckedIn);
      title = "Streaks";
      heroValue = `${filteredBest}d`;
      heroSubtitle = streakFilter === "all" ? "best streak" : `best in ${streakFilterLabel}d`;
      tiles = [
        { label: "Checked in today", value: String(filteredCheckedIn) },
        { label: "Remaining today", value: String(filteredRemaining) },
        { label: "Total habits", value: String(filteredStreakPlants.length) },
        { label: "Best streak", value: `${filteredBest}d` },
      ];
      recent = filteredStreakPlants.map((p) => ({
        id: p.id,
        title: p.name,
        meta: `${p.streak} day${p.streak === 1 ? "" : "s"} · ${p.checkedInToday ? "Checked in today" : "Not checked in"}`,
      }));
      emptyRecent = "No streaks in this range.";
      break;
    }
    case "diary": {
      title = "Diary";
      heroValue = String(filteredDiaryEntries.length);
      heroSubtitle =
        filterMode === "all"
          ? filteredDiaryEntries.length === 1
            ? "entry"
            : "entries"
          : activeRange.label;
      tiles = [
        { label: "Saved entries", value: String(filteredDiaryEntries.length) },
        { label: "Today", value: details.diary.writtenToday ? "Saved" : "Not yet" },
      ];
      recent = filteredDiaryEntries.slice(0, 12).map((entry) => ({
        id: entry.date,
        title: entry.title,
        meta: "Entry saved",
      }));
      emptyRecent =
        filterMode === "all" ? "No diary entries yet." : "No diary entries in this period.";
      break;
    }
  }

  return (
    <View ref={rootRef} className="flex-1">
      {/* Top Bar: title is pinned to the exact spot where the moving title stops */}
      <View
        style={{
          backgroundColor: "#FFFFFF",
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: hexToRgba(theme.slate, 0.2),
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 3,
        }}
      >
        <View style={{ height: 40 }}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            className="items-center justify-center active:opacity-60"
            style={{ width: 40, height: 40 }}
          >
            <Undo2 size={21} color="#121212" strokeWidth={2.2} />
          </Pressable>
          <View
            pointerEvents="none"
            style={{ position: "absolute", left: 52, top: 7, right: 0, pointerEvents: "none" }}
          >
            <Animated.Text
              pointerEvents="none"
              numberOfLines={1}
              style={[DETAIL_TITLE, { pointerEvents: "none" }, realSharedTextStyle]}
            >
              {title}
            </Animated.Text>
          </View>
        </View>
      </View>
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, paddingTop: 12 }}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => {
          if (activeModal === "filter_menu") closeDropdown();
        }}
        showsVerticalScrollIndicator={false}
      >

      {/* Hero Card — Filter Dropdown sits inside at the top-right slot */}
      <View className="rounded-[24px]" style={[theme.frostedCard, { padding: 20 }]}>
        <View className="flex-row items-center justify-between">
          <Animated.View
            pointerEvents="none"
            style={{ flex: 1, minWidth: 0, paddingRight: 12, pointerEvents: "none" }}
          >
            {/* Drawn like the moving number (scaled 36/26), sized to its text so it never covers the filter button */}
            <View pointerEvents="none" style={{ height: 40, overflow: "visible", alignSelf: "flex-start", pointerEvents: "none" }}>
              <Animated.Text
                pointerEvents="none"
                numberOfLines={1}
                style={[
                  CARD_NUMBER,
                  {
                    marginTop: (40 - 32 * (36 / 26)) / 2,
                    transformOrigin: "left top",
                    transform: [{ scale: 36 / 26 }],
                    pointerEvents: "none",
                  },
                  realSharedTextStyle,
                ]}
              >
                {heroValue}
              </Animated.Text>
            </View>
            <Animated.Text
              pointerEvents="none"
              numberOfLines={1}
              style={[
                { marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "600", color: theme.muted, pointerEvents: "none" },
                realHeroSubtitleStyle,
              ]}
            >
              {heroSubtitle}
            </Animated.Text>
          </Animated.View>
          <View
            ref={filterBtnRef}
            collapsable={false}
            style={{ flexShrink: 0, zIndex: 20, opacity: activeModal === "filter_menu" ? 0 : 1 }}
          >
            <Pressable
              onPress={toggleFilterDropdown}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityState={{ expanded: activeModal !== null }}
              accessibilityLabel={`Filter: ${activeFilterPillLabel}`}
            >
              {({ pressed }) => (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    minWidth: isStreaks ? 76 : 94,
                    minHeight: 34,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 14,
                    backgroundColor: theme.charcoal,
                    borderWidth: 1,
                    borderColor: hexToRgba(theme.surface, 0.25),
                    opacity: pressed ? 0.78 : 1,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      marginRight: 4,
                      fontSize: 11.5,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: "#FFFFFF",
                      textAlign: "left",
                    }}
                  >
                    {activeFilterPillLabel}
                  </Text>
                  <ChevronDown
                    size={12}
                    color={theme.mid}
                    strokeWidth={2.5}
                    style={{ flexShrink: 0 }}
                  />
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {isDailyTasks && dailyRangeStats ? (
          <View className="mt-4">
            <Text className="mb-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: theme.muted }}>
              {filterMode === "custom" && activeRange.startDate === activeRange.endDate
                ? "Completion breakdown"
                : currentFilterMeta.chartLabel}
            </Text>
            {filterMode === "day" ||
            (filterMode === "custom" && activeRange.startDate === activeRange.endDate) ? (
              <DailyPieChart
                completed={dailyRangeStats.completed}
                pending={dailyRangeStats.pending}
                rate={dailyRangeStats.rate}
                totalLabel={filterMode === "day" ? "Total today" : "Total in day"}
              />
            ) : filterMode === "week" ? (
              <WeeklyBarChart points={dailyRangeStats.points} />
            ) : filterMode === "month" ? (
              <MonthlyHistogram points={dailyRangeStats.points} />
            ) : (
              <TrendLineGraph points={dailyRangeStats.points} />
            )}
          </View>
        ) : category === "common_tasks" ? (
          <View className="mt-4">
            <Text className="mb-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: theme.muted }}>
              Completion breakdown
            </Text>
            {(() => {
              const cCompleted = filteredCommonItems.filter((item) => item.completed).length;
              const cPending = filteredCommonItems.length - cCompleted;
              const cRate =
                filteredCommonItems.length > 0
                  ? Math.round((cCompleted / filteredCommonItems.length) * 100)
                  : 0;
              return (
                <DailyPieChart
                  completed={cCompleted}
                  pending={cPending}
                  rate={cRate}
                  totalLabel="Total tasks"
                />
              );
            })()}
          </View>
        ) : category === "goals" ? (
          <View className="mt-2.5">
            <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-wide" style={{ color: theme.muted }}>
              Mountain summits reached
            </Text>
            <GoalMountainSummitChart achievedGoals={filteredAchievedGoals} />
          </View>
        ) : category === "streaks" ? (
          <View className="mt-2.5">
            <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-wide" style={{ color: theme.muted }}>
              Streak garden
            </Text>
            <StreakPlantGardenChart
              plants={filteredStreakPlants}
              isFiltered={streakFilter !== "all"}
            />
          </View>
        ) : null}
      </View>

      {/* Responsive Power BI-style KPI Tile Grid */}
      <View className="mt-3.5 gap-2.5">
        {Array.from({ length: Math.ceil(tiles.length / 2) }).map((_, rowIdx) => (
          <View key={`kpi-row-${rowIdx}`} className="flex-row gap-2.5">
            {tiles.slice(rowIdx * 2, rowIdx * 2 + 2).map((tile) => (
              <View
                key={tile.label}
                className="flex-1 rounded-[20px] px-4 py-3.5"
                style={theme.frostedCard}
              >
                <Text className="text-[23px] font-extrabold tracking-tight" style={{ color: "#121212" }}>
                  {tile.value}
                </Text>
                <Text numberOfLines={1} className="mt-0.5 text-[11px] font-semibold" style={{ color: theme.muted }}>
                  {tile.label}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>

      {/* Collapsible Recent Activity — reuses Home/Tasks CompletedHeaderBar ripple interaction */}
      <View className="mt-4 overflow-hidden rounded-[22px]" style={theme.frostedCard}>
        <CompletedHeaderBar
          label="Recent activity"
          count={recent.length}
          expanded={recentExpanded}
          onPress={() => setRecentExpanded((open) => !open)}
        />

        {recentExpanded ? (
          <View className="px-4 pb-2">
            {recent.length === 0 ? (
              <Text className="py-3 text-center text-[12px]" style={{ color: theme.muted }}>
                {emptyRecent}
              </Text>
            ) : (
              recent.map((item, idx) => (
                <View
                  key={item.id}
                  className="py-2.5"
                  style={{
                    borderTopWidth: idx === 0 ? 1 : 0,
                    borderBottomWidth: idx === recent.length - 1 ? 0 : 1,
                    borderColor: hexToRgba(theme.slate, 0.28),
                  }}
                >
                  <Text numberOfLines={1} className="text-[13.5px] font-bold" style={{ color: "#121212" }}>
                    {item.title}
                  </Text>
                  <Text className="mt-0.5 text-[11px] font-medium" style={{ color: theme.muted }}>
                    {item.meta}
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : null}
      </View>
      </ScrollView>

      {/* Unified in-place dropdown for preset options */}
      {activeModal === "filter_menu" ? (
        <View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, { zIndex: 200, elevation: 200 }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => closeDropdown()}
            accessibilityRole="button"
            accessibilityLabel="Close filter dropdown"
          />

          <Animated.View
            style={[
              {
                position: "absolute",
                top: dropdownAnchor.top,
                right: dropdownAnchor.right,
                width: dropdownAnchor.width,
                borderRadius: 14,
                backgroundColor: theme.charcoal,
                borderWidth: 1,
                borderColor: hexToRgba(theme.surface, 0.25),
                shadowColor: "#121212",
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 6 },
                elevation: 16,
                overflow: "hidden",
                zIndex: 2,
              },
              dropdownCardAnimStyle,
            ]}
          >
            {/* Unified header row matching the collapsed pill's exact size & position with smoothly rotating chevron */}
            <Pressable
              onPress={() => closeDropdown()}
              accessibilityRole="button"
              accessibilityLabel={`Collapse filter ${activeFilterPillLabel}`}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  minHeight: Math.max(32, dropdownAnchor.height - 2),
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  backgroundColor: theme.charcoal,
                }}
              >
                <Text
                  style={{
                    flex: 1,
                    marginRight: 4,
                    fontSize: 11.5,
                    lineHeight: 16,
                    fontWeight: "700",
                    color: "#FFFFFF",
                    textAlign: "left",
                  }}
                >
                  {activeFilterPillLabel}
                </Text>
                <Animated.View style={[{ flexShrink: 0 }, dropdownChevronAnimStyle]}>
                  <ChevronDown size={12} color={theme.mid} strokeWidth={2.5} />
                </Animated.View>
              </View>
            </Pressable>

            <Animated.View style={dropdownBodyAnimStyle}>
              {(isStreaks
                ? STREAK_FILTER_OPTIONS.filter((opt) => streakFilter !== opt.id || opt.id === "custom").map((opt) => ({
                    id: opt.id,
                    label: opt.label,
                    onPress: () => handleSelectStreakFilter(opt.id),
                  }))
                : isCommonTasks
                  ? COMMON_FILTER_OPTIONS.filter((opt) => commonFilter !== opt.id).map((opt) => ({
                      id: opt.id,
                      label: opt.label,
                      onPress: () => handleSelectCommonFilter(opt.id),
                    }))
                  : activeFilterOptions.filter((opt) => filterMode !== opt.id || opt.id === "custom").map((opt) => ({
                      id: opt.id,
                      label: opt.label,
                      onPress: () => handleSelectFilter(opt.id),
                    }))
              ).map((option) => (
                <Pressable
                  key={option.id}
                  onPress={option.onPress}
                  accessibilityRole="menuitem"
                >
                  {({ pressed }) => (
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        backgroundColor: pressed
                          ? hexToRgba(theme.surface, 0.16)
                          : theme.charcoal,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: hexToRgba(theme.surface, 0.25),
                      }}
                    >
                      <Text
                        style={{
                          width: "100%",
                          fontSize: 11.5,
                          lineHeight: 16,
                          fontWeight: "600",
                          color: "#FFFFFF",
                          textAlign: "left",
                        }}
                      >
                        {option.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              ))}
            </Animated.View>
          </Animated.View>
        </View>
      ) : null}

      {/* Centered popup modal for Custom range, Custom streak days, and Calendar with Month/Year selection */}
      {activeModal === "custom_streak" || activeModal === "custom_date" || activeModal === "date_picker" ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              zIndex: 220,
              elevation: 220,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 20,
              backgroundColor: "rgba(18, 18, 18, 0.45)",
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (activeModal === "date_picker") {
                if (pickerView !== "days") setPickerView("days");
                else setActiveModal("custom_date");
              } else {
                setActiveModal(null);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Close dialog"
          />

          {activeModal === "custom_streak" ? (
            <View
              style={{
                width: "100%",
                maxWidth: 320,
                borderRadius: 24,
                padding: 20,
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.slate,
                zIndex: 2,
                elevation: 16,
              }}
            >
              <Text style={{ marginBottom: 12, fontSize: 16, fontWeight: "800", color: theme.ink }}>
                Custom streak range
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ marginBottom: 4, fontSize: 10.5, fontWeight: "700", color: theme.muted }}>
                    Min days
                  </Text>
                  <TextInput
                    value={draftStreakMin}
                    onChangeText={(v) => {
                      setDraftStreakMin(v.replace(/[^0-9]/g, ""));
                      setStreakCustomError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={5}
                    placeholder="0"
                    placeholderTextColor={theme.muted}
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      fontSize: 14,
                      fontWeight: "700",
                      backgroundColor: theme.mid,
                      borderWidth: 1,
                      borderColor: theme.slate,
                      color: theme.ink,
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ marginBottom: 4, fontSize: 10.5, fontWeight: "700", color: theme.muted }}>
                    Max days
                  </Text>
                  <TextInput
                    value={draftStreakMax}
                    onChangeText={(v) => {
                      setDraftStreakMax(v.replace(/[^0-9]/g, ""));
                      setStreakCustomError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={5}
                    placeholder="50"
                    placeholderTextColor={theme.muted}
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      fontSize: 14,
                      fontWeight: "700",
                      backgroundColor: theme.mid,
                      borderWidth: 1,
                      borderColor: theme.slate,
                      color: theme.ink,
                    }}
                  />
                </View>
              </View>
              {streakCustomError ? (
                <Text style={{ marginTop: 8, fontSize: 11, fontWeight: "600", color: theme.charcoal }}>
                  {streakCustomError}
                </Text>
              ) : null}
              <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <Pressable onPress={() => setActiveModal(null)}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                      backgroundColor: theme.mid,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: theme.ink }}>
                      Cancel
                    </Text>
                  </View>
                </Pressable>
                <Pressable onPress={applyCustomStreakRange}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      backgroundColor: theme.charcoal,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "800", color: theme.surface }}>
                      Apply
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>
          ) : activeModal === "custom_date" ? (
            <View
              style={{
                width: "100%",
                maxWidth: 340,
                borderRadius: 24,
                padding: 20,
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.slate,
                zIndex: 2,
                elevation: 16,
              }}
            >
              <Text style={{ marginBottom: 12, fontSize: 16, fontWeight: "800", color: theme.ink }}>
                Custom date range
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable onPress={() => openDatePicker("start")} style={{ flex: 1 }}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      backgroundColor: theme.mid,
                      borderWidth: 1,
                      borderColor: theme.slate,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: "600", color: theme.muted }}>
                      From
                    </Text>
                    <Text style={{ marginTop: 2, fontSize: 12.5, fontWeight: "700", color: theme.ink }}>
                      {formatShortDate(draftStart)}
                    </Text>
                  </View>
                </Pressable>
                <Pressable onPress={() => openDatePicker("end")} style={{ flex: 1 }}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      backgroundColor: theme.mid,
                      borderWidth: 1,
                      borderColor: theme.slate,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: "600", color: theme.muted }}>
                      To
                    </Text>
                    <Text style={{ marginTop: 2, fontSize: 12.5, fontWeight: "700", color: theme.ink }}>
                      {formatShortDate(draftEnd)}
                    </Text>
                  </View>
                </Pressable>
              </View>
              {customError ? (
                <Text style={{ marginTop: 8, fontSize: 11, fontWeight: "600", color: theme.charcoal }}>
                  {customError}
                </Text>
              ) : null}
              <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <Pressable onPress={() => setActiveModal(null)}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                      backgroundColor: theme.mid,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: theme.ink }}>
                      Cancel
                    </Text>
                  </View>
                </Pressable>
                <Pressable onPress={applyCustomRange}>
                  <View
                    style={{
                      borderRadius: 12,
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      backgroundColor: theme.charcoal,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "800", color: theme.surface }}>
                      Apply
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>
          ) : (
            <GestureDetector gesture={calendarSwipeGesture}>
            <View
              style={{
                width: "100%",
                borderRadius: 26,
                borderWidth: 1,
                borderColor: hexToRgba(theme.surface, 0.96),
                padding: 20,
                backgroundColor: theme.surface,
                overflow: "hidden",
                shadowColor: "#121212",
                shadowOpacity: 0.25,
                shadowRadius: 20,
                shadowOffset: { width: 0, height: 10 },
                elevation: 16,
                zIndex: 2,
              }}
            >
              <View className="mb-4 flex-row items-center justify-between">
                <Pressable
                  className="h-10 w-10 items-center justify-center active:opacity-60"
                  onPress={() => stepCalendarWithAnim(-1)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    pickerView === "years"
                      ? "Previous years"
                      : pickerView === "months"
                        ? "Previous year"
                        : "Previous month"
                  }
                >
                  <ChevronLeft size={22} color={theme.charcoal} strokeWidth={2.5} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (pickerView === "days") {
                      setYearPageStart(Math.floor(pickerMonth.getFullYear() / 12) * 12);
                      setPickerView("years");
                    } else if (pickerView === "years") {
                      setPickerView("months");
                    } else {
                      setPickerView("days");
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Select year and month"
                  className="items-center px-3 py-1 active:opacity-60"
                >
                  <Text className="text-[17px] font-extrabold" style={{ color: "#121212" }}>
                    {pickerView === "years"
                      ? `${yearPageStart} – ${yearPageStart + 11}`
                      : pickerView === "months"
                        ? String(pickerMonth.getFullYear())
                        : pickerMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                  </Text>
                  <Text className="mt-0.5 text-[10px]" style={{ color: theme.muted }}>
                    {pickerView === "years"
                      ? "Select a year"
                      : pickerView === "months"
                        ? "Select a month"
                        : "Swipe or select a year"}
                  </Text>
                </Pressable>
                <Pressable
                  className="h-10 w-10 items-center justify-center active:opacity-60"
                  onPress={() => stepCalendarWithAnim(1)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    pickerView === "years"
                      ? "Next years"
                      : pickerView === "months"
                        ? "Next year"
                        : "Next month"
                  }
                >
                  <ChevronRight size={22} color={theme.charcoal} strokeWidth={2.5} />
                </Pressable>
              </View>

              <View style={{ height: CALENDAR_BODY_HEIGHT, justifyContent: "center" }}>
                {pickerView === "years" ? (
                  <Animated.View style={calendarGridStyle}>
                    {[0, 3, 6, 9].map((rowStart) => (
                      <View key={`year-row-${rowStart}`} className="flex-row">
                        {[0, 1, 2].map((offset) => {
                          const year = yearPageStart + rowStart + offset;
                          const isSelectedYear = year === pickerMonth.getFullYear();
                          return (
                            <Pressable
                              key={year}
                              onPress={() => {
                                setPickerMonth(new Date(year, pickerMonth.getMonth(), 1));
                                setPickerView("months");
                              }}
                              style={{ flex: 1, height: 64, alignItems: "center", justifyContent: "center" }}
                              className="active:opacity-70"
                            >
                              <View
                                className="min-w-[78px] items-center justify-center rounded-2xl px-3 py-2.5"
                                style={isSelectedYear ? { backgroundColor: theme.charcoal } : undefined}
                              >
                                <Text
                                  className="text-[16px] font-bold"
                                  style={{ color: isSelectedYear ? theme.surface : "#121212" }}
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
                ) : pickerView === "months" ? (
                  <Animated.View style={calendarGridStyle}>
                    {[0, 3, 6, 9].map((rowStart) => (
                      <View key={`month-row-${rowStart}`} className="flex-row">
                        {[0, 1, 2].map((offset) => {
                          const monthIndex = rowStart + offset;
                          const isSelectedMonth = monthIndex === pickerMonth.getMonth();
                          return (
                            <Pressable
                              key={MONTH_LABELS[monthIndex]}
                              onPress={() => {
                                setPickerMonth(new Date(pickerMonth.getFullYear(), monthIndex, 1));
                                setPickerView("days");
                              }}
                              style={{ flex: 1, height: 64, alignItems: "center", justifyContent: "center" }}
                              className="active:opacity-70"
                            >
                              <View
                                className="min-w-[78px] items-center justify-center rounded-2xl px-3 py-2.5"
                                style={isSelectedMonth ? { backgroundColor: theme.charcoal } : undefined}
                              >
                                <Text
                                  className="text-[16px] font-bold"
                                  style={{ color: isSelectedMonth ? theme.surface : "#121212" }}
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
                          className="py-2 text-center text-[11px] font-extrabold"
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
                          const key = toDateKey(new Date(pickerMonth.getFullYear(), pickerMonth.getMonth(), day));
                          const selected = key === (pickerTarget === "end" ? draftEnd : draftStart);
                          const isSunday = dayIndex === 0;
                          return (
                            <Pressable
                              key={key}
                              style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
                              onPress={() => {
                                setCustomError(null);
                                if (pickerTarget === "start") setDraftStart(key);
                                else setDraftEnd(key);
                                setActiveModal("custom_date");
                              }}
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
                    setCustomError(null);
                    if (pickerTarget === "start") setDraftStart(todayKey);
                    else setDraftEnd(todayKey);
                    setPickerMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
                    setPickerView("days");
                    setActiveModal("custom_date");
                  }}
                >
                  <Text className="text-[12px] font-bold" style={{ color: "#121212" }}>Today</Text>
                </Pressable>
                <Pressable
                  className="rounded-xl px-5 py-3"
                  style={{ backgroundColor: theme.charcoal }}
                  onPress={() => {
                    if (pickerView !== "days") setPickerView("days");
                    else setActiveModal("custom_date");
                  }}
                >
                  <Text className="text-[12px] font-bold" style={{ color: theme.surface }}>Done</Text>
                </Pressable>
              </View>
            </View>
            </GestureDetector>
          )}
        </View>
      ) : null}
    </View>
  );
}

function ChartLegend() {
  const theme = useTheme();
  return (
    <View
      style={{
        marginTop: 12,
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minWidth: 96,
        }}
      >
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 2,
            backgroundColor: theme.charcoal,
            marginRight: 7,
          }}
        />
        <Text
          numberOfLines={1}
          style={{
            fontSize: 12,
            fontWeight: "500",
            color: theme.muted,
            minWidth: 76,
          }}
        >
          Completed
        </Text>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minWidth: 78,
        }}
      >
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 2,
            backgroundColor: theme.slate,
            opacity: 0.65,
            marginRight: 7,
          }}
        />
        <Text
          numberOfLines={1}
          style={{
            fontSize: 12,
            fontWeight: "500",
            color: theme.muted,
            minWidth: 58,
          }}
        >
          Pending
        </Text>
      </View>
    </View>
  );
}

/** Single-day Pie / Donut Chart */
function DailyPieChart({
  completed,
  pending,
  rate,
  totalLabel = "Total today",
}: {
  completed: number;
  pending: number;
  rate: number;
  totalLabel?: string;
}) {
  const theme = useTheme();
  const size = 148;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = completed + pending;
  const completedFrac = total > 0 ? completed / total : 0;
  const completedLen = completedFrac * circumference;

  return (
    <View className="flex-row items-center justify-between pt-1">
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={total > 0 ? hexToRgba(theme.slate, 0.45) : hexToRgba(theme.slate, 0.25)}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {completed > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={theme.charcoal}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray={`${completedLen} ${circumference}`}
              strokeLinecap="round"
              rotation={-90}
              origin={`${size / 2}, ${size / 2}`}
            />
          ) : null}
        </Svg>
        <View style={{ position: "absolute", alignItems: "center", minWidth: 80 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 24,
              fontWeight: "800",
              color: "#121212",
              letterSpacing: -0.5,
              textAlign: "center",
              minWidth: 64,
            }}
          >
            {rate}%
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 10.5,
              fontWeight: "600",
              color: theme.muted,
              textAlign: "center",
              minWidth: 72,
            }}
          >
            {total === 0 ? "No tasks" : "Done"}
          </Text>
        </View>
      </View>

      <View className="flex-1 gap-3 pl-5">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: theme.charcoal }} />
            <Text className="text-[12.5px] font-semibold" style={{ color: "#121212" }}>
              Completed
            </Text>
          </View>
          <Text className="text-[13.5px] font-extrabold" style={{ color: "#121212" }}>
            {completed}
          </Text>
        </View>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: hexToRgba(theme.slate, 0.45) }} />
            <Text className="text-[12.5px] font-semibold" style={{ color: "#121212" }}>
              Pending
            </Text>
          </View>
          <Text className="text-[13.5px] font-extrabold" style={{ color: "#121212" }}>
            {pending}
          </Text>
        </View>
        <View
          className="flex-row items-center justify-between pt-2"
          style={{ borderTopWidth: 1, borderTopColor: hexToRgba(theme.slate, 0.35) }}
        >
          <Text className="text-[12px] font-semibold" style={{ color: theme.muted }}>
            {totalLabel}
          </Text>
          <Text className="text-[13.5px] font-extrabold" style={{ color: "#121212" }}>
            {total}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Weekly discrete stacked Bar Chart with values inside completed & pending portions */
function WeeklyBarChart({ points }: { points: DailyRangePoint[] }) {
  const theme = useTheme();
  const width = 300;
  const height = 166;
  const baselineY = 138;
  const maxBarH = 104;
  const maxVal = Math.max(1, ...points.map((p) => p.completed + p.pending));
  const count = Math.max(1, points.length);
  const slotW = width / count;
  const barW = Math.min(28, slotW * 0.62);

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={0} y1={baselineY - maxBarH} x2={width} y2={baselineY - maxBarH} stroke={hexToRgba(theme.slate, 0.25)} strokeDasharray="3 3" strokeWidth={1} />
        <Line x1={0} y1={baselineY} x2={width} y2={baselineY} stroke={hexToRgba(theme.muted, 0.32)} strokeWidth={1.2} />
        {points.map((p, idx) => {
          const cx = slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const total = p.completed + p.pending;
          // Ensure non-zero segments have enough height to show their value cleanly inside.
          const rawCompH = p.completed > 0 ? Math.max(18, (p.completed / maxVal) * maxBarH) : 0;
          const rawPendH = p.pending > 0 ? Math.max(18, (p.pending / maxVal) * maxBarH) : 0;
          const rawSum = rawCompH + rawPendH;
          const scale = rawSum > maxBarH ? maxBarH / rawSum : 1;
          const compH = rawCompH * scale;
          const pendH = rawPendH * scale;
          const compY = baselineY - compH;
          const pendY = compY - pendH;

          return (
            <React.Fragment key={`${p.label}-${idx}`}>
              {total === 0 ? (
                <Rect x={x} y={baselineY - 3} width={barW} height={3} rx={1.5} fill={hexToRgba(theme.slate, 0.25)} />
              ) : (
                <>
                  {pendH > 0 ? (
                    <>
                      <Rect x={x} y={pendY} width={barW} height={pendH} rx={3} fill={hexToRgba(theme.slate, 0.45)} />
                      <SvgText
                        x={cx}
                        y={pendY + pendH / 2 + 3.5}
                        fontSize={10}
                        fontWeight="800"
                        fill="#121212"
                        textAnchor="middle"
                      >
                        {p.pending}
                      </SvgText>
                    </>
                  ) : null}
                  {compH > 0 ? (
                    <>
                      <Rect x={x} y={compY} width={barW} height={compH} rx={3} fill={theme.charcoal} />
                      <SvgText
                        x={cx}
                        y={compY + compH / 2 + 3.5}
                        fontSize={10}
                        fontWeight="800"
                        fill={theme.surface}
                        textAnchor="middle"
                      >
                        {p.completed}
                      </SvgText>
                    </>
                  ) : null}
                </>
              )}
              <SvgText x={cx} y={baselineY + 18} fontSize={10.5} fontWeight="700" fill={theme.muted} textAnchor="middle">
                {p.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      <ChartLegend />
    </View>
  );
}

/** Monthly grouped 2-bar chart: flush Completed + Uncompleted bars per week with values inside */
function MonthlyHistogram({ points }: { points: DailyRangePoint[] }) {
  const theme = useTheme();
  const width = 320;
  const height = 168;
  const axisLeft = 12;
  const axisTop = 14;
  const baselineY = 136;
  const axisRight = width - 8;
  const plotW = axisRight - axisLeft;
  const maxBarH = 104;

  const weekCount = Math.max(1, points.length);
  const slotW = plotW / weekCount;
  const pairW = Math.min(44, slotW * 0.72);
  const barW = pairW / 2;

  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.completed, p.pending]),
  );

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* L-shaped Axes (vertical left + horizontal bottom) */}
        <Line x1={axisLeft} y1={axisTop} x2={axisLeft} y2={baselineY} stroke={hexToRgba(theme.muted, 0.32)} strokeWidth={1.2} />
        <Line x1={axisLeft} y1={baselineY} x2={axisRight} y2={baselineY} stroke={hexToRgba(theme.muted, 0.32)} strokeWidth={1.2} />

        {points.map((p, idx) => {
          const cx = axisLeft + slotW * idx + slotW / 2;
          const leftX = cx - barW;
          const rightX = cx;

          const compH = p.completed > 0 ? Math.max(20, (p.completed / maxVal) * maxBarH) : 0;
          const pendH = p.pending > 0 ? Math.max(20, (p.pending / maxVal) * maxBarH) : 0;
          const compY = baselineY - compH;
          const pendY = baselineY - pendH;

          return (
            <React.Fragment key={`${p.label}-${idx}`}>
              {/* Left bar: Completed */}
              {compH > 0 ? (
                <>
                  <Rect
                    x={leftX}
                    y={compY}
                    width={barW}
                    height={compH}
                    fill={theme.charcoal}
                  />
                  <SvgText
                    x={leftX + barW / 2}
                    y={compY + compH / 2 + 3.5}
                    fontSize={10}
                    fontWeight="800"
                    fill={theme.surface}
                    textAnchor="middle"
                  >
                    {p.completed}
                  </SvgText>
                </>
              ) : (
                <Rect x={leftX} y={baselineY - 3} width={barW} height={3} fill={hexToRgba(theme.slate, 0.25)} />
              )}

              {/* Right bar: Uncompleted / Pending */}
              {pendH > 0 ? (
                <>
                  <Rect
                    x={rightX}
                    y={pendY}
                    width={barW}
                    height={pendH}
                    fill={theme.mid}
                    stroke={theme.slate}
                    strokeWidth={0.6}
                  />
                  <SvgText
                    x={rightX + barW / 2}
                    y={pendY + pendH / 2 + 3.5}
                    fontSize={10}
                    fontWeight="800"
                    fill="#121212"
                    textAnchor="middle"
                  >
                    {p.pending}
                  </SvgText>
                </>
              ) : (
                <Rect x={rightX} y={baselineY - 3} width={barW} height={3} fill={hexToRgba(theme.slate, 0.25)} />
              )}

              {/* Week label beneath the pair */}
              <SvgText
                x={cx}
                y={baselineY + 19}
                fontSize={10.5}
                fontWeight="700"
                fill={theme.muted}
                textAnchor="middle"
              >
                {`Week ${idx + 1}`}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>

      <ChartLegend />
    </View>
  );
}

/** Yearly / Custom smooth Line + Area Trend Graph — fits all points cleanly without scrolling */
function TrendLineGraph({ points }: { points: DailyRangePoint[] }) {
  const theme = useTheme();
  const isAngled = points.length > 8;
  const width = 320;
  const height = isAngled ? 174 : 166;
  const padX = 16;
  const baselineY = 132;
  const topY = 28;
  const chartH = baselineY - topY;
  const usableW = width - padX * 2;
  const maxVal = Math.max(1, ...points.map((p) => p.completed + p.pending));
  const stepX = points.length > 1 ? usableW / (points.length - 1) : 0;

  const compCoords = points.map((p, idx) => ({
    x: points.length === 1 ? width / 2 : padX + stepX * idx,
    y: baselineY - (p.completed / maxVal) * chartH,
    value: p.completed,
    label: p.label,
  }));

  const pendCoords = points.map((p, idx) => ({
    x: points.length === 1 ? width / 2 : padX + stepX * idx,
    y: baselineY - (p.pending / maxVal) * chartH,
  }));

  const compLine = compCoords.map((c) => `${c.x},${c.y}`).join(" ");
  const pendLine = pendCoords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPath =
    compCoords.length > 0
      ? `M ${compCoords[0].x},${baselineY} ` +
        compCoords.map((c) => `L ${c.x},${c.y}`).join(" ") +
        ` L ${compCoords[compCoords.length - 1].x},${baselineY} Z`
      : "";

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="dailio-trend-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={theme.charcoal} stopOpacity={0.28} />
            <Stop offset="100%" stopColor={theme.charcoal} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Line x1={padX} y1={topY} x2={width - padX} y2={topY} stroke={hexToRgba(theme.slate, 0.25)} strokeDasharray="3 3" strokeWidth={1} />
        <Line x1={padX} y1={(topY + baselineY) / 2} x2={width - padX} y2={(topY + baselineY) / 2} stroke={hexToRgba(theme.slate, 0.25)} strokeDasharray="3 3" strokeWidth={1} />
        <Line x1={padX} y1={baselineY} x2={width - padX} y2={baselineY} stroke={hexToRgba(theme.muted, 0.32)} strokeWidth={1.2} />

        {areaPath ? <Path d={areaPath} fill="url(#dailio-trend-fill)" /> : null}

        {points.length > 1 ? (
          <>
            <Polyline
              points={pendLine}
              fill="none"
              stroke={theme.slate}
              strokeWidth={1.8}
              strokeDasharray="4 3"
              strokeLinejoin="round"
            />
            <Polyline
              points={compLine}
              fill="none"
              stroke={theme.charcoal}
              strokeWidth={2.4}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        ) : null}

        {compCoords.map((c, idx) => (
          <React.Fragment key={`${c.label}-${idx}`}>
            <SvgText
              x={c.x}
              y={c.y - 8}
              fontSize={isAngled ? 8.5 : 9.5}
              fontWeight="800"
              fill="#121212"
              textAnchor="middle"
            >
              {c.value}
            </SvgText>
            <Circle cx={c.x} cy={c.y} r={3.2} fill={theme.charcoal} stroke={theme.surface} strokeWidth={1.1} />
            {isAngled ? (
              <SvgText
                x={c.x}
                y={baselineY + 14}
                fontSize={8.5}
                fontWeight="700"
                fill={theme.muted}
                textAnchor="end"
                transform={`rotate(-42 ${c.x} ${baselineY + 14})`}
              >
                {c.label}
              </SvgText>
            ) : (
              <SvgText
                x={c.x}
                y={baselineY + 18}
                fontSize={10}
                fontWeight="700"
                fill={theme.muted}
                textAnchor="middle"
              >
                {c.label}
              </SvgText>
            )}
          </React.Fragment>
        ))}
      </Svg>
      <ChartLegend />
    </View>
  );
}

/** Goals Mountain Summit visualization — peak height scales directly with duration in days */
function GoalMountainSummitChart({
  achievedGoals,
}: {
  achievedGoals: { id: string; name: string; durationDays: number; completedDate: string }[];
}) {
  const theme = useTheme();
  const isScrollable = achievedGoals.length > 4;
  const width = isScrollable ? Math.max(360, achievedGoals.length * 88) : 320;
  const height = 168;
  const baseY = 160;
  const minPeakH = 44;
  const maxPeakH = 122;

  const peaks = useMemo(() => {
    const count = achievedGoals.length;
    if (count === 0) return [];
    const maxDays = Math.max(1, ...achievedGoals.map((g) => g.durationDays));
    const minX = 56;
    const maxX = width - 56;
    return achievedGoals.map((goal, idx) => {
      const x = count === 1 ? width / 2 : minX + ((maxX - minX) / (count - 1)) * idx;
      const ratio = goal.durationDays / maxDays;
      const peakH = minPeakH + ratio * (maxPeakH - minPeakH);
      const y = baseY - peakH;
      const labelOnLeft = x > width - 108;
      return {
        id: goal.id,
        name: goal.name,
        durationDays: goal.durationDays,
        x,
        y,
        labelOnLeft,
        span: Math.max(38, Math.min(72, 42 + ratio * 28)),
      };
    });
  }, [achievedGoals, width]);

  const svgNode = (
    <Svg width={isScrollable ? width : "100%"} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice">
      <Defs>
        <LinearGradient id="dailio-sky-mist" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={theme.surface} stopOpacity={0.95} />
          <Stop offset="100%" stopColor={theme.mid} stopOpacity={0.45} />
        </LinearGradient>
        <LinearGradient id="dailio-ridge-front" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={theme.charcoal} stopOpacity={0.92} />
          <Stop offset="100%" stopColor={theme.muted} stopOpacity={0.78} />
        </LinearGradient>
      </Defs>

      {/* Soft sky gradient backdrop */}
      <Rect x={0} y={0} width={width} height={height} fill="url(#dailio-sky-mist)" />

      {/* Distant background misty ridge */}
      <Path
        d={`M 0,${baseY} L 0,130 L ${width * 0.22},88 L ${width * 0.44},122 L ${width * 0.66},76 L ${width * 0.86},112 L ${width},90 L ${width},${baseY} Z`}
        fill={hexToRgba(theme.slate, 0.28)}
      />

      {/* Mid-distance ridge */}
      <Path
        d={`M 0,${baseY} L 0,144 L ${width * 0.17},108 L ${width * 0.36},136 L ${width * 0.58},98 L ${width * 0.78},132 L ${width},108 L ${width},${baseY} Z`}
        fill={hexToRgba(theme.muted, 0.24)}
      />

      {/* Achieved goal summit peaks & flags scaled by duration */}
      {peaks.map((peak, idx) => (
        <React.Fragment key={peak.id}>
          <Polygon
            points={`${peak.x - peak.span},${baseY} ${peak.x},${peak.y} ${peak.x + peak.span},${baseY}`}
            fill="url(#dailio-ridge-front)"
          />
          <Polygon
            points={`${peak.x},${peak.y} ${peak.x - peak.span * 0.26},${peak.y + (baseY - peak.y) * 0.26} ${peak.x},${peak.y + (baseY - peak.y) * 0.22}`}
            fill={hexToRgba(theme.surface, 0.38)}
          />

          {/* Flagpole */}
          <Line
            x1={peak.x}
            y1={peak.y}
            x2={peak.x}
            y2={peak.y - 24}
            stroke="#121212"
            strokeWidth={1.6}
          />
          {/* Pennant flag */}
          <Polygon
            points={
              peak.labelOnLeft
                ? `${peak.x},${peak.y - 24} ${peak.x - 13},${peak.y - 19} ${peak.x},${peak.y - 14}`
                : `${peak.x},${peak.y - 24} ${peak.x + 13},${peak.y - 19} ${peak.x},${peak.y - 14}`
            }
            fill={idx % 2 === 0 ? theme.charcoal : theme.muted}
            stroke={theme.surface}
            strokeWidth={0.7}
          />

          {/* Goal name beside the flag */}
          <SvgText
            x={peak.labelOnLeft ? peak.x - 16 : peak.x + 16}
            y={peak.y - 17}
            fontSize={9.5}
            fontWeight="800"
            fill="#121212"
            textAnchor={peak.labelOnLeft ? "end" : "start"}
          >
            {peak.name}
          </SvgText>
          {/* Duration in days directly below the name */}
          <SvgText
            x={peak.labelOnLeft ? peak.x - 16 : peak.x + 16}
            y={peak.y - 6}
            fontSize={8.5}
            fontWeight="700"
            fill={theme.muted}
            textAnchor={peak.labelOnLeft ? "end" : "start"}
          >
            {`${peak.durationDays}d`}
          </SvgText>
        </React.Fragment>
      ))}

      {/* Base horizon ground line */}
      <Line x1={0} y1={baseY} x2={width} y2={baseY} stroke={theme.muted} strokeWidth={1.2} />
    </Svg>
  );

  return (
    <View>
      <View
        className="overflow-hidden rounded-2xl"
        style={{
          backgroundColor: hexToRgba(theme.mid, 0.25),
          }}
      >
        {isScrollable ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {svgNode}
          </ScrollView>
        ) : (
          svgNode
        )}
      </View>

      <Text className="mt-1.5 text-center text-[11px] font-semibold" style={{ color: theme.muted }}>
        {achievedGoals.length === 0
          ? "No goals achieved in this period."
          : `${achievedGoals.length} summit${achievedGoals.length === 1 ? "" : "s"} reached · height reflects duration`}
      </Text>
    </View>
  );
}

const TREE_THRESHOLD = 20;

interface BranchSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
}

/** Streaks Plant Garden visualization — grows organically from seed -> plant -> branching tree with no +N cap label */
function StreakPlantGardenChart({
  plants,
  isFiltered = false,
}: {
  plants: { id: string; name: string; streak: number; checkedInToday: boolean }[];
  isFiltered?: boolean;
}) {
  const theme = useTheme();
  const isScrollable = plants.length > 3;
  const width = isScrollable ? Math.max(340, plants.length * 112) : 320;
  const height = 208;
  const soilY = 170;
  const minStemH = 22;
  const maxPlantH = 92;

  const plantNodes = useMemo(() => {
    const count = plants.length;
    if (count === 0) return [];
    const minX = count === 1 ? width / 2 : 58;
    const maxX = count === 1 ? width / 2 : width - 58;
    const maxTreeStreak = Math.max(
      TREE_THRESHOLD + 1,
      ...plants.map((p) => p.streak),
    );

    return plants.map((plant, idx) => {
      const x = count === 1 ? width / 2 : minX + ((maxX - minX) / (count - 1)) * idx;
      const isTree = plant.streak >= TREE_THRESHOLD;
      // Smooth growth factor [0..1] for trees so higher streaks visibly grow taller, thicker, and fuller
      const treeGrowth = isTree
        ? Math.min(
            1,
            Math.log1p(plant.streak - TREE_THRESHOLD) /
              Math.log1p(Math.max(40, maxTreeStreak - TREE_THRESHOLD)),
          )
        : 0;

      const trunkWidth = isTree ? 4.2 + treeGrowth * 3.0 : 2.2;
      const stemH =
        plant.streak === 0
          ? 0
          : isTree
            ? 92 + treeGrowth * 46
            : Math.min(maxPlantH, minStemH + (plant.streak - 1) * 4.2);
      const topY = soilY - stemH;

      const branches: BranchSegment[] = [];
      const leaves: { cx: number; cy: number; angle: number; scale: number }[] = [];

      if (isTree) {
        const reach = 24 + treeGrowth * 18;
        const forkLowerY = soilY - stemH * 0.42;
        const forkMidY = soilY - stemH * 0.62;
        const forkUpperY = soilY - stemH * 0.8;

        const limbSpecs: BranchSegment[] = [
          // Lower wide branches
          { x1: x, y1: forkLowerY, x2: x - reach, y2: forkLowerY - (18 + treeGrowth * 10), strokeWidth: 2.5 + treeGrowth * 1.1 },
          { x1: x, y1: forkLowerY, x2: x + reach, y2: forkLowerY - (18 + treeGrowth * 10), strokeWidth: 2.5 + treeGrowth * 1.1 },
          // Upper branches
          { x1: x, y1: forkUpperY, x2: x - reach * 0.72, y2: forkUpperY - (16 + treeGrowth * 10), strokeWidth: 1.9 + treeGrowth * 0.8 },
          { x1: x, y1: forkUpperY, x2: x + reach * 0.72, y2: forkUpperY - (16 + treeGrowth * 10), strokeWidth: 1.9 + treeGrowth * 0.8 },
        ];

        // Extra mid-tier branches appear organically as the tree matures
        if (plant.streak >= 30) {
          limbSpecs.push(
            { x1: x, y1: forkMidY, x2: x - reach * 0.92, y2: forkMidY - (14 + treeGrowth * 8), strokeWidth: 2.1 + treeGrowth * 0.7 },
            { x1: x, y1: forkMidY, x2: x + reach * 0.92, y2: forkMidY - (14 + treeGrowth * 8), strokeWidth: 2.1 + treeGrowth * 0.7 },
          );
        }

        branches.push(...limbSpecs);

        const leafScaleBase = 0.56 + treeGrowth * 0.22;
        const anchors: { cx: number; cy: number; angle: number; scale: number }[] = [
          { cx: x, cy: topY, angle: 0, scale: leafScaleBase + 0.14 },
          { cx: x - 6, cy: topY + 6, angle: -44, scale: leafScaleBase + 0.08 },
          { cx: x + 6, cy: topY + 6, angle: 44, scale: leafScaleBase + 0.08 },
          { cx: x - 4, cy: forkUpperY - 10, angle: -24, scale: leafScaleBase },
          { cx: x + 4, cy: forkUpperY - 10, angle: 24, scale: leafScaleBase },
        ];

        const steps = [1.0, 0.82, 0.64, 0.46, 0.28];
        limbSpecs.forEach((b, bIdx) => {
          const sideSign = bIdx % 2 === 0 ? -1 : 1;
          steps.forEach((t, sIdx) => {
            const lx = b.x1 + (b.x2 - b.x1) * t;
            const ly = b.y1 + (b.y2 - b.y1) * t;
            anchors.push({
              cx: lx,
              cy: ly,
              angle: sideSign * (sIdx % 2 === 0 ? 38 : 66),
              scale: leafScaleBase + (sIdx % 2) * 0.09,
            });
            anchors.push({
              cx: lx,
              cy: ly - 3,
              angle: sideSign * 14,
              scale: leafScaleBase * 0.92,
            });
          });
        });

        // Fill leaves gradually with tree size instead of displaying a +N counter
        const targetLeaves = Math.min(anchors.length, plant.streak);
        for (let i = 0; i < targetLeaves; i += 1) {
          leaves.push(anchors[i]);
        }
      } else if (plant.streak === 1) {
        leaves.push({ cx: x, cy: topY, angle: -24, scale: 1 });
      } else if (plant.streak > 1) {
        leaves.push({ cx: x, cy: topY, angle: 0, scale: 0.92 });
        const sideLeaves = plant.streak - 1;
        const usableSpan = Math.max(12, stemH - 12);
        for (let i = 0; i < sideLeaves; i += 1) {
          const isRight = i % 2 === 0;
          const t = sideLeaves === 1 ? 0.5 : i / (sideLeaves - 1);
          const ly = topY + 10 + t * usableSpan;
          const baseAngle = isRight ? 52 : -52;
          const scale = Math.max(0.68, Math.min(1.0, 0.78 + t * 0.22));
          leaves.push({
            cx: x,
            cy: ly,
            angle: baseAngle,
            scale,
          });
        }
      }

      return { ...plant, x, isTree, treeGrowth, trunkWidth, stemH, topY, branches, leaves };
    });
  }, [plants, width]);

  const svgNode = (
    <Svg width={isScrollable ? width : "100%"} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice">
      <Defs>
        <LinearGradient id="dailio-garden-bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={theme.surface} stopOpacity={0.95} />
          <Stop offset="100%" stopColor={theme.mid} stopOpacity={0.45} />
        </LinearGradient>
      </Defs>

      <Rect x={0} y={0} width={width} height={height} fill="url(#dailio-garden-bg)" />

      {/* Ground strip */}
      <Rect x={0} y={soilY} width={width} height={height - soilY} fill={hexToRgba(theme.slate, 0.22)} />
      <Line x1={0} y1={soilY} x2={width} y2={soilY} stroke={theme.muted} strokeWidth={1.3} />

      {plantNodes.map((plant) => {
        const stemColor = plant.checkedInToday ? theme.charcoal : theme.muted;
        const leafFill = plant.checkedInToday ? theme.charcoal : theme.slate;
        const leafHighlight = plant.checkedInToday ? theme.mid : theme.surface;
        const moundHalfW = plant.isTree ? 20 + plant.treeGrowth * 10 : 16;

        return (
          <React.Fragment key={plant.id}>
            {/* Small soil mound scaling gently with tree maturity */}
            <Path
              d={`M ${plant.x - moundHalfW},${soilY} Q ${plant.x},${soilY - (plant.isTree ? 9 : 7)} ${plant.x + moundHalfW},${soilY} Z`}
              fill={theme.muted}
              opacity={0.78}
            />

            {plant.streak === 0 ? (
              <Circle cx={plant.x} cy={soilY - 4} r={3.5} fill={theme.charcoal} />
            ) : (
              <>
                {/* Main trunk / stem */}
                <Line
                  x1={plant.x}
                  y1={soilY - 4}
                  x2={plant.x}
                  y2={plant.topY}
                  stroke={stemColor}
                  strokeWidth={plant.trunkWidth}
                  strokeLinecap="round"
                />

                {/* Branches (unlocked at 20+ leaves; mid tier at 30+) */}
                {plant.branches.map((b, bIdx) => (
                  <Line
                    key={`${plant.id}-branch-${bIdx}`}
                    x1={b.x1}
                    y1={b.y1}
                    x2={b.x2}
                    y2={b.y2}
                    stroke={stemColor}
                    strokeWidth={b.strokeWidth}
                    strokeLinecap="round"
                  />
                ))}

                {/* Leaves */}
                {plant.leaves.map((leaf, lIdx) => (
                  <React.Fragment key={`${plant.id}-leaf-${lIdx}`}>
                    <Path
                      d="M 0,0 C -6,-5 -8,-15 0,-21 C 8,-15 6,-5 0,0 Z"
                      fill={lIdx % 2 === 0 ? leafFill : plant.checkedInToday ? theme.muted : "#96a89f"}
                      stroke={theme.surface}
                      strokeWidth={0.6}
                      transform={`translate(${leaf.cx} ${leaf.cy}) rotate(${leaf.angle}) scale(${leaf.scale})`}
                    />
                    <Line
                      x1={0}
                      y1={-2}
                      x2={0}
                      y2={-16}
                      stroke={leafHighlight}
                      strokeWidth={0.7}
                      opacity={0.65}
                      transform={`translate(${leaf.cx} ${leaf.cy}) rotate(${leaf.angle}) scale(${leaf.scale})`}
                    />
                  </React.Fragment>
                ))}
              </>
            )}

            {/* Habit name & leaf count */}
            <SvgText
              x={plant.x}
              y={soilY + 18}
              fontSize={10}
              fontWeight="800"
              fill="#121212"
              textAnchor="middle"
            >
              {plant.name}
            </SvgText>
            <SvgText
              x={plant.x}
              y={soilY + 31}
              fontSize={8.8}
              fontWeight="600"
              fill={theme.muted}
              textAnchor="middle"
            >
              {`${plant.streak} ${plant.streak === 1 ? "leaf" : "leaves"}${plant.isTree ? " · tree" : ""}`}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );

  return (
    <View>
      <View
        className="overflow-hidden rounded-2xl"
        style={{
          backgroundColor: hexToRgba(theme.mid, 0.25),
          }}
      >
        {isScrollable ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {svgNode}
          </ScrollView>
        ) : (
          svgNode
        )}
      </View>

      <Text className="mt-1.5 text-center text-[11px] font-semibold" style={{ color: theme.muted }}>
        {plants.length === 0
          ? isFiltered
            ? "No streaks match this range."
            : "Create a streak to plant your first seed."
          : "1 leaf = 1 day · grows taller with branches from 20+ days"}
      </Text>
    </View>
  );
}