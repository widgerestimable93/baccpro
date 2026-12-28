// ═══════════════════════════════════════════════════════════════════
// BaccPRO — Cours du jour et bibliothèque de cours
// Schéma additif : les feuilles existantes ne sont ni déplacées ni effacées.
// Les champs de cours sont du texte brut; le client les affiche sans HTML.
// ═══════════════════════════════════════════════════════════════════

var COURSE_SHEETS = {
  courses: 'Courses',
  progress: 'CourseProgress',
  daily: 'CourseRecommendations'
};
var COURSE_HEADERS = [
  'course_id','serie','matiere','chapitre','titre','introduction','objectifs',
  'prerequis','contenu','contenu_fr_ht','resume','points_cles','duree_minutes',
  'niveau','ordre','statut','date_creation','date_modification','auteur','quiz_question_ids'
];
var COURSE_PROGRESS_HEADERS = [
  'user_id','course_id','statut','progress_pct','started_at','last_seen_at','completed_at'
];
var COURSE_DAILY_HEADERS = ['date_locale','user_id','course_id','created_at','raison'];
var COURSE_STATUSES = ['DRAFT','PUBLISHED','ARCHIVED'];

function _courseEnsureSheet(name, headers) {
  var sh = getSheet(name);
  if (!sh) sh = SS().insertSheet(name);
  if (sh.getLastRow() < 1 || !clean(sh.getRange(1, 1).getValue())) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#1565C0').setFontColor('#fff');
    sh.setFrozenRows(1);
    return sh;
  }
  var currentColumns = Math.min(headers.length, sh.getLastColumn());
  var current = currentColumns ? sh.getRange(1, 1, 1, currentColumns).getValues()[0].map(clean) : [];
  for (var i = 0; i < currentColumns; i++) {
    if (current[i] !== headers[i]) {
      throw new Error('En-tête incompatible dans ' + name + ' à la colonne ' + (i + 1) + '. Aucune donnée n’a été modifiée.');
    }
  }
  if (currentColumns < headers.length) {
    // Migration additive uniquement : vérifie les anciens en-têtes avant d’ajouter la nouvelle colonne à droite.
    sh.getRange(1, currentColumns + 1, 1, headers.length - currentColumns)
      .setValues([headers.slice(currentColumns)])
      .setFontWeight('bold').setBackground('#1565C0').setFontColor('#fff');
  }
  return sh;
}

// À exécuter une fois depuis l’éditeur Apps Script. La migration est idempotente.
function ensureCourseSheets() {
  try {
    _courseEnsureSheet(COURSE_SHEETS.courses, COURSE_HEADERS);
    _courseEnsureSheet(COURSE_SHEETS.progress, COURSE_PROGRESS_HEADERS);
    _courseEnsureSheet(COURSE_SHEETS.daily, COURSE_DAILY_HEADERS);
    return ok({ message: 'Les feuilles Courses, CourseProgress et CourseRecommendations sont prêtes.' });
  } catch (e) {
    Logger.log('[COURSES] ensureCourseSheets: ' + e.message);
    return err('Initialisation des cours interrompue : ' + e.message, 'COURSE_SCHEMA');
  }
}

function _courseText(value, maxLength) {
  var text = clean(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (/^[=+@]/.test(text)) throw new Error('Un champ ne peut pas commencer par un caractère interprété comme une formule de tableur.');
  if (text.length > maxLength) throw new Error('Un champ de cours dépasse la limite de ' + maxLength + ' caractères.');
  return text;
}

function _courseRowToObject(row) {
  var c = {};
  COURSE_HEADERS.forEach(function (key, i) { c[key] = row[i] instanceof Date ? fmtDate(row[i]) : clean(row[i]); });
  c.duree_minutes = Math.max(1, parseInt(c.duree_minutes, 10) || 10);
  c.ordre = parseInt(c.ordre, 10) || 0;
  return c;
}

function _courseReadAll() {
  var sh = _courseEnsureSheet(COURSE_SHEETS.courses, COURSE_HEADERS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, COURSE_HEADERS.length).getValues()
    .filter(function (r) { return clean(r[0]); }).map(_courseRowToObject);
}

function _courseProgressFor(userId, courseId) {
  var sh = _courseEnsureSheet(COURSE_SHEETS.progress, COURSE_PROGRESS_HEADERS);
  if (sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, COURSE_PROGRESS_HEADERS.length).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (clean(rows[i][0]) === userId && clean(rows[i][1]) === courseId) {
      return { row: i + 2, data: rows[i] };
    }
  }
  return null;
}

function _coursePublic(course, progress, language) {
  var out = {};
  COURSE_HEADERS.forEach(function (key) { out[key] = course[key]; });
  out.language_used = language || 'fr';
  if (course.recommendation_reason) out.recommendation_reason = clean(course.recommendation_reason);
  if (language === 'fr_ht' && course.contenu_fr_ht) out.contenu = course.contenu_fr_ht;
  out.progress = progress ? {
    status: clean(progress.data[2]) || 'not_started',
    percent: parseInt(progress.data[3], 10) || 0,
    started_at: clean(progress.data[4]),
    last_seen_at: clean(progress.data[5]),
    completed_at: clean(progress.data[6])
  } : { status: 'not_started', percent: 0, started_at: '', last_seen_at: '', completed_at: '' };
  return out;
}

function _courseSession(params) {
  params = params || {};
  var auth = validateSession(clean(params.token));
  return auth && auth.success && auth.user && auth.user.id ? auth : null;
}

function _courseEligible(c, user) {
  return c.statut === 'PUBLISHED' && (c.serie === 'ALL' || c.serie === clean(user.serie).toUpperCase());
}

function _courseLocalDate(timezone) {
  return Utilities.formatDate(new Date(), normalizeLearningTimezone(timezone), 'yyyy-MM-dd');
}

function _courseDailyIndex(userId, date, serie, count) {
  if (count < 2) return 0;
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, userId + '|' + date + '|' + serie, Utilities.Charset.UTF_8);
  var n = 0;
  for (var i = 0; i < Math.min(4, bytes.length); i++) n = (n * 256 + (bytes[i] & 255)) % count;
  return n;
}

function _courseRecentErrorCounts(userId) {
  var counts = {};
  try {
    if (typeof SHEETS === 'undefined' || !SHEETS.ERREURS) return counts;
    var sh = getSheet(SHEETS.ERREURS);
    if (!sh || sh.getLastRow() < 2) return counts;
    var values = sh.getDataRange().getValues();
    var cutoff = nowMs() - 180 * 24 * 60 * 60 * 1000;
    for (var i = 1; i < values.length; i++) {
      if (clean(values[i][CFG.E.user_id]) !== userId) continue;
      var date = values[i][CFG.E.date];
      var timestamp = date instanceof Date ? date.getTime() : new Date(clean(date)).getTime();
      if (!isNaN(timestamp) && timestamp < cutoff) continue;
      var subject = _normMatiere(clean(values[i][CFG.E.matiere]));
      if (subject) counts[subject] = (counts[subject] || 0) + 1;
    }
  } catch (e) { Logger.log('[COURSES] recent error stats unavailable: ' + e.message); }
  return counts;
}

function _courseDailyAssignment(userId, date, eligible, serie) {
  var sh = _courseEnsureSheet(COURSE_SHEETS.daily, COURSE_DAILY_HEADERS);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var values = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, COURSE_DAILY_HEADERS.length).getValues() : [];
    var existingId = '', existingReason = '';
    for (var i = values.length - 1; i >= 0; i--) {
      if (clean(values[i][0]) === date && clean(values[i][1]) === userId) { existingId = clean(values[i][2]); existingReason = clean(values[i][4]); break; }
    }
    if (existingId && eligible.some(function (c) { return c.course_id === existingId; })) return { course_id: existingId, reason: existingReason || 'Un cours de ta série pour avancer dans le programme.' };

    var progressSh = _courseEnsureSheet(COURSE_SHEETS.progress, COURSE_PROGRESS_HEADERS);
    var completed = {}, resumable = null, latestCompleted = null;
    if (progressSh.getLastRow() > 1) {
      var progressRows = progressSh.getRange(2, 1, progressSh.getLastRow() - 1, COURSE_PROGRESS_HEADERS.length).getValues();
      progressRows.forEach(function (r, index) {
        if (clean(r[0]) !== userId) return;
        var progressCourse = eligible.filter(function (c) { return c.course_id === clean(r[1]); })[0];
        if (!progressCourse) return;
        var status = clean(r[2]), seenAt = clean(r[5]), completedAt = clean(r[6]);
        if (status === 'completed') {
          completed[clean(r[1])] = true;
          if (!latestCompleted || completedAt > latestCompleted.completed_at ||
              (completedAt === latestCompleted.completed_at && index > latestCompleted.index)) {
            latestCompleted = { course: progressCourse, completed_at: completedAt, index: index };
          }
        } else if (status === 'started' && (parseInt(r[3], 10) || 0) < 100) {
          if (!resumable || seenAt > resumable.last_seen_at ||
              (seenAt === resumable.last_seen_at && index > resumable.index)) {
            resumable = { course: progressCourse, last_seen_at: seenAt, index: index };
          }
        }
      });
    }
    var fresh = eligible.filter(function (c) { return !completed[c.course_id]; });
    var pool = fresh.length ? fresh : eligible;
    var errorCounts = _courseRecentErrorCounts(userId);
    var maxErrors = 0;
    Object.keys(errorCounts).forEach(function (subject) { if (errorCounts[subject] > maxErrors) maxErrors = errorCounts[subject]; });
    var reason = 'Un cours de ta série pour avancer dans le programme.';
    if (resumable) {
      pool = [resumable.course];
      reason = 'Reprends cette leçon là où tu t’étais arrêté.';
    } else if (maxErrors > 0) {
      var weakSubjects = Object.keys(errorCounts).filter(function (subject) { return errorCounts[subject] === maxErrors; });
      var focused = pool.filter(function (c) { return weakSubjects.indexOf(_normMatiere(c.matiere)) >= 0; });
      if (focused.length) {
        pool = focused;
        reason = 'Révision prioritaire selon tes questions à revoir : ' + weakSubjects.join(', ') + '.';
      }
    }
    if (!resumable && reason === 'Un cours de ta série pour avancer dans le programme.' && latestCompleted) {
      var previous = latestCompleted.course;
      var orderedPath = eligible.filter(function (c) {
        return c.serie === previous.serie && _normMatiere(c.matiere) === _normMatiere(previous.matiere);
      }).sort(function (a, b) { return (a.ordre - b.ordre) || a.course_id.localeCompare(b.course_id); });
      var previousIndex = orderedPath.findIndex(function (c) { return c.course_id === previous.course_id; });
      var next = previousIndex >= 0 ? orderedPath.slice(previousIndex + 1).filter(function (c) {
        return !completed[c.course_id] && c.ordre > previous.ordre;
      })[0] : null;
      if (next) {
        pool = [next];
        reason = 'Leçon suivante du parcours ' + next.matiere + ' : ordre ' + next.ordre + '.';
      }
    }
    pool.sort(function (a, b) { return (a.ordre - b.ordre) || a.course_id.localeCompare(b.course_id); });
    var courseId = pool[_courseDailyIndex(userId, date, serie, pool.length)].course_id;
    sh.appendRow([date, userId, courseId, fmtDate(new Date()), reason]);
    return { course_id: courseId, reason: reason };
  } finally {
    lock.releaseLock();
  }
}

function getCourseOfDay(params) {
  try {
    var auth = _courseSession(params);
    if (!auth) return err('Connecte-toi pour recevoir ton cours du jour.', 'AUTH');
    var user = auth.user;
    var serie = clean(user.serie).toUpperCase();
    if (VALID_SERIES.indexOf(serie) < 0) return err('Choisis ta série dans ton profil pour recevoir un cours adapté.', 'PROFILE_REQUIRED');
    var date = _courseLocalDate(user.fuseau_horaire);
    var all = _courseReadAll();
    var eligible = all.filter(function (c) { return _courseEligible(c, user); });
    if (!eligible.length) return ok({ course: null, date: date, serie: serie, message: 'Aucun cours publié pour ta série. Reviens après la publication d’un cours.' });
    var assignment = _courseDailyAssignment(user.id, date, eligible, serie);
    var course = eligible.filter(function (c) { return c.course_id === assignment.course_id; })[0] || eligible[0];
    course.recommendation_reason = assignment.reason;
    var progress = _courseProgressFor(user.id, course.course_id);
    var language = user.langue === 'fr_ht' && course.contenu_fr_ht ? 'fr_ht' : 'fr';
    return ok({ course: _coursePublic(course, progress, language), date: date, serie: serie });
  } catch (e) {
    Logger.log('[COURSES] getCourseOfDay: ' + e.message);
    return err('Impossible de charger le cours du jour. Réessaie dans un instant.', 'COURSE_LOAD');
  }
}

function getPublishedCourses(params) {
  try {
    var auth = _courseSession(params);
    if (!auth) return err('Connecte-toi pour consulter les cours.', 'AUTH');
    params = params || {};
    var serie = clean(auth.user.serie).toUpperCase();
    if (VALID_SERIES.indexOf(serie) < 0) return err('Complète ton profil scolaire avant de parcourir les cours.', 'PROFILE_REQUIRED');
    var q = clean(params.q).toLowerCase();
    var matiere = _normMatiere(clean(params.matiere));
    var page = clampInt(params.page, 1, 10000), pageSize = 20;
    var courses = _courseReadAll().filter(function (c) {
      return _courseEligible(c, auth.user) && (!matiere || _normMatiere(c.matiere) === matiere) &&
        (!q || (c.titre + ' ' + c.chapitre + ' ' + c.matiere + ' ' + c.introduction).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return (a.ordre - b.ordre) || a.titre.localeCompare(b.titre); });
    var start = (page - 1) * pageSize;
    return ok({ courses: courses.slice(start, start + pageSize).map(function (c) {
      return _coursePublic(c, _courseProgressFor(auth.user.id, c.course_id), 'fr');
    }), page: page, page_size: pageSize, total: courses.length, has_more: start + pageSize < courses.length });
  } catch (e) {
    Logger.log('[COURSES] getPublishedCourses: ' + e.message);
    return err('Impossible de charger la bibliothèque de cours.', 'COURSE_LOAD');
  }
}

function getCourseDetail(params) {
  try {
    var auth = _courseSession(params);
    if (!auth) return err('Connecte-toi pour ouvrir ce cours.', 'AUTH');
    params = params || {};
    var id = clean(params.course_id);
    if (!id) return err('Identifiant de cours manquant.', 'COURSE_ID');
    var course = _courseReadAll().filter(function (c) { return c.course_id === id && _courseEligible(c, auth.user); })[0];
    if (!course) return err('Ce cours est introuvable ou n’est pas publié pour ta série.', 'COURSE_NOT_FOUND');
    var language = auth.user.langue === 'fr_ht' && course.contenu_fr_ht ? 'fr_ht' : 'fr';
    return ok({ course: _coursePublic(course, _courseProgressFor(auth.user.id, id), language) });
  } catch (e) {
    Logger.log('[COURSES] getCourseDetail: ' + e.message);
    return err('Impossible d’ouvrir ce cours.', 'COURSE_LOAD');
  }
}

function saveCourseProgress(params) {
  try {
    var auth = _courseSession(params);
    if (!auth) return err('Session expirée. Reconnecte-toi puis réessaie.', 'AUTH');
    params = params || {};
    var id = clean(params.course_id);
    var completed = params.completed === true;
    if (!id) return err('Identifiant de cours manquant.', 'COURSE_ID');
    var course = _courseReadAll().filter(function (c) { return c.course_id === id && _courseEligible(c, auth.user); })[0];
    if (!course) return err('Cours indisponible pour ce profil.', 'COURSE_NOT_FOUND');
    var sh = _courseEnsureSheet(COURSE_SHEETS.progress, COURSE_PROGRESS_HEADERS);
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var current = _courseProgressFor(auth.user.id, id);
      var now = fmtDate(new Date());
      var wasCompleted = current && clean(current.data[2]) === 'completed';
      var status = (completed || wasCompleted) ? 'completed' : 'started';
      var incomingPercent = Math.max(0, Math.min(99, parseInt(params.progress_pct, 10) || 0));
      var previousPercent = current ? parseInt(current.data[3], 10) || 0 : 0;
      var percent = status === 'completed' ? 100 : Math.max(previousPercent, incomingPercent);
      var values = [auth.user.id, id, status, percent,
        current ? clean(current.data[4]) || now : now, now,
        status === 'completed' ? (current && clean(current.data[6]) || now) : ''];
      if (current) sh.getRange(current.row, 1, 1, COURSE_PROGRESS_HEADERS.length).setValues([values]);
      else sh.appendRow(values);
      return ok({ course_id: id, status: status, progress_pct: percent, completed_at: values[6] });
    } finally {
      lock.releaseLock();
    }
  } catch (e) {
    Logger.log('[COURSES] saveCourseProgress: ' + e.message);
    return err('Impossible d’enregistrer ta progression.', 'COURSE_PROGRESS');
  }
}

function adminListCourses(adminToken, filters) {
  if (!_requireAdmin(adminToken)) return err('Accès refusé.', 'FORBIDDEN');
  try {
    filters = filters || {};
    var status = clean(filters.statut).toUpperCase();
    var courses = _courseReadAll().filter(function (c) { return !status || c.statut === status; });
    courses.sort(function (a, b) { return (a.serie + a.matiere + a.ordre + a.titre).localeCompare(b.serie + b.matiere + b.ordre + b.titre); });
    return ok({ courses: courses });
  } catch (e) { return err('Impossible de charger les cours admin : ' + e.message, 'COURSE_LOAD'); }
}

function adminSaveCourse(adminToken, input) {
  if (!_requireAdmin(adminToken)) return err('Accès refusé.', 'FORBIDDEN');
  try {
    input = input || {};
    var id = clean(input.course_id) || genId();
    if (!/^[A-Z0-9_-]{6,40}$/.test(id)) return err('Identifiant de cours invalide.', 'COURSE_ID');
    var serie = clean(input.serie).toUpperCase();
    if (serie !== 'ALL' && VALID_SERIES.indexOf(serie) < 0) return err('Série invalide.', 'COURSE_SERIE');
    var matiere = _normMatiere(clean(input.matiere));
    if (!matiere || VALID_MATIERES.indexOf(matiere) < 0) return err('Matière invalide.', 'COURSE_SUBJECT');
    var niveau = clean(input.niveau) || 'debutant';
    if (VALID_USER_NIVEAUX.indexOf(niveau) < 0) niveau = 'debutant';
    var rawQuestionIds = clean(input.quiz_question_ids);
    var questionIds = rawQuestionIds ? rawQuestionIds.split(/[\s,;]+/).filter(Boolean) : [];
    if (questionIds.length > 30) return err('Un cours peut associer au maximum 30 questions.', 'COURSE_QUIZ_LIMIT');
    var uniqueQuestionIds = [];
    questionIds.forEach(function (questionId) { if (uniqueQuestionIds.indexOf(questionId) < 0) uniqueQuestionIds.push(questionId); });
    if (uniqueQuestionIds.length !== questionIds.length) return err('La liste contient des identifiants de question en double.', 'COURSE_QUIZ_DUPLICATE');
    if (uniqueQuestionIds.length) {
      var allQuestions = readQuestionsAll(), questionMap = {};
      allQuestions.forEach(function (q) { questionMap[q.id] = q; });
      for (var qi = 0; qi < uniqueQuestionIds.length; qi++) {
        var linkedQuestion = questionMap[uniqueQuestionIds[qi]];
        if (!linkedQuestion) return err('Question introuvable : ' + uniqueQuestionIds[qi], 'COURSE_QUIZ_QUESTION');
        if (_normMatiere(linkedQuestion.matiere) !== matiere) return err('Toutes les questions liées doivent être dans la matière ' + matiere + '.', 'COURSE_QUIZ_SUBJECT');
      }
    }
    var now = fmtDate(new Date());
    var sh = _courseEnsureSheet(COURSE_SHEETS.courses, COURSE_HEADERS);
    var all = _courseReadAll(), existing = all.filter(function (c) { return c.course_id === id; })[0];
    if (!existing && input.course_id) return err('Cours introuvable.', 'COURSE_NOT_FOUND');
    var status = existing ? existing.statut : 'DRAFT';
    var values = [
      id, serie, matiere,
      _courseText(input.chapitre, 160), _courseText(input.titre, 160),
      _courseText(input.introduction, 1600), _courseText(input.objectifs, 3000),
      _courseText(input.prerequis, 1600), _courseText(input.contenu, 30000),
      _courseText(input.contenu_fr_ht, 30000), _courseText(input.resume, 4000),
      _courseText(input.points_cles, 3000), Math.max(1, Math.min(240, parseInt(input.duree_minutes, 10) || 10)),
      niveau, Math.max(0, parseInt(input.ordre, 10) || 0), status,
      existing ? existing.date_creation : now, now, clean(_requireAdmin(adminToken).email), uniqueQuestionIds.join(',')
    ];
    if (status === 'PUBLISHED' && (!values[4] || !values[3] || !values[6] || !values[8] || !values[10])) {
      return err('Complète le titre, le chapitre, les objectifs, le contenu et le résumé avant d’enregistrer un cours publié.', 'COURSE_INCOMPLETE');
    }
    var row = existing ? all.findIndex(function (c) { return c.course_id === id; }) + 2 : 0;
    if (row) sh.getRange(row, 1, 1, COURSE_HEADERS.length).setValues([values]);
    else sh.appendRow(values);
    return ok({ course_id: id, statut: status, message: existing ? 'Brouillon enregistré.' : 'Brouillon créé.' });
  } catch (e) {
    Logger.log('[COURSES] adminSaveCourse: ' + e.message);
    return err('Impossible d’enregistrer le cours : ' + e.message, 'COURSE_SAVE');
  }
}

// Associe le quiz à la leçon et réutilise la validation, la limite journalière,
// le mélange des réponses et l’enregistrement du moteur de quiz existant.
function getCourseQuiz(params) {
  try {
    var auth = _courseSession(params);
    if (!auth) return err('Connecte-toi pour démarrer le quiz du cours.', 'AUTH');
    params = params || {};
    var id = clean(params.course_id);
    var course = _courseReadAll().filter(function (c) { return c.course_id === id && _courseEligible(c, auth.user); })[0];
    if (!course) return err('Cours indisponible pour ce profil.', 'COURSE_NOT_FOUND');
    var ids = clean(course.quiz_question_ids).split(/[\s,;]+/).filter(Boolean);
    if (!ids.length) return err('Aucun quiz n’est encore associé à ce cours.', 'COURSE_QUIZ_EMPTY');
    if (ids.length > 30) return err('Ce quiz contient trop de questions.', 'COURSE_QUIZ_LIMIT');
    return getQuestions({ token: clean(params.token), questionIds: ids, limit: ids.length, niveau: 'tous', mode: 'normal', requestId: clean(params.requestId) });
  } catch (e) {
    Logger.log('[COURSES] getCourseQuiz: ' + e.message);
    return err('Impossible de démarrer le quiz de cette leçon.', 'COURSE_QUIZ');
  }
}

function adminSetCourseStatus(adminToken, courseId, newStatus) {
  if (!_requireAdmin(adminToken)) return err('Accès refusé.', 'FORBIDDEN');
  try {
    var id = clean(courseId), status = clean(newStatus).toUpperCase();
    if (COURSE_STATUSES.indexOf(status) < 0) return err('Statut invalide.', 'COURSE_STATUS');
    var sh = _courseEnsureSheet(COURSE_SHEETS.courses, COURSE_HEADERS);
    var courses = _courseReadAll(), index = courses.findIndex(function (c) { return c.course_id === id; });
    if (index < 0) return err('Cours introuvable.', 'COURSE_NOT_FOUND');
    var c = courses[index];
    if (status === 'PUBLISHED' && (!c.titre || !c.chapitre || !c.objectifs || !c.contenu || !c.resume)) {
      return err('Pour publier, complète le titre, le chapitre, les objectifs, le contenu et le résumé.', 'COURSE_INCOMPLETE');
    }
    sh.getRange(index + 2, 16).setValue(status);
    sh.getRange(index + 2, 18).setValue(fmtDate(new Date()));
    return ok({ course_id: id, statut: status, message: status === 'PUBLISHED' ? 'Cours publié.' : 'Statut du cours mis à jour.' });
  } catch (e) {
    Logger.log('[COURSES] adminSetCourseStatus: ' + e.message);
    return err('Impossible de modifier le statut du cours.', 'COURSE_STATUS');
  }
}

