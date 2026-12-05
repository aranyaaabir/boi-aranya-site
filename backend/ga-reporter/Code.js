function doGet(e) {
  var token = PropertiesService.getScriptProperties().getProperty('GA_TOKEN');
  if (!e || !e.parameter || e.parameter.t !== token) {
    return ContentService.createTextOutput(JSON.stringify({ok: false})).setMimeType(ContentService.MimeType.JSON);
  }
  var url = 'https://analyticsdata.googleapis.com/v1beta/properties/567096532:runReport';
  var headers = {Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'Content-Type': 'application/json'};
  var range = [{startDate: '7daysAgo', endDate: 'today'}];
  var a = JSON.parse(UrlFetchApp.fetch(url, {method: 'post', headers: headers, payload: JSON.stringify({dateRanges: range, metrics: [{name: 'activeUsers'}, {name: 'sessions'}, {name: 'screenPageViews'}]})}).getContentText());
  var b = JSON.parse(UrlFetchApp.fetch(url, {method: 'post', headers: headers, payload: JSON.stringify({dateRanges: range, dimensions: [{name: 'eventName'}], metrics: [{name: 'eventCount'}]})}).getContentText());
  var row = (a.rows && a.rows[0]) ? a.rows[0].metricValues : [];
  var events = {};
  (b.rows || []).forEach(function (r) { events[r.dimensionValues[0].value] = Number(r.metricValues[0].value); });
  var out = {ok: true, range: '7daysAgo..today', activeUsers: Number(row[0] ? row[0].value : 0), sessions: Number(row[1] ? row[1].value : 0), views: Number(row[2] ? row[2].value : 0), events: events};
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}