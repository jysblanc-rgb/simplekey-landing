/**
 * 심플키 출강 요청서 (simplekey.kr/biz #request) 받는 곳.
 * 페이지가 보낸 요청서를 시트(SHEET_ID)의 「출강 요청서 응답」 탭에 한 줄로 쌓고,
 * 등급(A/B/C)을 매기고, ceo@simplekey.kr 로 알림 메일을 보낸다.
 * 등급 기준 = 볼트 「카톡 채널 기업교육 문의 응대 안 (2026-12-15)」 3판 5절.
 * 배포: 배포 > 새 배포 > 웹 앱, 실행 = 나(ceo@), 액세스 = 모든 사용자.
 */
var SHEET_ID = '17tFB_RgBs7OrLKu-f5ddGgC-Qn0ouy8BGTRzWS1RE-8';  // 시트 「심플키 출강 요청서 응답 (/biz)」
var SHEET_NAME = '출강 요청서 응답';
var NOTIFY_TO = 'ceo@simplekey.kr';
var HEADERS = ['접수 시각', '등급', '회사·기관', '담당자', '휴대폰', '이메일', '교육 대상', '예상 인원', '희망 시기', '교육 예산', '문의 내용', '개인정보 동의', '들어온 길(utm)', '페이지 주소', '처리 상태'];

function doPost(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.website) return out_({ ok: true });            // 스팸 함정 칸이 채워졌으면 조용히 버림
    var need = ['company', 'name', 'phone', 'email', 'audience', 'headcount', 'timing', 'budget', 'agree'];
    for (var i = 0; i < need.length; i++) {
      if (!String(p[need[i]] || '').trim()) return out_({ ok: false, error: 'missing:' + need[i] });
    }
    var grade = grade_(p);
    var sh = sheet_();
    sh.appendRow([
      new Date(), grade, p.company, p.name, "'" + p.phone, p.email, p.audience, p.headcount,
      p.timing, p.budget, p.message || '', p.agree, p.utm || '', p.page || '', '새 접수'
    ]);
    notify_(grade, p);
    return out_({ ok: true, grade: grade });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doGet() { return out_({ ok: true, ping: 'simplekey-request' }); }

function grade_(p) {
  var budget = String(p.budget || '');
  var timing = String(p.timing || '');
  if (budget.indexOf('무료') > -1) return 'C';
  if (budget === '확보됨' && (timing === '이번 달' || timing === '1~2개월 안')) return 'A';
  return 'B';
}

function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  if (ss.getName().indexOf('제목 없는') === 0) ss.rename('심플키 출강 요청서 응답 (/biz)');
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function notify_(grade, p) {
  var when = { A: '오늘 안에 연락', B: '1영업일 안에 연락', C: '안내 메일 한 통' }[grade];
  var body = [
    '[' + grade + '등급] ' + p.company + ' · ' + p.name,
    '응대: ' + when,
    '',
    '휴대폰: ' + p.phone,
    '이메일: ' + p.email,
    '교육 대상: ' + p.audience + ' / 인원: ' + p.headcount,
    '희망 시기: ' + p.timing + ' / 예산: ' + p.budget,
    '문의 내용: ' + (p.message || '(없음)'),
    '들어온 길: ' + (p.utm || '(없음)'),
    '',
    '시트: https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit'
  ].join('\n');
  MailApp.sendEmail(NOTIFY_TO, '[출강 요청서 ' + grade + '] ' + p.company, body);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
