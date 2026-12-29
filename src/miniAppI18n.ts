/**
 * Complete Sinhala (si), English (en), and Tamil (ta) localization dictionary
 * for the FAST X CASH Telegram Mini App.
 *
 * Every key is required in all three languages (enforced by TypeScript and unit tests).
 */

export type MiniAppLang = "si" | "en" | "ta";

export interface MiniAppLocaleStrings {
  // Brand & header
  brandSub: string;
  sessionLive: string;
  sessionGuest: string;
  sessionExpired: string;
  refreshBtn: string;
  refreshing: string;
  lastUpdated: string;

  // Notices & errors
  guestNotice: string;
  sessionExpiredNotice: string;
  retryBtn: string;
  loadErrorAccount: string;
  loadErrorSports: string;
  loadErrorTx: string;
  rateLimitedError: string;
  networkTimeoutError: string;
  openFromTelegramHint: string;

  // Home dashboard
  accountOverview: string;
  welcomeUser: string;
  guestWelcome: string;
  memberIdLabel: string;
  ageVerifiedBadge: string;
  agePendingBadge: string;
  pendingReq: string;
  openTickets: string;
  winRate30d: string;
  roi30d: string;
  quickActions: string;
  depositBtn: string;
  withdrawBtn: string;
  channelBtn: string;
  recentActivity: string;
  viewAllTx: string;
  loadingLabel: string;

  // Sports tab
  sportsPerf: string;
  window30d: string;
  window7d: string;
  winRateLbl: string;
  simRoiLbl: string;
  recordLbl: string;
  netUnitsLbl: string;
  avgOddsLbl: string;
  recentFormLbl: string;
  noRecentForm: string;
  todayPicks: string;
  bestOddsTitle: string;
  liveScores: string;
  filterAll: string;
  sportFootball: string;
  sportCricket: string;
  sportTennis: string;
  sportBasketball: string;
  sportTableTennis: string;
  sportEsports: string;
  sportMma: string;
  sportOther: string;
  noActivePicks: string;
  noBestOdds: string;
  noLiveMatches: string;
  scorePending: string;
  oddsBooksCount: string;
  bestSelectionLabel: string;
  evEdgeLabel: string;

  // Cashier tab & transactions
  cashierActions: string;
  quickAmountsTitle: string;
  limitsRangeNote: string;
  personalLimitNote: string;
  depositPausedNote: string;
  ageConfirmBeforeDeposit: string;
  txHistory: string;
  txFilterAll: string;
  txFilterPending: string;
  txFilterApproved: string;
  txFilterRejected: string;
  noTransactions: string;
  noFilteredTransactions: string;
  depositKind: string;
  withdrawalKind: string;
  receiptAttached: string;
  autoRefreshNote: string;
  txStatusChanged: string;
  txRefreshed: string;

  // Transaction timeline modal
  tlSubmitted: string;
  tlRecorded: string;
  tlReceiptReceived: string;
  tlReceiptVerified: string;
  tlPendingReview: string;
  tlFinalDecision: string;
  tlAwaitingAdmin: string;
  tlReasonPrefix: string;
  tlRefreshStatus: string;
  tlReportIssue: string;
  closeBtn: string;

  // Status labels (always paired with icon + color, never color alone)
  statusPending: string;
  statusApproved: string;
  statusRejected: string;
  statusWon: string;
  statusLost: string;
  statusVoid: string;
  statusPartial: string;
  statusOpen: string;
  statusAnswered: string;
  statusClosed: string;
  statusLive: string;
  statusFullTime: string;
  statusUpcoming: string;

  // Profile, Referrals & Support
  accountSummary: string;
  languageLabel: string;
  refSummary: string;
  totalRefs: string;
  activeRefs: string;
  copyRefLink: string;
  shareRefLink: string;
  shareRefText: string;
  refLinkCopied: string;
  refLinkUnavailable: string;
  refPrivacy: string;
  supportTickets: string;
  newTicketBtn: string;
  noTickets: string;
  ticketModalTitle: string;
  ticketCatDeposit: string;
  ticketCatWithdrawal: string;
  ticketCatAccount: string;
  ticketCatSafety: string;
  ticketCatGeneral: string;
  ticketSubjectPlaceholder: string;
  ticketMessagePlaceholder: string;
  ticketSubmitBtn: string;
  ticketCancelBtn: string;
  ticketValidationErr: string;
  ticketCreatedToast: string;
  ticketReplyPlaceholder: string;
  ticketSendReply: string;
  ticketReplyTooShort: string;
  ticketReplySent: string;
  ticketSupportRole: string;
  ticketUserRole: string;
  ticketNoMessages: string;

  // Security & Responsible Gaming
  notifSafety: string;
  ageTitle: string;
  ageDesc: string;
  ageConfirmedDesc: string;
  txNotif: string;
  txNotifDesc: string;
  supNotif: string;
  supNotifDesc: string;
  sportNotif: string;
  sportNotifDesc: string;
  promoNotif: string;
  promoNotifDesc: string;
  promoBlockedBySelfEx: string;
  rgControlsTitle: string;
  depositLimitTitle: string;
  depositLimitDesc: string;
  depositLimitUnset: string;
  depositLimitSetBtn: string;
  depositLimitModalTitle: string;
  depositLimitPlaceholder: string;
  depositLimitSave: string;
  depositLimitClear: string;
  depositLimitInvalid: string;
  cool24Btn: string;
  cool7dBtn: string;
  selfExcludeBtn: string;
  selfExcludedActiveBtn: string;
  restrictionSelfExcluded: string;
  restrictionCoolingOff: string;
  securityAdvisoryTitle: string;
  securityAdvisoryBody: string;
  rgDisclaimer: string;

  // Confirmation dialogs
  confirmAgeTitle: string;
  confirmAgeBody: string;
  confirmAgeCheck: string;
  confirmAgeAction: string;
  confirmCoolTitle: string;
  confirmCoolBody: string;
  confirmCoolAction: string;
  confirmSelfExTitle: string;
  confirmSelfExBody: string;
  confirmSelfExCheck: string;
  confirmSelfExAction: string;
  confirmRequiredCheckToast: string;
  savedToast: string;

  // Bottom Navigation
  navHome: string;
  navSports: string;
  navCashier: string;
  navProfile: string;
}

export const MINI_APP_I18N: Record<MiniAppLang, MiniAppLocaleStrings> = {
  si: {
    brandSub: "MINI APP",
    sessionLive: "සම්බන්ධයි",
    sessionGuest: "Guest පෙරදසුන",
    sessionExpired: "සැසිය කල් ඉකුත් විය",
    refreshBtn: "යාවත්කාලීන කරන්න",
    refreshing: "යාවත්කාලීන වෙමින්...",
    lastUpdated: "අවසන් යාවත්කාලීනය: {time}",

    guestNotice:
      "ඔබගේ පුද්ගලික ගිණුම, ගනුදෙනු සහ සහාය ටිකට් බැලීමට FAST X CASH Telegram Bot හරහා මෙම Mini App විවෘත කරන්න.",
    sessionExpiredNotice:
      "ඔබගේ Telegram සැසිය කල් ඉකුත් වී ඇත. ආරක්ෂාව සඳහා Bot මෙනුවෙන් Mini App නැවත විවෘත කරන්න.",
    retryBtn: "නැවත උත්සාහ කරන්න",
    loadErrorAccount: "ගිණුම් දත්ත ලබාගැනීමට නොහැකි විය. අන්තර්ජාල සම්බන්ධතාව පරීක්ෂා කර නැවත උත්සාහ කරන්න.",
    loadErrorSports: "ක්‍රීඩා දත්ත තාවකාලිකව ලබාගත නොහැක. නැවත උත්සාහ කරන්න.",
    loadErrorTx: "ගනුදෙනු තත්ත්වය යාවත්කාලීන කිරීමට නොහැකි විය.",
    rateLimitedError: "ඉල්ලීම් ප්‍රමාණය වැඩියි. මොහොතක් රැඳී නැවත උත්සාහ කරන්න.",
    networkTimeoutError: "සම්බන්ධතාව ප්‍රමාද විය. නැවත උත්සාහ කරන්න.",
    openFromTelegramHint: "මෙම ක්‍රියාව සඳහා Telegram Bot හරහා Mini App විවෘත කරන්න.",

    accountOverview: "ගිණුම් සාරාංශය",
    welcomeUser: "ආයුබෝවන්, {name}",
    guestWelcome: "FAST X CASH · පෙරදසුන",
    memberIdLabel: "ID #{id}",
    ageVerifiedBadge: "18+ තහවුරුයි",
    agePendingBadge: "18+ තහවුරු කරන්න",
    pendingReq: "පොරොත්තු",
    openTickets: "විවෘත ටිකට්",
    winRate30d: "දින 30 ජය",
    roi30d: "දින 30 ROI",
    quickActions: "ක්ෂණික පිවිසුම",
    depositBtn: "💳 තැන්පතු",
    withdrawBtn: "💸 මුදල් ගැනීම",
    channelBtn: "📣 නිල චැනලය",
    recentActivity: "මෑත ගනුදෙනු",
    viewAllTx: "සියල්ල බලන්න",
    loadingLabel: "පූරණය වෙමින්...",

    sportsPerf: "ක්‍රීඩා ප්‍රතිඵල වාර්තාව",
    window30d: "දින 30",
    window7d: "දින 7",
    winRateLbl: "ජය ප්‍රතිශතය",
    simRoiLbl: "අනුමාන ROI",
    recordLbl: "ජය / පරාජ",
    netUnitsLbl: "ශුද්ධ ඒකක",
    avgOddsLbl: "සාමාන්‍ය Odds",
    recentFormLbl: "මෑත ප්‍රතිඵල",
    noRecentForm: "තීරණය කළ තරඟ තවම නැත",
    todayPicks: "අද තරඟ තේරීම්",
    bestOddsTitle: "හොඳම Odds සංසන්දනය",
    liveScores: "සජීවී තරඟ මධ්‍යස්ථානය",
    filterAll: "සියල්ල",
    sportFootball: "පාපන්දු",
    sportCricket: "ක්‍රිකට්",
    sportTennis: "ටෙනිස්",
    sportBasketball: "පැසිපන්දු",
    sportTableTennis: "මේස පන්දු",
    sportEsports: "ඊ-ක්‍රීඩා",
    sportMma: "MMA",
    sportOther: "වෙනත්",
    noActivePicks: "දැනට සක්‍රීය තරඟ තේරීම් නොමැත.",
    noBestOdds: "හොඳම Odds දත්ත ඊළඟ scan වාරයෙන් පසු මෙහි දිස්වේ.",
    noLiveMatches: "දැනට සජීවී තරඟ ලකුණු වාර්තා වී නොමැත.",
    scorePending: "ලකුණු බලාපොරොත්තුවෙන්",
    oddsBooksCount: "බුක්මේකර් {count}",
    bestSelectionLabel: "හොඳම තේරීම: {selection}",
    evEdgeLabel: "+{edge}% EV",

    cashierActions: "CASHIER මධ්‍යස්ථානය",
    quickAmountsTitle: "ක්ෂණික තැන්පතු ප්‍රමාණ",
    limitsRangeNote: "සීමාවන්: LKR {min} – LKR {max}",
    personalLimitNote: "ඔබේ පුද්ගලික තැන්පතු සීමාව: LKR {amount}",
    depositPausedNote: "වගකීම්සහගත ක්‍රීඩා සැකසුම නිසා තැන්පතු තාවකාලිකව අත්හිටුවා ඇත.",
    ageConfirmBeforeDeposit: "තැන්පතු කිරීමට පෙර ගිණුමේ 18+ වයස තහවුරු කරන්න.",
    txHistory: "ගනුදෙනු තත්ත්ව පරීක්ෂාව",
    txFilterAll: "සියල්ල",
    txFilterPending: "පොරොත්තු",
    txFilterApproved: "අනුමත",
    txFilterRejected: "ප්‍රතික්ෂේප",
    noTransactions: "තවම ගනුදෙනු කිසිවක් නොමැත.",
    noFilteredTransactions: "මෙම පෙරහනට ගැලපෙන ගනුදෙනු නොමැත.",
    depositKind: "තැන්පතුව",
    withdrawalKind: "මුදල් ගැනීම",
    receiptAttached: "රිසිට්පත ලැබී ඇත",
    autoRefreshNote: "පොරොත්තු ගනුදෙනු තත්ත්වය ස්වයංක්‍රීයව යාවත්කාලීන වේ",
    txStatusChanged: "ගනුදෙනුව #{id} තත්ත්වය {status} ලෙස යාවත්කාලීන විය",
    txRefreshed: "ගනුදෙනු තත්ත්වය යාවත්කාලීන විය",

    tlSubmitted: "ඉල්ලීම යොමු කරන ලදී",
    tlRecorded: "පද්ධතියේ සටහන් විය",
    tlReceiptReceived: "රිසිට්පත ලැබී ඇත",
    tlReceiptVerified: "පද්ධතිය මගින් තහවුරු කර ඇත",
    tlPendingReview: "පරිපාලක පරීක්ෂාව බලාපොරොත්තුවෙන්",
    tlFinalDecision: "අවසන් තීරණය: {status}",
    tlAwaitingAdmin: "පරිපාලක අනුමැතිය බලාපොරොත්තුවෙන්",
    tlReasonPrefix: "හේතුව: {reason}",
    tlRefreshStatus: "🔄 තත්ත්වය යාවත්කාලීන කරන්න",
    tlReportIssue: "🎫 ගැටළුවක් වාර්තා කරන්න",
    closeBtn: "වසන්න",

    statusPending: "පොරොත්තු",
    statusApproved: "අනුමතයි",
    statusRejected: "ප්‍රතික්ෂේපයි",
    statusWon: "ජය",
    statusLost: "පරාජය",
    statusVoid: "අවලංගු",
    statusPartial: "අර්ධ",
    statusOpen: "විවෘතයි",
    statusAnswered: "පිළිතුරු දී ඇත",
    statusClosed: "වසා ඇත",
    statusLive: "සජීවී",
    statusFullTime: "අවසන්",
    statusUpcoming: "ඉදිරි",

    accountSummary: "ගිණුම් තොරතුරු",
    languageLabel: "භාෂාව",
    refSummary: "REFERRAL සාරාංශය",
    totalRefs: "මුළු Referrals",
    activeRefs: "සක්‍රීය",
    copyRefLink: "📋 Referral Link පිටපත් කරන්න",
    shareRefLink: "📤 Telegram හරහා බෙදාගන්න",
    shareRefText: "FAST X CASH Telegram Bot — නොමිලේ ක්‍රීඩා ඉඟි සහ වේගවත් සේවාව (18+)",
    refLinkCopied: "Referral Link පිටපත් කරන ලදී!",
    refLinkUnavailable: "Referral Link දැනට ලබාගත නොහැක.",
    refPrivacy: "වෙනත් පරිශීලකයන්ගේ පුද්ගලික හෝ මුදල් තොරතුරු කිසිවිටෙක හෙළි නොකෙරේ.",
    supportTickets: "සහාය මධ්‍යස්ථානය",
    newTicketBtn: "➕ නව Support Ticket එකක්",
    noTickets: "තවම සහාය ටිකට් කිසිවක් නොමැත.",
    ticketModalTitle: "නව සහාය ටිකට් එකක්",
    ticketCatDeposit: "තැන්පතු සහාය",
    ticketCatWithdrawal: "මුදල් ගැනීමේ සහාය",
    ticketCatAccount: "ගිණුම සහ සැකසුම්",
    ticketCatSafety: "ආරක්ෂාව සහ වගකීම්සහගත ක්‍රීඩා",
    ticketCatGeneral: "සාමාන්‍ය විමසීම",
    ticketSubjectPlaceholder: "මාතෘකාව (උදා: Deposit #10482)",
    ticketMessagePlaceholder: "ඔබේ ගැටළුව පැහැදිලිව විස්තර කරන්න...",
    ticketSubmitBtn: "ටිකට් යොමු කරන්න",
    ticketCancelBtn: "අවලංගු කරන්න",
    ticketValidationErr: "මාතෘකාව සහ පණිවිඩය අවම අකුරු 3ක් විය යුතුය.",
    ticketCreatedToast: "ටිකට් #{id} සාර්ථකව නිර්මාණය විය",
    ticketReplyPlaceholder: "ඔබේ පිළිතුර මෙහි ලියන්න...",
    ticketSendReply: "පිළිතුර යවන්න",
    ticketReplyTooShort: "කරුණාකර පිළිතුරක් ඇතුළත් කරන්න.",
    ticketReplySent: "පිළිතුර යවන ලදී",
    ticketSupportRole: "සහාය කණ්ඩායම",
    ticketUserRole: "ඔබ",
    ticketNoMessages: "තවම පණිවිඩ කිසිවක් නොමැත.",

    notifSafety: "දැනුම්දීම් සහ ආරක්ෂාව",
    ageTitle: "18+ වයස තහවුරු කිරීම",
    ageDesc: "ක්‍රීඩා සහ Cashier සේවා සඳහා අත්‍යවශ්‍යයි",
    ageConfirmedDesc: "තහවුරු කර ඇත · {date}",
    txNotif: "ගනුදෙනු දැනුම්දීම්",
    txNotifDesc: "තැන්පතු සහ මුදල් ගැනීමේ අනුමැති",
    supNotif: "Support පිළිතුරු",
    supNotifDesc: "ඔබේ සහාය ටිකට් සඳහා පිළිතුරු",
    sportNotif: "ක්‍රීඩා දැනුම්දීම්",
    sportNotifDesc: "විකල්ප ඉඟි සහ ප්‍රතිඵල දැනුම්දීම්",
    promoNotif: "ප්‍රවර්ධන පණිවිඩ",
    promoNotifDesc: "විකල්ප ප්‍රවර්ධන (මුලින්ම අක්‍රීයයි)",
    promoBlockedBySelfEx: "Self-Exclusion සක්‍රීය නිසා ප්‍රවර්ධන අවහිර කර ඇත.",
    rgControlsTitle: "වගකීම්සහගත ක්‍රීඩා පාලන",
    depositLimitTitle: "පුද්ගලික තැන්පතු සීමාව",
    depositLimitDesc: "තනි තැන්පතුවක් සඳහා ඔබේ උපරිම සීමාව",
    depositLimitUnset: "සකසා නැත",
    depositLimitSetBtn: "සීමාව සකසන්න",
    depositLimitModalTitle: "පුද්ගලික තැන්පතු සීමාව (LKR)",
    depositLimitPlaceholder: "උදා: 10000",
    depositLimitSave: "සීමාව සුරකින්න",
    depositLimitClear: "සීමාව ඉවත් කරන්න",
    depositLimitInvalid: "LKR {min} සහ LKR {max} අතර සම්පූර්ණ අගයක් ඇතුළත් කරන්න.",
    cool24Btn: "⏸ පැය 24 විරාමය",
    cool7dBtn: "⏸ දින 7 විරාමය",
    selfExcludeBtn: "🛑 Self-Exclusion",
    selfExcludedActiveBtn: "🛑 Self-Exclusion සක්‍රීයයි",
    restrictionSelfExcluded:
      "🛑 Self-Exclusion සක්‍රීයයි. තැන්පතු සහ ප්‍රවර්ධන අවහිර කර ඇත; මුදල් ගැනීම් සහ සහාය සේවා තවදුරටත් ලබාගත හැක.",
    restrictionCoolingOff:
      "⏸ Cooling-Off විරාමය {until} දක්වා සක්‍රීයයි. එතෙක් තැන්පතු තාවකාලිකව අත්හිටුවා ඇත.",
    securityAdvisoryTitle: "ආරක්ෂක උපදෙස්",
    securityAdvisoryBody:
      "බැංකු මුරපද, PIN, OTP, කාඩ් අංක හෝ 1xBet මුරපද කිසිවෙකුට ලබා නොදෙන්න. FAST X CASH කිසිවිටෙක ඔබගේ OTP හෝ මුරපද නොවිමසයි.",
    rgDisclaimer:
      "18+ පමණි. ඔබට අහිමි වීම දරාගත හැකි මුදලක් පමණක් භාවිතා කරන්න. කිසිදු ක්‍රීඩා ප්‍රතිඵලයක් හෝ ලාභයක් සහතික නොකෙරේ.",

    confirmAgeTitle: "18+ වයස සහ නියමයන් තහවුරු කිරීම",
    confirmAgeBody:
      "FAST X CASH සේවාව භාවිතා කිරීම සඳහා ඔබට වයස අවුරුදු 18 හෝ ඊට වැඩි විය යුතුය. ක්‍රීඩා ප්‍රතිඵල සහතික නොවන බවත් වගකීමෙන් කටයුතු කරන බවත් තහවුරු කරන්න.",
    confirmAgeCheck: "මම වයස 18+ බවත් වගකීම්සහගත ක්‍රීඩා නියමයන් පිළිගන්නා බවත් තහවුරු කරමි.",
    confirmAgeAction: "18+ තහවුරු කරන්න",
    confirmCoolTitle: "විරාම කාලයක් (Cooling-Off) සක්‍රීය කරන්නද?",
    confirmCoolBody:
      "මෙම විරාම කාලය තුළ නව තැන්පතු අවහිර වේ. පවතින මුදල් ගැනීම් සහ සහාය ටිකට් සාමාන්‍ය පරිදි ක්‍රියාත්මක වේ. ක්‍රියාත්මක විරාමයක් කෙටි කළ නොහැක.",
    confirmCoolAction: "විරාමය සක්‍රීය කරන්න",
    confirmSelfExTitle: "Self-Exclusion සක්‍රීය කරන්නද?",
    confirmSelfExBody:
      "Self-Exclusion සක්‍රීය කළ පසු තැන්පතු සහ ප්‍රවර්ධන පණිවිඩ වහාම අවහිර වේ. මුදල් ගැනීම් සහ සහාය සේවා විවෘතව පවතී. මෙය Mini App තුළින් ඉවත් කළ නොහැක — ඉවත් කිරීමට සහාය කණ්ඩායමේ තහවුරු කිරීම අවශ්‍ය වේ.",
    confirmSelfExCheck: "මෙය වහාම ක්‍රියාත්මක වන අතර Mini App තුළින් අවලංගු කළ නොහැකි බව මම වටහා ගනිමි.",
    confirmSelfExAction: "Self-Exclusion සක්‍රීය කරන්න",
    confirmRequiredCheckToast: "ඉදිරියට යාමට පෙර තහවුරු කිරීමේ කොටුව සලකුණු කරන්න.",
    savedToast: "සැකසුම් සුරකින ලදී",

    navHome: "මුල් පිටුව",
    navSports: "ක්‍රීඩා",
    navCashier: "Cashier",
    navProfile: "ගිණුම",
  },

  en: {
    brandSub: "MINI APP",
    sessionLive: "Connected",
    sessionGuest: "Guest Preview",
    sessionExpired: "Session Expired",
    refreshBtn: "Refresh",
    refreshing: "Refreshing...",
    lastUpdated: "Updated: {time}",

    guestNotice:
      "Open this Mini App from the FAST X CASH Telegram Bot to view your personal account, transactions, and support tickets.",
    sessionExpiredNotice:
      "Your Telegram session has expired. For your security, please reopen the Mini App from the Bot menu.",
    retryBtn: "Retry",
    loadErrorAccount: "Unable to load your account data. Check your connection and try again.",
    loadErrorSports: "Sports data is temporarily unavailable. Tap retry to reload.",
    loadErrorTx: "Could not refresh transaction status right now.",
    rateLimitedError: "Too many requests. Please wait a moment before trying again.",
    networkTimeoutError: "Request timed out. Please try again.",
    openFromTelegramHint: "Open this Mini App from Telegram to perform this action.",

    accountOverview: "ACCOUNT OVERVIEW",
    welcomeUser: "Welcome, {name}",
    guestWelcome: "FAST X CASH · Guest Preview",
    memberIdLabel: "ID #{id}",
    ageVerifiedBadge: "18+ Verified",
    agePendingBadge: "Confirm 18+",
    pendingReq: "Pending",
    openTickets: "Tickets",
    winRate30d: "30D Win",
    roi30d: "30D ROI",
    quickActions: "QUICK ACTIONS",
    depositBtn: "💳 Deposit",
    withdrawBtn: "💸 Withdraw",
    channelBtn: "📣 Official Channel",
    recentActivity: "RECENT ACTIVITY",
    viewAllTx: "View All",
    loadingLabel: "Loading...",

    sportsPerf: "SPORTS PERFORMANCE",
    window30d: "30 Days",
    window7d: "7 Days",
    winRateLbl: "Win Rate",
    simRoiLbl: "Sim. ROI",
    recordLbl: "W / L",
    netUnitsLbl: "Net Units",
    avgOddsLbl: "Avg Odds",
    recentFormLbl: "Recent Form",
    noRecentForm: "No settled picks yet",
    todayPicks: "DAILY MATCH PICKS",
    bestOddsTitle: "BEST ODDS COMPARISON",
    liveScores: "LIVE MATCH CENTRE",
    filterAll: "All",
    sportFootball: "Football",
    sportCricket: "Cricket",
    sportTennis: "Tennis",
    sportBasketball: "Basketball",
    sportTableTennis: "Table Tennis",
    sportEsports: "Esports",
    sportMma: "MMA",
    sportOther: "Other",
    noActivePicks: "No active match picks right now.",
    noBestOdds: "Best Odds snapshots appear automatically after the next scan.",
    noLiveMatches: "No live matches tracked at the moment.",
    scorePending: "Score pending",
    oddsBooksCount: "{count} Books",
    bestSelectionLabel: "Best Pick: {selection}",
    evEdgeLabel: "+{edge}% EV",

    cashierActions: "CASHIER CENTRE",
    quickAmountsTitle: "QUICK DEPOSIT PRESETS",
    limitsRangeNote: "Limits: LKR {min} – LKR {max}",
    personalLimitNote: "Personal deposit cap: LKR {amount}",
    depositPausedNote: "Deposits are paused by your responsible-gaming setting.",
    ageConfirmBeforeDeposit: "Confirm 18+ age in Profile before making a deposit.",
    txHistory: "TRANSACTION TRACKER",
    txFilterAll: "All",
    txFilterPending: "Pending",
    txFilterApproved: "Approved",
    txFilterRejected: "Rejected",
    noTransactions: "No transactions yet.",
    noFilteredTransactions: "No transactions match this filter.",
    depositKind: "Deposit",
    withdrawalKind: "Withdrawal",
    receiptAttached: "Receipt attached",
    autoRefreshNote: "Pending statuses auto-refresh every 30s",
    txStatusChanged: "Transaction #{id} updated to {status}",
    txRefreshed: "Transaction statuses refreshed",

    tlSubmitted: "Request Submitted",
    tlRecorded: "Recorded in system",
    tlReceiptReceived: "Receipt Received",
    tlReceiptVerified: "Stored securely in system",
    tlPendingReview: "Pending Admin Verification",
    tlFinalDecision: "Final Decision: {status}",
    tlAwaitingAdmin: "Awaiting admin action",
    tlReasonPrefix: "Reason: {reason}",
    tlRefreshStatus: "🔄 Refresh Status",
    tlReportIssue: "🎫 Report an Issue",
    closeBtn: "Close",

    statusPending: "Pending",
    statusApproved: "Approved",
    statusRejected: "Rejected",
    statusWon: "Won",
    statusLost: "Lost",
    statusVoid: "Void",
    statusPartial: "Partial",
    statusOpen: "Open",
    statusAnswered: "Answered",
    statusClosed: "Closed",
    statusLive: "Live",
    statusFullTime: "Full Time",
    statusUpcoming: "Upcoming",

    accountSummary: "ACCOUNT DETAILS",
    languageLabel: "Language",
    refSummary: "REFERRAL SUMMARY",
    totalRefs: "Total Referrals",
    activeRefs: "Active",
    copyRefLink: "📋 Copy Referral Link",
    shareRefLink: "📤 Share in Telegram",
    shareRefText: "FAST X CASH Telegram Bot — Free sports tips & fast cashier support (18+)",
    refLinkCopied: "Referral link copied!",
    refLinkUnavailable: "Referral link unavailable.",
    refPrivacy: "Other users' personal details and financial activity are never disclosed.",
    supportTickets: "SUPPORT CENTRE",
    newTicketBtn: "➕ New Support Ticket",
    noTickets: "No support tickets yet.",
    ticketModalTitle: "New Support Ticket",
    ticketCatDeposit: "Deposit Support",
    ticketCatWithdrawal: "Withdrawal Support",
    ticketCatAccount: "Account & Settings",
    ticketCatSafety: "Safety & Responsible Play",
    ticketCatGeneral: "General Inquiry",
    ticketSubjectPlaceholder: "Subject (e.g. Deposit #10482)",
    ticketMessagePlaceholder: "Describe your issue clearly...",
    ticketSubmitBtn: "Submit Ticket",
    ticketCancelBtn: "Cancel",
    ticketValidationErr: "Enter a subject and message (minimum 3 characters).",
    ticketCreatedToast: "Ticket #{id} created",
    ticketReplyPlaceholder: "Write your reply...",
    ticketSendReply: "Send Reply",
    ticketReplyTooShort: "Please enter a reply.",
    ticketReplySent: "Reply sent",
    ticketSupportRole: "Support Team",
    ticketUserRole: "You",
    ticketNoMessages: "No messages yet.",

    notifSafety: "NOTIFICATIONS & SAFETY",
    ageTitle: "18+ Age Confirmation",
    ageDesc: "Required for sports & cashier services",
    ageConfirmedDesc: "Verified · {date}",
    txNotif: "Transaction Updates",
    txNotifDesc: "Deposit & withdrawal approvals",
    supNotif: "Support Replies",
    supNotifDesc: "Responses to your tickets",
    sportNotif: "Sports Updates",
    sportNotifDesc: "Optional tips & results alerts",
    promoNotif: "Promotional Messages",
    promoNotifDesc: "Optional marketing (Off by default)",
    promoBlockedBySelfEx: "Promotions are locked off while Self-Exclusion is active.",
    rgControlsTitle: "RESPONSIBLE GAMING CONTROLS",
    depositLimitTitle: "Personal Deposit Cap",
    depositLimitDesc: "Self-imposed single deposit limit",
    depositLimitUnset: "Not set",
    depositLimitSetBtn: "Set Cap",
    depositLimitModalTitle: "Personal Deposit Cap (LKR)",
    depositLimitPlaceholder: "e.g. 10000",
    depositLimitSave: "Save Cap",
    depositLimitClear: "Remove Cap",
    depositLimitInvalid: "Enter a whole number between LKR {min} and LKR {max}.",
    cool24Btn: "⏸ 24h Break",
    cool7dBtn: "⏸ 7d Break",
    selfExcludeBtn: "🛑 Self-Exclude",
    selfExcludedActiveBtn: "🛑 Self-Exclusion Active",
    restrictionSelfExcluded:
      "🛑 Self-exclusion is active. Deposits & promotions are blocked; withdrawals and support remain available.",
    restrictionCoolingOff:
      "⏸ Cooling-off break is active until {until}. Deposits are temporarily paused.",
    securityAdvisoryTitle: "SECURITY REMINDER",
    securityAdvisoryBody:
      "Never share bank passwords, PINs, OTPs, card numbers, or 1xBet credentials with anyone. FAST X CASH will never ask for your password or OTP.",
    rgDisclaimer:
      "18+ only. Never wager money you cannot afford to lose. Sports outcomes and profits are never guaranteed.",

    confirmAgeTitle: "Confirm 18+ Age & Responsible Play",
    confirmAgeBody:
      "You must be 18 or older to use FAST X CASH sports & cashier services. Please confirm you meet the age requirement and understand that outcomes are never guaranteed.",
    confirmAgeCheck: "I confirm I am 18+ and accept the responsible gaming terms.",
    confirmAgeAction: "Confirm 18+",
    confirmCoolTitle: "Activate Cooling-Off Break?",
    confirmCoolBody:
      "New deposits will be paused during your break. Withdrawals and Support remain fully available. An active cooling-off break cannot be shortened.",
    confirmCoolAction: "Activate Break",
    confirmSelfExTitle: "Activate Self-Exclusion?",
    confirmSelfExBody:
      "Deposits and promotional messages will be blocked immediately. Withdrawals and Support remain available. Self-exclusion cannot be lifted from the Mini App — it requires verified support review.",
    confirmSelfExCheck: "I understand this takes effect immediately and cannot be reversed here.",
    confirmSelfExAction: "Confirm Self-Exclusion",
    confirmRequiredCheckToast: "Please tick the confirmation box to continue.",
    savedToast: "Saved",

    navHome: "Home",
    navSports: "Sports",
    navCashier: "Cashier",
    navProfile: "Profile",
  },

  ta: {
    brandSub: "MINI APP",
    sessionLive: "இணைக்கப்பட்டது",
    sessionGuest: "விருந்தினர் பார்வை",
    sessionExpired: "அமர்வு முடிந்தது",
    refreshBtn: "புதுப்பி",
    refreshing: "புதுப்பிக்கிறது...",
    lastUpdated: "புதுப்பிப்பு: {time}",

    guestNotice:
      "உங்கள் தனிப்பட்ட கணக்கு, பரிவர்த்தனைகள் மற்றும் ஆதரவு டிக்கெட்டுகளைப் பார்க்க FAST X CASH Telegram Bot வழியாக இந்த Mini App-ஐ திறக்கவும்.",
    sessionExpiredNotice:
      "உங்கள் Telegram அமர்வு காலாவதியாகிவிட்டது. பாதுகாப்பிற்காக Bot மெனுவிலிருந்து Mini App-ஐ மீண்டும் திறக்கவும்.",
    retryBtn: "மீண்டும் முயற்சி",
    loadErrorAccount: "கணக்கு விவரங்களைப் பெற முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    loadErrorSports: "விளையாட்டுத் தரவு தற்காலிகமாக கிடைக்கவில்லை. மீண்டும் முயற்சிக்கவும்.",
    loadErrorTx: "பரிவர்த்தனை நிலையை இப்போது புதுப்பிக்க முடியவில்லை.",
    rateLimitedError: "அதிக கோரிக்கைகள் அனுப்பப்பட்டுள்ளன. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.",
    networkTimeoutError: "இணைப்பு நேரம் முடிந்தது. மீண்டும் முயற்சிக்கவும்.",
    openFromTelegramHint: "இந்தச் செயலுக்கு Telegram Bot வழியாக Mini App-ஐ திறக்கவும்.",

    accountOverview: "கணக்கு சுருக்கம்",
    welcomeUser: "வணக்கம், {name}",
    guestWelcome: "FAST X CASH · விருந்தினர் பார்வை",
    memberIdLabel: "ID #{id}",
    ageVerifiedBadge: "18+ உறுதி",
    agePendingBadge: "18+ உறுதிப்படுத்து",
    pendingReq: "நிலுவை",
    openTickets: "திறந்த டிக்கெட்",
    winRate30d: "30நாள் வெற்றி",
    roi30d: "30நாள் ROI",
    quickActions: "விரைவு செயல்கள்",
    depositBtn: "💳 வைப்பு",
    withdrawBtn: "💸 எடுப்பு",
    channelBtn: "📣 அதிகாரப்பூர்வ சேனல்",
    recentActivity: "சமீபத்திய செயல்பாடு",
    viewAllTx: "அனைத்தும்",
    loadingLabel: "ஏற்றுகிறது...",

    sportsPerf: "விளையாட்டு செயல்திறன்",
    window30d: "30 நாட்கள்",
    window7d: "7 நாட்கள்",
    winRateLbl: "வெற்றி விகிதம்",
    simRoiLbl: "மதிப்பீட்டு ROI",
    recordLbl: "வெற்றி / தோல்வி",
    netUnitsLbl: "நிகர அலகு",
    avgOddsLbl: "சராசரி Odds",
    recentFormLbl: "சமீபத்திய முடிவுகள்",
    noRecentForm: "முடிவான தேர்வுகள் இன்னும் இல்லை",
    todayPicks: "இன்றைய போட்டித் தேர்வுகள்",
    bestOddsTitle: "சிறந்த Odds ஒப்பீடு",
    liveScores: "நேரடி போட்டி மையம்",
    filterAll: "அனைத்தும்",
    sportFootball: "கால்பந்து",
    sportCricket: "கிரிக்கெட்",
    sportTennis: "டென்னிஸ்",
    sportBasketball: "கூடைப்பந்து",
    sportTableTennis: "டேபிள் டென்னிஸ்",
    sportEsports: "இ-ஸ்போர்ட்ஸ்",
    sportMma: "MMA",
    sportOther: "மற்றவை",
    noActivePicks: "தற்போது செயலில் உள்ள தேர்வுகள் இல்லை.",
    noBestOdds: "அடுத்த ஸ்கேனுக்குப் பிறகு சிறந்த Odds இங்கே தோன்றும்.",
    noLiveMatches: "தற்போது நேரடிப் போட்டிகள் இல்லை.",
    scorePending: "மதிப்பெண் நிலுவையில்",
    oddsBooksCount: "{count} புத்தகங்கள்",
    bestSelectionLabel: "சிறந்த தேர்வு: {selection}",
    evEdgeLabel: "+{edge}% EV",

    cashierActions: "CASHIER மையம்",
    quickAmountsTitle: "விரைவு வைப்புத் தொகைகள்",
    limitsRangeNote: "வரம்புகள்: LKR {min} – LKR {max}",
    personalLimitNote: "உங்கள் தனிப்பட்ட வைப்பு வரம்பு: LKR {amount}",
    depositPausedNote: "பொறுப்பான விளையாட்டு அமைப்பால் வைப்பு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது.",
    ageConfirmBeforeDeposit: "வைப்பு செய்வதற்கு முன் சுயவிவரத்தில் 18+ வயதை உறுதிப்படுத்தவும்.",
    txHistory: "பரிவர்த்தனை கண்காணிப்பு",
    txFilterAll: "அனைத்தும்",
    txFilterPending: "நிலுவை",
    txFilterApproved: "அனுமதி",
    txFilterRejected: "நிராகரிப்பு",
    noTransactions: "பரிவர்த்தனைகள் இன்னும் இல்லை.",
    noFilteredTransactions: "இந்த வடிகட்டிக்கு பொருந்தும் பரிவர்த்தனைகள் இல்லை.",
    depositKind: "வைப்பு",
    withdrawalKind: "பணம் எடுப்பு",
    receiptAttached: "ரசீது இணைக்கப்பட்டுள்ளது",
    autoRefreshNote: "நிலுவை பரிவர்த்தனைகள் தானாக புதுப்பிக்கப்படும்",
    txStatusChanged: "பரிவர்த்தனை #{id} நிலை {status} என புதுப்பிக்கப்பட்டது",
    txRefreshed: "பரிவர்த்தனை நிலை புதுப்பிக்கப்பட்டது",

    tlSubmitted: "கோரிக்கை சமர்ப்பிக்கப்பட்டது",
    tlRecorded: "அமைப்பில் பதிவு செய்யப்பட்டது",
    tlReceiptReceived: "ரசீது பெறப்பட்டது",
    tlReceiptVerified: "பாதுகாப்பாக பதிவு செய்யப்பட்டது",
    tlPendingReview: "நிர்வாக சரிபார்ப்பு நிலுவையில்",
    tlFinalDecision: "இறுதி முடிவு: {status}",
    tlAwaitingAdmin: "நிர்வாக ஒப்புதலுக்காகக் காத்திருக்கிறது",
    tlReasonPrefix: "காரணம்: {reason}",
    tlRefreshStatus: "🔄 நிலையைப் புதுப்பி",
    tlReportIssue: "🎫 சிக்கலைப் புகாரளி",
    closeBtn: "மூடு",

    statusPending: "நிலுவை",
    statusApproved: "அனுமதி",
    statusRejected: "நிராகரிப்பு",
    statusWon: "வெற்றி",
    statusLost: "தோல்வி",
    statusVoid: "ரத்து",
    statusPartial: "பகுதி",
    statusOpen: "திறந்தது",
    statusAnswered: "பதிலளிக்கப்பட்டது",
    statusClosed: "மூடப்பட்டது",
    statusLive: "நேரடி",
    statusFullTime: "முடிவு",
    statusUpcoming: "வரவிருக்கும்",

    accountSummary: "கணக்கு விவரங்கள்",
    languageLabel: "மொழி",
    refSummary: "REFERRAL சுருக்கம்",
    totalRefs: "மொத்த Referrals",
    activeRefs: "செயலில்",
    copyRefLink: "📋 Referral இணைப்பை நகலெடு",
    shareRefLink: "📤 Telegram-இல் பகிர்",
    shareRefText: "FAST X CASH Telegram Bot — இலவச விளையாட்டு குறிப்புகள் & விரைவு சேவை (18+)",
    refLinkCopied: "Referral இணைப்பு நகலெடுக்கப்பட்டது!",
    refLinkUnavailable: "Referral இணைப்பு கிடைக்கவில்லை.",
    refPrivacy: "மற்ற பயனர்களின் தனிப்பட்ட அல்லது நிதி விவரங்கள் ஒருபோதும் பகிரப்படாது.",
    supportTickets: "ஆதரவு மையம்",
    newTicketBtn: "➕ புதிய ஆதரவு டிக்கெட்",
    noTickets: "ஆதரவு டிக்கெட்டுகள் இன்னும் இல்லை.",
    ticketModalTitle: "புதிய ஆதரவு டிக்கெட்",
    ticketCatDeposit: "வைப்பு ஆதரவு",
    ticketCatWithdrawal: "எடுப்பு ஆதரவு",
    ticketCatAccount: "கணக்கு & அமைப்புகள்",
    ticketCatSafety: "பாதுகாப்பு & பொறுப்பான விளையாட்டு",
    ticketCatGeneral: "பொது விசாரணை",
    ticketSubjectPlaceholder: "தலைப்பு (எ.கா: Deposit #10482)",
    ticketMessagePlaceholder: "உங்கள் சிக்கலைத் தெளிவாக விவரிக்கவும்...",
    ticketSubmitBtn: "டிக்கெட் அனுப்பு",
    ticketCancelBtn: "ரத்து",
    ticketValidationErr: "தலைப்பு மற்றும் செய்தி குறைந்தது 3 எழுத்துகள் இருக்க வேண்டும்.",
    ticketCreatedToast: "டிக்கெட் #{id} உருவாக்கப்பட்டது",
    ticketReplyPlaceholder: "உங்கள் பதிலை எழுதுங்கள்...",
    ticketSendReply: "பதில் அனுப்பு",
    ticketReplyTooShort: "தயவுசெய்து ஒரு பதிலை உள்ளிடவும்.",
    ticketReplySent: "பதில் அனுப்பப்பட்டது",
    ticketSupportRole: "ஆதரவு குழு",
    ticketUserRole: "நீங்கள்",
    ticketNoMessages: "செய்திகள் இன்னும் இல்லை.",

    notifSafety: "அறிவிப்பு & பாதுகாப்பு",
    ageTitle: "18+ வயது உறுதிப்படுத்தல்",
    ageDesc: "விளையாட்டு & Cashier சேவைகளுக்கு அவசியம்",
    ageConfirmedDesc: "உறுதிப்படுத்தப்பட்டது · {date}",
    txNotif: "பரிவர்த்தனை அறிவிப்புகள்",
    txNotifDesc: "வைப்பு & எடுப்பு ஒப்புதல்கள்",
    supNotif: "ஆதரவு பதில்கள்",
    supNotifDesc: "உங்கள் டிக்கெட்டுகளுக்கான பதில்கள்",
    sportNotif: "விளையாட்டு அறிவிப்புகள்",
    sportNotifDesc: "விருப்ப குறிப்புகள் & முடிவுகள்",
    promoNotif: "விளம்பர செய்திகள்",
    promoNotifDesc: "விருப்ப விளம்பரங்கள் (இயல்பாக முடக்கப்பட்டது)",
    promoBlockedBySelfEx: "சுய விலக்கு செயலில் உள்ளதால் விளம்பரங்கள் முடக்கப்பட்டுள்ளன.",
    rgControlsTitle: "பொறுப்பான விளையாட்டுக் கட்டுப்பாடுகள்",
    depositLimitTitle: "தனிப்பட்ட வைப்பு வரம்பு",
    depositLimitDesc: "ஒரு வைப்பிற்கான உங்கள் அதிகபட்ச வரம்பு",
    depositLimitUnset: "அமைக்கப்படவில்லை",
    depositLimitSetBtn: "வரம்பு அமை",
    depositLimitModalTitle: "தனிப்பட்ட வைப்பு வரம்பு (LKR)",
    depositLimitPlaceholder: "எ.கா: 10000",
    depositLimitSave: "வரம்பைச் சேமி",
    depositLimitClear: "வரம்பை நீக்கு",
    depositLimitInvalid: "LKR {min} மற்றும் LKR {max} இடையே முழு எண்ணை உள்ளிடவும்.",
    cool24Btn: "⏸ 24மணி இடைவெளி",
    cool7dBtn: "⏸ 7நாள் இடைவெளி",
    selfExcludeBtn: "🛑 சுய விலக்கு",
    selfExcludedActiveBtn: "🛑 சுய விலக்கு செயலில்",
    restrictionSelfExcluded:
      "🛑 சுய விலக்கு செயலில் உள்ளது. வைப்பு மற்றும் விளம்பரங்கள் தடை செய்யப்பட்டுள்ளன; பணம் எடுப்பு மற்றும் ஆதரவு தொடர்ந்து கிடைக்கும்.",
    restrictionCoolingOff:
      "⏸ Cooling-Off இடைவெளி {until} வரை செயலில் உள்ளது. வைப்புகள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.",
    securityAdvisoryTitle: "பாதுகாப்பு நினைவூட்டல்",
    securityAdvisoryBody:
      "வங்கி கடவுச்சொல், PIN, OTP, அட்டை எண் அல்லது 1xBet கடவுச்சொல்லை யாருடனும் பகிர வேண்டாம். FAST X CASH ஒருபோதும் உங்கள் OTP அல்லது கடவுச்சொல்லை கேட்காது.",
    rgDisclaimer:
      "18+ மட்டும். இழக்கக்கூடிய தொகையை மட்டுமே பயன்படுத்துங்கள். எந்த விளையாட்டு முடிவும் லாபமும் உத்தரவாதம் இல்லை.",

    confirmAgeTitle: "18+ வயது & பொறுப்பான விளையாட்டு உறுதி",
    confirmAgeBody:
      "FAST X CASH சேவைகளைப் பயன்படுத்த உங்களுக்கு 18 வயது அல்லது அதற்கு மேல் இருக்க வேண்டும். முடிவுகள் உத்தரவாதம் இல்லை என்பதைப் புரிந்துகொண்டு உறுதிப்படுத்தவும்.",
    confirmAgeCheck: "எனக்கு 18+ வயது என்பதை உறுதிப்படுத்தி பொறுப்பான விளையாட்டு விதிகளை ஏற்கிறேன்.",
    confirmAgeAction: "18+ உறுதிப்படுத்து",
    confirmCoolTitle: "இடைவெளி (Cooling-Off) செயல்படுத்தவா?",
    confirmCoolBody:
      "இந்த இடைவெளி காலத்தில் புதிய வைப்புகள் நிறுத்தப்படும். பணம் எடுப்பு மற்றும் ஆதரவு தொடர்ந்து கிடைக்கும். செயலில் உள்ள இடைவெளியைக் குறைக்க முடியாது.",
    confirmCoolAction: "இடைவெளியை இயக்கு",
    confirmSelfExTitle: "சுய விலக்கு (Self-Exclusion) செயல்படுத்தவா?",
    confirmSelfExBody:
      "வைப்புகள் மற்றும் விளம்பர செய்திகள் உடனடியாகத் தடை செய்யப்படும். பணம் எடுப்பு மற்றும் ஆதரவு தொடர்ந்து கிடைக்கும். இதை Mini App வழியாக நீக்க முடியாது — ஆதரவு குழுவின் சரிபார்ப்பு தேவை.",
    confirmSelfExCheck: "இது உடனடியாக அமலுக்கு வரும் மற்றும் இங்கிருந்து நீக்க முடியாது என்பதைப் புரிந்துகொள்கிறேன்.",
    confirmSelfExAction: "சுய விலக்கை உறுதிப்படுத்து",
    confirmRequiredCheckToast: "தொடர உறுதிப்படுத்தல் பெட்டியைத் தேர்ந்தெடுக்கவும்.",
    savedToast: "சேமிக்கப்பட்டது",

    navHome: "முகப்பு",
    navSports: "விளையாட்டு",
    navCashier: "Cashier",
    navProfile: "சுயவிவரம்",
  },
};
