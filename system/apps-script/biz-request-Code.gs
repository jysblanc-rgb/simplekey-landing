/**
 * 심플키 리드 받는 곳 (웹 앱 하나).
 *  ① simplekey.kr/biz 출강 요청서(폼 값) → 갈래 「출강」
 *  ② cal.com 웹훅(JSON, triggerEvent = BOOKING_CREATED) → 갈래 「컨설팅」
 * 시트 「리드」 탭에 한 줄씩 쌓고, 출강은 등급(A/B/C)을 매기고, ceo@simplekey.kr 로 알림 메일을 보낸다.
 * 칸 규격 = 볼트 「리드 관리 결정안 - 시트 정본과 운영 홈 리드 탭 (2026-12-15)」, 등급 = 「카톡 채널 기업교육 문의 응대 안」 3판 5절.
 * 배포: 웹 앱, 실행 = 나(ceo@), 액세스 = 모든 사용자. 코드를 고치면 「배포 관리 > 수정 > 새 버전」(주소 그대로).
 */
// 시트는 처음 한 번 setupSheet()가 만들고 ID를 스크립트 속성 SHEET_ID에 적어 둔다
var SEND_MAIL = false;   // 등급별 첫 안내 메일. 지영님이 문구 OK 하기 전까지 끔
var SHEET_NAME = '리드';
var NOTIFY_TO = 'ceo@simplekey.kr';
var HEADERS = ['받은 시각', '갈래', '회사', '이름', '연락처', '이메일', '대상', '인원', '시기', '예산', '등급', '상태', '다음 연락일', '메모', '유입(utm)'];
var STATUS = ['새 문의', '연락함', '상담', '견적', '확정', '완료·후기', '끝'];

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (body.charAt(0) === '{') {
      var j = JSON.parse(body);
      if (j.triggerEvent) return calcom_(j);
    }
    return request_((e && e.parameter) || {});
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doGet() { return out_({ ok: true, ping: 'simplekey-leads' }); }

/* ① 출강 요청서 */
function request_(p) {
  if (p.website) return out_({ ok: true });            // 스팸 함정 칸이 채워졌으면 조용히 버림
  var need = ['company', 'name', 'phone', 'email', 'audience', 'headcount', 'timing', 'budget', 'agree'];
  for (var i = 0; i < need.length; i++) {
    if (!String(p[need[i]] || '').trim()) return out_({ ok: false, error: 'missing:' + need[i] });
  }
  var grade = grade_(p);
  add_(['출강', p.company, p.name, "'" + p.phone, p.email, p.audience, p.headcount, p.timing, p.budget, grade,
        (p.message ? '문의: ' + p.message : ''), p.utm || '']);
  var when = { A: '오늘 안에 연락', B: '1영업일 안에 연락', C: '안내 메일 한 통' }[grade];
  mail_('[출강 요청서 ' + grade + '] ' + p.company, [
    '[' + grade + '등급] ' + p.company + ' · ' + p.name, '응대: ' + when, '',
    '연락처: ' + p.phone, '이메일: ' + p.email,
    '대상: ' + p.audience + ' / 인원: ' + p.headcount,
    '시기: ' + p.timing + ' / 예산: ' + p.budget,
    '문의 내용: ' + (p.message || '(없음)'), '유입: ' + (p.utm || '(없음)')
  ]);
  if (SEND_MAIL) firstMail_(grade, p);
  return out_({ ok: true, grade: grade });
}

/* 등급별 첫 안내 메일(문구 = 결정안 7절, 지영님 OK 뒤 SEND_MAIL=true). A·B → 상태 「연락함」, C → 「끝」 */
function firstMail_(grade, p) {
  var sh = sheet_(), row = sh.getLastRow();
  if (grade === 'C') {
    MailApp.sendEmail(p.email, '[심플키] 출강 요청서 감사해요', '요청서 감사해요. 심플키 출강은 유료로 진행하고 있어 이번에는 함께하기 어려워요.', { name: '심플키 서지영' });
    sh.getRange(row, 12).setValue('끝');
  } else {
    MailApp.sendEmail(p.email, '[심플키] AI 위임의 기술 교육 안내서 보내드려요',
      '안녕하세요, 심플키 대표 서지영입니다.\n출강 요청서 잘 받았어요. 교육 안내서를 보내드려요.\n남겨 주신 대상과 인원에 맞춰 커리큘럼과 견적을 정리해 드릴게요.\n10~20분 통화가 가능하신 시간을 알려 주시면 그때 맞춰 연락드릴게요.',
      { name: '심플키 서지영' });
    sh.getRange(row, 12).setValue('연락함');
  }
}

/* ② cal.com 예약 */
function calcom_(j) {
  if (j.triggerEvent !== 'BOOKING_CREATED') return out_({ ok: true, skipped: j.triggerEvent });
  var b = j.payload || {}, a = (b.attendees && b.attendees[0]) || {}, r = b.responses || {};
  var val = function (x) { return x && typeof x === 'object' ? (x.value || '') : (x || ''); };
  var phone = val(r.attendeePhoneNumber) || val(r.phone) || a.phoneNumber || '';
  var memo = '예약: ' + (b.startTime || '') + ' · ' + (b.title || '') + (val(r.notes) ? ' · ' + val(r.notes) : '');
  add_(['컨설팅', val(r.company) || '', a.name || val(r.name), phone ? "'" + phone : '', a.email || val(r.email),
        '', '', '', '', '', memo, '']);
  mail_('[상담 예약] ' + (a.name || val(r.name)), ['이름: ' + (a.name || val(r.name)), '이메일: ' + (a.email || val(r.email)), '연락처: ' + phone, memo]);
  return out_({ ok: true });
}

function grade_(p) {
  var budget = String(p.budget || ''), timing = String(p.timing || '');
  if (budget.indexOf('무료') > -1) return 'C';
  if (budget === '확보됨' && (timing === '이번 달' || timing === '1~2개월 안')) return 'A';
  return 'B';
}

/* 갈래·회사·…·메모·유입 12칸을 받아 받은 시각·상태·다음 연락일을 채워 한 줄 */
function add_(v) {
  var sh = sheet_();
  sh.appendRow([new Date(), v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], STATUS[0], '', v[10], v[11]]);
}

function sheetId_() { return PropertiesService.getScriptProperties().getProperty('SHEET_ID'); }

function setupSheet() {
  var id = sheetId_();
  if (!id) {
    id = SpreadsheetApp.create('심플키 리드 (출강·컨설팅)').getId();
    PropertiesService.getScriptProperties().setProperty('SHEET_ID', id);
  }
  sheet_();
  Logger.log('SHEET_ID=' + id + '  https://docs.google.com/spreadsheets/d/' + id + '/edit');
}

function sheet_() {
  var ss = SpreadsheetApp.openById(sheetId_());
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME, 0);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build();
    sh.getRange(2, 12, 999, 1).setDataValidation(rule);
    sh.getRange(2, 13, 999, 1).setNumberFormat('yyyy-mm-dd');
  }
  return sh;
}

function mail_(subject, lines) {
  lines.push('', '시트: https://docs.google.com/spreadsheets/d/' + sheetId_() + '/edit');
  MailApp.sendEmail(NOTIFY_TO, subject, lines.join('\n'));
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
