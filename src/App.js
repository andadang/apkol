import React, { useState, useMemo, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  addDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  getDocs,
} from "firebase/firestore";
import {
  Search,
  Filter,
  TrendingUp,
  Users,
  Eye,
  ThumbsUp,
  Plus,
  Trash2,
  Settings,
  DownloadCloud,
  Loader,
  XCircle,
  Video,
  Smartphone,
  Key,
  ArrowDownWideNarrow,
  Check,
  Flame,
  PlayCircle,
  BookOpen,
  LayoutGrid,
  Scale,
  GitCompare,
  Crown,
  CheckSquare,
  Square,
  Wifi,
  WifiOff,
  Sparkles,
  Bot,
  AlertTriangle,
  ExternalLink,
  Quote,
  BarChart3,
  Battery,
  Zap,
} from "lucide-react";

// --- 配置區 ---
// 注意：此為預設 Key，若額度用盡請在介面中更換
const DEFAULT_API_KEY_FALLBACK = "AIzaSyAuu2ePnyRUniT2CN0AAyOroTOdTPuy4Qw";

const appId = typeof __app_id !== "undefined" ? __app_id : "default-app-id";
// 修正變數名稱：將 __firebaseConfig 改為 __firebase_config
const firebaseConfig =
  typeof __firebase_config !== "undefined" ? JSON.parse(__firebase_config) : {};
const initialAuthToken =
  typeof __initial_auth_token !== "undefined" ? __initial_auth_token : null;
const COLLECTION_PATH = `artifacts/${appId}/public/data/youtuber_list`;
// --- END 配置區 ---

// --- Firebase 初始化 ---
let db = null;
let auth = null;
if (Object.keys(firebaseConfig).length > 0) {
  try {
    const authApp = initializeApp(firebaseConfig);
    db = getFirestore(authApp);
    auth = getAuth(authApp);
  } catch (e) {
    console.warn("Firebase 初始化跳過:", e);
  }
}

const CATEGORIES = [
  "全部",
  "娛樂休閒",
  "生活日常",
  "影視解說",
  "旅遊行腳",
  "美食料理",
  "美妝時尚",
  "寵物萌獸",
  "科技評測",
  "知識科普",
  "時事評論",
  "財經投資",
  "健身運動",
  "攝影剪輯",
  "電玩實況",
  "音樂創作",
];

// --- 輔助函式區 (定義在元件外以保持穩定) ---

const ensureProtocol = (url) => {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  return `https://${url}`;
};

const cleanAiResponse = (text) => {
  if (typeof text !== "string") return "";
  return text
    .replace(/\*\*/g, "")
    .replace(/#{1,6}\s?/g, "")
    .replace(/`/g, "")
    .replace(/\[(.*?)\]/g, "$1")
    .replace(/^\s*[\-\*]\s+/gm, "• ")
    .trim();
};

const parseDurationToSeconds = (duration) => {
  if (!duration) return 0;
  const match = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1]) || 0;
  const minutes = parseInt(match[2]) || 0;
  const seconds = parseInt(match[3]) || 0;
  return hours * 3600 + minutes * 60 + seconds;
};

const extractVideoId = (url) => {
  const regExp =
    /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/;
  const match = url.match(regExp);
  if (!match) {
    const shortsMatch = url.match(/youtube\.com\/shorts\/([^#&?]*)/);
    return shortsMatch && shortsMatch[1].length === 11 ? shortsMatch[1] : false;
  }
  return match && match[7].length === 11 ? match[7] : false;
};

// --- Quota Tracker Helper Functions (非 React Hook) ---

const DAILY_LIMIT = 10000;

const initializeQuota = () => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const stored = JSON.parse(localStorage.getItem("yt_api_usage") || "{}");

    if (stored.date !== today) {
      // 隔天自動重置
      localStorage.setItem(
        "yt_api_usage",
        JSON.stringify({ date: today, used: 0 })
      );
      return 0;
    } else {
      // 讀取當日餘額
      return stored.used || 0;
    }
  } catch (e) {
    console.error("Quota init error", e);
    return 0;
  }
};

const updateQuota = (cost) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const stored = JSON.parse(localStorage.getItem("yt_api_usage") || "{}");
    const currentUsed = stored.date === today ? stored.used || 0 : 0;
    const newUsed = currentUsed + cost;

    localStorage.setItem(
      "yt_api_usage",
      JSON.stringify({ date: today, used: newUsed })
    );
    return newUsed;
  } catch (e) {
    console.error("Quota update error", e);
    return cost;
  }
};

// --- 主元件 ---
const App = () => {
  // 1. 基礎 Hooks (點數追蹤邏輯已移入此處)
  const [usedQuota, setUsedQuota] = useState(initializeQuota); // 第一次渲染時讀取 local storage

  // 自動修復樣式
  useEffect(() => {
    const existingScript = document.querySelector(
      'script[src="https://cdn.tailwindcss.com"]'
    );
    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://cdn.tailwindcss.com";
      document.head.appendChild(script);
    }
  }, []);

  const isCloudMode = !!db;

  // Data State
  const [youtubers, setYoutubers] = useState(() => {
    if (!isCloudMode) {
      try {
        const saved = localStorage.getItem("yt_filter_data");
        return saved ? JSON.parse(saved) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // API Keys
  const [youtubeApiKey, setYoutubeApiKey] = useState(
    () => localStorage.getItem("youtube_api_key") || DEFAULT_API_KEY_FALLBACK
  );
  const [geminiApiKey, setGeminiApiKey] = useState(
    () =>
      localStorage.getItem("gemini_api_key") ||
      "AIzaSyCswt3aPGFLLTUd3Wggil3JFNRDOkhvfMs"
  );

  // UI States
  const [filterCategory, setFilterCategory] = useState("全部");
  const [filterType, setFilterType] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("score");

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Functional States
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isApiLoading, setIsApiLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [addMode, setAddMode] = useState("auto");
  const [searchResults, setSearchResults] = useState([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoAnalysis, setVideoAnalysis] = useState(null);

  // AI States
  const [aiAnalyses, setAiAnalyses] = useState({});
  const [isAiGenerating, setIsAiGenerating] = useState({});
  const [compareAiResult, setCompareAiResult] = useState("");
  const [isCompareAiGenerating, setIsCompareAiGenerating] = useState(false);

  const [newChannel, setNewChannel] = useState({
    type: "channel",
    name: "",
    category: "娛樂休閒",
    subs: "",
    videoViews: "",
    videoInteractions: "",
    shortsViews: "",
    shortsInteractions: "",
    handleOrId: "",
    thumbnail: "",
    channelId: "",
    singleVideoId: "",
    singleVideoTitle: "",
    singleVideoThumbnail: "",
    singleVideoViews: 0,
    singleVideoInteractions: 0,
    singleVideoPublishedAt: "",
  });

  // Quota helper function (使用 setUsedQuota 更新狀態)
  const addQuotaAndSetState = (cost) => {
    const newUsed = updateQuota(cost);
    setUsedQuota(newUsed);
  };
  const remainingQuota = DAILY_LIMIT - usedQuota;
  // --- Helpers ---

  // 新增：處理 Quota Exceeded 錯誤並強制歸零本地計數器
  const handleQuotaError = (errMsg) => {
    // 確保將本地儲存的點數歸零
    localStorage.setItem(
      "yt_api_usage",
      JSON.stringify({
        date: new Date().toISOString().split("T")[0],
        used: DAILY_LIMIT,
      })
    );
    setUsedQuota(DAILY_LIMIT); // 強制更新狀態到已滿

    setApiError(
      "⚠️ 系統免費額度已用完 (Quota Exceeded)。\n請點擊右下角「設定」，輸入您自己的 YouTube API Key 即可恢復使用。"
    );
  };

  const safeSetApiError = (err) => {
    let msg = "發生未知錯誤";
    if (typeof err === "string") msg = err;
    else if (err instanceof Error) msg = err.message;
    else if (err && typeof err === "object" && err.message) msg = err.message;

    // 清理 HTML 標籤
    const cleanMsg = msg.replace(/<[^>]*>/g, "");

    if (cleanMsg.toLowerCase().includes("quota") || cleanMsg.includes("403")) {
      handleQuotaError(cleanMsg);
    } else {
      setApiError(cleanMsg);
    }
  };

  const handleGoHome = () => {
    setSearchTerm("");
    setFilterCategory("全部");
    setFilterType("all");
    setSelectedIds([]);
    setShowAddModal(false);
    setShowApiKeyModal(false);
    setShowManualModal(false);
    setShowCompareModal(false);
    setShowDeleteConfirm(false);
    setShowClearAllConfirm(false);
    setAddMode("auto");
    setSearchResults([]);
    setVideoAnalysis(null);
    setVideoUrl("");
    setCompareAiResult("");
  };

  // 專門處理點擊說明書的函式
  const handleShowManual = (e) => {
    e.stopPropagation();
    setShowManualModal(true);
  };

  // --- Effects ---

  useEffect(() => {
    localStorage.setItem("youtube_api_key", youtubeApiKey);
    localStorage.setItem("gemini_api_key", geminiApiKey);
  }, [youtubeApiKey, geminiApiKey]);

  useEffect(() => {
    if (!isCloudMode) {
      localStorage.setItem("yt_filter_data", JSON.stringify(youtubers));
      setIsAuthReady(true);
    }
  }, [youtubers, isCloudMode]);

  useEffect(() => {
    if (!isCloudMode || !auth) return;
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) setIsAuthReady(true);
      else {
        const signInAsync = async () => {
          try {
            if (initialAuthToken)
              await signInWithCustomToken(auth, initialAuthToken);
            else await signInAnonymously(auth);
          } catch (error) {
            console.error("Auth failed:", error);
          }
          setIsAuthReady(true);
        };
        signInAsync();
      }
    });
    return () => unsubscribeAuth();
  }, [isCloudMode]);

  useEffect(() => {
    if (!isCloudMode || !isAuthReady || !db) return;
    const q = query(collection(db, COLLECTION_PATH));
    const unsubscribeSnapshot = onSnapshot(
      q,
      (snapshot) => {
        const data = [];
        snapshot.forEach((doc) => data.push({ ...doc.data(), id: doc.id }));
        setYoutubers(data);
      },
      (error) => console.error("Firestore error:", error)
    );
    return () => unsubscribeSnapshot();
  }, [isCloudMode, isAuthReady]);

  // --- AI Functions ---

  const generateAiAnalysis = async (item) => {
    if (!geminiApiKey) {
      safeSetApiError("請先設定 Gemini API Key");
      setShowApiKeyModal(true);
      return;
    }

    setIsAiGenerating((prev) => ({ ...prev, [item.id]: true }));

    try {
      // --- AI Prompt 調整：要求標籤與分析 ---
      const prompt = `
        請擔任專業的網紅行銷顧問，針對以下 YouTube 頻道或影片數據進行深入的綜合分析（150字以內）。
        
        目標：判斷其商業價值與合作潛力。
        請務必利用 Google 搜尋，查詢該頻道的「網路聲量」，包含 Dcard、PTT 評價、近期新聞或是否有爭議事件。
        
        資料如下：
        - 名稱：${item.name}
        - 類型：${item.type === "video" ? "單支影片" : "頻道整體"}
        - 訂閱數：${item.subs}
        - 觀看數：${item.displayViews}
        - 互動率：${item.displayEngageRate}%
        - 評分狀態：${item.statusText}
        
        請以 JSON 格式回傳，包含兩個 key：
        1. "analysis": 一段完整的分析文字，需包含【流量體質】、【網路聲量】、【合作建議】三點 (純文字，不要使用 Markdown)。
        2. "sentiment_tag": 根據網路聲量，判斷整體傾向為 '正面' 或 '負面' 或 '中立'。
        
        範例 JSON: {"analysis": "...", "sentiment_tag": "正面"}
      `;
      // --- END AI Prompt 調整 ---

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${geminiApiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            safetySettings: [
              { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
              {
                category: "HARM_CATEGORY_HATE_SPEECH",
                threshold: "BLOCK_NONE",
              },
              {
                category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                threshold: "BLOCK_NONE",
              },
              {
                category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                threshold: "BLOCK_NONE",
              },
            ],
          }),
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          `API Error: ${response.status} - ${
            errData.error?.message || "Unknown error"
          }`
        );
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (text) {
        try {
          // 修復：改為從第一個 { 開始到最後一個 } 結束來解析 JSON
          // 增強魯棒性，處理模型在 JSON 前後輸出雜訊的問題
          // 使用貪婪匹配确保抓取到最外层的大括号
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          const jsonStr = jsonMatch ? jsonMatch[0] : text;

          // 如果沒有提取到 JSON 或是提取到的 JSON 只是部分，嘗試解析
          const jsonResult = JSON.parse(jsonStr);

          const tag = jsonResult.sentiment_tag?.toLowerCase().includes("負面")
            ? "negative"
            : jsonResult.sentiment_tag?.toLowerCase().includes("正面")
            ? "positive"
            : "neutral";

          // 更新數據到 Firestore/LocalStorage
          const updatedItem = {
            ...item,
            sentiment_tag: tag, // 將標籤存入 item
          };

          if (isCloudMode) {
            setYoutubers((prev) =>
              prev.map((y) => (y.id === item.id ? updatedItem : y))
            );
          } else {
            setYoutubers((prev) =>
              prev.map((y) => (y.id === item.id ? updatedItem : y))
            );
          }

          // 立即更新前端 AI 分析顯示
          setAiAnalyses((prev) => ({
            ...prev,
            [item.id]: { analysis: jsonResult.analysis, sentiment_tag: tag },
          }));
        } catch (e) {
          // 容忍錯誤：如果 JSON 解析失敗，將整個文本作為 analysis，tag 設為 neutral
          setAiAnalyses((prev) => ({
            ...prev,
            [item.id]: { analysis: text, sentiment_tag: "neutral" },
          }));
          console.error("AI Response Parse Error:", e);
        }
      } else {
        throw new Error("No content generated");
      }
    } catch (error) {
      console.warn("AI Generation failed:", error.message);
      setAiAnalyses((prev) => ({
        ...prev,
        [item.id]: {
          analysis: `分析失敗: ${error.message || "未知錯誤"}`,
          sentiment_tag: "negative",
        },
      }));
    } finally {
      setIsAiGenerating((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const generateCompareAiAnalysis = async (selectedItems) => {
    if (!geminiApiKey) {
      safeSetApiError("請先設定 Gemini API Key");
      setShowApiKeyModal(true);
      return;
    }
    setIsCompareAiGenerating(true);
    setCompareAiResult("");

    try {
      // 构建 AI 比较 prompt
      let comparisonText = selectedItems
        .map((item, index) => {
          return `【選手 ${String.fromCharCode(65 + index)}】${item.name} (${
            item.type === "video" ? "單片" : "頻道"
          }) - 訂閱：${item.subs} / 觀看：${item.displayViews} / 互動：${
            item.displayEngageRate
          }%`;
        })
        .join("\n");

      const prompt = `
        請擔任行銷總監，針對以下 ${selectedItems.length} 位選手進行一場「網紅數據 PK 賽」，並特別加入「網路聲量」作為關鍵評判標準（250字以內）。
        
        ${comparisonText}

        請利用 Google 搜尋功能，查詢這些選手近期的網路討論度。
        直接輸出三段純文字：數據對比、網路聲量分析、最終投放建議。
      `;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${geminiApiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            safetySettings: [
              { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
              {
                category: "HARM_CATEGORY_HATE_SPEECH",
                threshold: "BLOCK_NONE",
              },
              {
                category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                threshold: "BLOCK_NONE",
              },
              {
                category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                threshold: "BLOCK_NONE",
              },
            ],
          }),
        }
      );

      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text && typeof text === "string") setCompareAiResult(text);
      else throw new Error("No content generated");
    } catch (error) {
      console.warn("AI Compare failed:", error.message);
      safeSetApiError(`AI 分析失敗: ${error.message}`);
    } finally {
      setIsCompareAiGenerating(false);
    }
  };

  // 4. Data Logic
  const analyzeData = (item) => {
    const videoVsRatio =
      item.subs > 0 ? (item.videoViews / item.subs) * 100 : 0;
    const videoEngageRate =
      item.videoViews > 0
        ? (item.videoInteractions / item.videoViews) * 100
        : 0;
    const shortsVsRatio =
      item.subs > 0 ? (item.shortsViews / item.subs) * 100 : 0;
    const shortsEngageRate =
      item.shortsViews > 0
        ? (item.shortsInteractions / item.shortsViews) * 100
        : 0;

    let mainViews = item.videoViews;
    let mainInteractions = item.videoInteractions;
    let mainEngageRate = videoEngageRate;
    let performanceMultiplier = 1;

    if (item.type === "video") {
      mainViews = item.singleVideoViews;
      mainInteractions = item.singleVideoInteractions;
      mainEngageRate = mainViews > 0 ? (mainInteractions / mainViews) * 100 : 0;
      performanceMultiplier =
        item.videoViews > 0 ? mainViews / item.videoViews : 1;
    }

    let totalScore = 0;
    // 修復綜合評分邏輯：權重給予訂閱數和觀看數較低，互動率和流量真實度較高
    // Math.log10(views) 提升到 10 的乘數，防止小頻道的分數過度膨脹。
    const safeSubs = item.subs > 0 ? Math.log10(item.subs) : 0; // 訂閱數影響力
    const safeViews = item.videoViews > 0 ? Math.log10(item.videoViews) : 0; // 長片流量影響力

    if (item.type === "video") {
      // 影片分析模式下，只看單片爆發力
      totalScore =
        Math.log10(mainViews || 1) * 3 + mainEngageRate * 15 + safeSubs * 1;
    } else {
      // 頻道分析模式下，注重長片互動率和 Shorts 爆發力
      totalScore =
        safeSubs * 2 +
        safeViews * 3 +
        videoEngageRate * 20 + // 長片互動率是關鍵，權重最高
        shortsEngageRate * 10;
    }
    // 總分：確保最終分數在 100 - 300 區間，便於閱讀

    let status = "normal";
    let statusText = "表現持平";
    let statusColor = "text-gray-500 bg-gray-100";

    if (item.type === "video") {
      if (performanceMultiplier > 3) {
        status = "viral";
        statusText = "🔥 爆款影片";
        statusColor = "text-red-600 bg-red-100 border-red-200";
      } else if (mainEngageRate > 8) {
        status = "high_engage";
        statusText = "💬 熱議話題";
        statusColor = "text-blue-600 bg-blue-100 border-blue-200";
      } else if (performanceMultiplier < 0.5) {
        status = "low_perform";
        statusText = "📉 低於平均";
        statusColor = "text-slate-500 bg-slate-200 border-slate-300";
      } else {
        status = "good";
        statusText = "✅ 穩定發揮";
        statusColor = "text-green-600 bg-green-100 border-green-200";
      }
    } else {
      if (mainEngageRate > 6) {
        status = "high_engage";
        statusText = "💬 互動極佳";
        statusColor = "text-blue-600 bg-blue-100 border-blue-200";
      } else if (videoVsRatio > 30) {
        status = "hot";
        statusText = "🔥 鐵粉高黏著";
        statusColor = "text-red-600 bg-red-100 border-red-200";
      } else if (shortsVsRatio > 100) {
        status = "shorts_hot";
        statusText = "📱 Shorts 爆紅";
        statusColor = "text-purple-600 bg-purple-100 border-purple-200";
      } else if (videoVsRatio > 10) {
        status = "good";
        statusText = "✅ 穩定輸出";
        statusColor = "text-green-600 bg-green-100 border-green-200";
      } else if (videoVsRatio < 3) {
        status = "warning";
        statusText = "⚠️ 流量警訊";
        statusColor = "text-orange-600 bg-orange-100 border-orange-200";
      }
    }

    return {
      ...item,
      displayViews: mainViews,
      displayInteractions: mainInteractions,
      displayEngageRate: mainEngageRate.toFixed(2),
      performanceMultiplier: performanceMultiplier.toFixed(1),
      score: totalScore,
      status,
      statusText,
      statusColor,
      videoEngageRate: videoEngageRate.toFixed(2),
      shortsEngageRate: shortsEngageRate.toFixed(2),
    };
  };

  const searchChannels = async () => {
    if (!youtubeApiKey) {
      setShowApiKeyModal(true);
      return;
    }
    if (!newChannel.handleOrId) {
      safeSetApiError("請輸入頻道名稱關鍵字");
      return;
    }
    setIsApiLoading(true);
    setApiError("");
    setSearchResults([]);
    try {
      addQuotaAndSetState(100);
      const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(
        newChannel.handleOrId
      )}&key=${youtubeApiKey}&maxResults=5`;
      const searchRes = await fetch(searchUrl);

      if (!searchRes.ok) {
        const errorData = await searchRes.json().catch(() => ({}));
        throw new Error(
          errorData.error?.message || `API Error: ${searchRes.status}`
        );
      }

      const searchData = await searchRes.json();
      if (!searchData.items || searchData.items.length === 0) {
        setApiError("找不到符合的頻道，請嘗試其他關鍵字");
        return;
      }
      setSearchResults(searchData.items);
    } catch (err) {
      console.warn(err.message);
      safeSetApiError(err);
    } finally {
      setIsApiLoading(false);
    }
  };

  const analyzeVideoUrl = async () => {
    if (!youtubeApiKey) {
      setShowApiKeyModal(true);
      return;
    }
    if (!videoUrl) {
      safeSetApiError("請輸入 YouTube 影片網址");
      return;
    }
    const videoId = extractVideoId(videoUrl);
    if (!videoId) {
      safeSetApiError("無效的 YouTube 網址");
      return;
    }
    setIsApiLoading(true);
    setApiError("");
    setVideoAnalysis(null);
    try {
      addQuotaAndSetState(1);
      const videoUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoId}&key=${youtubeApiKey}`;
      const videoRes = await fetch(videoUrl);
      if (!videoRes.ok) {
        const errorData = await videoRes.json().catch(() => ({}));
        throw new Error(
          errorData.error?.message || `Video API Error: ${videoRes.status}`
        );
      }
      const videoData = await videoRes.json();

      if (!videoData.items || videoData.items.length === 0) {
        setApiError("無法讀取影片資訊，可能是私人影片或 ID 錯誤");
        return;
      }

      const videoItem = videoData.items[0];
      const stats = videoItem.statistics;
      const snippet = videoItem.snippet;
      const channelId = snippet.channelId;
      const interactions =
        parseInt(stats.likeCount || 0) + parseInt(stats.commentCount || 0);
      const views = parseInt(stats.viewCount || 0);
      const engagementRate =
        views > 0 ? ((interactions / views) * 100).toFixed(2) : 0;
      const analysisResult = {
        title: snippet.title,
        thumbnail: snippet.thumbnails.medium.url,
        channelTitle: snippet.channelTitle,
        publishedAt: snippet.publishedAt,
        views: parseInt(stats.viewCount),
        interactions: interactions,
        engagementRate: engagementRate,
        videoId: videoId,
      };
      setVideoAnalysis(analysisResult);
      await selectAndFetchChannelStats(channelId, "video", analysisResult);
    } catch (err) {
      console.warn(err.message);
      safeSetApiError(err);
    } finally {
      setIsApiLoading(false);
    }
  };

  const selectAndFetchChannelStats = async (
    channelId,
    type = "channel",
    videoData = null
  ) => {
    setIsApiLoading(true);
    setApiError("");
    setSearchResults([]);
    try {
      addQuotaAndSetState(3);
      const channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=statistics,contentDetails,snippet&id=${channelId}&key=${youtubeApiKey}`;
      const channelRes = await fetch(channelUrl);
      if (!channelRes.ok)
        throw new Error(`Channel API Error: ${channelRes.status}`);
      const channelData = await channelRes.json();

      if (!channelData.items?.length) {
        safeSetApiError("無法讀取頻道詳細資訊");
        return;
      }

      const channelInfo = channelData.items[0];
      const uploadsPlaylistId =
        channelInfo.contentDetails.relatedPlaylists.uploads;
      const thumbnailUrl =
        channelInfo.snippet.thumbnails.medium?.url ||
        channelInfo.snippet.thumbnails.default?.url ||
        "";
      const playlistUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${uploadsPlaylistId}&maxResults=30&key=${youtubeApiKey}`;
      const playlistRes = await fetch(playlistUrl);
      if (!playlistRes.ok)
        throw new Error(`Playlist API Error: ${playlistRes.status}`);
      const playlistData = await playlistRes.json();

      if (!playlistData.items) {
        // 如果沒有公開影片，只記錄頻道基本資訊
        const newData = {
          type: type,
          name: channelInfo.snippet.title,
          subs: parseInt(channelInfo.statistics.subscriberCount) || 0,
          videoViews: 0,
          videoInteractions: 0,
          shortsViews: 0,
          shortsInteractions: 0,
          category: "娛樂休閒",
          thumbnail: thumbnailUrl,
          handleOrId: "",
          channelId: channelId,
          singleVideoId: "",
          singleVideoTitle: "",
          singleVideoThumbnail: "",
          singleVideoViews: 0,
          singleVideoInteractions: 0,
          singleVideoPublishedAt: "",
        };
        setNewChannel(newData);
        if (type === "channel") setAddMode("auto");
        return;
      }

      const videoIds = playlistData.items
        .map((item) => item.contentDetails.videoId)
        .join(",");
      const videosUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics,contentDetails&id=${videoIds}&key=${youtubeApiKey}`;
      const videosRes = await fetch(videosUrl);
      if (!videosRes.ok)
        throw new Error(`Videos Batch API Error: ${videosRes.status}`);
      const videosData = await videosRes.json();

      let vStats = { count: 0, views: 0, interactions: 0 };
      let sStats = { count: 0, views: 0, interactions: 0 };
      videosData.items.forEach((v) => {
        const durationSec = parseDurationToSeconds(v.contentDetails.duration);
        const views = parseInt(v.statistics.viewCount || 0);
        const likes = parseInt(v.statistics.likeCount || 0);
        const comments = parseInt(v.statistics.commentCount || 0);
        const interactions = likes + comments;
        if (durationSec <= 60) {
          sStats.count++;
          sStats.views += views;
          sStats.interactions += interactions;
        } else {
          vStats.count++;
          vStats.views += views;
          vStats.interactions += interactions;
        }
      });

      const newData = {
        type: type,
        name: channelInfo.snippet.title,
        subs: parseInt(channelInfo.statistics.subscriberCount) || 0,
        videoViews:
          vStats.count > 0 ? Math.round(vStats.views / vStats.count) : 0,
        videoInteractions:
          vStats.count > 0 ? Math.round(vStats.interactions / vStats.count) : 0,
        shortsViews:
          sStats.count > 0 ? Math.round(sStats.views / sStats.count) : 0,
        shortsInteractions:
          sStats.count > 0 ? Math.round(sStats.interactions / sStats.count) : 0,
        category: "娛樂休閒",
        thumbnail: thumbnailUrl,
        handleOrId: "",
        channelId: channelId,
        singleVideoId: videoData ? videoData.videoId : "",
        singleVideoTitle: videoData ? videoData.title : "",
        singleVideoThumbnail: videoData ? videoData.thumbnail : "",
        singleVideoViews: videoData ? videoData.views : 0,
        singleVideoInteractions: videoData ? videoData.interactions : 0,
        singleVideoPublishedAt: videoData ? videoData.publishedAt : "",
      };
      setNewChannel(newData);
      if (type === "channel") setAddMode("auto");
      setApiError("");
    } catch (err) {
      console.warn(err.message);
      safeSetApiError(err);
    } finally {
      setIsApiLoading(false);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      return [...prev, id];
    });
  };

  const comparisonData = useMemo(() => {
    // 確保至少有兩筆資料被選中
    if (selectedIds.length < 2) return null;

    // 從分析後的數據中過濾出已選中的項目
    const selectedItems = youtubers
      .map(analyzeData)
      .filter((i) => selectedIds.includes(i.id));

    // 嚴格檢查，防止數據不完整
    if (selectedItems.length < 2) return null;

    const calculateWinner = (key) => {
      let maxVal = -Infinity;
      let winnerIndex = -1;
      selectedItems.forEach((item, index) => {
        const val = parseFloat(item[key]);
        if (val > maxVal) {
          maxVal = val;
          winnerIndex = index;
        }
      });
      return winnerIndex;
    };

    return { selectedItems, calculateWinner };
  }, [selectedIds, youtubers]);

  const processedData = useMemo(() => {
    let data = youtubers.map(analyzeData);
    if (filterType !== "all")
      data = data.filter((item) => item.type === filterType);
    if (filterCategory !== "全部")
      data = data.filter((item) => item.category === filterCategory);
    if (searchTerm)
      data = data.filter((item) =>
        item.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    data.sort((a, b) => {
      if (sortBy === "score") return b.score - a.score;
      if (sortBy === "views") return b.displayViews - a.displayViews;
      if (sortBy === "subs") return b.subs - a.subs;
      return 0;
    });
    return data;
  }, [youtubers, filterCategory, filterType, searchTerm, sortBy]);

  const handleAddChannel = async () => {
    if (!newChannel.name) return;
    const baseData = {
      ...newChannel,
      videoViews: parseInt(newChannel.videoViews) || 0,
      videoInteractions: parseInt(newChannel.videoInteractions) || 0,
      shortsViews: parseInt(newChannel.shortsViews) || 0,
      shortsInteractions: parseInt(newChannel.shortsInteractions) || 0,
      subs: parseInt(newChannel.subs) || 0,
    };

    if (isCloudMode) {
      try {
        await addDoc(collection(db, COLLECTION_PATH), baseData);
      } catch (error) {
        console.error("Firestore write failed:", error);
        safeSetApiError("新增失敗");
        return;
      }
    } else {
      setYoutubers((prev) => [
        { ...baseData, id: Date.now().toString() },
        ...prev,
      ]);
    }

    setShowAddModal(false);
    setNewChannel({
      name: "",
      category: "娛樂休閒",
      subs: "",
      videoViews: "",
      videoInteractions: "",
      shortsViews: "",
      shortsInteractions: "",
      handleOrId: "",
      thumbnail: "",
      type: "channel",
      singleVideoTitle: "",
      singleVideoThumbnail: "",
      singleVideoViews: 0,
      singleVideoInteractions: 0,
    });
    setAddMode("auto");
    setSearchResults([]);
    setVideoAnalysis(null);
    setVideoUrl("");
  };

  const handleDeleteClick = (e, id) => {
    e.stopPropagation();
    setDeleteTargetId(id);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      if (isCloudMode)
        await deleteDoc(doc(db, COLLECTION_PATH, deleteTargetId));
      else
        setYoutubers((prev) =>
          prev.filter((item) => item.id !== deleteTargetId)
        );
      setSelectedIds((prev) => prev.filter((i) => i !== deleteTargetId));
      setShowDeleteConfirm(false);
      setDeleteTargetId(null);
    } catch (error) {
      console.error("刪除失敗:", error);
      safeSetApiError("刪除失敗");
    }
  };

  const handleClearAllClick = () => {
    setShowClearAllConfirm(true);
  };

  const confirmClearAll = async () => {
    try {
      if (isCloudMode) {
        const q = query(collection(db, COLLECTION_PATH));
        const snapshot = await getDocs(q);
        const deletePromises = snapshot.docs.map((docSnapshot) =>
          deleteDoc(doc(db, COLLECTION_PATH, docSnapshot.id))
        );
        await Promise.all(deletePromises);
      } else {
        setYoutubers([]);
      }
      setSelectedIds([]);
      setShowClearAllConfirm(false);
    } catch (error) {
      console.error("清空失敗:", error);
      safeSetApiError("清空失敗");
    }
  };

  const formatNumber = (num) =>
    num >= 10000
      ? (num / 10000).toFixed(1) + "萬"
      : (num || 0).toLocaleString();
  const formatDate = (isoString) =>
    isoString ? new Date(isoString).toLocaleDateString() : "";

  // Helper to determine the sentiment tag style
  const getSentimentStyle = (sentiment) => {
    switch (sentiment) {
      case "positive":
        return "bg-green-100 text-green-700 border-green-200";
      case "negative":
        return "bg-red-100 text-red-700 border-red-200";
      case "neutral":
        return "bg-slate-100 text-slate-600 border-slate-300";
      default:
        return "bg-slate-100 text-slate-400 border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-24">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col md:flex-row justify-between items-center gap-3 md:gap-6">
          <div
            className="text-center md:text-left cursor-pointer group select-none transition-opacity hover:opacity-80"
            onClick={handleGoHome}
            title="點擊返回首頁 (重置篩選)"
          >
            <h1 className="text-xl md:text-2xl font-bold text-blue-600 flex items-center justify-center md:justify-start gap-2">
              <TrendingUp className="w-6 h-6 md:w-8 md:h-8" />
              AP (Aegis Predictive)
            </h1>
            <div className="flex items-center justify-center md:justify-start gap-2 mt-1">
              <span
                className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${
                  isCloudMode
                    ? "bg-green-100 text-green-700 border-green-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {isCloudMode ? (
                  <>
                    <Wifi className="w-3 h-3" /> 雲端連線
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3" /> 單機模式
                  </>
                )}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto justify-center md:justify-end">
            <button
              onClick={handleShowManual}
              className="text-slate-500 hover:text-blue-600 px-3 py-2 rounded-lg flex items-center gap-1 md:gap-2 text-sm transition-all border border-slate-100 md:border-transparent bg-white"
            >
              <BookOpen className="w-4 h-4" />
              <span className="sm:inline">說明書</span>
            </button>
            <div className="w-px h-6 bg-slate-300 mx-1 hidden md:block"></div>
            <button
              onClick={handleClearAllClick}
              className="text-slate-500 hover:text-red-600 px-3 py-2 rounded-lg flex items-center gap-1 md:gap-2 text-sm transition-all border border-slate-100 md:border-transparent bg-white"
            >
              <XCircle className="w-4 h-4" />
              <span className="hidden sm:inline">清空全部</span>
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-md transition-all flex-1 md:flex-none justify-center text-sm md:text-base"
            >
              <Plus className="w-4 h-4" /> 新增 / 抓取
            </button>
          </div>
        </div>
      </header>

      <div className="sticky top-[73px] z-10 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search className="absolute left-3 top-3 text-slate-400 w-4 h-4" />
              <input
                type="text"
                placeholder="搜尋名單..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm shadow-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="md:col-span-4 flex gap-2">
              <select
                className="w-1/3 pl-2 pr-6 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none bg-white text-sm shadow-sm truncate"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="all">全部類型</option>
                <option value="channel">📺 頻道分析</option>
                <option value="video">🎬 影片分析</option>
              </select>
              <select
                className="w-2/3 pl-2 pr-6 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none bg-white text-sm shadow-sm truncate"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4 flex flex-col justify-center">
              <div className="flex gap-2 bg-white p-1 rounded-lg border border-slate-200 h-10 items-center overflow-x-auto shadow-sm no-scrollbar">
                {[
                  { key: "score", label: "⚡ 綜合推薦" },
                  { key: "views", label: "👁️ 觀看流量" },
                  { key: "subs", label: "👥 訂閱" },
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setSortBy(item.key)}
                    className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                      sortBy === item.key
                        ? "bg-blue-600 text-white shadow-md"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                    {sortBy === item.key && (
                      <ArrowDownWideNarrow className="w-3 h-3" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 py-6 pb-24">
        {!isAuthReady ? (
          <div className="text-center py-20 text-slate-400">
            <Loader className="w-8 h-8 animate-spin mx-auto mb-2" />
            資料載入中...
          </div>
        ) : processedData.length === 0 ? (
          <div className="text-center py-20 text-slate-400 flex flex-col items-center justify-center gap-4">
            <LayoutGrid className="w-12 h-12 text-slate-300 mb-2" />
            <p>目前無資料，請點擊「新增 / 抓取」開始分析</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 auto-rows-fr">
            {processedData.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              let externalLink = "";
              if (item.type === "video" && item.singleVideoId) {
                externalLink = `https://www.youtube.com/watch?v=${item.singleVideoId}`;
              } else if (item.channelId) {
                externalLink = `https://www.youtube.com/channel/${item.channelId}`;
              }

              // 網紅聲量標籤處理
              // 優先從 aiAnalyses 臨時狀態中讀取最新的 tag
              const sentiment =
                aiAnalyses[item.id]?.sentiment_tag ||
                item.sentiment_tag ||
                "none";
              const sentimentStyle = getSentimentStyle(sentiment);
              const sentimentText =
                sentiment === "positive"
                  ? "👍 正面輿情"
                  : sentiment === "negative"
                  ? "👎 負面輿情"
                  : sentiment === "neutral"
                  ? "中立/穩定"
                  : "待分析";

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-xl border shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1 p-4 relative overflow-hidden group h-full flex flex-col ${
                    isSelected
                      ? "ring-2 ring-blue-500 border-blue-500"
                      : item.type === "video"
                      ? "border-indigo-200"
                      : "border-slate-200"
                  }`}
                >
                  <button
                    onClick={() => handleToggleSelect(item.id)}
                    className={`absolute top-3 left-3 z-10 p-1 rounded bg-white/80 hover:bg-white transition-colors ${
                      isSelected
                        ? "text-blue-600"
                        : "text-slate-300 hover:text-slate-500"
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                  <button
                    onClick={(e) => handleDeleteClick(e, item.id)}
                    className="absolute top-3 right-3 z-30 p-2 rounded-full bg-white shadow-sm border border-slate-100 text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all cursor-pointer"
                    title="刪除此項目"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="flex items-start gap-3 mb-2 mt-8">
                    {item.type === "video" ? (
                      <div className="w-20 h-14 rounded bg-slate-200 flex-shrink-0 overflow-hidden relative border border-slate-100">
                        <img
                          src={item.singleVideoThumbnail}
                          className="w-full h-full object-cover"
                          alt=""
                          onError={(e) =>
                            (e.target.src =
                              "https://placehold.co/80x56/E5E7EB/9CA3AF?text=Video")
                          }
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-slate-200 flex-shrink-0 flex items-center justify-center text-lg font-bold text-slate-500 overflow-hidden border border-slate-100">
                        <img
                          src={item.thumbnail}
                          alt={item.name}
                          className="w-full h-full object-cover"
                          onError={(e) =>
                            (e.target.src =
                              "https://placehold.co/48x48/E5E7EB/9CA3AF?text=" +
                              item.name[0])
                          }
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap gap-1 mb-1">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold text-white ${
                            item.type === "video"
                              ? "bg-indigo-500"
                              : "bg-slate-500"
                          }`}
                        >
                          {item.type === "video" ? "🎬 影片" : "📺 頻道"}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${item.statusColor}`}
                        >
                          {item.statusText}
                        </span>
                        {sentiment !== "none" && (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${sentimentStyle}`}
                          >
                            {sentimentText}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {item.type === "video" ? (
                          <h3
                            className="font-bold text-sm text-slate-800 line-clamp-2 leading-snug mb-1 flex-1"
                            title={item.singleVideoTitle}
                          >
                            {item.singleVideoTitle}
                          </h3>
                        ) : (
                          <h3 className="font-bold text-base text-slate-800 line-clamp-1 flex-1">
                            {item.name}
                          </h3>
                        )}
                        {externalLink && (
                          <a
                            href={ensureProtocol(externalLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-400 hover:text-blue-600 transition-colors"
                            title="前往 YouTube 觀看"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        {item.type === "video" ? (
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 truncate">
                            <Users className="w-3 h-3" /> {item.name}
                          </span>
                        ) : (
                          <span className="bg-slate-100 text-slate-600 text-[10px] px-1.5 py-0.5 rounded truncate max-w-[80px]">
                            {item.category}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 border-l pl-2 border-slate-300 whitespace-nowrap">
                          {formatNumber(item.subs)} 訂閱
                        </span>
                      </div>
                    </div>
                  </div>

                  {aiAnalyses[item.id] && (
                    <div className="mb-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-xs text-slate-700 animate-in fade-in slide-in-from-top-1 relative shadow-sm">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setAiAnalyses((prev) => {
                            const next = { ...prev };
                            delete next[item.id];
                            return next;
                          });
                        }}
                        className="absolute top-1 right-1 text-yellow-600 hover:text-yellow-800 p-1"
                      >
                        <XCircle className="w-3 h-3" />
                      </button>
                      <div className="font-bold text-yellow-900 mb-2 flex items-center gap-1 border-b border-yellow-200 pb-1">
                        <Sparkles className="w-3 h-3 text-yellow-600" /> AI
                        智能分析觀點
                      </div>
                      <div className="whitespace-pre-line leading-relaxed text-justify">
                        {cleanAiResponse(aiAnalyses[item.id].analysis)}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 mb-2">
                    {item.type === "video" ? (
                      <div className="grid grid-cols-2 gap-2 text-sm bg-indigo-50 rounded-lg p-2.5 border border-indigo-100">
                        <div className="col-span-2 flex items-center gap-1 text-indigo-700 font-bold mb-2 border-b border-indigo-200 pb-1 text-xs">
                          <PlayCircle className="w-3 h-3" /> 單片成效
                          <span className="ml-auto text-[10px] font-normal text-indigo-500">
                            {formatDate(item.singleVideoPublishedAt)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-[10px] text-indigo-400">
                            觀看
                          </span>
                          <span className="text-sm font-bold text-indigo-900">
                            {formatNumber(item.singleVideoViews)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-[10px] text-indigo-400">
                            互動
                          </span>
                          <span className="text-sm font-bold text-indigo-900">
                            {formatNumber(item.singleVideoInteractions)}
                          </span>
                        </div>
                        <div className="col-span-2 flex justify-between items-center bg-white rounded px-2 py-1 border border-indigo-100">
                          <span className="text-[10px] text-indigo-400">
                            互動率
                          </span>
                          <span className="text-xs font-bold text-indigo-600">
                            {item.displayEngageRate}%
                          </span>
                        </div>
                        {item.performanceMultiplier > 1.2 && (
                          <div className="col-span-2 mt-1 text-[10px] text-center text-green-600 font-bold bg-green-50 py-0.5 rounded border border-green-100">
                            🚀 高於平均 {item.performanceMultiplier} 倍
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="bg-blue-50 rounded-lg p-2">
                          <div className="flex items-center gap-1 text-blue-700 font-bold mb-1.5 border-b border-blue-100 pb-1 text-xs">
                            <Video className="w-3 h-3" /> 長片
                          </div>
                          <div className="flex justify-between mb-1 items-baseline">
                            <span className="text-[10px] text-slate-500">
                              平均觀看數
                            </span>
                            <span className="text-xs font-bold">
                              {formatNumber(item.videoViews)}
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline">
                            <span className="text-[10px] text-slate-500">
                              互動率
                            </span>
                            <span
                              className={`text-xs font-bold ${
                                item.videoEngageRate > 4 ? "text-blue-600" : ""
                              }`}
                            >
                              {item.videoEngageRate}%
                            </span>
                          </div>
                        </div>
                        <div className="bg-purple-50 rounded-lg p-2">
                          <div className="flex items-center gap-1 text-purple-700 font-bold mb-1.5 border-b border-purple-100 pb-1 text-xs">
                            <Smartphone className="w-3 h-3" /> Shorts
                          </div>
                          <div className="flex justify-between mb-1 items-baseline">
                            <span className="text-[10px] text-slate-500">
                              平均觀看數
                            </span>
                            <span className="text-xs font-bold">
                              {formatNumber(item.shortsViews)}
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline">
                            <span className="text-[10px] text-slate-500">
                              互動率
                            </span>
                            <span
                              className={`text-xs font-bold ${
                                item.shortsEngageRate > 6
                                  ? "text-purple-600"
                                  : ""
                              }`}
                            >
                              {item.shortsEngageRate}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      generateAiAnalysis(item);
                    }}
                    disabled={isAiGenerating[item.id]}
                    className="mt-auto w-full py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold rounded-lg shadow-sm hover:shadow-md hover:from-indigo-700 hover:to-purple-700 transition-all flex items-center justify-center gap-1.5"
                  >
                    {isAiGenerating[item.id] ? (
                      <Loader className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    {isAiGenerating[item.id]
                      ? "正在分析數據與聲量..."
                      : "AI 智能分析"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ... Modals (Compare, Delete, Clear, Add, Settings, Manual) ... */}
      {/* Compare FAB */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-30 animate-in slide-in-from-bottom-4 duration-300">
          <button
            onClick={() => setShowCompareModal(true)}
            disabled={selectedIds.length < 2}
            className={`flex items-center gap-2 px-6 py-3 rounded-full shadow-xl font-bold text-white transition-all ${
              selectedIds.length >= 2
                ? "bg-blue-600 hover:bg-blue-700 scale-105"
                : "bg-slate-700"
            }`}
          >
            <GitCompare className="w-5 h-5" />
            {selectedIds.length >= 2
              ? `開始 PK 分析 (${selectedIds.length} 位)`
              : `請選擇至少 2 位`}
          </button>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="bg-white rounded-xl p-6 shadow-2xl w-full max-w-sm text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">
              確定要刪除嗎？
            </h3>
            <p className="text-slate-500 text-sm mb-6">
              此動作將永久移除該筆資料，無法復原。
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 font-bold transition-colors"
              >
                取消
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold transition-colors"
              >
                確認刪除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirm Modal */}
      {showClearAllConfirm && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowClearAllConfirm(false)}
        >
          <div
            className="bg-white rounded-xl p-6 shadow-2xl w-full max-w-sm text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">
              確定要清空所有資料？
            </h3>
            <p className="text-slate-500 text-sm mb-6">
              這將會刪除目前列表中的所有頻道與影片分析紀錄，此動作無法復原。
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowClearAllConfirm(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 font-bold transition-colors"
              >
                取消
              </button>
              <button
                onClick={confirmClearAll}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold transition-colors"
              >
                確認清空
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Modal (Multi-Comparison Logic) */}
      {showCompareModal && comparisonData && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-2 md:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95">
            <div className="bg-slate-50 p-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Scale className="w-5 h-5 text-blue-600" /> 多位 PK 分析報告 (
                {comparisonData.selectedItems.length} 位選手)
              </h2>
              <button
                onClick={() => setShowCompareModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 md:p-6">
              <div className="w-full overflow-x-auto pb-4">
                <table className="min-w-full text-sm border-separate border-spacing-y-2">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 uppercase tracking-wider">
                      <th className="sticky left-0 bg-white/90 backdrop-blur-sm p-2">
                        數據指標
                      </th>
                      {comparisonData.selectedItems.map((item, index) => (
                        <th
                          key={item.id}
                          className="p-2 text-center border-l border-slate-200"
                        >
                          <div className="flex flex-col items-center min-w-[150px]">
                            <div className="w-12 h-12 rounded-full mb-1 bg-slate-200 overflow-hidden">
                              <img
                                src={
                                  item.type === "video"
                                    ? item.singleVideoThumbnail
                                    : item.thumbnail
                                }
                                className="w-full h-full object-cover"
                                alt=""
                              />
                            </div>
                            <span className="font-bold text-slate-800 line-clamp-1">
                              {item.name}
                            </span>
                            <span
                              className={`text-[10px] font-medium ${
                                item.type === "video"
                                  ? "text-indigo-500"
                                  : "text-slate-500"
                              }`}
                            >
                              {item.type === "video" ? "🎬 影片" : "📺 頻道"}
                            </span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      {
                        label: "訂閱人數 (Subs)",
                        key: "subs",
                        format: formatNumber,
                      },
                      {
                        label: "主要觀看數 (Views)",
                        key: "displayViews",
                        format: formatNumber,
                      },
                      {
                        label: "互動數 (Interactions)",
                        key: "displayInteractions",
                        format: formatNumber,
                      },
                      {
                        label: "互動率 (Engage %)",
                        key: "displayEngageRate",
                        format: (v) => v + "%",
                      },
                      {
                        label: "綜合評分 (Score)",
                        key: "score",
                        format: (v) => v.toFixed(1),
                      },
                    ].map((row, rowIdx) => {
                      const winnerIndex = comparisonData.calculateWinner(
                        row.key
                      );
                      return (
                        <tr
                          key={rowIdx}
                          className="bg-white hover:bg-slate-50 transition-colors"
                        >
                          <td className="sticky left-0 bg-white/90 backdrop-blur-sm font-medium p-2">
                            {row.label}
                          </td>
                          {comparisonData.selectedItems.map((item, colIdx) => {
                            const isWinner = colIdx === winnerIndex;
                            return (
                              <td
                                key={item.id}
                                className={`p-2 text-center border-l border-slate-100 ${
                                  isWinner ? "bg-green-50" : ""
                                }`}
                              >
                                <div
                                  className={`font-bold text-base ${
                                    isWinner
                                      ? "text-green-700"
                                      : "text-slate-700"
                                  }`}
                                >
                                  {isWinner && (
                                    <Crown className="w-3 h-3 inline mr-1 text-yellow-500 fill-yellow-500" />
                                  )}
                                  {row.format(item[row.key])}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-slate-100 rounded-lg mt-4 text-xs text-slate-600">
                <p>
                  注意：多位比較無法計算準確的百分比差異，僅顯示絕對值與各項目的冠軍選手
                  (👑)。
                </p>
              </div>

              {compareAiResult && (
                <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-slate-700 animate-in fade-in slide-in-from-top-2">
                  <div className="font-bold text-yellow-800 mb-2 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> AI 裁判觀點
                  </div>
                  <div className="whitespace-pre-line leading-relaxed">
                    {cleanAiResponse(compareAiResult)}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 text-center flex justify-center gap-2">
              <button
                onClick={() =>
                  generateCompareAiAnalysis(comparisonData.selectedItems)
                }
                disabled={isCompareAiGenerating}
                className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-6 py-2 rounded-lg hover:from-purple-700 hover:to-pink-700 transition-colors flex items-center gap-2 font-bold disabled:opacity-70"
              >
                {isCompareAiGenerating ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <Bot className="w-4 h-4" />
                )}
                {isCompareAiGenerating ? "AI 分析中..." : "AI 裁判"}
              </button>
              <button
                onClick={() => setShowCompareModal(false)}
                className="bg-slate-800 text-white px-6 py-2 rounded-lg hover:bg-slate-900 transition-colors"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex border-b border-slate-200 overflow-x-auto no-scrollbar">
              <button
                className={`flex-1 py-3 px-2 text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap ${
                  addMode === "auto"
                    ? "bg-white text-blue-600 border-b-2 border-blue-600"
                    : "bg-slate-50 text-slate-500"
                }`}
                onClick={() => {
                  setAddMode("auto");
                  setNewChannel({ ...newChannel, type: "channel" });
                }}
              >
                <DownloadCloud className="w-4 h-4" /> 搜尋頻道
              </button>
              <button
                className={`flex-1 py-3 px-2 text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap ${
                  addMode === "video"
                    ? "bg-white text-blue-600 border-b-2 border-blue-600"
                    : "bg-slate-50 text-slate-500"
                }`}
                onClick={() => {
                  setAddMode("video");
                  setNewChannel({ ...newChannel, type: "video" });
                }}
              >
                <PlayCircle className="w-4 h-4" /> 影片分析
              </button>
            </div>

            <div className="p-5 md:p-6">
              {!youtubeApiKey && (
                <div className="mb-6 bg-slate-50 p-4 rounded-lg border border-slate-200 text-center">
                  <p className="text-orange-800 font-bold text-sm mb-2">
                    API Key 未設定
                  </p>
                </div>
              )}

              {addMode === "auto" && (
                <div className="mb-6 bg-slate-50 p-3 md:p-4 rounded-lg border border-slate-200">
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="flex-1 p-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        placeholder="輸入頻道名稱 (例如: Joeman)"
                        value={newChannel.handleOrId}
                        onChange={(e) =>
                          setNewChannel({
                            ...newChannel,
                            handleOrId: e.target.value,
                          })
                        }
                        onKeyDown={(e) => e.key === "Enter" && searchChannels()}
                      />
                      <button
                        onClick={searchChannels}
                        disabled={isApiLoading}
                        className="bg-blue-600 text-white px-3 rounded-lg disabled:bg-slate-300 flex items-center justify-center"
                      >
                        {isApiLoading ? (
                          <Loader className="animate-spin w-4 h-4" />
                        ) : (
                          <Search className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {searchResults.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-lg max-h-64 overflow-y-auto mt-2 shadow-inner">
                        {searchResults.map((item) => (
                          <div
                            key={item.id.channelId}
                            onClick={() =>
                              selectAndFetchChannelStats(item.id.channelId)
                            }
                            className="p-3 hover:bg-blue-50 cursor-pointer flex items-center gap-3 border-b border-slate-100 last:border-0 transition-colors"
                          >
                            <img
                              src={item.snippet.thumbnails.default.url}
                              alt=""
                              className="w-8 h-8 rounded-full object-cover"
                              onError={(e) =>
                                (e.target.src =
                                  "https://placehold.co/32x32/E5E7EB/9CA3AF?text=C")
                              }
                            />
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-sm text-slate-800 truncate">
                                {item.snippet.title}
                              </div>
                            </div>
                            <Check className="w-4 h-4 text-slate-300" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {addMode === "video" && (
                <div className="mb-6 bg-indigo-50 p-3 md:p-4 rounded-lg border border-indigo-100">
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="flex-1 p-2 border border-indigo-200 rounded-lg focus:ring-indigo-500 text-sm"
                        placeholder="https://www.youtube.com/watch?v=..."
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === "Enter" && analyzeVideoUrl()
                        }
                      />
                      <button
                        onClick={analyzeVideoUrl}
                        disabled={isApiLoading}
                        className="bg-indigo-600 text-white px-3 rounded-lg disabled:bg-slate-300 flex items-center justify-center hover:bg-indigo-700"
                      >
                        {isApiLoading ? (
                          <Loader className="animate-spin w-4 h-4" />
                        ) : (
                          <PlayCircle className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {videoAnalysis && (
                      <div className="bg-white rounded-lg border border-indigo-200 p-3 mt-2 shadow-sm">
                        <div className="flex gap-3 mb-3">
                          <img
                            src={videoAnalysis.thumbnail}
                            className="w-20 h-14 object-cover rounded bg-slate-200"
                            alt=""
                            onError={(e) =>
                              (e.target.src =
                                "https://placehold.co/80x56/E5E7EB/9CA3AF?text=Video")
                            }
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-xs text-slate-800 line-clamp-2 leading-snug mb-1">
                              {videoAnalysis.title}
                            </div>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 text-center">
                          💡 點擊下方「確認加入」儲存
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-3 border-t pt-4 border-slate-100">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-slate-500">
                    分析結果確認
                  </label>
                  {newChannel.name && (
                    <span className="text-xs text-green-600 font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" /> 數據已帶入
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="頻道名稱"
                    readOnly
                    className="col-span-2 w-full p-2 border rounded-lg text-sm bg-slate-50 text-slate-600"
                    value={newChannel.name}
                  />
                  <input
                    type="text"
                    placeholder="訂閱數"
                    readOnly
                    className="w-full p-2 border rounded-lg text-sm bg-slate-50 text-slate-600"
                    value={newChannel.subs ? formatNumber(newChannel.subs) : ""}
                  />
                  <select
                    className="w-full p-2 border rounded-lg bg-white text-sm"
                    value={newChannel.category}
                    onChange={(e) =>
                      setNewChannel({ ...newChannel, category: e.target.value })
                    }
                  >
                    {CATEGORIES.filter((c) => c !== "全部").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <details className="text-xs text-slate-400 cursor-pointer">
                  <summary className="hover:text-slate-600 transition-colors">
                    查看詳細抓取數據
                  </summary>
                  <div className="mt-2 p-2 bg-slate-50 rounded grid grid-cols-2 gap-y-1 gap-x-2 text-[10px]">
                    <div>長片觀看: {formatNumber(newChannel.videoViews)}</div>
                    <div>
                      長片互動: {formatNumber(newChannel.videoInteractions)}
                    </div>
                    {newChannel.type === "video" && (
                      <>
                        <div className="col-span-2 text-indigo-600 border-t border-slate-200 pt-1 mt-1 font-bold">
                          本片成效
                        </div>
                        <div>
                          觀看: {formatNumber(newChannel.singleVideoViews)}
                        </div>
                        <div>
                          互動:{" "}
                          {formatNumber(newChannel.singleVideoInteractions)}
                        </div>
                      </>
                    )}
                  </div>
                </details>
              </div>
              {apiError && (
                <p className="text-red-500 text-xs mt-3 text-center bg-red-50 p-2 rounded">
                  {apiError}
                </p>
              )}
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 border border-slate-300 rounded-lg text-slate-600 text-sm hover:bg-slate-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleAddChannel}
                  disabled={!newChannel.name}
                  className="flex-1 py-2.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors font-medium shadow-sm"
                >
                  確認加入
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showApiKeyModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5" /> 設定 API Key
            </h2>
            <div className="mb-4">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                YouTube API Key
              </label>
              <input
                type="text"
                className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                placeholder="AIzaSy..."
                value={youtubeApiKey}
                onChange={(e) => setYoutubeApiKey(e.target.value)}
              />
            </div>
            <div className="mb-4">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Gemini API Key
              </label>
              <input
                type="text"
                className="w-full p-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                placeholder="AIzaSy..."
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
              />
              <p className="text-[10px] text-slate-400 mt-1">
                請至 Google AI Studio 免費申請
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowApiKeyModal(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
              >
                關閉
              </button>
              <button
                onClick={() => setShowApiKeyModal(false)}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                確認儲存
              </button>
            </div>
          </div>
        </div>
      )}

      {showManualModal && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-[99] p-4 backdrop-blur-sm"
          onClick={() => setShowManualModal(false)}
        >
          <div
            className="bg-white rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[85vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-50 p-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" /> AP (Aegis
                Predictive) 產品說明書
              </h2>
              <button
                onClick={() => setShowManualModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 prose prose-sm prose-slate max-w-none">
              <h3 className="text-lg font-bold text-blue-800 mb-2">
                Aegis 意為「神盾」，象徵人工智慧預測神盾。
              </h3>
              <p className="text-slate-600 mb-4">
                本工具專為網紅行銷人設計，透過強大的 AI
                預測與數據分析，為您制定Youtuber合作人選的決策，提供最堅實的保障。
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                  <h4 className="font-bold text-blue-700 mb-1">
                    📺 頻道體質健檢
                  </h4>
                  <p className="text-xs text-slate-600">
                    自動抓取近30支影片數據，區分長片與Shorts成效，判斷頻道體質。
                  </p>
                </div>
                <div className="bg-indigo-50 p-3 rounded-lg border border-indigo-100">
                  <h4 className="font-bold text-indigo-700 mb-1">
                    🎬 影片深度分析
                  </h4>
                  <p className="text-xs text-slate-600">
                    貼上影片連結，立即比較該片與頻道平均水準的差異，發掘爆款內容。
                  </p>
                </div>
                <div className="bg-purple-50 p-3 rounded-lg border border-purple-100">
                  <h4 className="font-bold text-purple-700 mb-1">
                    ⚔️ 數據 PK 分析
                  </h4>
                  <p className="text-xs text-slate-600">
                    可選兩位選手進行多維度數據 PK，AI
                    裁判將提供勝負洞察與投放建議。
                  </p>
                </div>
              </div>

              <h4 className="font-bold text-slate-800 mb-2">
                📊 今日 API 額度儀表板
              </h4>
              <div className="bg-slate-100 p-3 rounded-lg border border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <BarChart3 className="w-3 h-3" /> 額度狀態
                  </span>
                  <span className="text-[10px] text-slate-500">
                    每日免費額度：{formatNumber(DAILY_LIMIT)} 點
                  </span>
                </div>
                <div className="w-full bg-slate-300 rounded-full h-2.5">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        (usedQuota / DAILY_LIMIT) * 100,
                        100
                      )}%`,
                      backgroundColor:
                        remainingQuota > 2000
                          ? "#10B981"
                          : remainingQuota > 500
                          ? "#F59E0B"
                          : "#EF4444",
                    }}
                  ></div>
                </div>
                <div className="flex justify-between mt-1 text-xs">
                  <span className="font-bold text-slate-700">
                    已用：{formatNumber(usedQuota)} 點
                  </span>
                  <span
                    className={`font-bold ${
                      remainingQuota > 500 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    剩餘：{formatNumber(remainingQuota)} 點
                  </span>
                </div>
              </div>

              <h4 className="font-bold text-slate-800 mb-2 mt-6">
                💰 API 點數消耗價目表
              </h4>
              <p className="text-xs text-slate-600 mb-3">
                請注意，這是 YouTube 官方 API 的消耗標準，與您的 Google Gemini
                API 額度是分開計算的。
              </p>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-200">
                    <th>動作</th>
                    <th>消耗點數 (約)</th>
                    <th>備註</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t">
                    <td>搜尋頻道名稱 (Search)</td>
                    <td>100 點</td>
                    <td>最高成本，請精準輸入關鍵字。</td>
                  </tr>
                  <tr className="border-t">
                    <td>抓取單支影片資訊</td>
                    <td>1 點</td>
                    <td>成本最低，推薦優先使用此模式。</td>
                  </tr>
                  <tr className="border-t">
                    <td>抓取頻道詳細數據</td>
                    <td>3 點</td>
                    <td>包含訂閱數、上傳列表等資訊。</td>
                  </tr>
                  <tr className="border-t bg-slate-50">
                    <td>**AI 智能分析 (Gemini)**</td>
                    <td>**0 點**</td>
                    <td>**使用 Gemini 獨立配額，不影響 YouTube 點數。**</td>
                  </tr>
                </tbody>
              </table>
              <div className="bg-slate-100 p-3 rounded text-xs text-slate-500 mt-4">
                **💡 堅實保障：** 點擊右下角 ⚙️ 設定您的私有 API
                Key，可脫離系統免費額度，確保無限次使用。
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 text-center">
              <button
                onClick={() => setShowManualModal(false)}
                className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors font-bold"
              >
                關閉說明
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed bottom-4 right-4 z-20">
        <button
          onClick={() => setShowApiKeyModal(true)}
          className="bg-slate-800 text-white p-3 rounded-full shadow-lg hover:bg-slate-900 hover:scale-105 transition-all"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

export default App;
