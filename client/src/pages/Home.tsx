import { useEffect, useMemo, useRef, useState, type DragEvent, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudRain,
  CloudSun,
  Download,
  Droplets,
  Edit3,
  FlaskConical,
  Gauge,
  IndianRupee,
  Inbox,
  Layers,
  Leaf,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  Microscope,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radio,
  Recycle,
  RefreshCw,
  Satellite,
  ScanLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  ThermometerSun,
  Trash2,
  TrendingUp,
  Upload,
  UserRound,
  UsersRound,
  Volume2,
  WalletCards,
  Wheat,
  Wind,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast as sonnerToast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import AnnouncementsWorkspace from "@/components/AnnouncementsWorkspace";
import CapstoneAdvancedViews from "@/components/CapstoneAdvancedViews";
import CapstoneWorkspace from "@/components/CapstoneWorkspace";
import CommunityWorkspace from "@/components/CommunityWorkspace";
import FarmerProfile from "@/components/FarmerProfile";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { MapView } from "@/components/Map";
import ThemeToggle from "@/components/ThemeToggle";
import AiAssistantWorkspace from "@/components/features/AiAssistantWorkspace";
import CooperativeWorkspace from "@/components/features/CooperativeWorkspace";
import CropFailureWorkspace from "@/components/features/CropFailureWorkspace";
import CropProfitSimulator from "@/components/features/CropProfitSimulator";
import CropRotationWorkspace from "@/components/features/CropRotationWorkspace";
import DigitalTwinWorkspace from "@/components/features/DigitalTwinWorkspace";
import DiseaseRiskWorkspace from "@/components/features/DiseaseRiskWorkspace";
import FarmMemoryWorkspace from "@/components/features/FarmMemoryWorkspace";
import FinancialForecastWorkspace from "@/components/features/FinancialForecastWorkspace";
import LocalIntelligenceWorkspace from "@/components/features/LocalIntelligenceWorkspace";
import MandiNegotiationWorkspace from "@/components/features/MandiNegotiationWorkspace";
import SatelliteHealthWorkspace from "@/components/features/SatelliteHealthWorkspace";
import SensorDashboard from "@/components/features/SensorDashboard";
import SoilHealthWorkspace from "@/components/features/SoilHealthWorkspace";
import TraceabilityWorkspace from "@/components/features/TraceabilityWorkspace";
import WasteExchangeWorkspace from "@/components/features/WasteExchangeWorkspace";
import WaterBudgetPlanner from "@/components/features/WaterBudgetPlanner";
import WeatherIntelWorkspace from "@/components/features/WeatherIntelWorkspace";
import { useFarmLocation } from "@/hooks/useFarmLocation";
import { useRealtime } from "@/hooks/useRealtime";
import { changeAppLanguage, formatCurrency, formatDate, LANG_CODE_TO_NAME, normalizeLangCode, type AppLangName } from "@/i18n";
import { trpc } from "@/lib/trpc";

declare global {
  interface Window {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: Window["SpeechRecognition"];
  }
}

type NavGroup = "primary" | "advanced" | "ecosystem";

const navItems = [
  { label: "Overview", icon: Activity, group: "primary" as NavGroup },
  { label: "My Farm", icon: Sprout, group: "primary" as NavGroup },
  { label: "Crop calendar", icon: CalendarDays, group: "primary" as NavGroup },
  { label: "IoT sensors", icon: Radio, group: "primary" as NavGroup },
  { label: "Diagnose crop", icon: ScanLine, group: "primary" as NavGroup },
  { label: "Weather Intelligence", icon: CloudSun, group: "primary" as NavGroup },
  { label: "Market rates", icon: TrendingUp, group: "primary" as NavGroup },
  { label: "Irrigation", icon: Droplets, group: "primary" as NavGroup },
  { label: "Profit planner", icon: WalletCards, group: "primary" as NavGroup },
  { label: "Community", icon: MessageCircle, group: "primary" as NavGroup },
  { label: "Notifications", icon: Bell, group: "primary" as NavGroup },
  { label: "Profile", icon: UserRound, group: "primary" as NavGroup },

  { label: "AI Assistant", icon: Bot, group: "advanced" as NavGroup },
  { label: "Soil health", icon: FlaskConical, group: "advanced" as NavGroup },
  { label: "Digital Twin", icon: Layers, group: "advanced" as NavGroup },
  { label: "Satellite health", icon: Satellite, group: "advanced" as NavGroup },
  { label: "Crop rotation", icon: RefreshCw, group: "advanced" as NavGroup },
  { label: "Failure analysis", icon: Microscope, group: "advanced" as NavGroup },
  { label: "Field lab", icon: Sprout, group: "advanced" as NavGroup },

  { label: "Financial forecast", icon: IndianRupee, group: "ecosystem" as NavGroup },
  { label: "Analytics", icon: BarChart3, group: "ecosystem" as NavGroup },
  { label: "Farm memory", icon: BookOpen, group: "ecosystem" as NavGroup },
  { label: "Cooperatives", icon: UsersRound, group: "ecosystem" as NavGroup },
  { label: "Traceability", icon: ScanLine, group: "ecosystem" as NavGroup },
  { label: "Waste exchange", icon: Recycle, group: "ecosystem" as NavGroup },
  { label: "Local alerts", icon: Radio, group: "ecosystem" as NavGroup },
  { label: "Announcements", icon: Megaphone, group: "ecosystem" as NavGroup },
  { label: "Agronomist inbox", icon: UsersRound, group: "ecosystem" as NavGroup },
  { label: "Admin insights", icon: ShieldCheck, group: "ecosystem" as NavGroup, adminOnly: true },
] as const;

type ViewName = (typeof navItems)[number]["label"];
type AssistantLanguage = "English" | "Kannada" | "Hindi" | "Telugu" | "Tamil";
const cropStages = ["Seedling", "Flowering", "Fruiting", "Tillering"] as const;
type CropName = "Tomato" | "Ragi";
type CropStage = (typeof cropStages)[number];
type Thresholds = Record<CropName, Record<CropStage, number>>;
const defaultThresholds: Thresholds = {
  Tomato: { Seedling: 38, Flowering: 35, Fruiting: 40, Tillering: 35 },
  Ragi: { Seedling: 35, Flowering: 40, Fruiting: 42, Tillering: 38 },
};
const thresholdPresets: Array<{ name: string; crop: CropName; summary: string; values: Record<CropStage, number> }> = [
  { name: "Tomato · balanced", crop: "Tomato", summary: "Recommended for flowering & fruiting", values: { Seedling: 38, Flowering: 35, Fruiting: 40, Tillering: 35 } },
  { name: "Ragi · rainfed", crop: "Ragi", summary: "Conservative rainfed threshold profile", values: { Seedling: 35, Flowering: 40, Fruiting: 42, Tillering: 38 } },
];

const EXPENSE_CATEGORIES = ["Seed", "Fertilizer", "Labour", "Irrigation", "Equipment", "Transportation"] as const;
const CHART_COLORS = ["#14532D", "#16A34A", "#0284C7", "#EAB308", "#795548", "#7c3aed"];
const SCROLL_STORAGE_KEY = "namma-rytha-dashboard-scroll";

const NEARBY_MANDI_COORDS = [
  { name: "Kolar APMC", lat: 13.136, lng: 78.129, distance: "18 km" },
  { name: "Chikkaballapur Mandi", lat: 13.435, lng: 77.731, distance: "31 km" },
  { name: "Bengaluru Binny Mill APMC", lat: 12.968, lng: 77.562, distance: "52 km" },
];

export default function Home() {
  const { user, logout } = useAuth();
  const { t: tr, i18n } = useTranslation([
    "common",
    "navigation",
    "dashboard",
    "farm",
    "crop",
    "irrigation",
    "market",
    "community",
    "reports",
    "settings",
    "notifications",
    "validation",
  ]);
  const currentLangName: AppLangName = LANG_CODE_TO_NAME[normalizeLangCode(i18n.language)];
  const [activeView, setActiveView] = useState<ViewName>("Overview");
  const [showMoreNav, setShowMoreNav] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickAiInput, setQuickAiInput] = useState("");
  const [quickAiReply, setQuickAiReply] = useState<{ q: string; a: string; mode: string } | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1);
  const scrollPositions = useRef<Partial<Record<ViewName, number>>>({});
  const sidebarTouchStartX = useRef<number | null>(null);
  const edgeTouchStart = useRef<{ x: number; y: number } | null>(null);
  const dragTargetRef = useRef<boolean>(false);

  const realtimeStatus = useRealtime(Boolean(user), (ev) => {
    const title = String(ev.payload?.title || "Farm update");
    const msg = String(ev.payload?.message || ev.payload?.safetyNote || "New telemetry alert received");
    sonnerToast.info(title, { description: msg });
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("welcome") !== "1") return;
    sonnerToast.success(`Welcome${user?.name ? `, ${user.name}` : ""}!`, { description: "Your Namma Rytha smart agriculture workspace is live." });
    url.searchParams.delete("welcome");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [user?.name]);

  const [showPlotModal, setShowPlotModal] = useState(false);
  const [editingPlotId, setEditingPlotId] = useState<number | null>(null);
  const [showFarmModal, setShowFarmModal] = useState(false);
  const [farmDraft, setFarmDraft] = useState({ name: "", location: "", totalAcres: "2", soilType: "Red loam", waterSource: "Drip / Borewell" });
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [showDiagnosisModal, setShowDiagnosisModal] = useState(false);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantLanguage, setAssistantLanguage] = useState<AssistantLanguage>(currentLangName);
  useEffect(() => setAssistantLanguage(currentLangName), [currentLangName]);
  const [assistantMessages, setAssistantMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [showPrintReport, setShowPrintReport] = useState(false);
  const [toast, setToast] = useState("");

  const [customTask, setCustomTask] = useState({ title: "", detail: "", dueDate: new Date().toISOString().slice(0, 10) });
  const [expenseDraft, setExpenseDraft] = useState({ category: "Seed", label: "", amount: "" });
  const [saleDraft, setSaleDraft] = useState({ crop: "Tomato", quantityKg: "", pricePerQuintal: "" });
  const [marketCommodity, setMarketCommodity] = useState("Tomato");
  const [marketSearch, setMarketSearch] = useState("");

  const [plotDraft, setPlotDraft] = useState({
    name: "",
    crop: "Tomato",
    areaAcres: "1.5",
    soilType: "Red loam",
    growthStage: "Flowering",
    irrigationMethod: "drip",
    latitude: "",
    longitude: "",
  });

  const [diagnosisImage, setDiagnosisImage] = useState("");
  const [diagnosisVisualHints, setDiagnosisVisualHints] = useState<{ greenPct: number; yellowPct: number; brownSpotPct: number } | undefined>(undefined);
  const [selectedPlot, setSelectedPlot] = useState("");
  const [showManualLocationModal, setShowManualLocationModal] = useState(false);
  const [manualLocationDraft, setManualLocationDraft] = useState("");
  const [dismissLocationBanner, setDismissLocationBanner] = useState(false);

  const [settingsCrop, setSettingsCrop] = useState<CropName>("Tomato");
  const [settingsStage, setSettingsStage] = useState<CropStage>("Flowering");
  const [thresholds, setThresholds] = useState<Thresholds>(() => {
    try {
      return JSON.parse(localStorage.getItem("namma-rytha-thresholds") || "null") || defaultThresholds;
    } catch {
      return defaultThresholds;
    }
  });
  useEffect(() => {
    localStorage.setItem("namma-rytha-thresholds", JSON.stringify(thresholds));
  }, [thresholds]);

  const [diagnosisResult, setDiagnosisResult] = useState<null | {
    likelyCondition: string;
    category: string;
    confidence: number;
    severity: string;
    explanation: string;
    immediateActions: string[];
    preventionSteps: string[];
    needsAgronomist: boolean;
    safetyNote: string;
    disclaimer: string;
    imageKey: string;
    plotName: string;
    crop: string;
  }>(null);
  const [analysisStatus, setAnalysisStatus] = useState("Ready to analyze");
  const [reviewRequested, setReviewRequested] = useState(false);

  const trpcUtils = trpc.useUtils();
  const silentLocationSyncMut = trpc.auth.profile.useMutation({
    onSuccess: (updatedUser) => trpcUtils.auth.me.setData(undefined, updatedUser),
  });

  const farmLocation = useFarmLocation({
    savedProfileLocation: user?.farmLocation ?? null,
    onPersistLocation: (formattedLocation) => {
      if (!user) return;
      silentLocationSyncMut.mutate({
        name: user.name?.trim() || "Farmer",
        farmLocation: formattedLocation,
        preferredLanguage: LANG_CODE_TO_NAME[normalizeLangCode(user.preferredLanguage)],
      });
    },
  });
  const liveLocation = farmLocation.effectiveCoords;

  const [notificationPhone, setNotificationPhone] = useState("");
  const [notificationChannel, setNotificationChannel] = useState<"in_app" | "sms" | "whatsapp">("in_app");
  const [profileName, setProfileName] = useState("Farmer");
  const [profileLocation, setProfileLocation] = useState("");
  const [profileLanguage, setProfileLanguage] = useState<AppLangName>("English");

  useEffect(() => {
    if (!user || activeView !== "Profile") return;
    setProfileName(user.name ?? "Farmer");
    setProfileLocation(farmLocation.address?.formatted || user.farmLocation || "");
    setProfileLanguage(LANG_CODE_TO_NAME[normalizeLangCode(user.preferredLanguage)]);
    setNotificationPhone(user.phoneNumber ?? "");
    setNotificationChannel(user.notificationChannel ?? "in_app");
  }, [user, activeView, farmLocation.address?.formatted]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  };

  // Queries
  const plotsQuery = trpc.farm.plots.list.useQuery(undefined, { refetchOnWindowFocus: false });
  const farmsQuery = trpc.farm.farms.list.useQuery(undefined, { refetchOnWindowFocus: false });
  const devicesQuery = trpc.iot.devices.useQuery(undefined, { refetchInterval: 30_000 });
  const readingsQuery = trpc.sensors.readings.useQuery(undefined, { refetchInterval: 30_000 });
  const iotHistoryQuery = trpc.iot.history.useQuery({ timeframe: "7d" });
  const tasksQuery = trpc.farm.planning.tasks.useQuery(undefined, { refetchOnWindowFocus: false });
  const expensesQuery = trpc.farm.finance.expenses.useQuery(undefined, { refetchOnWindowFocus: false });
  const salesQuery = trpc.farm.finance.sales.useQuery(undefined, { refetchOnWindowFocus: false });
  const financeSummaryQuery = trpc.farm.finance.summary.useQuery(undefined, { refetchOnWindowFocus: false });
  const cyclesQuery = trpc.farm.cycles.list.useQuery(undefined, { refetchOnWindowFocus: false });
  const soilReadingsQuery = trpc.soil.readings.useQuery(undefined, { refetchOnWindowFocus: false });
  const cropsCatalogQuery = trpc.crops.list.useQuery(undefined, { refetchOnWindowFocus: false });
  const weatherInput = useMemo(() => ({ lat: liveLocation.lat, lng: liveLocation.lng }), [liveLocation.lat, liveLocation.lng]);
  const weatherQuery = trpc.weather.current.useQuery(weatherInput, { refetchInterval: 5 * 60 * 1000 });
  const marketQuery = trpc.market.current.useQuery({ commodity: marketCommodity });
  const farmTodayQuery = trpc.dashboard.farmToday.useQuery(undefined, { refetchOnWindowFocus: false });
  const inboxQuery = trpc.assistant.inbox.useQuery();
  const notificationsQuery = trpc.notifications.list.useQuery();
  const unreadNotifQuery = trpc.notifications.unreadCount.useQuery();
  const waterBudgetQuery = trpc.irrigationIntel.budgetPlan.useQuery({ availableDailyLiters: 42000, lat: liveLocation.lat, lng: liveLocation.lng });
  const schedulesQuery = trpc.irrigationIntel.schedules.useQuery();

  const plots = plotsQuery.data ?? [];
  const activePlotName = selectedPlot || plots[0]?.name || "Plot A · Tomato";
  const activePlotObj = plots.find((p) => p.name === activePlotName) ?? plots[0];
  const historyQuery = trpc.crop.history.useQuery({ plotName: activePlotName });

  // Mutations
  const createFarmMutation = trpc.farm.farms.create.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.farms.list.invalidate();
      setShowFarmModal(false);
      setFarmDraft({ name: "", location: "", totalAcres: "2", soilType: "Red loam", waterSource: "Drip / Borewell" });
      notify("Farm registered.");
    },
    onError: (e) => notify(e.message),
  });

  const createPlotMutation = trpc.farm.plots.create.useMutation({
    onSuccess: (plot) => {
      void trpcUtils.farm.plots.list.invalidate();
      void trpcUtils.digitalTwin.overview.invalidate();
      void trpcUtils.irrigationIntel.budgetPlan.invalidate();
      setShowPlotModal(false);
      if (plot.ingestToken) void navigator.clipboard?.writeText(plot.ingestToken);
      notify(`${plot.name} saved. Sensor token copied.`);
    },
    onError: (e) => notify(e.message),
  });

  const updatePlotMutation = trpc.farm.plots.update.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.plots.list.invalidate();
      setShowPlotModal(false);
      setEditingPlotId(null);
      notify("Plot updated.");
    },
    onError: (e) => notify(e.message),
  });

  const deletePlotMutation = trpc.farm.plots.delete.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.plots.list.invalidate();
      notify("Plot removed.");
    },
    onError: (e) => notify(e.message),
  });

  const createTaskMutation = trpc.farm.planning.createTask.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.planning.tasks.invalidate();
      void trpcUtils.dashboard.farmToday.invalidate();
      setCustomTask({ title: "", detail: "", dueDate: new Date().toISOString().slice(0, 10) });
      setShowTaskModal(false);
      notify("Task saved.");
    },
    onError: (e) => notify(e.message),
  });

  const completeTaskMutation = trpc.farm.planning.completeTask.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.planning.tasks.invalidate();
      void trpcUtils.dashboard.farmToday.invalidate();
    },
    onError: (e) => notify(e.message),
  });

  const addExpenseMutation = trpc.farm.finance.addExpense.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.finance.expenses.invalidate();
      void trpcUtils.farm.finance.summary.invalidate();
      setExpenseDraft({ category: "Seed", label: "", amount: "" });
      setShowExpenseModal(false);
      notify("Expense saved.");
    },
    onError: (e) => notify(e.message),
  });

  const deleteExpenseMutation = trpc.farm.finance.deleteExpense.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.finance.expenses.invalidate();
      void trpcUtils.farm.finance.summary.invalidate();
      notify("Expense removed.");
    },
  });

  const addSaleMutation = trpc.farm.finance.addSale.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.finance.sales.invalidate();
      void trpcUtils.farm.finance.summary.invalidate();
      setSaleDraft({ crop: "Tomato", quantityKg: "", pricePerQuintal: "" });
      setShowSaleModal(false);
      notify("Harvest sale recorded.");
    },
    onError: (e) => notify(e.message),
  });

  const deleteSaleMutation = trpc.farm.finance.deleteSale.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.finance.sales.invalidate();
      void trpcUtils.farm.finance.summary.invalidate();
      notify("Sale removed.");
    },
  });

  const saveScheduleQuickMut = trpc.irrigationIntel.saveSchedule.useMutation({
    onSuccess: () => {
      void trpcUtils.irrigationIntel.schedules.invalidate();
      notify("Irrigation automation rule updated.");
    },
    onError: (e) => notify(e.message),
  });

  const markNotifReadMutation = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      void trpcUtils.notifications.list.invalidate();
      void trpcUtils.notifications.unreadCount.invalidate();
    },
  });

  const markTodayDoneMut = trpc.dashboard.markActionDone.useMutation({
    onSuccess: () => {
      void trpcUtils.dashboard.farmToday.invalidate();
      void trpcUtils.farm.planning.tasks.invalidate();
      notify("Action completed.");
    },
  });

  const markInboxReadMutation = trpc.assistant.markRead.useMutation({ onSuccess: () => void trpcUtils.assistant.inbox.invalidate() });
  const notificationPreferencesMutation = trpc.farm.notifications.preferences.useMutation({
    onSuccess: () => {
      void trpcUtils.auth.me.invalidate();
      notify("Notification preferences saved.");
    },
    onError: (e) => notify(e.message),
  });
  const notificationTestMutation = trpc.farm.notifications.test.useMutation({ onSuccess: (r) => notify(r.message), onError: (e) => notify(e.message) });
  const profileMutation = trpc.auth.profile.useMutation({
    onSuccess: (updatedUser) => {
      trpcUtils.auth.me.setData(undefined, updatedUser);
      void changeAppLanguage(updatedUser.preferredLanguage);
      notify(tr("notifications:toasts.profileSaved"));
    },
    onError: (e) => notify(e.message),
  });
  const avatarMutation = trpc.auth.avatar.useMutation({
    onSuccess: (updatedUser) => {
      trpcUtils.auth.me.setData(undefined, updatedUser);
      notify("Profile photo updated.");
    },
    onError: (e) => notify(e.message),
  });
  const alertHistoryQuery = trpc.auth.alertHistory.useQuery(undefined, { enabled: activeView === "Profile" && Boolean(user) });
  const signInHistoryQuery = trpc.auth.signInHistory.useQuery(undefined, { enabled: activeView === "Profile" && Boolean(user) });
  const alertRetryMutation = trpc.auth.alertRetry.useMutation({
    onSuccess: (r) => {
      void alertHistoryQuery.refetch();
      notify(r.message);
    },
    onError: (e) => notify(e.message),
  });

  const diagnosisMutation = trpc.crop.diagnose.useMutation({
    onMutate: () => {
      setAnalysisStatus("Uploading crop photo and checking visual symptoms...");
      setReviewRequested(false);
    },
    onSuccess: (result) => {
      setDiagnosisResult(result);
      setAnalysisStatus("Analysis complete");
      void trpcUtils.crop.history.invalidate();
      void trpcUtils.notifications.list.invalidate();
      notify("AI Crop Doctor assessment complete.");
    },
    onError: (error) => {
      setAnalysisStatus("Could not complete crop analysis");
      notify(error.message);
    },
  });

  const reviewMutation = trpc.crop.requestReview.useMutation({
    onSuccess: (result) => {
      setReviewRequested(true);
      notify(result.message);
    },
    onError: (e) => notify(e.message),
  });

  const assistantMutation = trpc.assistant.ask.useMutation({
    onSuccess: (result) => setAssistantMessages((current) => [...current, { role: "assistant", text: result.answer }]),
    onError: (error) => setAssistantMessages((current) => [...current, { role: "assistant", text: error.message }]),
  });

  const quickOverviewAiMut = trpc.assistant.ask.useMutation({
    onSuccess: (result, vars) => {
      setQuickAiReply({ q: vars.question, a: result.answer, mode: result.providerMode });
      setQuickAiInput("");
    },
    onError: (err) => notify(err.message),
  });

  const audioMutation = trpc.assistant.transcribeAudio.useMutation();
  const escalateMutation = trpc.assistant.escalate.useMutation({
    onSuccess: (result) => setAssistantMessages((current) => [...current, { role: "assistant", text: result.message }]),
    onError: (error) => setAssistantMessages((current) => [...current, { role: "assistant", text: error.message }]),
  });

  // Live computed farm telemetry & metrics
  const latestReading = readingsQuery.data?.find((r) => (activePlotObj ? r.plotId === activePlotObj.id : true)) ?? readingsQuery.data?.[0];
  const soilMoisture = latestReading?.moisture ?? 46;
  const hasRealMoisture = Boolean(latestReading);
  const selectedCrop: CropName = (activePlotObj?.crop === "Ragi" ? "Ragi" : "Tomato") as CropName;
  const selectedStage: CropStage = cropStages.includes((activePlotObj?.growthStage ?? "") as CropStage)
    ? (activePlotObj!.growthStage as CropStage)
    : selectedCrop === "Tomato"
      ? "Flowering"
      : "Tillering";
  const moistureThreshold = thresholds[selectedCrop]?.[selectedStage] ?? 38;
  const targetMoisture = moistureThreshold + 15;
  const rainProbability = weatherQuery.data?.rainProbability ?? 0;

  const irrigationRecommendation =
    soilMoisture < moistureThreshold
      ? rainProbability >= 50
        ? { status: "WAIT FOR RAIN", tone: "blue", title: "Hold irrigation for incoming rain", detail: `${soilMoisture}% moisture · ${rainProbability}% rain probability.` }
        : { status: "IRRIGATE SOON", tone: "amber", title: "Irrigate within 4 hours", detail: `${soilMoisture}% moisture is below your ${moistureThreshold}% threshold.` }
      : soilMoisture < targetMoisture && rainProbability >= 50
        ? { status: "DELAY IRRIGATION", tone: "blue", title: "Hold irrigation for rain", detail: `${soilMoisture}% moisture steady with ${rainProbability}% rain likely.` }
        : { status: "MOISTURE OK", tone: "green", title: "Soil moisture healthy", detail: `${soilMoisture}% moisture is inside the ${moistureThreshold}–${targetMoisture}% optimal range.` };

  const tasksList = tasksQuery.data ?? [];
  const completedTasks = tasksList.filter((task) => task.status === "completed").length;
  const expensesList = expensesQuery.data ?? [];
  const salesList = salesQuery.data ?? [];
  const totalExpenses = financeSummaryQuery.data?.expenses ?? expensesList.reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalSales = financeSummaryQuery.data?.sales ?? salesList.reduce((s, x) => s + Number(x.totalAmount || 0), 0);
  const netProfit = totalSales - totalExpenses;
  const latestSoil = (soilReadingsQuery.data ?? [])[0] as Record<string, unknown> | undefined;
  const soilHealthScore = latestSoil ? Number(latestSoil.healthScore) : null;
  const activeCycles = (cyclesQuery.data ?? []).filter((c) => c.status === "active");
  const devices = (devicesQuery.data ?? []) as Array<Record<string, unknown>>;
  const onlineDevices = devices.filter((d) => d.status === "online").length;

  const primaryCycle = activeCycles.find((c) => (activePlotObj ? c.plotId === activePlotObj.id : true)) ?? activeCycles[0];
  const cycleProgress = primaryCycle
    ? Math.min(
        100,
        Math.max(
          8,
          Math.round(
            ((Date.now() - new Date(primaryCycle.sowingDate).getTime()) /
              Math.max(86400_000, new Date(primaryCycle.expectedHarvestDate).getTime() - new Date(primaryCycle.sowingDate).getTime())) *
              100,
          ),
        ),
      )
    : hasRealMoisture
      ? Math.min(95, Math.max(45, soilMoisture + 28))
      : 0;

  const expectedRevenue = useMemo(() => {
    if (totalSales > 0) return totalSales;
    const est = waterBudgetQuery.data?.plan?.allocations?.reduce((acc, a) => {
      const cropMeta = (cropsCatalogQuery.data ?? []).find((c: Record<string, unknown>) => String(c.name).toLowerCase() === a.crop.toLowerCase()) as Record<string, unknown> | undefined;
      const yld = Number(cropMeta?.baseYieldQPerAcre ?? 25);
      const prc = Number(cropMeta?.benchmarkPricePerQ ?? 2500);
      return acc + a.areaAcres * yld * prc;
    }, 0);
    return Math.round(est ?? 0);
  }, [totalSales, waterBudgetQuery.data, cropsCatalogQuery.data]);

  const farmerDisplayName = user?.name?.trim() || "Farmer";
  const farmerInitial = farmerDisplayName.charAt(0).toUpperCase();
  const farmerLocationDisplay = farmLocation.displayLocation;
  const totalAcresNumber = useMemo(() => Number(plots.reduce((acc, p) => acc + Number(p.areaAcres || 0), 0).toFixed(1)), [plots]);
  const totalAcresDisplay = plots.length === 0 ? "0 acres" : `${totalAcresNumber} acres`;
  const activePlotSchedule = (schedulesQuery.data ?? []).find((s: Record<string, unknown>) => Number(s.plotId) === activePlotObj?.id) as Record<string, unknown> | undefined;

  const todayFormatted = useMemo(
    () => formatDate(new Date(), i18n.language, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    [i18n.language],
  );

  const unreadInbox = Array.isArray(inboxQuery.data) ? inboxQuery.data.filter((item) => item.agronomistReply && !item.readAt).length : 0;
  const unreadNotifs = (unreadNotifQuery.data?.unread ?? 0) + unreadInbox;

  // Global search results
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const matchedViews = navItems
      .filter((item) => !("adminOnly" in item && item.adminOnly && user?.role !== "admin"))
      .filter((item) => item.label.toLowerCase().includes(q) || tr(`navigation:items.${item.label}`).toLowerCase().includes(q))
      .slice(0, 5)
      .map((item) => ({ kind: "Module", label: tr(`navigation:items.${item.label}`), sub: item.label, action: () => goTo(item.label) }));
    const matchedPlots = plots
      .filter((p) => p.name.toLowerCase().includes(q) || p.crop.toLowerCase().includes(q))
      .slice(0, 4)
      .map((p) => ({
        kind: "Plot",
        label: p.name,
        sub: `${p.crop} · ${p.areaAcres} acres`,
        action: () => {
          setSelectedPlot(p.name);
          goTo("My Farm");
        },
      }));
    return [...matchedViews, ...matchedPlots];
  }, [globalQuery, plots, user?.role, tr]);

  const askAssistant = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || assistantMutation.isPending) return;
    setAssistantMessages((current) => [...current, { role: "user", text: trimmed }]);
    assistantMutation.mutate({
      question: trimmed,
      language: assistantLanguage,
      crop: activePlotObj?.crop || selectedCrop,
      stage: activePlotObj?.growthStage || selectedStage,
      soilMoisture,
      threshold: moistureThreshold,
      recommendation: irrigationRecommendation.detail,
      temperature: weatherQuery.data?.temperature ?? 28,
      rainProbability,
    });
  };
  const escalateAssistant = (question: string) => {
    if (!question.trim() || escalateMutation.isPending) return;
    escalateMutation.mutate({ question: question.trim(), crop: activePlotObj?.crop || selectedCrop, language: assistantLanguage });
  };
  const submitInboxRequest = (question: string, crop: string, imageDataUrl?: string) => {
    escalateMutation.mutate({ question, crop, language: assistantLanguage, imageDataUrl });
    void inboxQuery.refetch();
  };
  const transcribeAudio = async (audioDataUrl: string) => {
    const result = await audioMutation.mutateAsync({ audioDataUrl, language: assistantLanguage });
    return result.text;
  };

  useEffect(() => {
    if (!diagnosisMutation.isPending) return;
    const statuses = ["Uploading crop photo...", "Detecting foliar lesions & chlorosis...", "Computing symptom confidence...", "Drafting prevention & treatment steps..."];
    let index = 0;
    setAnalysisStatus(statuses[index]);
    const timer = window.setInterval(() => {
      index = (index + 1) % statuses.length;
      setAnalysisStatus(statuses[index]);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [diagnosisMutation.isPending]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SCROLL_STORAGE_KEY);
      if (saved) scrollPositions.current = JSON.parse(saved) as Partial<Record<ViewName, number>>;
    } catch {}
  }, []);

  useEffect(() => {
    const position = scrollPositions.current[activeView] ?? 0;
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: position, left: 0, behavior: "auto" }));
    return () => {
      window.cancelAnimationFrame(frame);
      scrollPositions.current[activeView] = window.scrollY;
      try {
        sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(scrollPositions.current));
      } catch {}
    };
  }, [activeView]);

  const speakAdvice = () => {
    if (!window.speechSynthesis) {
      notify("Voice playback unavailable.");
      return;
    }
    if (voicePlaying) {
      window.speechSynthesis.cancel();
      setVoicePlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const msg = `${activePlotObj?.crop || selectedCrop} status on ${activePlotObj?.name || "your farm"}. ${irrigationRecommendation.title}. ${irrigationRecommendation.detail}`;
    const utterance = new SpeechSynthesisUtterance(msg);
    utterance.lang = currentLangName === "Kannada" ? "kn-IN" : currentLangName === "Hindi" ? "hi-IN" : currentLangName === "Telugu" ? "te-IN" : currentLangName === "Tamil" ? "ta-IN" : "en-IN";
    utterance.rate = voiceRate;
    utterance.onend = () => setVoicePlaying(false);
    utterance.onerror = () => setVoicePlaying(false);
    setVoicePlaying(true);
    window.speechSynthesis.speak(utterance);
    notify("Playing live voice advisory.");
  };

  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  const goTo = (view: ViewName) => {
    scrollPositions.current[activeView] = window.scrollY;
    setActiveView(view);
    setSidebarOpen(false);
    setSearchFocused(false);
    setGlobalQuery("");
  };

  const resetScrollPositions = () => {
    scrollPositions.current = {};
    try {
      sessionStorage.removeItem(SCROLL_STORAGE_KEY);
    } catch {}
    window.scrollTo({ top: 0, left: 0 });
    notify("Saved scroll positions reset.");
  };

  const handleSidebarTouchStart = (event: TouchEvent<HTMLElement>) => {
    sidebarTouchStartX.current = event.touches[0]?.clientX ?? null;
  };
  const handleSidebarTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const startX = sidebarTouchStartX.current;
    const endX = event.changedTouches[0]?.clientX ?? startX;
    sidebarTouchStartX.current = null;
    if (startX !== null && endX !== undefined && startX - endX > 60) setSidebarOpen(false);
  };
  const handleShellTouchStart = (event: TouchEvent<HTMLElement>) => {
    if (sidebarOpen || window.innerWidth > 960) {
      edgeTouchStart.current = null;
      return;
    }
    const touch = event.touches[0];
    edgeTouchStart.current = touch && touch.clientX <= 28 ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const handleShellTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = edgeTouchStart.current;
    edgeTouchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || sidebarOpen || window.innerWidth > 960) return;
    if (touch.clientX - start.x > 60 && touch.clientX - start.x > Math.abs(touch.clientY - start.y)) setSidebarOpen(true);
  };

  const exportFinanceCsv = () => {
    const header = "Type,Category/Crop,Description,Amount(INR),Date\n";
    const expRows = expensesList.map((e) => `Expense,${e.category},"${e.label.replace(/"/g, "'")}",${e.amount},${new Date(e.occurredAt).toISOString().slice(0, 10)}`);
    const saleRows = salesList.map((s) => `Sale,${s.crop},${s.quantityKg} kg @ ₹${s.pricePerQuintal}/q,${s.totalAmount},${new Date(s.soldAt).toISOString().slice(0, 10)}`);
    const csv = header + [...expRows, ...saleRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `namma-rytha-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Downloaded CSV financial ledger.");
  };

  const marketRecords = marketQuery.data?.records ?? [];
  const filteredMarketRecords = marketRecords.filter(
    (r) =>
      !marketSearch.trim() ||
      r.mandi.toLowerCase().includes(marketSearch.toLowerCase()) ||
      r.commodity.toLowerCase().includes(marketSearch.toLowerCase()),
  );
  const marketHistorySeries = (marketQuery.data?.history ?? []).slice(0, 12).reverse().map((h: Record<string, unknown>) => ({
    date: new Date(String(h.recordedAt || Date.now())).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
    modalPrice: Number(h.modalPrice || 0),
    mandi: String(h.mandi || ""),
  }));

  const expenseBreakdownData = useMemo(() => {
    const byCat: Record<string, number> = {};
    for (const e of expensesList) byCat[e.category] = (byCat[e.category] ?? 0) + Number(e.amount || 0);
    return Object.entries(byCat).map(([name, value]) => ({ name, value }));
  }, [expensesList]);

  const mapPlotFeatures = useMemo(
    () =>
      plots.map((p) => {
        const r = readingsQuery.data?.find((x) => x.plotId === p.id);
        return {
          id: p.id,
          name: p.name,
          crop: p.crop,
          growthStage: p.growthStage,
          areaAcres: Number(p.areaAcres || 1),
          latitude: p.latitude,
          longitude: p.longitude,
          boundaryGeoJson: p.boundaryGeoJson,
          moisturePct: r?.moisture ?? null,
          sensorSource: r ? (r.source === "sensor" ? "Hardware sensor" : "Simulated") : "Pending",
        };
      }),
    [plots, readingsQuery.data],
  );

  const mapMarketMarkers = useMemo(
    () =>
      NEARBY_MANDI_COORDS.map((m) => {
        const matched = marketRecords.find((r) => r.mandi.toLowerCase().includes(m.name.split(" ")[0]!.toLowerCase()));
        return {
          name: m.name,
          lat: m.lat,
          lng: m.lng,
          priceText: matched ? `${matched.commodity}: ₹${matched.modalPrice.toLocaleString("en-IN")}/q` : m.distance,
        };
      }),
    [marketRecords],
  );

  // Semicircular SVG arc helper (Radius 64)
  const gaugeRadius = 62;
  const gaugeCircumference = Math.PI * gaugeRadius;
  const gaugeDashOffset = gaugeCircumference - (cycleProgress / 100) * gaugeCircumference;

  // Segmented soil health bar count (36 discrete vertical ticks green->amber->red)
  const totalTicks = 32;
  const activeTickIndex = soilHealthScore !== null ? Math.round((soilHealthScore / 100) * totalTicks) : 0;

  const cropSpecimenImg =
    (activePlotObj?.crop || "").toLowerCase().includes("tomato")
      ? "/images/crop-leaf-specimen.jpg"
      : (activePlotObj?.crop || "").toLowerCase().match(/rice|ragi|wheat|maize/)
        ? "/images/rice-wheat-field.jpg"
        : "/images/crop-leaf-specimen.jpg";

  const growthTrendCurve = [
    { label: "Sow", v: 18 },
    { label: "Veg", v: 36 },
    { label: "Bud", v: Math.max(42, Math.round(cycleProgress * 0.72)) },
    { label: "Flow", v: Math.max(54, Math.round(cycleProgress * 0.92)) },
    { label: "Now", v: Math.max(24, cycleProgress || 48) },
  ];

  const recentUpdateRows = [
    ...(notificationsQuery.data ?? []).slice(0, 3).map((n: Record<string, unknown>) => ({
      id: `n-${String(n.id)}`,
      title: String(n.title),
      tag: String(n.severity === "critical" ? "Alert" : n.category || "Update"),
      tone: (n.severity === "critical" || n.category === "low_moisture" ? "dark" : "lime") as "lime" | "dark" | "muted",
      date: formatDate(String(n.createdAt || new Date().toISOString()), i18n.language, { day: "2-digit", month: "short", year: "numeric" }),
      view: (String(n.actionView || "Notifications") as ViewName),
    })),
    {
      id: "live-irrigation",
      title: `Irrigation: ${irrigationRecommendation.title}`,
      tag: "Watering",
      tone: (soilMoisture < moistureThreshold ? "dark" : "lime") as "lime" | "dark" | "muted",
      date: todayFormatted.split(",").slice(1).join(",").trim() || "Today",
      view: "Irrigation" as ViewName,
    },
    {
      id: "live-weather",
      title: `Weather outlook: ${weatherQuery.data?.temperature ?? "--"}°C · ${rainProbability}% rain risk`,
      tag: rainProbability >= 50 ? "Rain" : "Weather",
      tone: "muted" as const,
      date: weatherQuery.data?.source === "live" ? "Live API" : "Cached",
      view: "Weather Intelligence" as ViewName,
    },
  ].slice(0, 4);

  const waveHeights = [22, 34, 52, 40, 74, 92, 62, 46, 86, 68, 42, 95, 76, 54, 38, 66, 82, 48, 30, 60, 72, 44, 28, 36];

  const renderOverview = () => (
    <>
      {/* 1. Editorial Greeting & Obsidian Quick Actions */}
      <div className="welcome-header-bar">
        <div className="welcome-title-wrap">
          <h1>{tr("dashboard:hero.greeting", { name: farmerDisplayName })}</h1>
          <p>
            {farmerLocationDisplay} · {todayFormatted} ·{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => void farmLocation.refreshLocation({ force: true })}
              style={{ fontSize: 12 }}
            >
              <RefreshCw size={11} className={farmLocation.loading ? "spin" : ""} /> Refresh GPS
            </button>
          </p>
        </div>

        <div className="quick-action-strip">
          <button type="button" className="qa-btn primary" onClick={() => setShowDiagnosisModal(true)}>
            <Camera size={14} /> Scan Crop
          </button>
          <button type="button" className="qa-btn" onClick={() => { setEditingPlotId(null); setShowPlotModal(true); }}>
            <Plus size={14} /> Add Plot
          </button>
          <button type="button" className="qa-btn" onClick={() => setShowExpenseModal(true)}>
            <WalletCards size={14} /> Log Expense
          </button>
          <button type="button" className="qa-btn" onClick={speakAdvice}>
            {voicePlaying ? <Pause size={14} /> : <Volume2 size={14} />} {voicePlaying ? "Stop Audio" : "Listen Advice"}
          </button>
        </div>
      </div>

      {farmLocation.error && !dismissLocationBanner && (
        <div className="location-alert-bar" role="status" style={{ marginBottom: 14 }}>
          <CircleAlert size={16} />
          <span>{farmLocation.error}</span>
          <div className="location-alert-actions">
            <button type="button" className="tiny-button" onClick={() => void farmLocation.refreshLocation({ force: true })}>Retry GPS</button>
            <button type="button" className="tiny-button" onClick={() => setShowManualLocationModal(true)}>Set manually</button>
            <button type="button" className="icon-button" onClick={() => setDismissLocationBanner(true)}><X size={13} /></button>
          </div>
        </div>
      )}

      {/* 2. Signature Botanical Specimen Stage + Health / Lime Growth / Smoked Voice */}
      <section className="zolve-hero-stage">
        <div className="zolve-specimen-card">
          <div className="zolve-specimen-top">
            <div>
              <span className="eyebrow" style={{ color: "#4D7C0F" }}>ACTIVE CROP SPECIMEN · {activePlotObj?.growthStage || "GROWING"}</span>
              <h2 className="zolve-specimen-title">
                {activePlotObj?.crop || selectedCrop}{" "}
                <span style={{ fontWeight: 500, fontSize: "0.62em", color: "var(--muted-foreground)" }}>
                  · {activePlotObj?.name || "Main Plot"}
                </span>
              </h2>
            </div>
            <span className="micro-tag">{totalAcresDisplay}</span>
          </div>

          <div className="zolve-specimen-body">
            <div className="zolve-thumb-rail" aria-label="Select farm plot">
              {(plots.length > 0 ? plots.slice(0, 3) : [{ id: 0, name: "Main Plot", crop: "Tomato" }]).map((p, idx) => {
                const thumbSrc =
                  idx === 0
                    ? "/images/crop-leaf-specimen.jpg"
                    : p.crop.toLowerCase().includes("rice") || p.crop.toLowerCase().includes("ragi")
                      ? "/images/rice-wheat-field.jpg"
                      : "/images/tomato-farm.jpg";
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={`${p.name} (${p.crop})`}
                    className={`zolve-thumb-btn ${activePlotObj?.id === p.id || (plots.length === 0 && idx === 0) ? "is-active" : ""}`}
                    onClick={() => plots.length > 0 && setSelectedPlot(p.name)}
                  >
                    <img src={thumbSrc} alt={p.crop} />
                  </button>
                );
              })}
              <button
                type="button"
                className="zolve-thumb-add"
                onClick={() => {
                  setEditingPlotId(null);
                  setShowPlotModal(true);
                }}
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>

            <div className="zolve-scan-stage">
              <img src={cropSpecimenImg} alt={`${activePlotObj?.crop || "Crop"} specimen`} className="zolve-scan-img" />
              <div className="zolve-scan-beam" aria-hidden="true" />
              <div className="zolve-callout left">
                <small>Soil Moisture</small>
                <strong>{hasRealMoisture ? `${soilMoisture}%` : "--"}</strong>
              </div>
              <div className="zolve-callout right">
                <small>Health Score</small>
                <strong>{soilHealthScore !== null ? `${soilHealthScore}/100` : irrigationRecommendation.status}</strong>
              </div>
              <button type="button" className="zolve-scan-cta" onClick={() => setShowDiagnosisModal(true)}>
                <ScanLine size={14} color="#A3E635" /> Scanning · Diagnose Leaf
              </button>
            </div>
          </div>
        </div>

        <div className="zolve-right-stack">
          <div className="zolve-top-subgrid">
            <div className="bento-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 16 }}>Plot Health</strong>
                <button type="button" className="text-button" onClick={() => goTo("Soil health")} style={{ fontSize: 11 }}>See all</button>
              </div>
              <div className="zolve-health-grid">
                <div className="zolve-health-tile">
                  <span className="zolve-tile-icon"><Droplets size={16} /></span>
                  <div><small>Water Level</small><strong>{hasRealMoisture ? (soilMoisture < moistureThreshold ? "Low" : "Optimal") : "Offline"}</strong></div>
                </div>
                <div className="zolve-health-tile">
                  <span className="zolve-tile-icon"><Wind size={16} /></span>
                  <div><small>Humidity</small><strong>{latestReading?.humidity ?? weatherQuery.data?.humidity ?? "--"}%</strong></div>
                </div>
                <div className="zolve-health-tile">
                  <span className="zolve-tile-icon"><CloudSun size={16} /></span>
                  <div><small>Temp / Light</small><strong>{latestReading?.temperature ?? weatherQuery.data?.temperature ?? "--"}°C</strong></div>
                </div>
                <div className="zolve-health-tile">
                  <span className="zolve-tile-icon"><FlaskConical size={16} /></span>
                  <div><small>Fertilization</small><strong>{soilHealthScore !== null ? `${soilHealthScore}%` : "Moderate"}</strong></div>
                </div>
              </div>
            </div>

            <div className="zolve-lime-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <strong style={{ fontSize: 16 }}>Growth</strong>
                <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>{primaryCycle ? primaryCycle.crop : "Cycle"}</span>
              </div>
              <div className="zolve-lime-tooltip">
                <span>+{cycleProgress}%</span>
              </div>
              <div style={{ height: 96, marginTop: 4 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={growthTrendCurve}>
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#141A16" }} axisLine={false} tickLine={false} />
                    <Area type="monotone" dataKey="v" stroke="#FFFFFF" strokeWidth={2.5} fill="rgba(255,255,255,0.42)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="zolve-bottom-subgrid">
            <div className="zolve-smoked-audio">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 15, display: "block" }}>Smart Analysis</strong>
                  <small style={{ color: "rgba(255,255,255,0.72)", fontSize: 11 }}>Listen to live field insights</small>
                </div>
                <button type="button" className="zolve-audio-play" onClick={speakAdvice} aria-label={voicePlaying ? "Pause voice summary" : "Play voice summary"}>
                  {voicePlaying ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </div>

              <div className="zolve-wave-bars" aria-hidden="true">
                {waveHeights.map((h, i) => (
                  <span
                    key={i}
                    className={`zolve-wave-bar ${voicePlaying ? (i % 2 === 0 ? "is-lit" : "") : i >= 12 && i <= 18 ? "is-lit" : ""}`}
                    style={{ height: `${Math.max(18, Math.round(h * 0.42))}px` }}
                  />
                ))}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "rgba(255,255,255,0.8)" }}>
                <button
                  type="button"
                  onClick={() => setVoiceRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 0.85 : 1))}
                  style={{ background: "rgba(255,255,255,0.14)", color: "#fff", borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 700 }}
                >
                  {voiceRate}x
                </button>
                <span>{currentLangName} · {hasRealMoisture ? `${soilMoisture}% moisture` : "Live Brief"}</span>
              </div>
            </div>

            <div className="zolve-tutorial-card">
              <div>
                <strong style={{ fontSize: 14, display: "block" }}>Specialist Advisory</strong>
                <small style={{ color: "var(--muted-foreground)", fontSize: 11 }}>By Agronomist Inbox</small>
              </div>
              <div className="zolve-tutorial-thumb" style={{ cursor: "pointer" }} onClick={() => goTo("Agronomist inbox")}>
                <img src="/images/indian-farmer-field.jpg" alt="Agronomist consultation and crop scouting guide" />
                <span className="zolve-tutorial-arrow"><ChevronRight size={16} /></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2B. Recent Updates Table Card */}
      <section className="zolve-updates-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <strong style={{ fontSize: 17 }}>Recent Updates</strong>
          <button type="button" className="text-button" onClick={() => goTo("Notifications")} style={{ fontSize: 12 }}>See all</button>
        </div>
        <div>
          {recentUpdateRows.map((row) => (
            <button key={row.id} type="button" className="zolve-update-row" onClick={() => goTo(row.view)}>
              <span className="zolve-update-icon"><Activity size={15} /></span>
              <strong style={{ fontSize: 13, color: "var(--foreground)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.title}</strong>
              <span className={`zolve-update-pill ${row.tone}`}>{row.tag}</span>
              <small style={{ color: "var(--muted-foreground)", fontSize: 12, whiteSpace: "nowrap" }}>{row.date}</small>
              <ChevronRight size={15} color="#66756D" />
            </button>
          ))}
        </div>
      </section>

      {/* 3. Top 4 SaaS KPI Summary Cards */}
      <section className="metric-grid" style={{ marginTop: 16 }}>
        <MetricCard
          icon={MapPin}
          label="Total Land Area"
          value={totalAcresDisplay}
          note={`${plots.length} plot(s) across ${farmsQuery.data?.length ?? 0} farm(s)`}
          trend="up"
          tone="green"
        />
        <MetricCard
          icon={Sprout}
          label="Active Crops"
          value={`${activeCycles.length || plots.length} Crops`}
          note={plots.map((p) => p.crop).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(", ") || "Add first crop cycle"}
          trend="up"
          tone="blue"
        />
        <MetricCard
          icon={ShieldCheck}
          label="Farm Health"
          value={soilHealthScore !== null ? `${soilHealthScore}%` : hasRealMoisture ? `${soilMoisture}%` : "No Reading"}
          note={soilHealthScore !== null ? `Soil NPK index · pH ${String(latestSoil?.ph ?? "-")}` : latestReading ? `Moisture ${latestReading.source}` : "Log soil lab or IoT data"}
          trend="neutral"
          tone="amber"
        />
        <MetricCard
          icon={IndianRupee}
          label={totalSales > 0 ? "Recorded Revenue" : "Est. Crop Value"}
          value={formatCurrency(expectedRevenue, i18n.language)}
          note={totalSales > 0 ? `Net P&L ${formatCurrency(netProfit, i18n.language)}` : `Modeled from crop catalog (${plots.length} plots)`}
          trend={netProfit >= 0 ? "up" : "neutral"}
          tone="purple"
        />
      </section>

      {/* 3. Main Precision Bento Command Center (Reference #1 Inspired!) */}
      <section className="bento-command-grid">
        {/* Left Telemetry & Weather Stack */}
        <div className="bento-left-stack">
          {/* Weather Intelligence Split Card */}
          <div className="bento-card">
            <div className="bento-weather-split">
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--muted-foreground)" }}>
                    {rainProbability >= 50 ? "Rain Expected" : "Partly Cloudy"}
                  </span>
                  <button type="button" className="text-button" onClick={() => goTo("Weather Intelligence")} style={{ fontSize: 11 }}>
                    7-day outlook <ArrowUpRight size={12} />
                  </button>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "10px 0 4px" }}>
                  <CloudSun size={42} color="#EAB308" />
                  <strong style={{ fontSize: 38, letterSpacing: "-1.5px", fontFamily: "Manrope" }}>
                    {weatherQuery.data?.temperature ?? "--"}°C
                  </strong>
                </div>
                <small style={{ fontSize: 11, color: "var(--muted-foreground)" }}>
                  Rain chance: <strong>{rainProbability}%</strong> · {weatherQuery.data?.source === "live" ? "Live Open-Meteo" : "Cached"}
                </small>
              </div>

              <div className="bento-pill-stats">
                <div className="bento-pill-metric">
                  <span><ThermometerSun size={13} color="#16A34A" /> Temperature</span>
                  <strong>{weatherQuery.data?.temperature ?? "--"} °C</strong>
                </div>
                <div className="bento-pill-metric">
                  <span><Wind size={13} color="#0284C7" /> Wind</span>
                  <strong>{weatherQuery.data?.windSpeed ?? "--"} km/h</strong>
                </div>
                <div className="bento-pill-metric">
                  <span><Droplets size={13} color="#14532D" /> Humidity</span>
                  <strong>{weatherQuery.data?.humidity ?? "--"} %</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Dual Monitoring Cards */}
          <div className="bento-dual-grid">
            <div className="bento-card" style={{ cursor: "pointer" }} onClick={() => goTo("IoT sensors")}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--muted-foreground)", fontSize: 12, fontWeight: 600 }}>
                <Droplets size={14} color="#16A34A" /> Live Soil Moisture
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
                <strong style={{ fontSize: 28, fontFamily: "Manrope" }}>{hasRealMoisture ? `${soilMoisture}%` : "--"}</strong>
                <span className="micro-tag">{latestReading ? (latestReading.source === "sensor" ? "Hardware" : "Simulated") : "Offline"}</span>
              </div>
            </div>

            <div className="bento-card" style={{ cursor: "pointer" }} onClick={() => goTo("IoT sensors")}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--muted-foreground)", fontSize: 12, fontWeight: 600 }}>
                <Radio size={14} color="#0284C7" /> IoT Connectivity
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
                <strong style={{ fontSize: 28, fontFamily: "Manrope" }}>{onlineDevices} / {devices.length}</strong>
                <span className="micro-tag">Online Nodes</span>
              </div>
            </div>
          </div>

          {/* Segmented Soil Nutrient Balance Bar */}
          <div className="bento-card" style={{ cursor: "pointer" }} onClick={() => goTo("Soil health")}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong style={{ fontSize: 14 }}>Soil Nutrient Status &amp; NPK Balance</strong>
                <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>
                  {latestSoil ? `N:${String(latestSoil.nitrogenKgHa)} P:${String(latestSoil.phosphorusKgHa)} K:${String(latestSoil.potassiumKgHa)} kg/ha · pH ${String(latestSoil.ph)}` : "Log latest NPK & pH reading to compute real score"}
                </div>
              </div>
              <span className={`pill-badge ${soilHealthScore !== null && soilHealthScore >= 70 ? "" : "is-warn"}`}>
                {soilHealthScore !== null ? (soilHealthScore >= 75 ? "Optimal" : "Needs NPK") : "Not Tested"}
              </span>
            </div>
            <div className="segmented-bar-wrap" aria-label="Soil health bar">
              {Array.from({ length: totalTicks }, (_, i) => {
                const pct = i / totalTicks;
                const color = pct < 0.3 ? "#DC2626" : pct < 0.6 ? "#EAB308" : "#16A34A";
                const filled = soilHealthScore !== null ? i < activeTickIndex : false;
                return (
                  <span
                    key={i}
                    className="segmented-bar-step"
                    style={{
                      background: filled ? color : "rgba(100, 116, 139, 0.16)",
                      opacity: filled ? 1 : 0.45,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Interactive Satellite Field Viewport with Non-Overlapping Telemetry Dock */}
        <div className="bento-map-viewport">
          <div className="bento-map-header">
            <span className="micro-tag" style={{ background: "rgba(132, 204, 22, 0.18)", color: "#bef264" }}>
              SATELLITE FIELD &amp; TELEMETRY
            </span>
            <div className="map-hud-controls">
              {plots.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`map-hud-chip ${activePlotObj?.id === p.id ? "is-active" : ""}`}
                  onClick={() => setSelectedPlot(p.name)}
                >
                  {p.crop}
                </button>
              ))}
              <button type="button" className="map-hud-chip" onClick={() => goTo("My Farm")}>Full Map</button>
            </div>
          </div>

          <div className="bento-map-body">
            <div className="map-hud-glass">
              <div>
                <span className="micro-tag" style={{ background: "rgba(132, 204, 22, 0.2)", color: "#bef264", marginBottom: 8 }}>
                  ACTIVE PLOT TELEMETRY
                </span>
                <h4>{activePlotObj?.name ?? "No plot registered"}</h4>
                <div className="map-hud-dates">
                  <div>
                    <small>Sowing Date</small>
                    <strong>{primaryCycle ? formatDate(primaryCycle.sowingDate, i18n.language, { day: "2-digit", month: "short", year: "2-digit" }) : "Not set"}</strong>
                  </div>
                  <div>
                    <small>Target Harvest</small>
                    <strong>{primaryCycle ? formatDate(primaryCycle.expectedHarvestDate, i18n.language, { day: "2-digit", month: "short", year: "2-digit" }) : "Not set"}</strong>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                  <span>Crop / Canopy Readiness</span>
                  <strong>{cycleProgress}%</strong>
                </div>
                <div className="map-hud-progress"><span style={{ width: `${cycleProgress}%` }} /></div>
              </div>
              <div className="map-hud-log">
                <div><span>Temperature</span><strong>{latestReading?.temperature ?? weatherQuery.data?.temperature ?? "--"} °C</strong></div>
                <div><span>Humidity</span><strong>{latestReading?.humidity ?? weatherQuery.data?.humidity ?? "--"} %</strong></div>
                <div><span>Soil Moisture</span><strong>{hasRealMoisture ? `${soilMoisture}% (${latestReading?.source})` : "No reading"}</strong></div>
                <div><span>Tank Water Level</span><strong>{latestReading?.waterLevel != null ? `${latestReading.waterLevel}%` : "N/A"}</strong></div>
              </div>
            </div>

            <div className="bento-map-canvas">
              <MapView
                className="h-full min-h-[340px] rounded-none"
                initialCenter={liveLocation}
                initialZoom={14}
                zoomControlPosition="bottomright"
                plots={mapPlotFeatures}
                markets={mapMarketMarkers}
                weatherBadge={`${weatherQuery.data?.temperature ?? 28}°C · ${rainProbability}% rain`}
                onSelectPlot={(id) => {
                  const found = plots.find((p) => p.id === id);
                  if (found) setSelectedPlot(found.name);
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Bento Bottom Command Row: Smart Irrigation Controls | Radial Growth Gauge | Embedded AI Assistant */}
      <section className="bento-bottom-row">
        {/* Card 1: Smart Controls & Safety Guard */}
        <div className="bento-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h3>Smart Irrigation Control</h3>
              <small>{irrigationRecommendation.title}</small>
            </div>
            <span className={`pill-badge ${irrigationRecommendation.tone === "amber" ? "is-warn" : ""}`}>{irrigationRecommendation.status}</span>
          </div>

          <div className="bento-dual-grid">
            <div className="metric-box">
              <small><Droplets size={13} color="#0284C7" /> Pump Relay</small>
              <strong>{activePlotSchedule?.pumpAuthorized ? "Authorized" : "Protected"}</strong>
              <button
                type="button"
                className="ghost-btn small-btn"
                style={{ marginTop: 6 }}
                disabled={!activePlotObj || saveScheduleQuickMut.isPending}
                onClick={() =>
                  activePlotObj &&
                  saveScheduleQuickMut.mutate({
                    id: activePlotSchedule ? Number(activePlotSchedule.id) : undefined,
                    plotId: activePlotObj.id,
                    crop: activePlotObj.crop,
                    growthStage: activePlotObj.growthStage || "Flowering",
                    minMoistureThreshold: moistureThreshold,
                    targetMoisture: targetMoisture,
                    preferredWindow: String(activePlotSchedule?.preferredWindow || "06:00 - 07:30"),
                    durationMinutes: 35,
                    autoHoldOnRain: true,
                    pumpAuthorized: !activePlotSchedule?.pumpAuthorized,
                    safetyMaxMoisture: 78,
                    isActive: true,
                  })
                }
              >
                {activePlotSchedule?.pumpAuthorized ? "Revoke Pump" : "Authorize Relay"}
              </button>
            </div>

            <div className="metric-box">
              <small><FlaskConical size={13} color="#16A34A" /> Soil pH Level</small>
              <strong>{latestSoil ? String(latestSoil.ph) : "--"}</strong>
              <small>{soilHealthScore !== null ? "Balanced Range" : "Awaiting Lab Test"}</small>
            </div>
          </div>

          <button type="button" className="primary-btn" onClick={() => goTo("Irrigation")}>
            Open Smart Irrigation Planner <ArrowUpRight size={14} />
          </button>
        </div>

        {/* Card 2: Semicircular Growth Analytics Gauge (Reference #1 Inspired!) */}
        <div className="bento-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", textAlign: "center" }}>
          <div style={{ width: "100%", textAlign: "left" }}>
            <strong style={{ fontSize: 15 }}>Crop Cycle Progression</strong>
            <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
              {primaryCycle ? `${primaryCycle.crop} · ${activePlotObj?.growthStage || "Active"}` : "Create a crop cycle to track days to harvest"}
            </div>
          </div>

          <svg width="168" height="104" viewBox="0 0 168 104" aria-label="Growth gauge">
            <path
              d="M 22 86 A 62 62 0 0 1 146 86"
              fill="none"
              stroke="rgba(20, 83, 45, 0.14)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 22 86 A 62 62 0 0 1 146 86"
              fill="none"
              stroke="url(#rythaGaugeGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={gaugeCircumference}
              strokeDashoffset={gaugeDashOffset}
            />
            <defs>
              <linearGradient id="rythaGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#14532D" />
                <stop offset="65%" stopColor="#16A34A" />
                <stop offset="100%" stopColor="#84CC16" />
              </linearGradient>
            </defs>
            <text x="84" y="70" textAnchor="middle" fontSize="26" fontWeight="800" fill="currentColor" fontFamily="Manrope">{cycleProgress}%</text>
            <text x="84" y="88" textAnchor="middle" fontSize="11" fill="#64748B">Growth Level</text>
          </svg>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", width: "100%", borderTop: "1px solid var(--border)", paddingTop: 10, fontSize: 12 }}>
            <div><strong style={{ display: "block" }}>{moistureThreshold}%</strong><small style={{ color: "var(--muted-foreground)" }}>Trigger</small></div>
            <div><strong style={{ display: "block" }}>{soilMoisture}%</strong><small style={{ color: "var(--muted-foreground)" }}>Moisture</small></div>
            <div><strong style={{ display: "block" }}>{targetMoisture}%</strong><small style={{ color: "var(--muted-foreground)" }}>Target</small></div>
          </div>
        </div>

        {/* Card 3: Embedded AI Agriculture Assistant Card (Reference #1 Bottom-Right!) */}
        <div className="ai-overview-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Bot size={18} color="#14532D" />
              <strong style={{ fontSize: 15 }}>AI Agriculture Assistant</strong>
            </div>
            <button type="button" className="text-button" onClick={() => goTo("AI Assistant")} style={{ fontSize: 11 }}>
              Full Chat <ArrowUpRight size={12} />
            </button>
          </div>

          <div className="ai-user-pill">
            {quickAiReply ? quickAiReply.q : `Give recommendations for ${activePlotObj?.crop || selectedCrop}`}
          </div>

          <div className="ai-reply-card">
            {quickAiReply ? (
              <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{quickAiReply.a}</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 4, lineHeight: 1.45 }}>
                <li><strong>Irrigation:</strong> {irrigationRecommendation.title}</li>
                <li><strong>Weather:</strong> {weatherQuery.data?.farmingRecommendations?.[0] ?? "Favourable scouting window."}</li>
                <li><strong>Nutrients:</strong> {soilHealthScore !== null ? `Soil score ${soilHealthScore}/100` : "Record NPK test for tailored urea/DAP split."}</li>
              </ul>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickAiInput.trim()) return;
              quickOverviewAiMut.mutate({
                question: quickAiInput.trim(),
                language: assistantLanguage,
                crop: activePlotObj?.crop || selectedCrop,
                stage: activePlotObj?.growthStage || selectedStage,
                soilMoisture,
                threshold: moistureThreshold,
                recommendation: irrigationRecommendation.detail,
                temperature: weatherQuery.data?.temperature ?? 28,
                rainProbability,
              });
            }}
            style={{ display: "flex", gap: 6, marginTop: "auto" }}
          >
            <input
              type="text"
              style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--card)", fontSize: 12 }}
              value={quickAiInput}
              onChange={(e) => setQuickAiInput(e.target.value)}
              placeholder={`Ask in ${assistantLanguage}...`}
            />
            <button type="submit" className="primary-btn small-btn" disabled={quickOverviewAiMut.isPending}>
              <Send size={13} />
            </button>
          </form>
          <small style={{ fontSize: 10, color: "var(--muted-foreground)" }}>AI advisory only. Verify severe symptoms with an agronomist.</small>
        </div>
      </section>

      {/* 5. Market Intelligence + Weekly Forecast & Today's Action Plan */}
      <section className="content-grid lower-grid" style={{ marginTop: 16 }}>
        <div className="bento-card">
          <div className="card-header">
            <div>
              <h3>Market Intelligence · {marketCommodity}</h3>
              <small>{marketQuery.data?.isLiveData ? `Live API (${marketQuery.data.source})` : "Demo Benchmark (Configure AGMARKNET key for live prices)"}</small>
            </div>
            <button type="button" className="text-button" onClick={() => goTo("Market rates")}>Compare Mandis <ArrowUpRight size={13} /></button>
          </div>
          <div style={{ height: 195 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={marketRecords.slice(0, 5)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="mandi" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(val: number) => `₹${val.toLocaleString("en-IN")}/q`} />
                <Area type="monotone" dataKey="modalPrice" name="Modal ₹/q" stroke="#16A34A" fill="#DCFCE7" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bento-card">
          <div className="card-header">
            <div>
              <h3>Today&apos;s Farm Actions ({completedTasks}/{tasksList.length})</h3>
              <small>Prioritized tasks saved to your calendar</small>
            </div>
            <button type="button" className="ghost-btn small-btn" onClick={() => setShowTaskModal(true)}><Plus size={13} /> Add Task</button>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {tasksList.length === 0 ? (
              <p className="muted-note">No tasks scheduled yet. Add irrigation, fertilizer, or scouting actions.</p>
            ) : (
              tasksList.slice(0, 4).map((task) => {
                const done = task.status === "completed";
                return (
                  <button
                    key={task.id}
                    type="button"
                    className={`task-row ${done ? "is-done" : ""}`}
                    onClick={() => completeTaskMutation.mutate({ id: task.id, completed: !done })}
                  >
                    <span className="task-icon green"><Check size={15} /></span>
                    <span className="task-copy">
                      <strong>{task.title}</strong>
                      <small>{task.detail || new Date(task.dueDate).toLocaleDateString("en-IN")}</small>
                    </span>
                    <span className="task-check">{done ? <Check size={14} /> : <ChevronRight size={15} />}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>
    </>
  );

  const renderFeature = () => {
    if (activeView === "Weather Intelligence") {
      return (
        <FeaturePage fullWidth eyebrow="LIVE METEOROLOGY & WARNINGS" title="Weather Intelligence" description="Live Open-Meteo current conditions, hourly windows, 7-day forecast, extreme warnings & localized farming advice." icon={CloudSun} tone="blue">
          <WeatherIntelWorkspace lat={liveLocation.lat} lng={liveLocation.lng} locationName={farmerLocationDisplay} />
        </FeaturePage>
      );
    }
    if (activeView === "AI Assistant") {
      return (
        <FeaturePage fullWidth eyebrow="CONVERSATIONAL AI & VOICE" title="AI Agriculture Assistant" description="Ask crop, fertilizer, soil, irrigation, or pest questions in Kannada, English, or Hindi with photo upload and voice support." icon={Bot} tone="green">
          <AiAssistantWorkspace
            crop={activePlotObj?.crop || selectedCrop}
            stage={activePlotObj?.growthStage || selectedStage}
            soilMoisture={soilMoisture}
            threshold={moistureThreshold}
            recommendation={irrigationRecommendation.detail}
            temperature={weatherQuery.data?.temperature ?? 28}
            rainProbability={rainProbability}
            preferredLanguage={currentLangName}
            onOpenInbox={() => setInboxOpen(true)}
          />
        </FeaturePage>
      );
    }
    if (activeView === "Digital Twin") return <FeaturePage fullWidth eyebrow={tr("farm:digitalTwin.pageEyebrow")} title={tr("farm:digitalTwin.pageTitle")} description={tr("farm:digitalTwin.pageDescription")} icon={Layers} tone="green"><DigitalTwinWorkspace lat={liveLocation.lat} lng={liveLocation.lng} onToast={notify} onOpenAddPlot={() => setShowPlotModal(true)} /></FeaturePage>;
    if (activeView === "IoT sensors") return <FeaturePage fullWidth eyebrow={tr("irrigation:iot.pageEyebrow")} title="Live IoT Monitoring" description={tr("irrigation:iot.pageDescription")} icon={Radio} tone="blue"><SensorDashboard onToast={notify} lat={liveLocation.lat} lng={liveLocation.lng} /></FeaturePage>;
    if (activeView === "Soil health") return <FeaturePage fullWidth eyebrow={tr("crop:soilHealth.pageEyebrow")} title={tr("crop:soilHealth.pageTitle")} description={tr("crop:soilHealth.pageDescription")} icon={FlaskConical} tone="amber"><SoilHealthWorkspace plots={plots} /></FeaturePage>;
    if (activeView === "Crop rotation") return <FeaturePage fullWidth eyebrow={tr("crop:cropRotation.pageEyebrow")} title={tr("crop:cropRotation.pageTitle")} description={tr("crop:cropRotation.pageDescription")} icon={RefreshCw} tone="green"><CropRotationWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Farm memory") return <FeaturePage fullWidth eyebrow={tr("farm:farmMemory.pageEyebrow")} title={tr("farm:farmMemory.pageTitle")} description={tr("farm:farmMemory.pageDescription")} icon={BookOpen} tone="amber"><FarmMemoryWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Financial forecast") return <FeaturePage fullWidth eyebrow={tr("market:forecast.pageEyebrow")} title={tr("market:forecast.pageTitle")} description={tr("market:forecast.pageDescription")} icon={IndianRupee} tone="green"><FinancialForecastWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Cooperatives") return <FeaturePage fullWidth eyebrow={tr("farm:cooperatives.pageEyebrow")} title={tr("farm:cooperatives.pageTitle")} description={tr("farm:cooperatives.pageDescription")} icon={UsersRound} tone="blue"><CooperativeWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Traceability") return <FeaturePage fullWidth eyebrow={tr("farm:traceability.pageEyebrow")} title={tr("farm:traceability.pageTitle")} description={tr("farm:traceability.pageDescription")} icon={ScanLine} tone="purple"><TraceabilityWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Satellite health") return <FeaturePage fullWidth eyebrow={tr("farm:satellite.pageEyebrow")} title={tr("farm:satellite.pageTitle")} description={tr("farm:satellite.pageDescription")} icon={Satellite} tone="blue"><SatelliteHealthWorkspace lat={liveLocation.lat} lng={liveLocation.lng} /></FeaturePage>;
    if (activeView === "Waste exchange") return <FeaturePage fullWidth eyebrow={tr("farm:wasteExchange.pageEyebrow")} title={tr("farm:wasteExchange.pageTitle")} description={tr("farm:wasteExchange.pageDescription")} icon={Recycle} tone="green"><WasteExchangeWorkspace onToast={notify} /></FeaturePage>;
    if (activeView === "Local alerts") return <FeaturePage fullWidth eyebrow={tr("farm:localAlerts.pageEyebrow")} title={tr("farm:localAlerts.pageTitle")} description={tr("farm:localAlerts.pageDescription")} icon={Radio} tone="amber"><LocalIntelligenceWorkspace lat={liveLocation.lat} lng={liveLocation.lng} onToast={notify} /></FeaturePage>;
    if (activeView === "Announcements") return <FeaturePage fullWidth eyebrow={tr("community:announcements.pageEyebrow")} title={tr("community:announcements.pageTitle")} description={tr("community:announcements.pageDescription")} icon={Megaphone} tone="amber"><AnnouncementsWorkspace isAdmin={user?.role === "admin"} onToast={notify} onNavigate={(view) => goTo(view as ViewName)} /></FeaturePage>;
    if (activeView === "Community") return <FeaturePage fullWidth eyebrow={tr("community:community.pageEyebrow")} title="Farmer Community" description={tr("community:community.pageDescription")} icon={MessageCircle} tone="green"><CommunityWorkspace onToast={notify} currentUserId={user?.id} /></FeaturePage>;
    if (activeView === "Failure analysis") return <FeaturePage fullWidth eyebrow={tr("crop:failureAnalysis.pageEyebrow")} title={tr("crop:failureAnalysis.pageTitle")} description={tr("crop:failureAnalysis.pageDescription")} icon={Microscope} tone="purple"><CropFailureWorkspace /></FeaturePage>;
    if (activeView === "Crop calendar" || activeView === "Agronomist inbox" || activeView === "Admin insights") {
      return (
        <FeaturePage
          fullWidth
          eyebrow={activeView === "Crop calendar" ? tr("farm:cropCalendar.eyebrow") : activeView === "Agronomist inbox" ? tr("community:inbox.pageEyebrow") : tr("reports:admin.pageEyebrow")}
          title={tr(`navigation:items.${activeView}`)}
          description={activeView === "Admin insights" ? "Platform governance, farmer accounts, IoT fleet, crops catalog, moderation & system health" : tr("farm:cropCalendar.description")}
          icon={activeView === "Crop calendar" ? CalendarDays : activeView === "Agronomist inbox" ? UsersRound : ShieldCheck}
          tone={activeView === "Crop calendar" ? "green" : activeView === "Agronomist inbox" ? "purple" : "blue"}
        >
          <CapstoneAdvancedViews view={activeView} onToast={notify} />
        </FeaturePage>
      );
    }
    if (activeView === "Field lab") return <FeaturePage fullWidth eyebrow={tr("farm:fieldLab.pageEyebrow")} title={tr("farm:fieldLab.pageTitle")} description={tr("farm:fieldLab.pageDescription")} icon={Sprout} tone="green"><CapstoneWorkspace soilMoisture={soilMoisture} rainProbability={rainProbability} temperature={weatherQuery.data?.temperature ?? 28} selectedPlot={activePlotName} onToast={notify} /></FeaturePage>;

    if (activeView === "Irrigation") {
      const iotChartData = (iotHistoryQuery.data ?? []).slice(-12).map((r) => ({
        date: new Date(r.recordedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        moisture: r.moisture,
      }));
      return (
        <FeaturePage fullWidth eyebrow={tr("irrigation:pageEyebrow")} title="Smart Irrigation Management" description={tr("irrigation:pageDescription")} icon={Droplets} tone="blue">
          <div className="feature-content">
            <div className={`recommendation-card ${irrigationRecommendation.tone === "blue" ? "blue-card" : irrigationRecommendation.tone === "amber" ? "cream-card" : "green-card"}`}>
              <div className="recommendation-top">
                <span className={`status-pill ${irrigationRecommendation.tone}`}><span className="pulse-dot" /> {tr(`irrigation:statuses.${irrigationRecommendation.status}`)}</span>
                <CloudSun size={30} />
              </div>
              <h3>{irrigationRecommendation.title}</h3>
              <p>{irrigationRecommendation.detail}</p>
              <div className="recommendation-facts">
                <span>{tr("irrigation:soilMoisture")} <strong>{hasRealMoisture ? `${soilMoisture}%` : "No sensor"}</strong></span>
                <span>{tr("irrigation:rainChance")} <strong>{rainProbability}%</strong></span>
                <span>{tr("irrigation:weather")} <strong>{weatherQuery.data?.temperature ?? "--"}°C</strong></span>
              </div>
              <div className="recommendation-actions">
                <button
                  className="primary-button"
                  onClick={() => createTaskMutation.mutate({ title: `${irrigationRecommendation.title} (${activePlotName})`, detail: irrigationRecommendation.detail.slice(0, 140), dueDate: new Date().toISOString() })}
                >
                  {tr("irrigation:saveRec")}
                </button>
                <button className="secondary-button" onClick={() => setShowPrintReport(true)}>
                  {tr("irrigation:exportPdf")}
                </button>
                <button className="secondary-button" onClick={() => setShowSettingsPanel(true)}>
                  Configure Thresholds
                </button>
              </div>
            </div>
            <div className="bento-card">
              <div className="card-header"><div><h3>{tr("irrigation:chartTitle", { plot: activePlotName })}</h3><small>Recent database soil moisture history</small></div></div>
              {iotChartData.length > 0 ? (
                <div style={{ height: 190 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={iotChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="moisture" stroke="#16A34A" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="muted-note">No sensor moisture history recorded yet. Log water use or connect an IoT sensor below.</p>
              )}
            </div>
          </div>
          <WaterBudgetPlanner lat={liveLocation.lat} lng={liveLocation.lng} onToast={notify} />
        </FeaturePage>
      );
    }

    if (activeView === "Diagnose crop") {
      return (
        <FeaturePage fullWidth eyebrow="AI PLANT PATHOLOGY & VISUAL DIAGNOSIS" title="AI Crop Doctor" description="Drag & drop a leaf photo or use mobile camera capture to detect blight, pests, or nutrient stress with transparent confidence & prevention guidance." icon={ScanLine} tone="purple">
          <div className="two-col-grid">
            <div
              className="bento-card"
              onDragOver={(e: DragEvent) => { e.preventDefault(); dragTargetRef.current = true; }}
              onDragLeave={() => { dragTargetRef.current = false; }}
              onDrop={(e: DragEvent) => {
                e.preventDefault();
                dragTargetRef.current = false;
                const file = e.dataTransfer.files?.[0];
                if (!file) return;
                const loaded = processCropLeafFile(file, setDiagnosisImage, setDiagnosisVisualHints, (name) => {
                  notify(`Loaded leaf image: ${name}`);
                  setShowDiagnosisModal(true);
                });
                if (!loaded) {
                  notify("Please drop a valid JPG, PNG, or WebP crop image.");
                }
              }}
              style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}
            >
              <button type="button" className="diagnose-hero" onClick={() => setShowDiagnosisModal(true)} style={{ margin: 0 }}>
                <span className="scan-corners"><Camera size={30} /></span>
                <strong>Drag &amp; Drop Crop Photo or Tap to Scan / Capture</strong>
                <span>Supports Tomato, Ragi, Maize, Chilli, Rice &amp; Onion · Max 8 MB</span>
                <small><Upload size={13} /> Auto-compressed for rural mobile data connections</small>
              </button>

              {diagnosisResult && (
                <div className="diagnosis-result">
                  <div className="result-top">
                    <span className={`status-pill ${diagnosisResult.needsAgronomist ? "amber" : "green"}`}>
                      {diagnosisResult.needsAgronomist ? "Agronomist Review Recommended" : "AI Preliminary Check"}
                    </span>
                    <strong>Confidence: {Math.round(diagnosisResult.confidence * 100)}% · Severity {diagnosisResult.severity}</strong>
                  </div>
                  <h4>{diagnosisResult.likelyCondition}</h4>
                  <p>{diagnosisResult.explanation}</p>
                  <div className="result-columns">
                    <div>
                      <small>Immediate Actions</small>
                      {diagnosisResult.immediateActions.map((a) => <span key={a}><CheckCircle2 size={13} /> {a}</span>)}
                    </div>
                    <div>
                      <small>Prevention &amp; Safety</small>
                      {diagnosisResult.preventionSteps.slice(0, 2).map((p) => <span key={p}><ShieldCheck size={13} /> {p}</span>)}
                    </div>
                  </div>
                  <div className="result-actions">
                    {!reviewRequested ? (
                      <button
                        className="review-button"
                        disabled={reviewMutation.isPending}
                        onClick={() =>
                          reviewMutation.mutate({
                            imageKey: diagnosisResult.imageKey,
                            crop: diagnosisResult.crop,
                            aiCondition: diagnosisResult.likelyCondition,
                            aiConfidence: diagnosisResult.confidence,
                            farmerNote: "Farmer escalated AI Crop Doctor result for expert verification.",
                          })
                        }
                      >
                        <UsersRound size={14} /> Send to Agronomist Inbox
                      </button>
                    ) : (
                      <span className="review-confirmed"><CheckCircle2 size={14} /> Sent to Agronomist</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="bento-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="agri-photo-card" style={{ flexDirection: "row", alignItems: "center" }}>
                <img src="/images/leaf-disease-sample.jpg" alt="Healthy leaf vs early blight leaf symptoms comparison" style={{ width: 170, height: 118, objectFit: "cover" }} />
                <div className="agri-photo-card-body">
                  <strong>Visual Scouting Reference</strong>
                  <small>Compare concentric brown spots and yellowing leaf margins clearly in bright daylight before capturing your photo.</small>
                </div>
              </div>

              <div className="panel-title">
                <div><h3>Saved Detection History</h3><p>Past diagnoses saved to your plot records</p></div>
                <select value={activePlotName} onChange={(e) => setSelectedPlot(e.target.value)} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border)" }}>
                  {plots.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <DiagnosisHistory items={historyQuery.data ?? []} loading={historyQuery.isLoading} />
            </div>
          </div>
          <DiseaseRiskWorkspace selectedPlot={activePlotName} lat={liveLocation.lat} lng={liveLocation.lng} historyItems={historyQuery.data ?? []} />
        </FeaturePage>
      );
    }

    if (activeView === "Market rates") {
      return (
        <FeaturePage fullWidth eyebrow={tr("market:rates.pageEyebrow")} title="Market Prices & Intelligence" description={tr("market:rates.pageDescription")} icon={TrendingUp} tone="green">
          <div className="market-toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
            <select value={marketCommodity} onChange={(e) => setMarketCommodity(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border)" }}>
              {["Tomato", "Ragi", "Maize", "Chilli", "Onion", "Groundnut"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
              <Search size={17} />
              <input placeholder="Filter by mandi name..." value={marketSearch} onChange={(e) => setMarketSearch(e.target.value)} />
            </div>
            <span className={`pill-badge ${marketQuery.data?.isLiveData ? "" : "is-warn"}`}>
              {marketQuery.data?.isLiveData ? `Live API: ${marketQuery.data.source}` : marketQuery.data?.source === "cached" ? "Cached Live History" : "Demo Benchmark (No API Key)"}
            </span>
            <button type="button" className="secondary-button" onClick={() => void marketQuery.refetch()}><RefreshCw size={14} /> Refresh</button>
          </div>

          <div className="market-table">
            <div className="market-table-head">
              <span>{tr("market:rates.colMandi")}</span>
              <span>Min Price</span>
              <span>Modal Price</span>
              <span>Max Price</span>
              <span>Arrival</span>
            </div>
            {filteredMarketRecords.map((row) => (
              <div className="market-table-row" key={row.mandi}>
                <span><strong>{row.mandi}</strong><small>{row.commodity} · {row.source}</small></span>
                <span>{row.minPrice ? formatCurrency(row.minPrice, i18n.language) : "-"}</span>
                <strong className="table-price">{formatCurrency(row.modalPrice, i18n.language)}<small>{tr("common:perQuintal")}</small></strong>
                <span>{row.maxPrice ? formatCurrency(row.maxPrice, i18n.language) : "-"}</span>
                <span>{row.arrivalDate || "Latest"}</span>
              </div>
            ))}
          </div>

          <div className="two-col-grid" style={{ marginTop: 14 }}>
            <div className="bento-card">
              <h3>Mandi Min / Modal / Max Comparison (₹/q)</h3>
              <div style={{ height: 220, marginTop: 10 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredMarketRecords.slice(0, 6)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="mandi" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="minPrice" name="Min ₹" fill="#64748B" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="modalPrice" name="Modal ₹" fill="#16A34A" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="maxPrice" name="Max ₹" fill="#14532D" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bento-card">
              <h3>Recorded Modal Price Trend</h3>
              {marketHistorySeries.length > 0 ? (
                <div style={{ height: 220, marginTop: 10 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={marketHistorySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="modalPrice" name="Modal Price ₹/q" stroke="#14532D" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="agri-photo-card" style={{ marginTop: 10, flexDirection: "row", alignItems: "center" }}>
                  <img src="/images/tomato-farm.jpg" alt="Harvested tomatoes for mandi sale" style={{ width: 140, height: 100, objectFit: "cover" }} />
                  <div className="agri-photo-card-body">
                    <strong>Mandi Benchmark History</strong>
                    <small>Configure `CEDA_AGMARKNET_API_KEY` or `DATA_GOV_IN_API_KEY` to build multi-day APMC price charts automatically.</small>
                  </div>
                </div>
              )}
            </div>
          </div>

          <MandiNegotiationWorkspace trackedExpensesTotal={totalExpenses} onToast={notify} />
        </FeaturePage>
      );
    }

    if (activeView === "Profit planner") {
      return (
        <FeaturePage fullWidth eyebrow={tr("market:profit.pageEyebrow")} title="Farm Financial Management" description="Track seed, fertilizer, labour, irrigation, equipment & transportation costs vs harvest sales revenue with CSV export." icon={WalletCards} tone="green">
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <button type="button" className="secondary-button" onClick={() => setShowExpenseModal(true)}><Plus size={14} /> Add Expense</button>
            <button type="button" className="secondary-button" onClick={() => setShowSaleModal(true)}><Plus size={14} /> Add Harvest Sale</button>
            <button type="button" className="primary-button" onClick={exportFinanceCsv}><Download size={14} /> Download CSV Report</button>
          </div>

          <div className="profit-layout">
            <div className="profit-card">
              <span className="eyebrow">REAL FARM LEDGER P&amp;L</span>
              <div className="profit-value">{formatCurrency(netProfit, i18n.language)}</div>
              <span className="profit-label">{netProfit >= 0 ? "Net Profit (Sales − Expenses)" : "Net Cultivation Outlay"}</span>
              <div className="profit-breakdown">
                <div><span>Total Expenses</span><strong>{formatCurrency(totalExpenses, i18n.language)}</strong></div>
                <div><span>Recorded Sales</span><strong>{formatCurrency(totalSales, i18n.language)}</strong></div>
                <div><span>Entries</span><strong>{expensesList.length} expenses · {salesList.length} sales</strong></div>
              </div>
            </div>

            <div className="cost-list">
              <div className="panel-title">
                <div><h3>Expense Ledger</h3><p>{totalAcresDisplay}</p></div>
                <button className="icon-button" onClick={() => setShowExpenseModal(true)} aria-label="Log expense"><Plus size={17} /></button>
              </div>
              {expensesList.length === 0 ? (
                <p className="muted-note">No expenses logged yet across Seed, Fertilizer, Labour, Irrigation, Equipment, and Transportation.</p>
              ) : (
                expensesList.map((e) => (
                  <div className="cost-row" key={e.id}>
                    <span><strong>{e.label}</strong> <small className="micro-tag">{e.category}</small></span>
                    <strong>{formatCurrency(e.amount, i18n.language)}</strong>
                    <button type="button" aria-label="Delete expense" onClick={() => deleteExpenseMutation.mutate({ id: e.id })}><Trash2 size={14} /></button>
                  </div>
                ))
              )}

              {salesList.length > 0 && (
                <>
                  <h4 style={{ marginTop: 14, marginBottom: 6 }}>Harvest Sales</h4>
                  {salesList.map((s) => (
                    <div className="cost-row" key={s.id}>
                      <span><strong>{s.crop}</strong> <small>({s.quantityKg} kg @ ₹{s.pricePerQuintal}/q)</small></span>
                      <strong className="positive">+{formatCurrency(s.totalAmount, i18n.language)}</strong>
                      <button type="button" aria-label="Delete sale" onClick={() => deleteSaleMutation.mutate({ id: s.id })}><Trash2 size={14} /></button>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {expenseBreakdownData.length > 0 && (
            <div className="bento-card" style={{ marginTop: 14 }}>
              <h3>Category-Wise Cultivation Cost Breakdown</h3>
              <div style={{ height: 230 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={expenseBreakdownData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                      {expenseBreakdownData.map((entry, idx) => <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatCurrency(val, i18n.language)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <CropProfitSimulator />
        </FeaturePage>
      );
    }

    if (activeView === "Analytics") {
      return (
        <FeaturePage eyebrow={tr("reports:analytics.pageEyebrow")} title={tr("reports:analytics.pageTitle")} description={tr("reports:analytics.pageDescription")} icon={BarChart3} tone="blue">
          <div className="metric-grid">
            <MetricCard icon={CheckCircle2} label={tr("reports:analytics.tasksCompleted")} value={`${completedTasks}/${tasksList.length}`} note="Database tasks" trend="up" tone="green" />
            <MetricCard icon={IndianRupee} label={tr("reports:analytics.trackedExpenses")} value={formatCurrency(totalExpenses, i18n.language)} note={`Sales ${formatCurrency(totalSales, i18n.language)}`} trend="neutral" tone="amber" />
            <MetricCard icon={TrendingUp} label="Net Profit" value={formatCurrency(netProfit, i18n.language)} note={`${plots.length} registered plots`} trend={netProfit >= 0 ? "up" : "neutral"} tone="blue" />
          </div>
          {expenseBreakdownData.length > 0 && (
            <div className="bento-card" style={{ marginTop: 16 }}>
              <h3>Expense Comparison by Category (₹)</h3>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expenseBreakdownData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Amount ₹" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </FeaturePage>
      );
    }

    if (activeView === "Notifications") {
      return (
        <FeaturePage fullWidth eyebrow={tr("notifications:pageEyebrow")} title={tr("notifications:pageTitle")} description={tr("notifications:pageDescription")} icon={Bell} tone="amber">
          <div className="notification-settings-layout">
            <div className="bento-card" style={{ minWidth: 0 }}>
              <div className="card-header">
                <div><h3>All Farm Notifications ({notificationsQuery.data?.length ?? 0})</h3><small>Weather, low moisture, disease alerts, market &amp; sensor connectivity</small></div>
                <button type="button" className="ghost-btn small-btn" onClick={() => markNotifReadMutation.mutate({})}>Mark all read</button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(notificationsQuery.data ?? []).length === 0 ? (
                  <p className="muted-note">No notifications yet. Alerts trigger automatically for low moisture, low battery, disease severity, or harvest reminders.</p>
                ) : (
                  (notificationsQuery.data ?? []).map((n: Record<string, unknown>) => (
                    <div key={String(n.id)} className={`notification-item ${n.severity === "critical" ? "severe-alert" : "irrigation-alert"}`} style={{ opacity: n.isRead ? 0.72 : 1 }}>
                      <span className="notification-icon"><Bell size={16} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong>{String(n.title)}</strong>
                          <span className="micro-tag">{String(n.category)}</span>
                        </div>
                        <p>{String(n.message)}</p>
                        <small>{new Date(String(n.createdAt)).toLocaleString()}</small>
                      </div>
                      {!n.isRead && <button type="button" className="ghost-btn small-btn" onClick={() => markNotifReadMutation.mutate({ id: Number(n.id) })}>Read</button>}
                    </div>
                  ))
                )}
              </div>
            </div>

            <section className="bento-card notification-preferences" style={{ minWidth: 0 }}>
              <div className="panel-title"><div><span className="eyebrow">{tr("notifications:deliveryEyebrow")}</span><h3>{tr("notifications:deliveryTitle")}</h3><p>{tr("notifications:deliverySub")}</p></div><Bell className="muted-icon" size={21} /></div>
              <label>{tr("notifications:phoneLabel")}<input value={notificationPhone} onChange={(e) => setNotificationPhone(e.target.value)} placeholder="+919876543210" /></label>
              <label>{tr("notifications:channelLabel")}
                <select value={notificationChannel} onChange={(e) => setNotificationChannel(e.target.value as typeof notificationChannel)}>
                  <option value="in_app">{tr("notifications:inAppOnly")}</option>
                  <option value="sms">SMS</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </label>
              <div className="notification-preference-actions">
                <button className="primary-button" onClick={() => notificationPreferencesMutation.mutate({ phoneNumber: notificationPhone || null, notificationChannel })} disabled={notificationPreferencesMutation.isPending}>
                  {tr("settings:profilePage.savePrefs")}
                </button>
                {notificationChannel !== "in_app" && (
                  <button className="secondary-button" onClick={() => notificationTestMutation.mutate({ channel: notificationChannel, phoneNumber: notificationPhone })} disabled={notificationTestMutation.isPending}>
                    {tr("settings:profilePage.sendTest")}
                  </button>
                )}
              </div>
              <small className="data-source-note">{tr("notifications:twilioDisclaimer")}</small>
            </section>
          </div>
        </FeaturePage>
      );
    }

    if (activeView === "Profile") {
      return (
        <FeaturePage fullWidth eyebrow={tr("settings:profilePage.pageEyebrow")} title={tr("settings:profilePage.pageTitle")} description={tr("settings:profilePage.pageDescription")} icon={UserRound} tone="green">
          <div className="rytha-module-stack">
            <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: 8 }}>
              <button type="button" className="ghost-btn" onClick={() => setShowSettingsPanel(true)}><Settings size={15} /> Moisture Thresholds</button>
              <button type="button" className="ghost-btn" onClick={() => void logout()}><LogOut size={15} /> Sign Out</button>
            </div>
            <FarmerProfile
            name={profileName}
            location={profileLocation}
            language={profileLanguage}
            avatarUrl={user?.avatarUrl ?? null}
            phone={notificationPhone}
            channel={notificationChannel}
            profileSaving={profileMutation.isPending}
            avatarSaving={avatarMutation.isPending}
            saving={notificationPreferencesMutation.isPending}
            testing={notificationTestMutation.isPending}
            alertHistory={alertHistoryQuery.data ?? []}
            alertHistoryLoading={alertHistoryQuery.isLoading}
            signInHistory={signInHistoryQuery.data ?? []}
            signInHistoryLoading={signInHistoryQuery.isLoading}
            retryingId={alertRetryMutation.isPending ? alertRetryMutation.variables?.id ?? null : null}
            onNameChange={setProfileName}
            onLocationChange={setProfileLocation}
            onLanguageChange={setProfileLanguage}
            onAvatarUpload={(imageDataUrl) => avatarMutation.mutate({ imageDataUrl })}
            onPhoneChange={setNotificationPhone}
            onChannelChange={setNotificationChannel}
            onProfileSave={() => profileMutation.mutate({ name: profileName, farmLocation: profileLocation, preferredLanguage: profileLanguage })}
            onSave={() => notificationPreferencesMutation.mutate({ phoneNumber: notificationPhone || null, notificationChannel })}
            onTest={() => notificationTestMutation.mutate({ channel: notificationChannel as "sms" | "whatsapp", phoneNumber: notificationPhone })}
            onRetry={(id) => alertRetryMutation.mutate({ id })}
            onToast={notify}
            onResetScrollPositions={resetScrollPositions}
          />
          </div>
        </FeaturePage>
      );
    }

    // Default: My Farm
    return (
      <FeaturePage fullWidth eyebrow={tr("farm:myFarm.eyebrow")} title="My Farms & Interactive Field Map" description="Inspect satellite imagery, individual plot boundaries, live IoT sensor positions, irrigation zones & nearby mandis." icon={Sprout} tone="green">
        <div className="farm-overview">
          <div className="farm-map live-map" style={{ minHeight: 420 }}>
            <MapView
              initialCenter={liveLocation}
              initialZoom={14}
              plots={mapPlotFeatures}
              markets={mapMarketMarkers}
              weatherBadge={`${weatherQuery.data?.temperature ?? 28}°C · ${rainProbability}% rain`}
              onSelectPlot={(id) => {
                const found = plots.find((p) => p.id === id);
                if (found) setSelectedPlot(found.name);
              }}
            />
            <div className="map-live-chip"><span className="online-dot" /> {farmLocation.loading ? "Detecting GPS…" : `${plots.length} Plot(s) · ${NEARBY_MANDI_COORDS.length} Mandis`}</div>
          </div>

          <div className="farm-details">
            <div className="farm-detail-header">
              <div>
                <span className="eyebrow">{farmerLocationDisplay.toUpperCase()}</span>
                <h3>{totalAcresDisplay}</h3>
                <p><MapPin size={14} /> {farmsQuery.data?.length ?? 0} registered farm(s)</p>
              </div>
              <div className="fm-form-actions">
                <button className="secondary-button" onClick={() => setShowFarmModal(true)}><Plus size={15} /> Register Farm</button>
                <button
                  className="primary-button"
                  onClick={() => {
                    setEditingPlotId(null);
                    setPlotDraft({ name: "", crop: "Tomato", areaAcres: "1.5", soilType: "Red loam", growthStage: "Seedling", irrigationMethod: "drip", latitude: String(liveLocation.lat), longitude: String(liveLocation.lng) });
                    setShowPlotModal(true);
                  }}
                >
                  <Plus size={16} /> {tr("farm:myFarm.addPlot")}
                </button>
              </div>
            </div>

            <div className="overlay-insights">
              <OverlayInsight name={tr("farm:myFarm.weather")} detail={`${weatherQuery.data?.temperature ?? "--"}°C · ${rainProbability}% rain`} tone="weather" />
              <OverlayInsight name={tr("farm:myFarm.irrigation")} detail={`${irrigationRecommendation.status} · ${hasRealMoisture ? `${soilMoisture}% moisture` : "Pending"}`} tone="irrigation" />
              <OverlayInsight name={tr("farm:myFarm.soilSensors")} detail={soilHealthScore !== null ? `Soil score ${soilHealthScore}/100` : "Tap Soil health to log test"} tone="soil" />
            </div>

            <div className="plot-list">
              {plots.length === 0 ? (
                <p className="muted-note">No plots registered yet. Click Add Plot to pin your field.</p>
              ) : (
                plots.map((plot) => {
                  const r = readingsQuery.data?.find((x) => x.plotId === plot.id);
                  return (
                    <div className="plot-card" key={plot.id}>
                      <span className="plot-avatar tomato">{plot.crop.slice(0, 1).toUpperCase()}</span>
                      <div style={{ flex: 1 }}>
                        <strong>{plot.name}</strong>
                        <small>{plot.crop} · {plot.areaAcres} acres · {plot.soilType} · {plot.growthStage}</small>
                      </div>
                      <span className="plot-health">{r ? `${r.moisture}% moisture` : "No telemetry"}</span>
                      <button
                        type="button"
                        className="icon-button"
                        title="Edit plot"
                        onClick={() => {
                          setEditingPlotId(plot.id);
                          setPlotDraft({
                            name: plot.name,
                            crop: plot.crop,
                            areaAcres: String(plot.areaAcres),
                            soilType: plot.soilType,
                            growthStage: plot.growthStage,
                            irrigationMethod: plot.irrigationMethod ?? "drip",
                            latitude: plot.latitude ?? "",
                            longitude: plot.longitude ?? "",
                          });
                          setShowPlotModal(true);
                        }}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button type="button" className="icon-button" title="Delete plot" onClick={() => deletePlotMutation.mutate({ id: plot.id })}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </FeaturePage>
    );
  };

  const primaryItems = navItems.filter((item) => item.group === "primary");
  const advancedItems = navItems.filter((item) => item.group === "advanced");
  const ecosystemItems = navItems.filter(
    (item) => item.group === "ecosystem" && !("adminOnly" in item && item.adminOnly && user?.role !== "admin"),
  );

  return (
    <div className="app-shell" onTouchStart={handleShellTouchStart} onTouchEnd={handleShellTouchEnd}>
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`} onTouchStart={handleSidebarTouchStart} onTouchEnd={handleSidebarTouchEnd}>
        <div className="brand">
          <div className="brand-mark"><Sprout size={22} /></div>
          <div><strong>{tr("navigation:brandName")}</strong><span>Smart Agriculture. Better Tomorrow.</span></div>
          <button className="close-sidebar" onClick={() => setSidebarOpen(false)} aria-label={tr("navigation:closeMenu")}><X size={18} /></button>
        </div>

        <nav className="side-nav">
          <div className="nav-group-label">Core Platform</div>
          {primaryItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activeView === label ? "active" : ""}`} onClick={() => goTo(label)}>
              <Icon size={18} />
              <span>{tr(`navigation:items.${label}`)}</span>
              {label === "Notifications" && unreadNotifs > 0 && <span className="nav-dot" />}
            </button>
          ))}

          <button
            type="button"
            className="nav-group-label"
            style={{ background: "transparent", width: "100%", textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}
            onClick={() => setShowMoreNav((s) => !s)}
          >
            <span>AI &amp; Precision Ecosystem</span>
            <ChevronDown size={13} style={{ transform: showMoreNav ? "rotate(180deg)" : "none", transition: "transform .16s" }} />
          </button>

          {showMoreNav && (
            <>
              {advancedItems.map(({ label, icon: Icon }) => (
                <button key={label} className={`nav-item ${activeView === label ? "active" : ""}`} onClick={() => goTo(label)}>
                  <Icon size={18} />
                  <span>{tr(`navigation:items.${label}`)}</span>
                </button>
              ))}
              {ecosystemItems.map(({ label, icon: Icon }) => (
                <button key={label} className={`nav-item ${activeView === label ? "active" : ""}`} onClick={() => goTo(label)}>
                  <Icon size={18} />
                  <span>{tr(`navigation:items.${label}`)}</span>
                </button>
              ))}
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setShowSettingsPanel(true)}><Settings size={18} /><span>{tr("navigation:settings")}</span></button>
          <button className="profile-row" onClick={() => goTo("Profile")}>
            <span className="profile-avatar">{farmerInitial}</span>
            <span><strong>{farmerDisplayName}</strong><small>{farmerLocationDisplay}</small></span>
            <MoreHorizontal size={18} />
          </button>
        </div>
      </aside>

      {sidebarOpen && <button className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label={tr("navigation:closeMenu")} />}

      <div className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setSidebarOpen(true)} aria-label={tr("navigation:openMenu")}><Menu size={21} /></button>
          <div className="mobile-brand"><div className="brand-mark"><Sprout size={19} /></div><strong>{tr("navigation:brandName")}</strong></div>

          {/* Global Command Search */}
          <div className="global-search">
            <div className="global-search-box">
              <Search size={15} color="#64748B" />
              <input
                type="search"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search crops, plots, mandis, tools..."
                aria-label="Global search"
              />
            </div>
            {searchFocused && searchResults.length > 0 && (
              <div className="global-search-results">
                {searchResults.map((res, idx) => (
                  <button key={`${res.kind}-${res.label}-${idx}`} type="button" className="global-search-item" onMouseDown={res.action}>
                    <span><strong>{res.label}</strong><br /><small style={{ color: "var(--muted-foreground)" }}>{res.sub}</small></span>
                    <span className="micro-tag">{res.kind}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="topbar-actions">
            <span className="sync-status" title={`Real-time transport: ${realtimeStatus}`}>
              <span className="online-dot" />
              {realtimeStatus === "live-ws" ? "Live WS" : realtimeStatus === "live-sse" ? "Live Stream" : "Sync Ready"}
            </span>
            <LanguageSwitcher compact onChanged={(_, nativeLabel) => notify(tr("notifications:toasts.languageChanged", { language: nativeLabel }))} />
            <ThemeToggle compact />
            <button type="button" className="qa-btn primary topbar-scan-btn" onClick={() => setShowDiagnosisModal(true)} style={{ height: 34, padding: "0 13px", fontSize: 11.5 }}>
              <ScanLine size={13} /> Scan Leaf
            </button>
            <button className="notification-button" onClick={() => setNotificationOpen((o) => !o)} aria-label="Notifications">
              <Bell size={19} />{unreadNotifs > 0 && <span>{unreadNotifs}</span>}
            </button>

            <div className="profile-pill-wrap">
              <button type="button" className="profile-pill-btn" onClick={() => setProfileMenuOpen((o) => !o)}>
                <span className="top-profile">{farmerInitial}</span>
                <span><strong>{farmerDisplayName}</strong><small>{user?.role === "admin" ? "Admin" : "Farmer"}</small></span>
                <ChevronDown size={13} />
              </button>
              {profileMenuOpen && (
                <div className="profile-dropdown">
                  <button type="button" onClick={() => { setProfileMenuOpen(false); goTo("Profile"); }}><UserRound size={14} /> Farmer Profile</button>
                  <button type="button" onClick={() => { setProfileMenuOpen(false); goTo("Notifications"); }}><Bell size={14} /> Notifications</button>
                  <button type="button" onClick={() => { setProfileMenuOpen(false); setShowSettingsPanel(true); }}><SlidersHorizontal size={14} /> Threshold Settings</button>
                  {user?.role === "admin" && (
                    <button type="button" onClick={() => { setProfileMenuOpen(false); goTo("Admin insights"); }}><ShieldCheck size={14} /> Admin Console</button>
                  )}
                  <button type="button" className="danger" onClick={() => { setProfileMenuOpen(false); void logout(); }}><LogOut size={14} /> Sign Out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content">
          <div className="breadcrumb">
            <span>{user?.role === "admin" ? "Admin & Agronomist Workspace" : "NAMMA RYTHA"}</span>
            <ChevronRight size={14} />
            <strong>{tr(`navigation:items.${activeView}`)}</strong>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={activeView} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
              {activeView === "Overview" ? renderOverview() : renderFeature()}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Farmer-First Smartphone Bottom Navigation: Home | My Farm | AI Assistant | Market | Profile */}
        <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
          <button className={activeView === "Overview" ? "is-active" : ""} onClick={() => goTo("Overview")}><Activity size={18} /><span>Home</span></button>
          <button className={activeView === "My Farm" ? "is-active" : ""} onClick={() => goTo("My Farm")}><Sprout size={18} /><span>My Farm</span></button>
          <button className={activeView === "AI Assistant" ? "is-active" : ""} onClick={() => goTo("AI Assistant")}><Bot size={18} /><span>AI Assistant</span></button>
          <button className={activeView === "Market rates" ? "is-active" : ""} onClick={() => goTo("Market rates")}><TrendingUp size={18} /><span>Market</span></button>
          <button className={activeView === "Profile" ? "is-active" : ""} onClick={() => goTo("Profile")}><UserRound size={18} /><span>Profile</span></button>
        </nav>

        {notificationOpen && (
          <NotificationCenter
            items={(notificationsQuery.data ?? []) as Array<Record<string, unknown>>}
            rainProbability={rainProbability}
            temperature={weatherQuery.data?.temperature ?? 28}
            onMarkAll={() => markNotifReadMutation.mutate({})}
            onOpenAll={() => {
              setNotificationOpen(false);
              goTo("Notifications");
            }}
            onClose={() => setNotificationOpen(false)}
          />
        )}

        <button className="assistant-launcher" onClick={() => setAssistantOpen((open) => !open)}>
          <Sparkles size={16} /><span>{tr("dashboard:assistant.launcher")}</span>
        </button>

        {assistantOpen && (
          <FarmerAssistant
            language={assistantLanguage}
            setLanguage={setAssistantLanguage}
            messages={assistantMessages}
            loading={assistantMutation.isPending}
            escalating={escalateMutation.isPending}
            onAsk={askAssistant}
            onEscalate={escalateAssistant}
            onTranscribeAudio={transcribeAudio}
            onClose={() => setAssistantOpen(false)}
          />
        )}
      </div>

      {showSettingsPanel && (
        <ThresholdSettings
          crop={settingsCrop}
          stage={settingsStage}
          thresholds={thresholds}
          presets={thresholdPresets}
          setCrop={setSettingsCrop}
          setStage={setSettingsStage}
          onChange={(value) => setThresholds((current) => ({ ...current, [settingsCrop]: { ...current[settingsCrop], [settingsStage]: value } }))}
          onApplyPreset={(preset) => setThresholds((current) => ({ ...current, [preset.crop]: preset.values }))}
          onClose={() => setShowSettingsPanel(false)}
        />
      )}

      {showPrintReport && (
        <PrintableIrrigationReport
          plot={activePlotName}
          crop={selectedCrop}
          stage={selectedStage}
          moisture={soilMoisture}
          threshold={moistureThreshold}
          recommendation={irrigationRecommendation}
          temperature={weatherQuery.data?.temperature ?? 28}
          rainProbability={rainProbability}
        />
      )}

      {showTaskModal && (
        <Modal title={tr("dashboard:modals.addTaskTitle")} onClose={() => setShowTaskModal(false)}>
          <label>{tr("dashboard:modals.taskName")}<input value={customTask.title} onChange={(e) => setCustomTask((c) => ({ ...c, title: e.target.value }))} placeholder={tr("dashboard:modals.taskPlaceholder")} /></label>
          <label>{tr("dashboard:modals.taskWhen")}<input value={customTask.detail} onChange={(e) => setCustomTask((c) => ({ ...c, detail: e.target.value }))} placeholder={tr("dashboard:modals.taskWhenPlaceholder")} /></label>
          <label>Due date<input type="date" value={customTask.dueDate} onChange={(e) => setCustomTask((c) => ({ ...c, dueDate: e.target.value }))} /></label>
          <button
            className="primary-button full-width"
            disabled={!customTask.title.trim() || createTaskMutation.isPending}
            onClick={() => createTaskMutation.mutate({ title: customTask.title.trim(), detail: customTask.detail.trim() || undefined, dueDate: customTask.dueDate })}
          >
            {tr("dashboard:modals.saveReminder")} <Check size={16} />
          </button>
        </Modal>
      )}

      {showExpenseModal && (
        <Modal title={tr("dashboard:modals.addExpenseTitle")} onClose={() => setShowExpenseModal(false)}>
          <label>Category
            <select value={expenseDraft.category} onChange={(e) => setExpenseDraft((c) => ({ ...c, category: e.target.value }))}>
              {EXPENSE_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </label>
          <label>Expense description<input value={expenseDraft.label} onChange={(e) => setExpenseDraft((c) => ({ ...c, label: e.target.value }))} placeholder="e.g. Organic compost bags" /></label>
          <label>{tr("dashboard:modals.expenseAmount")}<input type="number" min="1" value={expenseDraft.amount} onChange={(e) => setExpenseDraft((c) => ({ ...c, amount: e.target.value }))} placeholder="1500" /></label>
          <button
            className="primary-button full-width"
            disabled={!expenseDraft.label.trim() || Number(expenseDraft.amount) <= 0 || addExpenseMutation.isPending}
            onClick={() => addExpenseMutation.mutate({ category: expenseDraft.category, label: expenseDraft.label.trim(), amount: Math.round(Number(expenseDraft.amount)) })}
          >
            {tr("dashboard:modals.saveExpense")} <Check size={16} />
          </button>
        </Modal>
      )}

      {showSaleModal && (
        <Modal title="Log Harvest Sale" onClose={() => setShowSaleModal(false)}>
          <label>Crop<input value={saleDraft.crop} onChange={(e) => setSaleDraft((s) => ({ ...s, crop: e.target.value }))} /></label>
          <label>Quantity (kg)<input type="number" min="1" value={saleDraft.quantityKg} onChange={(e) => setSaleDraft((s) => ({ ...s, quantityKg: e.target.value }))} placeholder="500" /></label>
          <label>Sale Price (₹/quintal)<input type="number" min="1" value={saleDraft.pricePerQuintal} onChange={(e) => setSaleDraft((s) => ({ ...s, pricePerQuintal: e.target.value }))} placeholder="2600" /></label>
          <button
            className="primary-button full-width"
            disabled={Number(saleDraft.quantityKg) <= 0 || Number(saleDraft.pricePerQuintal) <= 0 || addSaleMutation.isPending}
            onClick={() => {
              const qty = Math.round(Number(saleDraft.quantityKg));
              const rate = Math.round(Number(saleDraft.pricePerQuintal));
              addSaleMutation.mutate({ crop: saleDraft.crop.trim() || "Tomato", quantityKg: qty, pricePerQuintal: rate, totalAmount: Math.round((qty / 100) * rate) });
            }}
          >
            Save Sale Revenue <Check size={16} />
          </button>
        </Modal>
      )}

      {showFarmModal && (
        <Modal title="Register Farm" onClose={() => setShowFarmModal(false)}>
          <label>Farm Name<input value={farmDraft.name} onChange={(e) => setFarmDraft((f) => ({ ...f, name: e.target.value }))} placeholder="Green Valley Farm" /></label>
          <label>Village / District<input value={farmDraft.location} onChange={(e) => setFarmDraft((f) => ({ ...f, location: e.target.value }))} placeholder="Kolar, Karnataka" /></label>
          <label>Total Acres<input type="number" step="0.5" min="0.5" value={farmDraft.totalAcres} onChange={(e) => setFarmDraft((f) => ({ ...f, totalAcres: e.target.value }))} /></label>
          <button
            className="primary-button full-width"
            disabled={!farmDraft.name.trim() || !farmDraft.location.trim() || createFarmMutation.isPending}
            onClick={() => createFarmMutation.mutate({ name: farmDraft.name.trim(), location: farmDraft.location.trim(), totalAcres: Number(farmDraft.totalAcres) || 1, soilType: farmDraft.soilType, waterSource: farmDraft.waterSource })}
          >
            Save Farm <Check size={16} />
          </button>
        </Modal>
      )}

      {showPlotModal && (
        <Modal title={editingPlotId ? "Edit Farm Plot" : tr("dashboard:modals.addPlotTitle")} onClose={() => { setShowPlotModal(false); setEditingPlotId(null); }}>
          <label>{tr("dashboard:modals.plotName")}<input value={plotDraft.name} onChange={(e) => setPlotDraft((p) => ({ ...p, name: e.target.value }))} placeholder="Plot C · Chilli" /></label>
          <label>{tr("dashboard:modals.growingCrop")}
            <select value={plotDraft.crop} onChange={(e) => setPlotDraft((p) => ({ ...p, crop: e.target.value }))}>
              {["Tomato", "Ragi", "Maize", "Chilli", "Onion", "Groundnut"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>{tr("dashboard:modals.areaAcres")}<input type="number" step="0.5" min="0.5" value={plotDraft.areaAcres} onChange={(e) => setPlotDraft((p) => ({ ...p, areaAcres: e.target.value }))} /></label>
          <label>Growth Stage
            <select value={plotDraft.growthStage} onChange={(e) => setPlotDraft((p) => ({ ...p, growthStage: e.target.value }))}>
              {cropStages.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
          </label>
          <label>Irrigation Method
            <select value={plotDraft.irrigationMethod} onChange={(e) => setPlotDraft((p) => ({ ...p, irrigationMethod: e.target.value }))}>
              <option value="drip">Drip Irrigation</option>
              <option value="sprinkler">Sprinkler</option>
              <option value="rainfed">Rainfed</option>
            </select>
          </label>
          <button
            className="primary-button full-width"
            disabled={createPlotMutation.isPending || updatePlotMutation.isPending}
            onClick={() => {
              if (editingPlotId) {
                updatePlotMutation.mutate({
                  id: editingPlotId,
                  name: plotDraft.name || "Updated plot",
                  crop: plotDraft.crop,
                  areaAcres: Number(plotDraft.areaAcres) || 1,
                  soilType: plotDraft.soilType,
                  growthStage: plotDraft.growthStage,
                  irrigationMethod: plotDraft.irrigationMethod,
                });
              } else {
                createPlotMutation.mutate({
                  name: plotDraft.name || `Plot · ${plotDraft.crop}`,
                  crop: plotDraft.crop,
                  areaAcres: Number(plotDraft.areaAcres) || 1,
                  soilType: plotDraft.soilType,
                  growthStage: plotDraft.growthStage,
                  irrigationMethod: plotDraft.irrigationMethod,
                  latitude: plotDraft.latitude || undefined,
                  longitude: plotDraft.longitude || undefined,
                });
              }
            }}
          >
            {editingPlotId ? "Update Plot" : tr("dashboard:modals.savePlot")} <Check size={16} />
          </button>
        </Modal>
      )}

      {showManualLocationModal && (
        <Modal title="Set Farm Location" onClose={() => setShowManualLocationModal(false)}>
          <label>Village, Taluk, District<input value={manualLocationDraft} onChange={(e) => setManualLocationDraft(e.target.value)} placeholder="e.g. Doddaballapur, Karnataka" /></label>
          <div className="fm-form-actions" style={{ marginTop: 12 }}>
            <button type="button" className="secondary-button" onClick={() => { void farmLocation.refreshLocation({ force: true }); setShowManualLocationModal(false); }}><RefreshCw size={14} /> Use GPS instead</button>
            <button
              type="button"
              className="primary-button"
              style={{ flex: 1 }}
              disabled={manualLocationDraft.trim().length < 2}
              onClick={() => {
                farmLocation.setManualLocation(manualLocationDraft);
                setShowManualLocationModal(false);
                setDismissLocationBanner(true);
                notify(`Farm location updated to ${manualLocationDraft.trim()}`);
              }}
            >
              <Check size={15} /> Save location
            </button>
          </div>
        </Modal>
      )}

      {showDiagnosisModal && (
        <DiagnosisModal
          plots={plots.map((p) => p.name)}
          image={diagnosisImage}
          setImage={setDiagnosisImage}
          setVisualHints={setDiagnosisVisualHints}
          loading={diagnosisMutation.isPending}
          status={analysisStatus}
          selectedPlot={activePlotName}
          onClose={() => setShowDiagnosisModal(false)}
          onSubmit={(crop, plotName, symptoms, language) => {
            setSelectedPlot(plotName);
            setShowDiagnosisModal(false);
            diagnosisMutation.mutate({ imageDataUrl: diagnosisImage, crop, plotName, symptoms, language, visualHints: diagnosisVisualHints });
          }}
        />
      )}

      {inboxOpen && (
        <AgronomistInbox
          requests={inboxQuery.data ?? []}
          loading={inboxQuery.isLoading}
          onRead={(id) => markInboxReadMutation.mutate({ id })}
          onSubmit={submitInboxRequest}
          onClose={() => setInboxOpen(false)}
        />
      )}

      {toast && <div className="toast"><CheckCircle2 size={17} /> {toast}</div>}
    </div>
  );
}

function FarmerAssistant({
  language,
  setLanguage,
  messages,
  loading,
  escalating,
  onAsk,
  onEscalate,
  onTranscribeAudio,
  onClose,
}: {
  language: AssistantLanguage;
  setLanguage: (language: AssistantLanguage) => void;
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  loading: boolean;
  escalating: boolean;
  onAsk: (question: string) => void;
  onEscalate: (question: string) => void;
  onTranscribeAudio: (audioDataUrl: string) => Promise<string>;
  onClose: () => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  const [question, setQuestion] = useState("");
  const [recording, setRecording] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const lastSpokenCountRef = useRef(0);
  const recognitionRef = useRef<InstanceType<NonNullable<Window["SpeechRecognition"]>> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const languageCode: Record<AssistantLanguage, string> = { English: "en-IN", Kannada: "kn-IN", Hindi: "hi-IN", Telugu: "te-IN", Tamil: "ta-IN" };
  const rawPrompts = t("dashboard:assistant.quickPrompts", { returnObjects: true });
  const quickPrompts = Array.isArray(rawPrompts) ? (rawPrompts as string[]) : [];

  const submit = (overrideQuestion?: string) => {
    const q = (overrideQuestion ?? question).trim();
    if (!q) return;
    onAsk(q);
    if (!overrideQuestion) setQuestion("");
  };

  const speak = (text: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = languageCode[language];
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!autoSpeak) return;
    if (messages.length > lastSpokenCountRef.current) {
      lastSpokenCountRef.current = messages.length;
      const latest = messages[messages.length - 1];
      if (latest?.role === "assistant") speak(latest.text);
    }
  }, [messages.length, autoSpeak]);

  const toggleVoice = async () => {
    if (recording) {
      recognitionRef.current?.stop();
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (Recognition) {
      const recognition = new Recognition();
      recognition.lang = languageCode[language];
      recognition.onresult = (event) => setQuestion(event.results[0]?.[0]?.transcript || "");
      recognition.onend = () => setRecording(false);
      recognitionRef.current = recognition;
      setRecording(true);
      recognition.start();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const reader = new FileReader();
        reader.onloadend = async () => {
          try { setQuestion(await onTranscribeAudio(String(reader.result))); } catch {}
        };
        reader.readAsDataURL(new Blob(chunksRef.current, { type: "audio/webm" }));
      };
      recorderRef.current = recorder;
      setRecording(true);
      recorder.start();
    } catch {}
  };

  useEffect(() => () => { recognitionRef.current?.stop(); recorderRef.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  return (
    <div className="assistant-panel">
      <div className="notification-head">
        <div><span className="eyebrow">{t("dashboard:assistant.eyebrow")}</span><h3>{t("dashboard:assistant.title")}</h3></div>
        <button onClick={onClose} aria-label={t("common:close")}><X size={17} /></button>
      </div>
      <div className="assistant-toolbar">
        <label>{t("dashboard:assistant.replyLanguage")}
          <select value={language} onChange={(e) => { const next = e.target.value as AssistantLanguage; setLanguage(next); void changeAppLanguage(next); }}>
            <option value="English">English</option><option value="Kannada">ಕನ್ನಡ</option><option value="Hindi">हिन्दी</option><option value="Telugu">తెలుగు</option><option value="Tamil">தமிழ்</option>
          </select>
        </label>
        <label className="assistant-autospeak"><input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} /> {t("dashboard:assistant.autoSpeak")}</label>
        <button className="escalate-button" onClick={() => onEscalate(question || messages.at(-1)?.text || "Need agronomist advice")} disabled={escalating}>
          <UsersRound size={13} /> {t("dashboard:assistant.askAgronomist")}
        </button>
      </div>
      <div className="assistant-quick-prompts">
        {quickPrompts.slice(0, 3).map((prompt) => <button key={prompt} type="button" onClick={() => submit(prompt)} disabled={loading}>{prompt}</button>)}
      </div>
      <div className="assistant-messages">
        {messages.length === 0 ? (
          <div className="assistant-empty">{t("dashboard:assistant.emptyPrompt")}</div>
        ) : (
          messages.map((message, index) => (
            <div className={`assistant-message ${message.role}`} key={`${message.role}-${index}`}>
              {message.text}
              {message.role === "assistant" && (
                <button className="speak-button" onClick={() => speak(message.text)} aria-label={t("dashboard:assistant.readAloud")}><Volume2 size={13} /></button>
              )}
            </div>
          ))
        )}
        {loading && <div className="assistant-message assistant">{t("dashboard:assistant.thinking")}</div>}
      </div>
      <div className="assistant-input">
        <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} placeholder={recording ? t("dashboard:assistant.listening") : t("dashboard:assistant.placeholder", { language })} />
        <button className={`voice-button ${recording ? "recording" : ""}`} onClick={toggleVoice}>●</button>
        <button onClick={() => submit()} disabled={loading || !question.trim()}><ArrowUpRight size={16} /></button>
      </div>
    </div>
  );
}

function AgronomistInbox({
  requests,
  loading,
  onRead,
  onSubmit,
  onClose,
}: {
  requests: Array<{ id: number; crop: string; farmerNote: string | null; agronomistReply: string | null; status: string; updatedAt: Date | string; readAt: Date | string | null }>;
  loading: boolean;
  onRead: (id: number) => void;
  onSubmit: (question: string, crop: string, imageDataUrl?: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(["community", "common"]);
  const [question, setQuestion] = useState("");
  const [crop, setCrop] = useState("Tomato");
  const [photo, setPhoto] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const choosePhoto = (file?: File) => {
    if (!file || !file.type.match(/^image\/(jpeg|png|webp)$/) || file.size > 8 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };
  return (
    <div className="inbox-backdrop">
      <section className="inbox-panel">
        <div className="notification-head"><div><span className="eyebrow">{t("community:inbox.humanSupport")}</span><h3>{t("community:inbox.pageTitle")}</h3></div><button onClick={onClose} aria-label={t("common:close")}><X size={17} /></button></div>
        <div className="inbox-composer">
          <select value={crop} onChange={(e) => setCrop(e.target.value)}><option value="Tomato">Tomato</option><option value="Ragi">Ragi</option><option value="Maize">Maize</option><option value="Chilli">Chilli</option></select>
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("community:inbox.placeholder")} rows={3} />
          <div className="inbox-compose-actions">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => choosePhoto(e.target.files?.[0])} />
            <button className={`attach-photo-button ${photo ? "attached" : ""}`} onClick={() => fileRef.current?.click()}><Camera size={14} /> {photo ? t("community:inbox.photoAttached") : t("community:inbox.attachPhoto")}</button>
            <button className="primary-button" disabled={!question.trim()} onClick={() => { onSubmit(question.trim(), crop, photo || undefined); setQuestion(""); setPhoto(""); }}>{t("community:inbox.sendToAgronomist")}</button>
          </div>
        </div>
        {loading ? (
          <div className="inbox-empty"><RefreshCw size={18} className="spin" /> {t("community:inbox.loading")}</div>
        ) : requests.length === 0 ? (
          <div className="inbox-empty"><Inbox size={24} /><strong>{t("community:inbox.emptyTitle")}</strong></div>
        ) : (
          <div className="inbox-list">
            {requests.map((r) => (
              <article className={`inbox-item ${r.agronomistReply && !r.readAt ? "unread" : ""}`} key={r.id}>
                <div className="inbox-item-top"><span className="inbox-crop"><Wheat size={13} /> {r.crop}</span><small>{formatDate(r.updatedAt, i18n.language, { day: "2-digit", month: "short" })}</small></div>
                <strong>{r.agronomistReply ? t("community:inbox.responseTitle") : t("community:inbox.sentTitle")}</strong>
                <p>{r.agronomistReply || r.farmerNote || t("community:inbox.waitingReply")}</p>
                <div className="inbox-item-footer">
                  <span className={`inbox-status ${r.status}`}>{r.agronomistReply ? t("community:inbox.answered") : r.status}</span>
                  {r.agronomistReply && !r.readAt && <button onClick={() => onRead(r.id)}>{t("community:inbox.markRead")}</button>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function NotificationCenter({
  items,
  rainProbability,
  temperature,
  onMarkAll,
  onOpenAll,
  onClose,
}: {
  items: Array<Record<string, unknown>>;
  rainProbability: number;
  temperature: number;
  onMarkAll: () => void;
  onOpenAll: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["notifications", "common"]);
  return (
    <div className="notification-center">
      <div className="notification-head">
        <div><span className="eyebrow">{t("notifications:centerEyebrow")}</span><h3>{t("notifications:centerTitle")}</h3></div>
        <button onClick={onClose} aria-label={t("common:close")}><X size={17} /></button>
      </div>
      {items.slice(0, 4).map((n) => (
        <div key={String(n.id)} className={`notification-item ${n.severity === "critical" ? "severe-alert" : "irrigation-alert"}`}>
          <span className="notification-icon"><Bell size={15} /></span>
          <div><strong>{String(n.title)}</strong><p>{String(n.message)}</p></div>
        </div>
      ))}
      <div className="notification-item weather-alert">
        <span className="notification-icon"><CloudRain size={15} /></span>
        <div><strong>Live Weather</strong><p>{temperature}°C · {rainProbability}% rain forecast</p></div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button className="ghost-btn small-btn" style={{ flex: 1 }} onClick={onMarkAll}>Mark all seen</button>
        <button className="primary-btn small-btn" style={{ flex: 1 }} onClick={onOpenAll}>Open Center</button>
      </div>
    </div>
  );
}

function ThresholdSettings({
  crop,
  stage,
  thresholds,
  presets,
  setCrop,
  setStage,
  onChange,
  onApplyPreset,
  onClose,
}: {
  crop: CropName;
  stage: CropStage;
  thresholds: Thresholds;
  presets: typeof thresholdPresets;
  setCrop: (crop: CropName) => void;
  setStage: (stage: CropStage) => void;
  onChange: (value: number) => void;
  onApplyPreset: (preset: (typeof thresholdPresets)[number]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <div className="settings-backdrop">
      <section className="settings-panel">
        <div className="notification-head"><div><span className="eyebrow">{t("settings:thresholds.eyebrow")}</span><h3>{t("settings:thresholds.title")}</h3></div><button onClick={onClose} aria-label={t("common:close")}><X size={17} /></button></div>
        <div className="preset-list">
          {presets.map((preset) => (
            <button className="preset-card" key={preset.name} onClick={() => { onApplyPreset(preset); setCrop(preset.crop); }}>
              <strong>{preset.name}</strong><small>{preset.summary}</small>
            </button>
          ))}
        </div>
        <label>{t("common:crop")}<select value={crop} onChange={(e) => setCrop(e.target.value as CropName)}><option value="Tomato">Tomato</option><option value="Ragi">Ragi</option></select></label>
        <label>{t("settings:thresholds.growthStage")}<select value={stage} onChange={(e) => setStage(e.target.value as CropStage)}>{cropStages.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        <label>{t("settings:thresholds.minThreshold")} <strong>{thresholds[crop][stage]}%</strong><input type="range" min="20" max="70" value={thresholds[crop][stage]} onChange={(e) => onChange(Number(e.target.value))} /></label>
        <button className="primary-button full-width" onClick={onClose}>{t("settings:thresholds.saveThreshold")}</button>
      </section>
    </div>
  );
}

function PrintableIrrigationReport({ plot, crop, stage, moisture, threshold, recommendation, temperature, rainProbability }: { plot: string; crop: CropName; stage: CropStage; moisture: number; threshold: number; recommendation: { status: string; title: string; detail: string }; temperature: number; rainProbability: number }) {
  const { t, i18n } = useTranslation(["reports", "navigation"]);
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 80);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <article className="print-report">
      <div className="print-brand"><Sprout size={24} /><strong>{t("navigation:brandName")}</strong></div>
      <h1>{plot}</h1>
      <p>{t("reports:printable.generated", { date: formatDate(new Date(), i18n.language) })}</p>
      <div className="print-grid">
        <div><small>Crop &amp; Stage</small><strong>{crop} · {stage}</strong></div>
        <div><small>Soil Moisture</small><strong>{moisture}%</strong></div>
        <div><small>Trigger Threshold</small><strong>{threshold}%</strong></div>
        <div><small>Weather</small><strong>{temperature}° · {rainProbability}% rain</strong></div>
      </div>
      <div className="print-recommendation"><strong>{recommendation.status}</strong><h2>{recommendation.title}</h2><p>{recommendation.detail}</p></div>
    </article>
  );
}

function OverlayInsight({ name, detail, tone }: { name: string; detail: string; tone: string }) {
  return <div className={`overlay-insight ${tone}`}><span className="overlay-swatch" /><div><strong>{name}</strong><small>{detail}</small></div><span className="insight-live">LIVE</span></div>;
}

function MetricCard({ icon: Icon, label, value, note, trend, tone }: { icon: typeof Activity; label: string; value: string; note: string; trend: string; tone: string }) {
  return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={19} /></div><span>{label}</span><strong>{value}</strong><small className={trend === "up" ? "positive" : "muted-text"}>{trend === "up" && <ArrowUpRight size={13} />}{note}</small></div>;
}

function FeaturePage({ eyebrow, title, description, icon: Icon, tone, fullWidth = false, children }: { eyebrow: string; title: string; description: string; icon: typeof Activity; tone: string; fullWidth?: boolean; children: React.ReactNode }) {
  return (
    <>
      <section className="feature-intro">
        <div className={`feature-icon ${tone}`}><Icon size={24} /></div>
        <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      </section>
      <div className={`feature-content${fullWidth ? " feature-content-wide" : ""}`}>{children}</div>
    </>
  );
}

function DiagnosisHistory({ items, loading }: { items: Array<{ id: number; crop: string; likelyCondition: string; confidence: number; severity: string; needsAgronomist: number; createdAt: Date | string }>; loading: boolean }) {
  const { t, i18n } = useTranslation(["crop"]);
  if (loading) return <div className="skeleton-pulse" style={{ height: 110 }} />;
  if (items.length === 0) return <div className="history-empty"><ScanLine size={21} /><strong>{t("crop:diagnose.emptyTitle")}</strong><span>{t("crop:diagnose.emptySub")}</span></div>;
  return (
    <div className="history-list">
      {items.map((item) => {
        const needsReview = item.needsAgronomist === 1;
        return (
          <div className="history-item" key={item.id}>
            <div className={`history-marker ${needsReview ? "review" : item.severity === "high" ? "high" : "healthy"}`}><ScanLine size={14} /></div>
            <div className="history-main">
              <div className="history-meta">
                <span>{formatDate(item.createdAt, i18n.language)}</span><span>·</span><span>{item.crop}</span>
                <span className={`history-status ${needsReview ? "review" : item.severity === "high" ? "risk" : "ok"}`}>{needsReview ? t("crop:diagnose.needsReview") : item.severity}</span>
              </div>
              <strong>{item.likelyCondition}</strong>
              <p>{Math.round(item.confidence)}% · {item.severity}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function processCropLeafFile(
  file: File | undefined,
  setImage: (value: string) => void,
  setVisualHints?: (hints: { greenPct: number; yellowPct: number; brownSpotPct: number }) => void,
  onDone?: (compressedName: string) => void,
): boolean {
  if (!file || !file.type.match(/^image\/(jpeg|png|webp)$/)) return false;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const MAX = 1200;
      let width = img.width;
      let height = img.height;
      if (width > height && width > MAX) { height = Math.round((height * MAX) / width); width = MAX; }
      else if (height > MAX) { width = Math.round((width * MAX) / height); height = MAX; }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        setImage(canvas.toDataURL("image/jpeg", 0.75));
        const compressedName = `${file.name.replace(/\.[^/.]+$/, "")}.jpg`;
        try {
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 64;
          const sctx = sample.getContext("2d");
          if (sctx && setVisualHints) {
            sctx.drawImage(img, 0, 0, 64, 64);
            const px = sctx.getImageData(0, 0, 64, 64).data;
            let green = 0, yellow = 0, brown = 0;
            for (let i = 0; i < px.length; i += 4) {
              const r = px[i]!, g = px[i + 1]!, b = px[i + 2]!;
              if (g > r + 12 && g > b + 12) green++;
              else if (r > 140 && g > 130 && b < 95) yellow++;
              else if (r > 65 && r < 145 && g < 105 && b < 85 && r > g) brown++;
            }
            setVisualHints({
              greenPct: Math.round((green / 4096) * 100),
              yellowPct: Math.round((yellow / 4096) * 100),
              brownSpotPct: Math.round((brown / 4096) * 100),
            });
          }
        } catch {}
        onDone?.(compressedName);
      }
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
  return true;
}

function DiagnosisModal({
  plots,
  image,
  setImage,
  setVisualHints,
  loading,
  status,
  selectedPlot,
  onClose,
  onSubmit,
}: {
  plots: string[];
  image: string;
  setImage: (value: string) => void;
  setVisualHints?: (hints: { greenPct: number; yellowPct: number; brownSpotPct: number }) => void;
  loading: boolean;
  status: string;
  selectedPlot: string;
  onClose: () => void;
  onSubmit: (crop: string, plotName: string, symptoms: string, language: AssistantLanguage) => void;
}) {
  const { t, i18n } = useTranslation(["crop", "common"]);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState("Tomato");
  const [plotName, setPlotName] = useState(selectedPlot);
  const [symptoms, setSymptoms] = useState("");
  const [language, setLanguage] = useState<AssistantLanguage>(LANG_CODE_TO_NAME[normalizeLangCode(i18n.language)]);
  const [fileName, setFileName] = useState("");

  const handleFile = (file?: File) => {
    processCropLeafFile(file, setImage, setVisualHints, setFileName);
  };

  const plotChoices = plots.length ? plots : ["Plot A · Tomato", "Plot B · Ragi"];
  return (
    <Modal title={loading ? t("crop:diagnose.modalLoadingTitle") : "AI Crop Doctor · Upload or Capture Photo"} onClose={onClose}>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      <input ref={cameraInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      {loading ? (
        <div className="analysis-progress"><div className="analysis-orbit"><ScanLine size={28} /></div><strong>{status}</strong></div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}><Upload size={15} /> Choose File</button>
            <button type="button" className="secondary-button" onClick={() => cameraInput.current?.click()}><Camera size={15} /> Camera Capture</button>
          </div>
          {image && (
            <div style={{ marginBottom: 10, borderRadius: 12, overflow: "hidden", border: "1px solid var(--border)" }}>
              <img src={image} alt="Crop sample preview" style={{ width: "100%", maxHeight: 160, objectFit: "cover", display: "block" }} />
              <div style={{ padding: "6px 10px", fontSize: 11, color: "var(--muted-foreground)" }}>{fileName || "Ready for inspection"}</div>
            </div>
          )}
          <label>{t("crop:diagnose.cropPlot")}<select value={plotName} onChange={(e) => setPlotName(e.target.value)}>{plotChoices.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label>{t("common:crop")}<select value={crop} onChange={(e) => setCrop(e.target.value)}>{["Tomato", "Ragi", "Maize", "Chilli", "Onion", "Rice"].map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>{t("crop:diagnose.whatNotice")}<textarea value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder={t("crop:diagnose.symptomsPlaceholder")} rows={3} /></label>
          <label>{t("crop:diagnose.resultLanguage")}
            <select value={language} onChange={(e) => setLanguage(e.target.value as AssistantLanguage)}>
              <option value="English">English</option><option value="Kannada">ಕನ್ನಡ</option><option value="Hindi">हिन्दी</option><option value="Telugu">తెలుగు</option><option value="Tamil">தமிழ்</option>
            </select>
          </label>
          <button className="primary-button full-width" disabled={!image} onClick={() => onSubmit(crop, plotName, symptoms, language)}>{t("crop:diagnose.sendForCheck")}</button>
        </>
      )}
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = prevOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [onClose]);

  const content = (
    <div className="modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header"><h3>{title}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
        {children}
      </div>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
