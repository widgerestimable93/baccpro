// Tests isolés du catalogue, de la recommandation quotidienne et de la progression.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeSheet(name) {
  const rows = [];
  return {
    name, rows,
    getLastRow() { return rows.length; },
    getLastColumn() { return rows.reduce((m, r) => Math.max(m, r.length), 0); },
    setFrozenRows() {},
    getRange(row, column, rowCount = 1, columnCount = 1) {
      return {
        getValue() { return (rows[row - 1] || [])[column - 1] ?? ''; },
        setValue(value) {
          while (!rows[row - 1]) rows.push([]);
          while (rows[row - 1].length < column) rows[row - 1].push('');
          rows[row - 1][column - 1] = value;
          return this;
        },
        getValues() {
          return Array.from({ length: rowCount }, (_, r) =>
            Array.from({ length: columnCount }, (_, c) => (rows[row - 1 + r] || [])[column - 1 + c] ?? '')
          );
        },
        setValues(values) {
          values.forEach((line, r) => {
            while (!rows[row - 1 + r]) rows.push([]);
            line.forEach((value, c) => {
              while (rows[row - 1 + r].length < column + c) rows[row - 1 + r].push('');
              rows[row - 1 + r][column - 1 + c] = value;
            });
          });
          return this;
        },
        setFontWeight() { return this; },
        setBackground() { return this; },
        setFontColor() { return this; }
      };
    },
    getDataRange() { return this.getRange(1, 1, rows.length, this.getLastColumn()); },
    appendRow(row) { rows.push(row.slice()); }
  };
}

function buildContext() {
  const sheets = {};
  const questionBank = [{ id: 'q1', matiere: 'SVT', c: ['A','B','C','D'], rep: 0 },
    { id: 'q2', matiere: 'SVT', c: ['A','B','C','D'], rep: 1 },
    { id: 'q3', matiere: 'Maths', c: ['A','B','C','D'], rep: 2 }];
  let generatedQuestionId = 0;
  const user = { id: 'user-1', email: 'eleve@example.test', serie: 'SVT', langue: 'fr_ht', fuseau_horaire: 'America/Port-au-Prince' };
  let capturedQuiz = null;
  const context = {
    console,
    Logger: { log() {} },
    VALID_SERIES: ['SVT', 'SMP', 'SES'],
    VALID_MATIERES: ['Maths', 'Chimie', 'Physique', 'SVT', 'Philo', 'Économie', 'Sc. Sociales', 'toutes'],
    VALID_USER_NIVEAUX: ['debutant', 'intermediaire', 'avance', 'expert'],
    SHEETS: { ERREURS: 'Erreurs', SCORES: 'Scores' }, CFG: {
      E: { user_id: 0, matiere: 2, date: 3 }, S: { user_id: 0, score: 1, matiere: 2, date: 3, details: 4, temps_s: 5 }
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA-256' }, Charset: { UTF_8: 'UTF-8' },
      computeDigest(_algorithm, value) { return Array.from(String(value)).slice(0, 32).map(c => c.charCodeAt(0) & 255); },
      formatDate(_date, _timezone, format) { return format === 'yyyy-MM-dd' ? '2026-12-30' : '2026-12-30 12:00:00'; }
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SS: () => ({
      getSheetByName: name => sheets[name] || null,
      insertSheet(name) { sheets[name] = makeSheet(name); return sheets[name]; }
    }),
    getSheet: name => sheets[name] || null,
    clean: value => value == null ? '' : String(value).trim(),
    nowMs: () => new Date('2026-12-30T12:00:00Z').getTime(),
    fmtDate: () => '2026-12-30 12:00:00',
    genId: () => 'COURSE01',
    ok: data => Object.assign({ success: true }, data),
    err: (message, code) => ({ success: false, message, code }),
    clampInt: (value, min, max) => Math.max(min, Math.min(max, parseInt(value, 10) || min)),
    normalizeLearningTimezone: value => value || 'America/Port-au-Prince',
    _normMatiere: value => ({ philosophie: 'Philo', maths: 'Maths', svt: 'SVT' }[String(value || '').toLowerCase()] || value),
    validateSession: token => token === 'user-token' ? { success: true, user } : { success: false },
    _requireAdmin: token => token === 'admin-token' ? { id: 'admin-1', email: 'admin@example.test', role: 'admin' } : null,
    readQuestionsAll: () => questionBank.slice(),
    addQuestion(q, token) {
      if (token !== 'admin-token') return { success: false };
      const id = 'aiq' + String(++generatedQuestionId).padStart(3, '0');
      questionBank.push({ id, matiere: q.matiere, niveau: q.niveau, question: q.question,
        c: [q.choix1, q.choix2, q.choix3, q.choix4], rep: Number(q.bonne_reponse) - 1 });
      return { success: true, id };
    },
    deleteQuestion(id, token) {
      if (token !== 'admin-token') return { success: false };
      const index = questionBank.findIndex(q => q.id === id);
      if (index >= 0) questionBank.splice(index, 1);
      return { success: index >= 0 };
    },
    getQuestions(params) { capturedQuiz = params; return { success: true, questions: ['existing quiz response'] }; },
    getCapturedQuiz: () => capturedQuiz
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'CourseLibrary.gs'), 'utf8'), context);
  return context;
}

function testCourseLifecycle() {
  const c = buildContext();
  assert.equal(c.ensureCourseSheets().success, true);
  assert.equal(c.ensureCourseSheets().success, true, 'initialisation répétable');
  const saved = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'La cellule', titre: 'Découvrir la cellule',
    introduction: 'Une première leçon.', objectifs: 'Identifier les organites.',
    prerequis: 'Connaître les êtres vivants.', contenu: 'La cellule est l’unité de base du vivant.',
    contenu_fr_ht: 'Selil la se baz lavi.', resume: 'La cellule forme les êtres vivants.',
    points_cles: 'Membrane\nNoyau', duree_minutes: 12, niveau: 'debutant', quiz_question_ids: 'q1,q2'
  });
  assert.equal(saved.success, true);
  assert.equal(saved.statut, 'DRAFT');
  assert.equal(c.getCourseOfDay({ token: 'user-token' }).course, null, 'un brouillon ne doit pas être visible');
  assert.equal(c.adminSetCourseStatus('admin-token', saved.course_id, 'PUBLISHED').success, true);

  const daily1 = c.getCourseOfDay({ token: 'user-token' });
  const daily2 = c.getCourseOfDay({ token: 'user-token' });
  assert.equal(daily1.success, true);
  assert.equal(daily1.course.course_id, saved.course_id);
  assert.equal(daily1.course.language_used, 'fr_ht');
  assert.equal(daily1.course.contenu, 'Selil la se baz lavi.');
  assert.equal(daily1.course.quiz_question_ids, 'q1,q2');
  assert.equal(daily2.course.course_id, daily1.course.course_id, 'recommandation stable pendant la journée');

  const library = c.getPublishedCourses({ token: 'user-token', page: 1 });
  assert.equal(library.total, 1);
  assert.equal(c.getCourseDetail({ token: 'user-token', course_id: saved.course_id }).success, true);
  const linkedQuiz = c.getCourseQuiz({ token: 'user-token', course_id: saved.course_id, requestId: 'test-request-key-123456' });
  assert.equal(linkedQuiz.success, true);
  assert.deepEqual(Array.from(c.getCapturedQuiz().questionIds), ['q1', 'q2']);
  const wrongSubject = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'Test', titre: 'Quiz matière invalide',
    objectifs: 'Test', contenu: 'Test', resume: 'Test', quiz_question_ids: 'q3'
  });
  assert.equal(wrongSubject.success, false, 'les questions liées doivent correspondre à la matière');
  assert.equal(c.saveCourseProgress({ token: 'user-token', course_id: saved.course_id, completed: false, progress_pct: 65 }).progress_pct, 65);
  assert.equal(c.saveCourseProgress({ token: 'user-token', course_id: saved.course_id, completed: false, progress_pct: 20 }).progress_pct, 65, 'la progression ne recule pas');
  const progress = c.saveCourseProgress({ token: 'user-token', course_id: saved.course_id, completed: true });
  assert.equal(progress.status, 'completed');
  assert.equal(progress.progress_pct, 100);
  assert.equal(c.saveCourseProgress({ token: 'user-token', course_id: saved.course_id, completed: false }).status, 'completed', 'une fin validée ne peut pas être rétrogradée');
  assert.equal(c.SS().getSheetByName('CourseProgressDaily').rows.length, 2, 'une seule activité journalière est conservée pour un cours');
  assert.equal(c.SS().getSheetByName('CourseProgressDaily').rows[1][5], 'completed');
  assert.equal(c.adminSetCourseStatus('bad-token', saved.course_id, 'ARCHIVED').success, false);
  assert.equal(c.getCourseDetail({ token: 'bad-token', course_id: saved.course_id }).success, false);
}

function testAdditiveCourseSchemaMigration() {
  const c = buildContext();
  const oldHeaders = [
    'course_id','serie','matiere','chapitre','titre','introduction','objectifs',
    'prerequis','contenu','contenu_fr_ht','resume','points_cles','duree_minutes',
    'niveau','ordre','statut','date_creation','date_modification','auteur'
  ];
  const sheet = c.SS().insertSheet('Courses');
  sheet.appendRow(oldHeaders);
  sheet.appendRow(['COURSE01','SVT','SVT','Chapitre','Leçon','','Objectif','','Contenu','','Résumé','',10,'debutant',0,'DRAFT','date','date','admin']);
  assert.equal(c.ensureCourseSheets().success, true);
  assert.equal(sheet.rows[0][19], 'quiz_question_ids');
  assert.equal(sheet.rows[0][20], 'source_references');
  assert.equal(sheet.rows[1][0], 'COURSE01', 'les données existantes restent en place');
  assert.equal(sheet.rows[1][19] || '', '', 'la nouvelle colonne reste vide pour les anciens cours');
  assert.equal(sheet.rows[1][20] || '', '', 'la référence de source reste vide pour les anciens cours');
}

function testDailyCoursePrioritizesWeakSubject() {
  const c = buildContext();
  c.ensureCourseSheets();
  const svt = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'Cellule', titre: 'Cours SVT',
    objectifs: 'Comprendre la cellule.', contenu: 'Contenu SVT.', resume: 'Résumé SVT.'
  });
  const maths = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'Maths', chapitre: 'Fonctions', titre: 'Cours Maths',
    objectifs: 'Étudier les fonctions.', contenu: 'Contenu Maths.', resume: 'Résumé Maths.'
  });
  assert.equal(c.adminSetCourseStatus('admin-token', svt.course_id, 'PUBLISHED').success, true);
  assert.equal(c.adminSetCourseStatus('admin-token', maths.course_id, 'PUBLISHED').success, true);
  const errors = c.SS().insertSheet('Erreurs');
  errors.appendRow(['user_id','question_id','matiere','date']);
  errors.appendRow(['user-1','m1','Maths','2026-12-30 10:00:00']);
  errors.appendRow(['user-1','m2','Maths','2026-12-30 11:00:00']);
  errors.appendRow(['user-1','s1','SVT','2026-12-30 12:00:00']);
  const daily = c.getCourseOfDay({ token: 'user-token' });
  assert.equal(daily.success, true);
  assert.equal(daily.course.matiere, 'Maths');
  assert.match(daily.course.recommendation_reason, /Maths/);
}

function testDailyCourseResumesAndFollowsOrderedPath() {
  const c = buildContext();
  let generated = 0;
  c.genId = () => 'PATH' + String(++generated).padStart(4, '0');
  c.ensureCourseSheets();
  const first = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'Cellule', titre: 'Leçon 1',
    objectifs: 'Identifier les éléments de la cellule.', contenu: 'Contenu de la première leçon.',
    resume: 'Résumé de la première leçon.', ordre: 1
  });
  const next = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'Cellule', titre: 'Leçon 2',
    objectifs: 'Comparer les cellules.', contenu: 'Contenu de la deuxième leçon.',
    resume: 'Résumé de la deuxième leçon.', ordre: 2
  });
  assert.equal(first.success, true);
  assert.equal(next.success, true);
  assert.equal(c.adminSetCourseStatus('admin-token', first.course_id, 'PUBLISHED').success, true);
  assert.equal(c.adminSetCourseStatus('admin-token', next.course_id, 'PUBLISHED').success, true);

  c.saveCourseProgress({ token: 'user-token', course_id: first.course_id, completed: false, progress_pct: 45 });
  const resume = c.getCourseOfDay({ token: 'user-token' });
  assert.equal(resume.course.course_id, first.course_id, 'une leçon commencée reste prioritaire');
  assert.match(resume.course.recommendation_reason, /reprends/i);

  c.saveCourseProgress({ token: 'user-token', course_id: first.course_id, completed: true, progress_pct: 100 });
  c.Utilities.formatDate = (_date, _timezone, format) => format === 'yyyy-MM-dd' ? '2026-12-31' : '2026-12-31 12:00:00';
  const continuation = c.getCourseOfDay({ token: 'user-token' });
  assert.equal(continuation.course.course_id, next.course_id, 'la prochaine leçon de la même matière et d’ordre supérieur est proposée');
  assert.match(continuation.course.recommendation_reason, /suivante du parcours/i);
}

function testAiCourseGenerationCreatesReviewDraft() {
  const c = buildContext();
  let generatedId = 0;
  c.genId = () => 'AICOURSE' + String(++generatedId).padStart(3, '0');
  c.nowMs = () => Date.now();
  c.ensureCourseSheets();
  c._ANTHROPIC_KEY = () => 'unit-test-key';
  let fetchCount = 0;
  const generated = {
    titre: 'Les lois de Newton', introduction: 'Cette leçon étudie les forces et le mouvement.',
    objectifs: 'Énoncer et appliquer les lois de Newton.', prerequis: 'Connaître la vitesse et l’accélération.',
    contenu: 'PREMIÈRE LOI\nDans un référentiel galiléen, si la résultante des forces est nulle, la vitesse reste constante.',
    contenu_fr_ht: 'Premye lwa a esplike kijan mouvman rete menm jan lè fòs total la zewo.',
    resume: 'La résultante des forces détermine la variation du mouvement.',
    points_cles: ['Inertie', 'Résultante des forces'], duree_minutes: 18,
    quiz_suggestions: [0, 1, 2, 3, 4].map(i => ({
      question: 'Question de contrôle ' + i, choices: ['A', 'B', 'C', 'D'], correct_index: 1,
      explanation: 'La réponse B est justifiée par la loi étudiée.', concept: 'Deuxième loi de Newton'
    }))
  };
  c.UrlFetchApp = { fetch(url, options) {
    fetchCount++;
    assert.equal(url, 'https://api.anthropic.com/v1/messages');
    assert.equal(options.headers['x-api-key'], 'unit-test-key');
    assert.match(options.payload, /SUPPORT PÉDAGOGIQUE|SUPPORT PÉDAGOGIQUE/);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ content: [{ text: JSON.stringify(generated) }] }) };
  } };
  const input = {
    request_id: 'course-generation-request-0001', serie: 'SMP', matiere: 'Physique',
    chapitre: 'Mécanique', sujet: 'Les lois de Newton', niveau: 'intermediaire',
    source_references: 'Support de cours fourni par l’enseignant', source_text: 'Support vérifié. '.repeat(12)
  };
  const result = c.adminGenerateCourse('admin-token', input);
  assert.equal(result.success, true);
  assert.equal(result.statut, 'DRAFT', 'une génération IA reste en brouillon');
  assert.equal(result.quiz_suggestions.length, 5);
  assert.equal(fetchCount, 1);
  const saved = c.adminListCourses('admin-token', { statut: 'DRAFT' }).courses[0];
  assert.equal(saved.titre, 'Les lois de Newton');
  assert.equal(saved.source_references, input.source_references);
  assert.equal(c.SS().getSheetByName('CourseGenerations').rows[1][3], 'DRAFT_CREATED');
  const history = c.adminListCourseGenerations('admin-token');
  assert.equal(history.generations.length, 1);
  const reopened = c.adminGetCourseGeneration('admin-token', input.request_id);
  assert.equal(reopened.success, true);
  assert.equal(reopened.course.course_id, result.course_id);
  assert.equal(reopened.quiz_suggestions.length, 5);
  const imported = c.adminImportCourseQuiz('admin-token', input.request_id);
  assert.equal(imported.success, true);
  assert.equal(imported.added_count, 5);
  assert.equal(imported.question_ids.length, 5);
  assert.equal(c.readQuestionsAll().find(q => q.id === imported.question_ids[0]).niveau, 'moyen', 'le niveau du cours est transposé vers le niveau QCM correspondant');
  assert.equal(c.adminListCourses('admin-token', { statut: 'DRAFT' }).courses[0].quiz_question_ids.split(',').length, 5);
  const importedAgain = c.adminImportCourseQuiz('admin-token', input.request_id);
  assert.equal(importedAgain.success, true);
  assert.equal(importedAgain.added_count, 0, 'un second import ne crée pas de doublons');
  assert.equal(c.adminImportCourseQuiz('bad-token', input.request_id).success, false, 'seul un admin peut importer');

  const secondGeneration = Object.assign({}, input, { request_id: 'course-generation-request-0002' });
  assert.equal(c.adminGenerateCourse('admin-token', secondGeneration).success, true, 'deuxième demande permise');
  const reuse = c.adminImportCourseQuiz('admin-token', secondGeneration.request_id);
  assert.equal(reuse.success, true);
  assert.equal(reuse.added_count, 0, 'une suggestion déjà présente est réutilisée');
  assert.equal(reuse.reused_count, 5);
  const thirdGeneration = Object.assign({}, input, { request_id: 'course-generation-request-0003' });
  assert.equal(c.adminGenerateCourse('admin-token', thirdGeneration).success, true, 'troisième demande permise');
  const rateLimited = c.adminGenerateCourse('admin-token', Object.assign({}, input, { request_id: 'course-generation-request-0004' }));
  assert.equal(rateLimited.success, false);
  assert.equal(rateLimited.code, 'COURSE_AI_RATE_LIMIT');
  assert.equal(fetchCount, 3, 'la limite bloque le quatrième appel avant Claude');

  const denied = c.adminGenerateCourse('bad-token', input);
  assert.equal(denied.success, false);
  assert.equal(fetchCount, 3, 'un appel non admin ne contacte jamais le fournisseur IA');
  assert.equal(c.adminListCourseGenerations('bad-token').success, false, 'historique IA réservé à l’administration');
}

function testWeeklyLearningReviewUsesSavedActivity() {
  const c = buildContext();
  c.ensureCourseSheets();
  const course = c.adminSaveCourse('admin-token', {
    serie: 'SVT', matiere: 'SVT', chapitre: 'Cellule', titre: 'Quiz de la cellule',
    objectifs: 'Identifier les éléments de la cellule.', contenu: 'Leçon vérifiée.', resume: 'Résumé.', quiz_question_ids: 'q1,q2'
  });
  assert.equal(course.success, true);
  assert.equal(c.adminSetCourseStatus('admin-token', course.course_id, 'PUBLISHED').success, true);
  assert.equal(c.saveCourseProgress({ token: 'user-token', course_id: course.course_id, completed: true }).success, true);
  const scores = c.SS().insertSheet('Scores');
  scores.appendRow(['user_id','score','matiere','date','details','temps_s']);
  scores.appendRow(['user-1',20,'SVT','2026-12-29 10:00:00',JSON.stringify([{ qId:'q1', isOk:true },{ qId:'q2', isOk:false }]),120]);
  scores.appendRow(['user-1',40,'SVT','2026-12-30 10:00:00',JSON.stringify([{ qId:'q1', isOk:true },{ qId:'q2', isOk:true }]),180]);
  scores.appendRow(['user-1',0,'SVT','2026-12-23 10:00:00',JSON.stringify([{ qId:'q1', isOk:false },{ qId:'q2', isOk:false }]),60]);
  const review = c.getWeeklyLearningReview({ token: 'user-token', week_offset: 0 });
  assert.equal(review.success, true);
  assert.equal(review.review.courses_started, 1);
  assert.equal(review.review.courses_completed, 1);
  assert.equal(review.review.quiz_sessions, 2);
  assert.equal(review.review.questions_answered, 4);
  assert.equal(review.review.correct_answers, 3);
  assert.equal(review.review.accuracy_pct, 75);
  assert.equal(review.review.weekly_quiz_difficulty, 'moyen');
  assert.equal(review.review.quiz_time_seconds, 300);
  assert.equal(review.review.accuracy_change_pp, 75);
  assert.deepEqual(Array.from(review.review.notions_mastered), ['SVT · Cellule']);
  assert.equal(review.review.questions_to_review[0].question_id, 'q2');
  const quiz = c.getWeeklyReviewQuiz({ token: 'user-token', week_offset: 0 });
  assert.equal(quiz.success, true);
  assert.deepEqual(Array.from(quiz.question_ids), ['q1','q2']);
  assert.equal(c.getWeeklyLearningReview({ token: 'bad-token' }).success, false);
  assert.equal(c.getWeeklyReviewQuiz({ token: 'bad-token' }).success, false);
}

testCourseLifecycle();
testAdditiveCourseSchemaMigration();
testDailyCoursePrioritizesWeakSubject();
testDailyCourseResumesAndFollowsOrderedPath();
testAiCourseGenerationCreatesReviewDraft();
testWeeklyLearningReviewUsesSavedActivity();
console.log('✅ CourseLibrary : création, publication, recommandation, langue, bibliothèque, progression et autorisations.');
