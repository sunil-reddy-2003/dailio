import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path, Rect } from "react-native-svg";
import type { ComponentRef } from "react";
import LottieView from "lottie-react-native";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  LockOpen,
  MoreVertical,
  PenLine,
  X,
} from "lucide-react-native";
import ScreenHeader from "../../../components/ScreenHeader";
import VisibilityEyeIcon from "../../../components/VisibilityEyeIcon";
import { hexToRgba } from "../../../theme/themes";
import { useTheme } from "../../../theme/useTheme";
import { useAuth } from "../../user/context/AuthContext";
import DiaryEditorOverlay from "../components/DiaryEditorOverlay";
import DiaryPinSetupOverlay from "../components/DiaryPinSetupOverlay";
import {
  clearDiaryPasscode,
  deleteDiaryEntry,
  DiaryEntryMeta,
  getDiaryEntry,
  getDiaryPasscodeLength,
  hasDiaryPasscode,
  listDiaryEntryMetas,
  saveDiaryEntry,
  setDiaryPasscode,
  verifyDiaryPasscode,
} from "../data/diaryStore";
import { DiaryEntry } from "../types/diary";
import { formatDiaryHeaderDate, formatSavedTime, toDiaryDateKey } from "../utils/diaryDate";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const CALENDAR_BODY_HEIGHT = 298;
// Extracted from react-useanimations@3.1.1/lib/calendar (pure Lottie JSON, runs natively via lottie-react-native).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CALENDAR_LOTTIE = require("../../../../assets/calendar.json");

/** Crisp calendar-with-padlock icon for past days, matching the Diary card reference. */
function CalendarLockIcon({ size = 40, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Top binding pegs */}
      <Rect x={6.5} y={2} width={2.2} height={4} rx={1.1} fill={color} />
      <Rect x={15.3} y={2} width={2.2} height={4} rx={1.1} fill={color} />
      {/* Filled header bar */}
      <Path d="M3 7.5a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7.5V9.8H3V7.5Z" fill={color} />
      {/* Lower outline leaving space at bottom-right for lock */}
      <Path
        d="M3.8 9.8v8.4A1.8 1.8 0 0 0 5.6 20H12M20.2 9.8v2.4"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Padlock shackle */}
      <Path
        d="M15.4 16v-1.2a2.1 2.1 0 0 1 4.2 0V16"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* Padlock body */}
      <Rect x={14.3} y={15.6} width={6.4} height={5.2} rx={1.4} fill={color} />
    </Svg>
  );
}

/** Crisp calendar-with-pencil icon for present and future days, matching the Diary card reference. */
function CalendarEditIcon({ size = 40, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Top binding pegs */}
      <Rect x={6.5} y={2} width={2.2} height={4} rx={1.1} fill={color} />
      <Rect x={15.3} y={2} width={2.2} height={4} rx={1.1} fill={color} />
      {/* Filled header bar */}
      <Path d="M3 7.5a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7.5V9.8H3V7.5Z" fill={color} />
      {/* Lower outline leaving space at bottom-right for pencil */}
      <Path
        d="M3.8 9.8v8.4A1.8 1.8 0 0 0 5.6 20H11.5M20.2 9.8v1.6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tilted pencil */}
      <Path
        d="M13.8 20.6l.6-2.8 4.4-4.4a1.25 1.25 0 0 1 1.77 0l.43.43a1.25 1.25 0 0 1 0 1.77l-4.4 4.4-2.8.6Z"
        fill={color}
      />
    </Svg>
  );
}

function shiftDate(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function getWeekDates(anchor: Date): Date[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

type ActiveViewer = { dateKey: string; readOnly: boolean };
type PendingOpen = ActiveViewer | null;
type LockModalMode = "unlock" | "remove" | null;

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
  const { accountVersion } = useAuth();
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarView, setCalendarView] = useState<"days" | "years" | "months">("days");
  const [yearPageStart, setYearPageStart] = useState(() => new Date().getFullYear() - 4);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [activeViewer, setActiveViewer] = useState<ActiveViewer | null>(null);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [entryVersion, setEntryVersion] = useState(0);

  const [passcodeConfigured, setPasscodeConfigured] = useState(() => hasDiaryPasscode());
  const [passcodeLength, setPasscodeLength] = useState<4 | 6>(() => getDiaryPasscodeLength());
  const [lockModal, setLockModal] = useState<LockModalMode>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [passcodeDraft, setPasscodeDraft] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [openingReaderKey, setOpeningReaderKey] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const [pinToast, setPinToast] = useState<string | null>(null);
  const pinToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOpenRef = useRef<PendingOpen>(null);
  const pinVerifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockShakeX = useSharedValue(0);

  const showPinToast = useCallback((message: string) => {
    if (pinToastTimerRef.current) clearTimeout(pinToastTimerRef.current);
    setPinToast(message);
    pinToastTimerRef.current = setTimeout(() => {
      setPinToast(null);
      pinToastTimerRef.current = null;
    }, 2600);
  }, []);

  const unlockShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: unlockShakeX.value }],
  }));

  const triggerUnlockShake = useCallback(() => {
    unlockShakeX.set(
      withSequence(
        withTiming(-9, { duration: 50 }),
        withTiming(9, { duration: 50 }),
        withTiming(-6, { duration: 50 }),
        withTiming(6, { duration: 50 }),
        withTiming(0, { duration: 50 }),
      ),
    );
  }, [unlockShakeX]);

  useEffect(() => {
    return () => {
      if (pinVerifyTimerRef.current) clearTimeout(pinVerifyTimerRef.current);
      if (pinToastTimerRef.current) clearTimeout(pinToastTimerRef.current);
    };
  }, []);

  const calendarAnimRef = useRef<ComponentRef<typeof LottieView> | null>(null);
  const viewOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinSetupCloseRef = useRef<(() => boolean) | null>(null);
  const registerPinSetupCloseHandler = useCallback((handler: (() => boolean) | null) => {
    pinSetupCloseRef.current = handler;
  }, []);
  const editorCloseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (viewOpenTimerRef.current) clearTimeout(viewOpenTimerRef.current);
    };
  }, []);
  const registerEditorCloseHandler = useCallback((handler: (() => void) | null) => {
    editorCloseRef.current = handler;
  }, []);

  useEffect(() => {
    const hasCode = hasDiaryPasscode();
    setPasscodeConfigured(hasCode);
    setPasscodeLength(getDiaryPasscodeLength());
    setActiveViewer(null);
    setOpeningReaderKey(null);
    setPinSetupOpen(false);
    setLockModal(null);
    setEntryVersion((v) => v + 1);
  }, [accountVersion]);

  const editorOpen = activeViewer !== null;
  const todayKey = toDiaryDateKey(new Date());
  const selectedKey = toDiaryDateKey(selectedDate);
  const isToday = selectedKey === todayKey;
  const isFuture = selectedKey > todayKey;
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const entryMetas = useMemo<DiaryEntryMeta[]>(() => {
    void entryVersion;
    return listDiaryEntryMetas();
  }, [entryVersion]);
  const entryDates = useMemo(() => new Set(entryMetas.map((m) => m.date)), [entryMetas]);
  const selectedMeta = useMemo(
    () => entryMetas.find((m) => m.date === selectedKey) ?? null,
    [entryMetas, selectedKey],
  );
  const selectedHasEntry = selectedMeta !== null;
  const selectedHeaderDate = useMemo(() => formatDiaryHeaderDate(selectedKey), [selectedKey]);
  const activeEntry = useMemo(() => {
    void entryVersion;
    return activeViewer ? getDiaryEntry(activeViewer.dateKey) : null;
  }, [activeViewer, entryVersion]);
  const headerSubtitle = selectedDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const metaSummary = useMemo(
    () => (selectedMeta ? formatSavedTime(selectedMeta.updatedAt) : ""),
    [selectedMeta],
  );

  useEffect(() => {
    onEditorOpenChange?.(editorOpen || pinSetupOpen);
  }, [editorOpen, onEditorOpenChange, pinSetupOpen]);

  const closeLockModal = useCallback(() => {
    if (pinVerifyTimerRef.current) {
      clearTimeout(pinVerifyTimerRef.current);
      pinVerifyTimerRef.current = null;
    }
    setLockModal(null);
    setPasscodeDraft("");
    setShowPasscode(false);
    setLockError(null);
    pendingOpenRef.current = null;
  }, []);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => {
      if (moreMenuOpen) {
        setMoreMenuOpen(false);
        return true;
      }
      if (lockModal !== null) {
        closeLockModal();
        return true;
      }
      if (calendarVisible) {
        setCalendarVisible(false);
        setCalendarView("days");
        return true;
      }
      if (pinSetupOpen) {
        if (pinSetupCloseRef.current?.()) return true;
        setPinSetupOpen(false);
        return true;
      }
      if (editorOpen) {
        if (editorCloseRef.current) editorCloseRef.current();
        else setActiveViewer(null);
        return true;
      }
      return false;
    });
    return () => onRegisterBackHandler(null);
  }, [calendarVisible, closeLockModal, editorOpen, lockModal, moreMenuOpen, onRegisterBackHandler, pinSetupOpen]);

  const goToToday = useCallback(() => {
    const today = new Date();
    setSelectedDate(today);
    setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
  }, []);

  // Require PIN when viewing or editing an existing entry; writing a brand-new entry opens directly.
  const requestOpenViewer = useCallback(
    (target: ActiveViewer) => {
      if (passcodeConfigured && entryDates.has(target.dateKey)) {
        pendingOpenRef.current = target;
        setPasscodeDraft("");
        setShowPasscode(false);
        setLockError(null);
        setLockModal("unlock");
        return;
      }
      setActiveViewer(target);
    },
    [entryDates, passcodeConfigured],
  );

  const openTodayEditor = useCallback(() => {
    if (!isToday) return;
    requestOpenViewer({ dateKey: todayKey, readOnly: false });
  }, [isToday, requestOpenViewer, todayKey]);

  const openSelectedReader = useCallback(() => {
    if (!selectedHasEntry) return;
    if (passcodeConfigured) {
      requestOpenViewer({ dateKey: selectedKey, readOnly: true });
      return;
    }
    setOpeningReaderKey(selectedKey);
    if (viewOpenTimerRef.current) clearTimeout(viewOpenTimerRef.current);
    viewOpenTimerRef.current = setTimeout(() => {
      viewOpenTimerRef.current = null;
      requestOpenViewer({ dateKey: selectedKey, readOnly: true });
    }, 300);
  }, [passcodeConfigured, requestOpenViewer, selectedHasEntry, selectedKey]);

  const cardPenTilt = useSharedValue(0);
  const cardPenAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${cardPenTilt.value}deg` }],
  }));

  const fabPenTilt = useSharedValue(0);
  const fabPenAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabPenTilt.value}deg` }],
  }));

  const handleCardEditPress = useCallback(() => {
    cardPenTilt.value = withTiming(-14, { duration: 90, easing: Easing.out(Easing.quad) }, () => {
      cardPenTilt.value = withSpring(0, { damping: 10, stiffness: 260 });
    });
    openTodayEditor();
  }, [cardPenTilt, openTodayEditor]);

  const handleFabEditPress = useCallback(() => {
    fabPenTilt.value = withTiming(-14, { duration: 90, easing: Easing.out(Easing.quad) }, () => {
      fabPenTilt.value = withSpring(0, { damping: 10, stiffness: 260 });
    });
    openTodayEditor();
  }, [fabPenTilt, openTodayEditor]);

  const closeEditor = useCallback(() => {
    if (viewOpenTimerRef.current) {
      clearTimeout(viewOpenTimerRef.current);
      viewOpenTimerRef.current = null;
    }
    setOpeningReaderKey(null);
    setActiveViewer(null);
  }, []);

  const handleSaveEntry = useCallback(
    (entry: DiaryEntry) => {
      saveDiaryEntry(entry);
      setEntryVersion((v) => v + 1);
      onEntrySaved?.();
    },
    [onEntrySaved],
  );

  const handleDeleteEntry = useCallback(
    (targetDateKey: string) => {
      deleteDiaryEntry(targetDateKey);
      setEntryVersion((v) => v + 1);
      onEntrySaved?.();
    },
    [onEntrySaved],
  );

  const moreScale = useSharedValue(1);
  const moreAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: moreScale.value }],
  }));

  const handleMorePress = useCallback(() => {
    moreScale.value = withTiming(0.84, { duration: 80, easing: Easing.out(Easing.quad) }, () => {
      moreScale.value = withSpring(1, { damping: 14, stiffness: 280 });
    });
    setMoreMenuOpen(true);
  }, [moreScale]);

  const handleLockButtonPress = useCallback(() => {
    setPasscodeDraft("");
    setShowPasscode(false);
    setLockError(null);
    pendingOpenRef.current = null;
    if (!passcodeConfigured) setPinSetupOpen(true);
    else setLockModal("remove");
  }, [passcodeConfigured]);

  const handleCompletePinSetup = useCallback(
    (pin: string) => {
      setDiaryPasscode(pin);
      setPasscodeConfigured(true);
      setPasscodeLength(pin.length === 6 ? 6 : 4);
      setPinSetupOpen(false);
      showPinToast(`${pin.length === 6 ? 6 : 4}-digit diary PIN set`);
    },
    [showPinToast],
  );

  const handleVerifyPinInput = useCallback(
    (raw: string) => {
      const digits = raw.replace(/\D/g, "").slice(0, passcodeLength);
      if (pinVerifyTimerRef.current) {
        clearTimeout(pinVerifyTimerRef.current);
        pinVerifyTimerRef.current = null;
      }
      setPasscodeDraft(digits);
      setLockError(null);
      if (digits.length !== passcodeLength) return;

      pinVerifyTimerRef.current = setTimeout(() => {
        pinVerifyTimerRef.current = null;
        if (!verifyDiaryPasscode(digits)) {
          triggerUnlockShake();
          setLockError("Incorrect PIN. Try again.");
          pinVerifyTimerRef.current = setTimeout(() => {
            pinVerifyTimerRef.current = null;
            setPasscodeDraft("");
          }, 380);
          return;
        }
        if (lockModal === "remove") {
          clearDiaryPasscode();
          setPasscodeConfigured(false);
          setPasscodeLength(4);
          closeLockModal();
          showPinToast("Diary PIN removed");
        } else {
          // Open only the requested entry; closing re-locks automatically because passcodeConfigured stays true.
          const pending = pendingOpenRef.current;
          closeLockModal();
          if (pending) setActiveViewer(pending);
        }
      }, 160);
    },
    [closeLockModal, lockModal, passcodeLength, showPinToast, triggerUnlockShake],
  );

  const openCalendar = useCallback(() => {
    calendarAnimRef.current?.play(0, 8);
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setCalendarView("days");
    setCalendarVisible(true);
  }, [selectedDate]);

  const closeCalendar = useCallback(() => {
    calendarAnimRef.current?.play(8, 0);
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

  const stepSelectedDate = useCallback((delta: number) => {
    setSelectedDate((current) => shiftDate(current, delta));
  }, []);

  const daySwipeX = useSharedValue(0);
  const daySwipeTriggered = useSharedValue(false);

  const daySwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-14, 14])
        .onBegin(() => {
          daySwipeTriggered.set(false);
        })
        .onUpdate((event) => {
          daySwipeX.set(Math.max(-90, Math.min(90, event.translationX * 0.55)));
        })
        .onEnd((event) => {
          const isQuickFlick = Math.abs(event.velocityX) > 260;
          const isDrag = Math.abs(event.translationX) > 44;
          if (isQuickFlick || isDrag) {
            daySwipeTriggered.set(true);
            const delta = (isQuickFlick ? event.velocityX : event.translationX) < 0 ? 1 : -1;
            daySwipeX.set(delta > 0 ? 56 : -56);
            daySwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
            runOnJS(stepSelectedDate)(delta);
          } else {
            daySwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
          }
        })
        .onFinalize(() => {
          if (!daySwipeTriggered.get()) {
            daySwipeX.set(withSpring(0, { damping: 24, stiffness: 300, mass: 0.7 }));
          }
        }),
    [daySwipeTriggered, daySwipeX, stepSelectedDate],
  );

  const dayCardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: daySwipeX.value }],
    opacity: 1 - Math.min(0.28, Math.abs(daySwipeX.value) / 220),
  }));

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

  const isLockedWithCode = passcodeConfigured;

  return (
    <View className="flex-1">
      <ScreenHeader
        title="Diary"
        subtitle={headerSubtitle}
        right={
          <>
            <Pressable
              className="h-11 w-10 items-center justify-center active:opacity-60"
              hitSlop={4}
              onPress={openCalendar}
              accessibilityRole="button"
              accessibilityLabel="Open calendar"
            >
              <LottieView
                ref={calendarAnimRef}
                source={CALENDAR_LOTTIE}
                autoPlay={false}
                loop={false}
                renderMode="SOFTWARE"
                colorFilters={[{ keypath: "**", color: theme.charcoal }]}
                style={{ width: 32, height: 32, backgroundColor: "transparent" }}
              />
            </Pressable>
            <Pressable
              className="h-11 w-10 items-center justify-center active:opacity-60"
              hitSlop={4}
              onPress={handleMorePress}
              accessibilityRole="button"
              accessibilityLabel="More diary options"
              accessibilityState={{ expanded: moreMenuOpen }}
            >
              <Animated.View style={moreAnimatedStyle}>
                <MoreVertical size={20} color={theme.charcoal} strokeWidth={2.1} />
              </Animated.View>
            </Pressable>
          </>
        }
      />

      {/* Minimal 7-day weekday strip with green (saved), red (missed/today empty), neutral (future) dots */}
      <View className="flex-row items-center px-4 pb-3 pt-2.5">
        {weekDates.map((date) => {
          const key = toDiaryDateKey(date);
          const isTodayItem = key === todayKey;
          const isSelected = key === selectedKey;
          const isFutureItem = key > todayKey;
          const hasEntry = entryDates.has(key);
          const weekdayLabel = WEEKDAY_LABELS[date.getDay()];
          const dayNumber = String(date.getDate()).padStart(2, "0");
          const dotColor = hasEntry
            ? "#2E9E5B"
            : isFutureItem
              ? hexToRgba(theme.muted, 0.28)
              : "#D94B43";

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
              })}${isTodayItem ? ", today" : ""}${hasEntry ? ", entry saved" : isFutureItem ? ", upcoming" : ", no entry"}`}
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
                  backgroundColor: dotColor,
                }}
              />
            </Pressable>
          );
        })}
      </View>

      {/* Main screen stays strictly private: never renders entered diary text, images, or stickers */}
      <GestureDetector gesture={daySwipeGesture}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={dayCardStyle}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                borderRadius: 24,
                paddingHorizontal: 14,
                paddingVertical: 16,
                backgroundColor: hexToRgba(theme.surface, 0.72),
              }}
            >
              {/* Left rounded-square calendar icon tile */}
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 15,
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  backgroundColor: hexToRgba(theme.mid, 0.52),
                }}
              >
                {isToday || isFuture ? (
                  <CalendarEditIcon size={24} color={theme.charcoal} />
                ) : (
                  <CalendarLockIcon size={24} color={theme.charcoal} />
                )}
              </View>

              {/* Subtle vertical divider */}
              <View
                style={{
                  width: 1,
                  height: 48,
                  marginHorizontal: 11,
                  flexShrink: 0,
                  backgroundColor: hexToRgba(theme.slate, 0.35),
                }}
              />

              {/* Middle day / date / status column */}
              <View style={{ flex: 1, minWidth: 0, paddingRight: 6 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 19,
                    lineHeight: 23,
                    fontWeight: "700",
                    letterSpacing: -0.25,
                    color: theme.ink,
                    includeFontPadding: false,
                  }}
                >
                  {selectedHeaderDate.weekday}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    marginTop: 2,
                    fontSize: 12.5,
                    lineHeight: 16,
                    fontWeight: "500",
                    color: hexToRgba(theme.muted, 0.85),
                    includeFontPadding: false,
                  }}
                >
                  {selectedHeaderDate.dateLine}
                </Text>

                <View
                  style={{
                    marginTop: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 3.5,
                      flexShrink: 0,
                      backgroundColor: selectedHasEntry
                        ? "#2E9E5B"
                        : isFuture
                          ? hexToRgba(theme.muted, 0.38)
                          : "#D94B43",
                    }}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      fontSize: 11.5,
                      lineHeight: 15,
                      fontWeight: "500",
                      color: hexToRgba(theme.muted, 0.82),
                      includeFontPadding: false,
                    }}
                  >
                    {selectedHasEntry
                      ? isLockedWithCode
                        ? "Locked · Saved"
                        : metaSummary
                          ? `Saved · ${metaSummary}`
                          : "Saved"
                      : isToday
                        ? "No entry yet"
                        : isFuture
                          ? "Upcoming day"
                          : "No entry for this day"}
                  </Text>
                </View>
              </View>

              {/* Right circular icon actions with labels underneath */}
              {selectedHasEntry || isToday ? (
                <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {selectedHasEntry ? (
                    <Pressable
                      onPress={openSelectedReader}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={isLockedWithCode ? "Unlock diary entry" : "View diary entry"}
                      style={{ width: 46, flexShrink: 0, alignItems: "center" }}
                      className="active:opacity-65"
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: hexToRgba(theme.mid, 0.52),
                        }}
                      >
                        {isLockedWithCode ? (
                          <Lock size={17} color={theme.charcoal} strokeWidth={1.9} />
                        ) : (
                          <VisibilityEyeIcon
                            open={
                              openingReaderKey === selectedKey ||
                              Boolean(activeViewer?.readOnly && activeViewer.dateKey === selectedKey)
                            }
                            size={22}
                            color={theme.charcoal}
                            speed={1.8}
                          />
                        )}
                      </View>
                      <Text
                        style={{
                          width: "100%",
                          marginTop: 4,
                          fontSize: 10.5,
                          lineHeight: 14,
                          fontWeight: "500",
                          color: hexToRgba(theme.muted, 0.88),
                          textAlign: "center",
                        }}
                      >
                        {isLockedWithCode ? "Unlock" : "View"}
                      </Text>
                    </Pressable>
                  ) : null}

                  {isToday ? (
                    <Pressable
                      onPress={handleCardEditPress}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={selectedHasEntry ? "Edit today's diary entry" : "Write today's diary entry"}
                      style={{ width: 46, flexShrink: 0, alignItems: "center" }}
                      className="active:opacity-65"
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: hexToRgba(theme.mid, 0.52),
                        }}
                      >
                        <Animated.View style={cardPenAnimatedStyle}>
                          <PenLine size={17} color={theme.charcoal} strokeWidth={1.9} />
                        </Animated.View>
                      </View>
                      <Text
                        style={{
                          width: "100%",
                          marginTop: 4,
                          fontSize: 10.5,
                          lineHeight: 14,
                          fontWeight: "500",
                          color: hexToRgba(theme.muted, 0.88),
                          textAlign: "center",
                        }}
                      >
                        {selectedHasEntry ? "Edit" : "Write"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          </Animated.View>
        </ScrollView>
      </GestureDetector>

      {/* Floating action button — visible ONLY for today's date */}
      {isToday && !editorOpen && !pinSetupOpen ? (
        <Pressable
          onPress={handleFabEditPress}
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
          <Animated.View style={fabPenAnimatedStyle}>
            <PenLine size={22} color={theme.surface} strokeWidth={2.2} />
          </Animated.View>
        </Pressable>
      ) : null}

      {/* Floating PIN confirmation toast matching Home's toast style */}
      {pinToast && !editorOpen && !pinSetupOpen ? (
        <View
          pointerEvents="none"
          className="absolute flex-row items-center gap-2.5 rounded-2xl px-4 py-3.5"
          style={{
            left: 20,
            right: isToday ? 88 : 20,
            bottom: 108,
            zIndex: 30,
            backgroundColor: theme.charcoal,
            shadowColor: "#121212",
            shadowOpacity: 0.2,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 6,
          }}
        >
          <CheckCircle2 size={17} color={theme.mid} strokeWidth={2.4} />
          <Text className="flex-1 text-[13px] font-semibold" style={{ color: theme.surface }}>
            {pinToast}
          </Text>
        </View>
      ) : null}

      {/* Full-screen center-out expanding entry editor or read-only viewer */}
      {activeViewer ? (
        <DiaryEditorOverlay
          key={`${activeViewer.dateKey}-${activeViewer.readOnly ? "ro" : "rw"}`}
          dateKey={activeViewer.dateKey}
          initialEntry={activeEntry}
          readOnly={activeViewer.readOnly}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
          onClose={closeEditor}
          onRegisterCloseHandler={registerEditorCloseHandler}
        />
      ) : null}

      {/* Calendar modal with saved entry indicator dots */}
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
                          ? "Select a year"
                          : calendarView === "months"
                            ? "Select a month"
                            : "Green dot marks saved entry"}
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
                              const key = toDiaryDateKey(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day));
                              const selected = key === selectedKey;
                              const isSunday = dayIndex === 0;
                              const hasEntry = entryDates.has(key);
                              return (
                                <Pressable
                                  key={key}
                                  style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
                                  onPress={() => selectCalendarDate(day)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${key}${hasEntry ? ", entry saved" : ""}`}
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
                                    {hasEntry ? (
                                      <View
                                        style={{
                                          position: "absolute",
                                          bottom: 3,
                                          width: 4,
                                          height: 4,
                                          borderRadius: 2,
                                          backgroundColor: selected ? "#43C275" : "#2E9E5B",
                                        }}
                                      />
                                    ) : null}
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

      {/* Full-screen 2-step 4/6-digit PIN setup flow */}
      {pinSetupOpen ? (
        <DiaryPinSetupOverlay
          onComplete={handleCompletePinSetup}
          onClose={() => setPinSetupOpen(false)}
          onRegisterCloseHandler={registerPinSetupCloseHandler}
        />
      ) : null}

      {/* Anchored top-right overflow menu replacing the standalone header lock icon */}
      <Modal
        visible={moreMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreMenuOpen(false)}
      >
        <View className="flex-1">
          <Pressable
            className="absolute inset-0"
            onPress={() => setMoreMenuOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          />
          <View
            className="absolute right-5 top-16 min-w-[196px] overflow-hidden rounded-2xl p-1.5"
            style={{
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: hexToRgba(theme.slate, 0.35),
              shadowColor: "#121212",
              shadowOpacity: 0.16,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 10,
            }}
          >
            {!passcodeConfigured ? (
              <Pressable
                onPress={() => {
                  setMoreMenuOpen(false);
                  handleLockButtonPress();
                }}
                accessibilityRole="button"
                accessibilityLabel="Set diary lock"
                className="flex-row items-center gap-2.5 rounded-xl px-3.5 py-2.5 active:opacity-65"
              >
                <Lock size={16} color={theme.charcoal} strokeWidth={2.1} />
                <Text className="text-[13.5px] font-semibold" style={{ color: theme.ink }}>
                  Set diary lock
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  setMoreMenuOpen(false);
                  handleLockButtonPress();
                }}
                accessibilityRole="button"
                accessibilityLabel="Remove PIN"
                className="flex-row items-center gap-2.5 rounded-xl px-3.5 py-2.5 active:opacity-65"
              >
                <LockOpen size={16} color="#8F3D34" strokeWidth={2.1} />
                <Text className="text-[13.5px] font-semibold" style={{ color: "#8F3D34" }}>
                  Remove PIN
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>

      {/* Per-open PIN verification modal (always re-locks on close) */}
      <Modal
        visible={lockModal !== null}
        transparent
        animationType="fade"
        onRequestClose={closeLockModal}
      >
        <KeyboardAvoidingView
          className="flex-1 items-center justify-center px-5"
          style={{ backgroundColor: "rgba(18, 18, 18, 0.45)" }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            className="absolute inset-0"
            onPress={closeLockModal}
            accessibilityRole="button"
            accessibilityLabel="Close lock dialog"
          />
          <View
            className="w-full max-w-[340px] rounded-[26px] p-5"
            style={{ backgroundColor: theme.surface }}
          >
            <View className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 text-[19px] font-extrabold" style={{ color: theme.ink }}>
                {lockModal === "remove" ? "Remove PIN" : "Enter PIN"}
              </Text>
              <Pressable
                onPress={closeLockModal}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="h-9 w-9 items-center justify-center rounded-xl active:opacity-70"
                style={{ backgroundColor: theme.mid }}
              >
                <X size={18} color={theme.charcoal} strokeWidth={2.2} />
              </Pressable>
            </View>

            <View className="mt-3 items-center">
                <Text className="text-center text-[12.5px] leading-[18px]" style={{ color: theme.muted }}>
                  {lockModal === "remove"
                    ? `Enter your ${passcodeLength}-digit PIN to remove the diary lock.`
                    : `Enter your ${passcodeLength}-digit PIN to open your diary.`}
                </Text>

                {/* Square PIN boxes overlaid directly by a full-coverage transparent numeric TextInput */}
                <View className="relative mt-5">
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: passcodeLength === 4 ? 10 : 7,
                      },
                      unlockShakeStyle,
                    ]}
                  >
                    {Array.from({ length: passcodeLength }, (_, idx) => {
                      const char = passcodeDraft[idx];
                      const isFilled = char !== undefined;
                      const isActive = idx === passcodeDraft.length;
                      return (
                        <View
                          key={idx}
                          style={{
                            width: passcodeLength === 4 ? 50 : 40,
                            height: passcodeLength === 4 ? 56 : 48,
                            borderRadius: 13,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: hexToRgba(theme.mid, isFilled ? 0.45 : 0.25),
                            borderWidth: isActive || lockError ? 1.8 : 1,
                            borderColor: lockError
                              ? "#8F3D34"
                              : isActive
                                ? theme.charcoal
                                : hexToRgba(theme.slate, 0.55),
                          }}
                        >
                          {isFilled ? (
                            showPasscode ? (
                              <Text
                                style={{
                                  fontSize: 20,
                                  fontWeight: "800",
                                  color: theme.ink,
                                  fontVariant: ["tabular-nums"],
                                }}
                              >
                                {char}
                              </Text>
                            ) : (
                              <View
                                style={{
                                  width: 10,
                                  height: 10,
                                  borderRadius: 5,
                                  backgroundColor: theme.charcoal,
                                }}
                              />
                            )
                          ) : null}
                        </View>
                      );
                    })}
                  </Animated.View>

                  <TextInput
                    autoFocus
                    showSoftInputOnFocus
                    keyboardType="number-pad"
                    maxLength={passcodeLength}
                    value={passcodeDraft}
                    onChangeText={handleVerifyPinInput}
                    caretHidden
                    contextMenuHidden
                    selectTextOnFocus={false}
                    selectionColor="transparent"
                    underlineColorAndroid="transparent"
                    autoComplete="off"
                    textContentType="none"
                    style={{
                      position: "absolute",
                      top: 0,
                      right: 0,
                      bottom: 0,
                      left: 0,
                      color: "transparent",
                      backgroundColor: "transparent",
                      fontSize: 1,
                    }}
                    accessibilityLabel={lockModal === "remove" ? "PIN to remove lock" : "PIN to unlock diary"}
                  />
                </View>

                <View className="mt-4 h-9 items-center justify-center">
                  {passcodeDraft.length > 0 ? (
                    <Pressable
                      onPress={() => setShowPasscode((prev) => !prev)}
                      accessibilityRole="button"
                      accessibilityLabel={showPasscode ? "Hide PIN" : "Show PIN"}
                      className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5 active:opacity-65"
                      style={{ backgroundColor: hexToRgba(theme.mid, 0.45) }}
                    >
                      <VisibilityEyeIcon open={showPasscode} size={20} color={theme.charcoal} />
                      <Text className="text-[12px] font-semibold" style={{ color: theme.charcoal }}>
                        {showPasscode ? "Hide PIN" : "Show PIN"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {lockError ? (
                  <Text className="mt-3 text-center text-[12px] font-semibold" style={{ color: "#8F3D34" }}>
                    {lockError}
                  </Text>
                ) : null}
              </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
