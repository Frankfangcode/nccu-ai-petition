/**
 * 人工智慧應用學士學位學程系學會 發起人線上連署：後端
 * 綁定在一份 Google 試算表上，只存取這一份試算表。
 *
 * 分頁「連署書」：課外組官方格式（系級、學號、姓名親簽，左右各 15 列），有人簽就自動填進下一格。
 * 分頁「名單」　：完整資料。要刪掉某一筆，直接刪整列，再按選單「連署」→「依名單重排連署書」。
 *
 * @OnlyCurrentDoc
 */
const ORG = '國立政治大學人工智慧應用學士學位學程系學會';
const FORM = '連署書';
const LIST = '名單';
const LIST_HEAD = ['編號', '簽署時間', '姓名', '學號', '系級', '雙主修學年度', 'Email', '聯絡電話', '簽名', '簽名原始檔', '送出代碼'];
const COL = { sid: 4, sig: 9, raw: 10, token: 11 };
const STATEMENT = '我認同本社團的目標及宗旨，並願意於社團成立大會中出席或成為本社社員，特此簽名。';
const FOOTNOTE = '(發起人須為本校在學學生，簽名前請詳讀社團章程草案；請勿代替他人簽名。)';
const PER_COL = 15, PER_PAGE = 30, FIRST_ROW = 4, MAX_SIGNERS = 300;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('連署')
    .addItem('依名單重排連署書', 'rebuild')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Taipei');
  formSheet_(ss, 0);
  listSheet_(ss);
  ss.getSheets().forEach(s => {
    if (s.getName() !== LIST && s.getName().indexOf(FORM) !== 0) ss.deleteSheet(s);
  });
  ss.setActiveSheet(ss.getSheetByName(FORM));
}

function doGet() {
  return json_({ ok: true, count: count_(listSheet_(SpreadsheetApp.getActiveSpreadsheet())) });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }

  const p = {
    name: clean_(d.name, 30),
    sid: clean_(d.sid, 12).toUpperCase().replace(/\s/g, ''),
    dept: clean_(d.dept, 30),
    year: clean_(d.year, 3),
    email: clean_(d.email, 80),
    phone: clean_(d.phone, 20),
    sig: String(d.sig || ''),
    token: clean_(d.token, 60)
  };
  if (!p.name || !p.dept) return json_({ ok: false, error: 'missing' });
  if (!/^1[12]\d$/.test(p.year) || +p.year < 112) return json_({ ok: false, error: 'year' });
  if (!/^\d{3}[0-9A-Z]{6}$/.test(p.sid)) return json_({ ok: false, error: 'sid' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return json_({ ok: false, error: 'email' });
  if (!/^data:image\/png;base64,[A-Za-z0-9+\/=]{200,48000}$/.test(p.sig)) return json_({ ok: false, error: 'signature' });

  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (err) { return json_({ ok: false, error: 'busy' }); }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const list = listSheet_(ss);
    const n = count_(list);
    if (n > 0) {
      const i = list.getRange(2, COL.sid, n, 1).getValues().findIndex(r => String(r[0]).toUpperCase() === p.sid);
      if (i >= 0) {
        // 同一次送出因為網路斷線而重送，視為成功；其他情況是同學號重複簽署
        if (p.token && String(list.getRange(i + 2, COL.token).getValue()) === p.token) return json_({ ok: true, no: i + 1, count: n });
        return json_({ ok: false, error: 'duplicate' });
      }
    }
    if (n >= MAX_SIGNERS) return json_({ ok: false, error: 'full' });

    const no = n + 1, row = no + 1;
    list.getRange(row, 1, 1, LIST_HEAD.length).setNumberFormats([['0', 'yyyy/mm/dd hh:mm:ss'].concat(Array(LIST_HEAD.length - 2).fill('@'))]);
    list.getRange(row, 1, 1, LIST_HEAD.length)
      .setValues([[no, new Date(), p.name, p.sid, p.dept, p.year, p.email, p.phone, '', p.sig, p.token]]);
    list.setRowHeight(row, 44);
    list.getRange(row, COL.sig).setNumberFormat('General').setValue(image_(p.sig, p.name));
    place_(ss, no, p);
    SpreadsheetApp.flush();
    return json_({ ok: true, no: no, count: no });
  } finally {
    lock.releaseLock();
  }
}

/** 刪掉「名單」裡的某一列之後執行：重新編號，並照順序重填連署書。 */
function rebuild() {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const list = listSheet_(ss), n = count_(list);
    ss.getSheets().forEach(s => { if (s.getName().indexOf(FORM) === 0) clearForm_(s); });
    if (!n) return;
    const rows = list.getRange(2, 1, n, LIST_HEAD.length).getValues();
    list.getRange(2, 1, n, 1).setValues(rows.map((r, i) => [i + 1]));
    rows.forEach((r, i) => place_(ss, i + 1, { sid: String(r[3]), dept: String(r[4]), name: String(r[2]), sig: String(r[COL.raw - 1]) }));
  } finally {
    lock.releaseLock();
  }
}

function place_(ss, no, p) {
  const i = (no - 1) % PER_PAGE;
  const sh = formSheet_(ss, Math.floor((no - 1) / PER_PAGE));
  const row = FIRST_ROW + (i % PER_COL), col = i < PER_COL ? 2 : 6;
  sh.getRange(row, col, 1, 2).setNumberFormat('@').setValues([[p.dept, p.sid]]);
  sh.getRange(row, col + 2).setValue(image_(p.sig, p.name));
}

function image_(dataUrl, alt) {
  return SpreadsheetApp.newCellImage().setSourceUrl(dataUrl).setAltTextTitle(alt + ' 簽名').build();
}

function clearForm_(sh) {
  sh.getRange(FIRST_ROW, 2, PER_COL, 3).clearContent();
  sh.getRange(FIRST_ROW, 6, PER_COL, 3).clearContent();
}

/** 第 page 頁連署書（0 起算），每頁 30 人、一頁 A4；沒有就照官方格式建立。 */
function formSheet_(ss, page) {
  const name = page ? FORM + '（' + (page + 1) + '）' : FORM;
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name, page);
  sh.setHiddenGridlines(true);
  sh.deleteColumns(9, sh.getMaxColumns() - 8);
  sh.deleteRows(FIRST_ROW + PER_COL + 1, sh.getMaxRows() - (FIRST_ROW + PER_COL));
  // 欄寬比例取自課外組「發起人連署書」範本
  [36, 118, 108, 134, 36, 118, 108, 134].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.getRange(1, 1, FIRST_ROW + PER_COL, 8)
    .setFontFamily('Iansui').setFontSize(12).setVerticalAlignment('middle').setHorizontalAlignment('center').setWrap(true);
  sh.getRange(1, 1, 1, 8).merge().setValue(ORG + '發起人連署書').setFontSize(17).setFontWeight('bold').setWrap(true);
  sh.getRange(2, 1, 1, 8).merge().setValue(STATEMENT).setHorizontalAlignment('left').setWrap(true);
  sh.getRange(3, 1, 1, 8).setValues([['', '系級', '學號', '姓名（親簽）', '', '系級', '學號', '姓名（親簽）']]);
  const nums = [];
  for (let r = 0; r < PER_COL; r++) nums.push(r + 1);
  const base = page * PER_PAGE;
  sh.getRange(FIRST_ROW, 1, PER_COL, 1).setValues(nums.map(x => [base + x]));
  sh.getRange(FIRST_ROW, 5, PER_COL, 1).setValues(nums.map(x => [base + PER_COL + x]));
  sh.getRange(3, 1, PER_COL + 1, 8).setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(FIRST_ROW + PER_COL, 1, 1, 8).merge().setValue(FOOTNOTE).setFontSize(11);
  sh.setRowHeight(1, 58);
  sh.setRowHeight(2, 40);
  sh.setRowHeight(3, 34);
  sh.setRowHeights(FIRST_ROW, PER_COL, 56);
  sh.setRowHeight(FIRST_ROW + PER_COL, 40);
  return sh;
}

function listSheet_(ss) {
  let sh = ss.getSheetByName(LIST);
  if (sh) return sh;
  sh = ss.insertSheet(LIST, ss.getSheets().length);
  sh.getRange(1, 1, 1, LIST_HEAD.length).setValues([LIST_HEAD]).setFontWeight('bold').setBackground('#e8ecf6');
  sh.setFrozenRows(1);
  [50, 150, 90, 100, 120, 100, 230, 120, 140, 80, 80].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.hideColumns(COL.raw, 2);
  return sh;
}

function count_(list) { return Math.max(0, list.getLastRow() - 1); }

/** 去掉控制字元與開頭的公式符號，避免被當成試算表公式執行。 */
function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/^[=+\-@']+/, '').slice(0, max);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
