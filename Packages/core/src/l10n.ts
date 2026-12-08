// 文言（Swift 版の L10n.swift）。言語は端末の優先言語から決める（ja / en / zh-Hans / zh-Hant / ko、それ以外は en）。

export const languages = ["en", "ja", "zh-Hans", "zh-Hant", "ko"] as const;
export type Language = (typeof languages)[number];

const en = {
  addPerson: "Add Person…",
  editPerson: "Edit %@",
  addButton: "Add",
  saveButton: "Save",
  cancel: "Cancel",
  dialogHint: "Drop an image or use “Choose…” for the icon. Otherwise the emoji or the first letter of the name is used.",
  invalidInput: "Invalid input",
  invalidInputDetail: "Enter a name and pick a time zone from the list (type a city name such as “tokyo” to filter).",
  name: "Name",
  emoji: "Emoji",
  timeZone: "Time Zone",
  chooseImage: "Choose…",
  clearImage: "Clear",
  chooseImageMessage: "Choose an image for the icon",
  noPeople: "No one added yet",
  me: "Me",
  menuBarDisplay: "Menu Bar Display",
  showName: "Name",
  showDate: "Date",
  showWeekday: "Weekday",
  showSeconds: "Seconds",
  launchAtLogin: "Launch at Login",
  openConfigFolder: "Open Settings Folder",
  quit: "Quit imagoro-time",
  edit: "Edit…",
  moveUp: "Move Up",
  moveDown: "Move Down",
  remove: "Remove",
  nextDay: "tomorrow",
  prevDay: "yesterday",
  phaseLateNight: "Late night",
  phaseEarlyMorning: "Early morning",
  phaseMorning: "Morning",
  phaseAfternoon: "Afternoon",
  phaseEvening: "Evening",
  phaseNight: "Night",
  emptyTooltip: "Use “Add Person…” to get started",
  loadFailed: "Could not read people.json. Fix or remove the file, then reopen imagoro-time.",
  saveFailed: "Could not save the settings.",
  iconFailed: "Could not use the image.",
  loginItemFailed: "Could not change Launch at Login.",
  loginItemApproval: "Allow imagoro-time in System Settings › General › Login Items.",
} as const;

export type TextKey = keyof typeof en;
type Table = { readonly [K in TextKey]: string };

const ja: Table = {
  addPerson: "人を追加…",
  editPerson: "%@ を編集",
  addButton: "追加",
  saveButton: "保存",
  cancel: "キャンセル",
  dialogHint: "アイコンは画像をドロップするか「選択…」から。無ければ絵文字か頭文字になります。",
  invalidInput: "入力が不正です",
  invalidInputDetail: "名前を入れ、タイムゾーンは一覧から選んでください (「tokyo」のように都市名を打つと絞り込めます)。",
  name: "名前",
  emoji: "絵文字",
  timeZone: "タイムゾーン",
  chooseImage: "選択…",
  clearImage: "消去",
  chooseImageMessage: "アイコンにする画像を選択",
  noPeople: "まだ誰も登録されていません",
  me: "自分",
  menuBarDisplay: "メニューバーの表示",
  showName: "名前",
  showDate: "日付",
  showWeekday: "曜日",
  showSeconds: "秒",
  launchAtLogin: "ログイン時に起動",
  openConfigFolder: "設定フォルダを開く",
  quit: "imagoro-time を終了",
  edit: "編集…",
  moveUp: "上へ",
  moveDown: "下へ",
  remove: "削除",
  nextDay: "翌日",
  prevDay: "前日",
  phaseLateNight: "深夜",
  phaseEarlyMorning: "早朝",
  phaseMorning: "朝",
  phaseAfternoon: "昼",
  phaseEvening: "夕方",
  phaseNight: "夜",
  emptyTooltip: "「人を追加…」から登録してください",
  loadFailed: "people.json を読めませんでした。ファイルを直すか消してから、imagoro-time を開き直してください。",
  saveFailed: "設定を保存できませんでした。",
  iconFailed: "画像を使えませんでした。",
  loginItemFailed: "ログイン時に起動を切り替えられませんでした。",
  loginItemApproval: "システム設定 › 一般 › ログイン項目 で imagoro-time を許可してください。",
};

const zhHans: Table = {
  addPerson: "添加联系人…",
  editPerson: "编辑 %@",
  addButton: "添加",
  saveButton: "保存",
  cancel: "取消",
  dialogHint: "拖入图片或点击“选择…”设置头像；否则使用表情符号或名字首字母。",
  invalidInput: "输入无效",
  invalidInputDetail: "请输入名字，并从列表中选择时区 ID(例如 Europe/London)。",
  name: "名字",
  emoji: "表情",
  timeZone: "时区",
  chooseImage: "选择…",
  clearImage: "清除",
  chooseImageMessage: "选择头像图片",
  noPeople: "还没有添加任何人",
  me: "我",
  menuBarDisplay: "菜单栏显示",
  showName: "名字",
  showDate: "日期",
  showWeekday: "星期",
  showSeconds: "秒",
  launchAtLogin: "登录时启动",
  openConfigFolder: "打开设置文件夹",
  quit: "退出 imagoro-time",
  edit: "编辑…",
  moveUp: "上移",
  moveDown: "下移",
  remove: "删除",
  nextDay: "明天",
  prevDay: "昨天",
  phaseLateNight: "深夜",
  phaseEarlyMorning: "清晨",
  phaseMorning: "上午",
  phaseAfternoon: "下午",
  phaseEvening: "傍晚",
  phaseNight: "夜晚",
  emptyTooltip: "从“添加联系人…”开始",
  loadFailed: "无法读取 people.json。请修复或删除该文件，然后重新打开 imagoro-time。",
  saveFailed: "无法保存设置。",
  iconFailed: "无法使用该图片。",
  loginItemFailed: "无法切换登录时启动。",
  loginItemApproval: "请在 系统设置 › 通用 › 登录项 中允许 imagoro-time。",
};

const zhHant: Table = {
  addPerson: "新增聯絡人…",
  editPerson: "編輯 %@",
  addButton: "新增",
  saveButton: "儲存",
  cancel: "取消",
  dialogHint: "拖入圖片或點擊「選擇…」設定頭像;否則使用表情符號或名字首字母。",
  invalidInput: "輸入無效",
  invalidInputDetail: "請輸入名字,並從列表中選擇時區 ID(例如 Europe/London)。",
  name: "名字",
  emoji: "表情",
  timeZone: "時區",
  chooseImage: "選擇…",
  clearImage: "清除",
  chooseImageMessage: "選擇頭像圖片",
  noPeople: "尚未新增任何人",
  me: "我",
  menuBarDisplay: "選單列顯示",
  showName: "名字",
  showDate: "日期",
  showWeekday: "星期",
  showSeconds: "秒",
  launchAtLogin: "登入時啟動",
  openConfigFolder: "打開設定資料夾",
  quit: "結束 imagoro-time",
  edit: "編輯…",
  moveUp: "上移",
  moveDown: "下移",
  remove: "刪除",
  nextDay: "明天",
  prevDay: "昨天",
  phaseLateNight: "深夜",
  phaseEarlyMorning: "清晨",
  phaseMorning: "上午",
  phaseAfternoon: "下午",
  phaseEvening: "傍晚",
  phaseNight: "夜晚",
  emptyTooltip: "從「新增聯絡人…」開始",
  loadFailed: "無法讀取 people.json。請修正或刪除該檔案,然後重新打開 imagoro-time。",
  saveFailed: "無法儲存設定。",
  iconFailed: "無法使用該圖片。",
  loginItemFailed: "無法切換登入時啟動。",
  loginItemApproval: "請在 系統設定 › 一般 › 登入項目 中允許 imagoro-time。",
};

const ko: Table = {
  addPerson: "사람 추가…",
  editPerson: "%@ 편집",
  addButton: "추가",
  saveButton: "저장",
  cancel: "취소",
  dialogHint: "아이콘은 이미지를 드롭하거나 “선택…”에서 지정합니다. 없으면 이모지 또는 이름 첫 글자를 사용합니다.",
  invalidInput: "잘못된 입력",
  invalidInputDetail: "이름을 입력하고 목록에 있는 시간대 ID(예: Europe/London)를 지정하세요.",
  name: "이름",
  emoji: "이모지",
  timeZone: "시간대",
  chooseImage: "선택…",
  clearImage: "지우기",
  chooseImageMessage: "아이콘으로 사용할 이미지 선택",
  noPeople: "아직 아무도 등록되지 않았습니다",
  me: "나",
  menuBarDisplay: "메뉴 막대 표시",
  showName: "이름",
  showDate: "날짜",
  showWeekday: "요일",
  showSeconds: "초",
  launchAtLogin: "로그인 시 실행",
  openConfigFolder: "설정 폴더 열기",
  quit: "imagoro-time 종료",
  edit: "편집…",
  moveUp: "위로",
  moveDown: "아래로",
  remove: "삭제",
  nextDay: "내일",
  prevDay: "어제",
  phaseLateNight: "심야",
  phaseEarlyMorning: "이른 아침",
  phaseMorning: "아침",
  phaseAfternoon: "오후",
  phaseEvening: "저녁",
  phaseNight: "밤",
  emptyTooltip: "“사람 추가…”에서 등록하세요",
  loadFailed: "people.json을 읽을 수 없습니다. 파일을 고치거나 삭제한 뒤 imagoro-time을 다시 여세요.",
  saveFailed: "설정을 저장할 수 없습니다.",
  iconFailed: "이미지를 사용할 수 없습니다.",
  loginItemFailed: "로그인 시 실행을 바꿀 수 없습니다.",
  loginItemApproval: "시스템 설정 › 일반 › 로그인 항목에서 imagoro-time을 허용하세요.",
};

const tables: { readonly [L in Language]: Table } = { en, ja, "zh-Hans": zhHans, "zh-Hant": zhHant, ko };

/** 言語のタグ（`ja-JP`・`zh-Hant-TW`・`zh_TW`）を表の言語に寄せる。表に無い言語は null。 */
function normalize(tag: string): Language | null {
  const t = tag.toLowerCase().replace(/_/g, "-");
  if (t.startsWith("ja")) return "ja";
  if (t.startsWith("ko")) return "ko";
  if (t.startsWith("zh")) return t.includes("hant") || t.includes("-tw") || t.includes("-hk") ? "zh-Hant" : "zh-Hans";
  if (t.startsWith("en")) return "en";
  return null;
}

/** 表示の言語と、日付・曜日の書式のロケール。 */
export type LocaleChoice = { readonly language: Language; readonly locale: string };

/**
 * 端末の優先言語（`preferred`）と書式のロケール（`deviceLocale`、BCP 47）から決める。`override`（環境変数 IMAGORO_LANG）が
 * あれば言語も書式もそれにする（表に無い言語は英語の文で、書式はその言語）。
 */
export function chooseLocale(preferred: readonly string[], deviceLocale: string, override: string | null): LocaleChoice {
  if (override) return { language: normalize(override) ?? "en", locale: override.replace(/_/g, "-") };
  for (const tag of preferred) {
    const language = normalize(tag);
    if (language) return { language, locale: deviceLocale };
  }
  return { language: "en", locale: deviceLocale };
}

/** 文言。`%@` は `arg` に置き換える。 */
export function text(language: Language, key: TextKey, arg?: string): string {
  const s = tables[language][key];
  return arg === undefined ? s : s.replace("%@", arg);
}
