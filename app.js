(function () {
  "use strict";

  const DATA = window.APT_DATA;
  const STORAGE_KEY = "apt_education_portal_v1";

  const defaultState = {
    lang: "en",
    courseFilter: "all",
    courseSearch: "",
    scheduleFilter: "all",
    studioMode: "quiz",
    currentQuestionIdx: 0,
    revealedStepsCount: 1,
    quizAnswers: {},
    enrollments: [
      {
        id: "APT-2026-1042",
        studentName: "Demo Student",
        grade: "Grade 12",
        courseTitle: "Grade 12 Mathematics — Complete New Curriculum",
        mode: "Telegram + Live Q&A",
        date: "2026-12-18"
      }
    ],
    completedChapters: ["Ch 1: Complex Numbers", "Ch 3: Conic Sections (Parabola, Ellipse, Hyperbola)"]
  };

  let state = loadState();
  let activeModalCourseId = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        quizAnswers: parsed.quizAnswers || {},
        enrollments: Array.isArray(parsed.enrollments) && parsed.enrollments.length
          ? parsed.enrollments
          : structuredClone(defaultState.enrollments),
        completedChapters: Array.isArray(parsed.completedChapters)
          ? parsed.completedChapters
          : structuredClone(defaultState.completedChapters)
      };
    } catch (_) {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage quota errors in restricted browsing contexts
    }
  }

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message) {
    const toast = $("toastNotification");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  /* =========================================================
     Language Switcher (EN / MY)
     ========================================================= */
  function applyLanguage() {
    const dict = DATA.i18n[state.lang] || DATA.i18n.en;
    document.documentElement.lang = state.lang === "my" ? "my" : "en";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (dict[key]) el.setAttribute("placeholder", dict[key]);
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });
  }

  /* =========================================================
     Courses & Syllabus Modal
     ========================================================= */
  function renderCourses() {
    const grid = $("coursesGrid");
    const q = state.courseSearch.trim().toLowerCase();

    const filtered = DATA.courses.filter((course) => {
      const matchesCat = state.courseFilter === "all" || course.category === state.courseFilter;
      const matchesSearch =
        !q ||
        course.title.toLowerCase().includes(q) ||
        course.desc.toLowerCase().includes(q) ||
        course.gradeLabel.toLowerCase().includes(q) ||
        course.chapters.some((c) => c.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="portal-card" style="grid-column: 1 / -1; text-align: center;">
        <p style="margin:0;color:var(--muted);">No courses matched your filter. Try clearing the search box or switching to "All Programs".</p>
      </div>`;
      return;
    }

    grid.innerHTML = filtered
      .map(
        (course) => `
        <article class="course-card">
          <div>
            <div class="course-top">
              <span class="badge-blue">${course.gradeLabel}</span>
              <span class="course-mode">${course.mode}</span>
            </div>
            <h3 class="course-title">${course.title}</h3>
            <p class="course-desc">${course.desc}</p>
          </div>
          <div>
            <div class="course-meta">
              <span>${course.lessons}</span>
              <span>&bull;</span>
              <span>${course.duration}</span>
            </div>
            <div class="course-footer">
              <span class="course-fee">${course.fee}</span>
              <div class="course-actions">
                <button type="button" class="btn btn-outline btn-xs" data-syllabus="${course.id}">Syllabus</button>
                <button type="button" class="btn btn-primary btn-xs" data-quick-enroll="${course.id}">Enroll</button>
              </div>
            </div>
          </div>
        </article>`
      )
      .join("");
  }

  function openSyllabusModal(courseId) {
    const course = DATA.courses.find((c) => c.id === courseId);
    if (!course) return;
    activeModalCourseId = course.id;
    $("modalCourseBadge").textContent = `${course.gradeLabel} • ${course.mode}`;
    $("modalCourseTitle").textContent = course.title;
    $("modalCourseBody").innerHTML = `
      <p style="margin-top:0;">${course.desc}</p>
      <strong>Chapters &amp; Modules Included:</strong>
      <ul class="modal-syllabus-list">
        ${course.chapters.map((ch) => `<li>${ch}</li>`).join("")}
      </ul>
      <div style="background:var(--inkblue-soft);padding:0.75rem;border-radius:8px;font-size:0.86rem;">
        <strong>Included Materials:</strong> ${course.materials}<br />
        <strong>Course Fee:</strong> ${course.fee}
      </div>
    `;
    $("syllabusModal").hidden = false;
  }

  function closeSyllabusModal() {
    $("syllabusModal").hidden = true;
    activeModalCourseId = null;
  }

  function prefillEnrollmentForCourse(courseId) {
    const course = DATA.courses.find((c) => c.id === courseId);
    if (!course) return;
    $("courseSelect").value = course.id;
    if (course.category === "grade10") $("studentGrade").value = "Grade 10";
    else if (course.category === "grade11") $("studentGrade").value = "Grade 11";
    else $("studentGrade").value = "Grade 12";
    document.getElementById("enrollment").scrollIntoView({ behavior: "smooth" });
    $("studentName").focus();
  }

  /* =========================================================
     2025 Matriculation Exam Studio
     ========================================================= */
  function getQuizScore() {
    return DATA.examQuestions.reduce((acc, q) => {
      return acc + (state.quizAnswers[q.num] === q.answer ? 1 : 0);
    }, 0);
  }

  function renderExamStudio() {
    const questions = DATA.examQuestions;
    const q = questions[state.currentQuestionIdx];
    const isStudy = state.studioMode === "study";

    $("modeQuizBtn").classList.toggle("active", !isStudy);
    $("modeStudyBtn").classList.toggle("active", isStudy);

    // Sidebar score & nav grid
    const score = getQuizScore();
    const total = questions.length;
    $("quizScoreValue").textContent = String(score);
    $("quizTotalValue").textContent = String(total);
    const answeredCount = Object.keys(state.quizAnswers).length;
    $("quizProgressFill").style.width = `${Math.round((answeredCount / total) * 100)}%`;

    $("questionNavGrid").innerHTML = questions
      .map((item, idx) => {
        const chosen = state.quizAnswers[item.num];
        let cls = "q-nav-btn";
        if (idx === state.currentQuestionIdx) cls += " active";
        if (chosen) cls += chosen === item.answer ? " correct" : " wrong";
        return `<button type="button" class="${cls}" data-qidx="${idx}" aria-label="Question ${item.num}">${item.num}</button>`;
      })
      .join("");

    // Active question stage
    $("activeQuestionLabel").textContent = `Question ${q.num}`;
    $("activeQuestionTopic").textContent = q.topic;
    $("activeQuestionPrompt").innerHTML = q.promptHtml;

    const chosen = state.quizAnswers[q.num];
    const optionsEl = $("quizOptionsContainer");
    optionsEl.innerHTML = q.options
      .map((opt) => {
        let cls = "option-btn";
        if (chosen) {
          if (opt.key === q.answer) cls += " selected-correct";
          else if (opt.key === chosen) cls += " selected-wrong";
        }
        return `<button type="button" class="${cls}" data-opt="${opt.key}">
          <span class="option-letter">${opt.key}</span>
          <span>${opt.html}</span>
        </button>`;
      })
      .join("");

    // Feedback banner
    const feedbackEl = $("quizFeedback");
    if (chosen) {
      feedbackEl.hidden = false;
      const isRight = chosen === q.answer;
      feedbackEl.className = `quiz-feedback ${isRight ? "is-correct" : "is-wrong"}`;
      feedbackEl.innerHTML = isRight
        ? `Correct! Option <strong>${q.answer}</strong> matches the 2025 Matriculation marking key.`
        : `Selected <strong>${chosen}</strong> — the verified answer is <strong>${q.answer}</strong>. Review the ink-blue script below.`;
    } else {
      feedbackEl.hidden = true;
    }

    // Worked solution card
    const wrapper = $("workedSolutionWrapper");
    const showSolution = isStudy || Boolean(chosen);
    wrapper.hidden = !showSolution;

    if (showSolution) {
      $("solPartBadge").textContent = String(q.num);
      $("solPartTitle").textContent = q.topic;

      const maxSteps = q.steps.length;
      const visibleCount = isStudy ? Math.min(state.revealedStepsCount, maxSteps) : maxSteps;

      let stepsHtml = q.steps
        .slice(0, visibleCount)
        .map((line) => `<div class="sol-step-line">${line}</div>`)
        .join("");

      if (visibleCount < maxSteps) {
        stepsHtml += `<div class="sol-step-line sol-step-hint">(${maxSteps - visibleCount} more derivation step${maxSteps - visibleCount > 1 ? "s" : ""} hidden — click "Reveal Next Step")</div>`;
      }

      $("solPartSteps").innerHTML = stepsHtml;

      const diagramEl = $("solPartDiagram");
      if (q.diagramSvg && visibleCount >= maxSteps) {
        diagramEl.innerHTML = q.diagramSvg;
        diagramEl.hidden = false;
      } else {
        diagramEl.innerHTML = "";
        diagramEl.hidden = true;
      }

      const finalEl = $("solPartFinal");
      if (visibleCount >= maxSteps) {
        finalEl.innerHTML = q.finalHtml;
        finalEl.hidden = false;
      } else {
        finalEl.hidden = true;
      }

      $("revealNextStepBtn").hidden = !isStudy || visibleCount >= maxSteps;
      $("revealAllStepsBtn").hidden = !isStudy || visibleCount >= maxSteps;
    }

    $("prevQuestionBtn").disabled = state.currentQuestionIdx === 0;
    $("nextQuestionBtn").disabled = state.currentQuestionIdx === questions.length - 1;
  }

  /* =========================================================
     Timetable, Enrollment & Student Portal
     ========================================================= */
  function renderTimetable() {
    const tbody = $("scheduleTableBody");
    const rows = DATA.timetable.filter(
      (row) => state.scheduleFilter === "all" || row.grade === state.scheduleFilter
    );
    tbody.innerHTML = rows
      .map(
        (row) => `
        <tr>
          <td><strong>${row.name}</strong><br /><span style="font-size:0.78rem;color:var(--muted);">${row.grade}</span></td>
          <td>${row.days}</td>
          <td>${row.time}</td>
          <td><span class="badge-blue">${row.format}</span></td>
        </tr>`
      )
      .join("");
  }

  function populateCourseDropdown() {
    $("courseSelect").innerHTML = DATA.courses
      .map((c) => `<option value="${c.id}">${c.gradeLabel} — ${c.title} (${c.fee})</option>`)
      .join("");
  }

  function renderPortal() {
    // Enrolled courses
    $("enrolledCountBadge").textContent = `${state.enrollments.length} Active`;
    $("enrolledCoursesList").innerHTML = state.enrollments
      .map(
        (item) => `
        <div class="enrolled-item">
          <strong>${item.courseTitle}</strong>
          <span>Student: ${item.studentName} &bull; ${item.grade}</span>
          <span>Receipt: <code>${item.id}</code> &bull; ${item.mode}</span>
        </div>`
      )
      .join("");

    // Chapter checklist
    const totalCh = DATA.portalChapters.length;
    const doneCount = state.completedChapters.length;
    const pct = Math.round((doneCount / totalCh) * 100);
    $("masteryPercentBadge").textContent = `${pct}%`;
    $("masteryProgressFill").style.width = `${pct}%`;

    $("chapterChecklist").innerHTML = DATA.portalChapters
      .map((ch) => {
        const checked = state.completedChapters.includes(ch);
        return `<li>
          <label>
            <input type="checkbox" data-chapter="${ch}" ${checked ? "checked" : ""} />
            <span class="${checked ? "done" : ""}">${ch}</span>
          </label>
        </li>`;
      })
      .join("");

    // Readiness metrics
    const score = getQuizScore();
    const attempted = Object.keys(state.quizAnswers).length;
    $("portalQuizBadge").textContent = `${score} / 10`;
    $("readinessMetrics").innerHTML = `
      <div class="metric-tile">
        <span>ME 2025 Score</span>
        <strong>${score} / 10</strong>
      </div>
      <div class="metric-tile">
        <span>Questions Attempted</span>
        <strong>${attempted} / 10</strong>
      </div>
      <div class="metric-tile">
        <span>Chapters Mastered</span>
        <strong>${doneCount} / ${totalCh}</strong>
      </div>
      <div class="metric-tile">
        <span>Enrolled Tracks</span>
        <strong>${state.enrollments.length}</strong>
      </div>
    `;
  }

  function renderFAQs() {
    $("faqList").innerHTML = DATA.faqs
      .map(
        (item, idx) => `
        <div class="faq-item">
          <button type="button" class="faq-trigger" aria-expanded="${idx === 0 ? "true" : "false"}" data-faq="${idx}">
            <span>${item.q}</span>
            <span>${idx === 0 ? "−" : "+"}</span>
          </button>
          <div class="faq-answer" ${idx === 0 ? "" : "hidden"}>${item.a}</div>
        </div>`
      )
      .join("");
  }

  /* =========================================================
     Event Wiring
     ========================================================= */
  function bindEvents() {
    // Mobile nav toggle
    $("navToggle").addEventListener("click", () => {
      const nav = $("primaryNav");
      const open = nav.classList.toggle("open");
      $("navToggle").setAttribute("aria-expanded", String(open));
    });

    document.querySelectorAll(".nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        $("primaryNav").classList.remove("open");
        $("navToggle").setAttribute("aria-expanded", "false");
      });
    });

    // Language switch
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        saveState();
        applyLanguage();
      });
    });

    // Course filters & search
    $("courseFilters").addEventListener("click", (e) => {
      const pill = e.target.closest(".filter-pill");
      if (!pill) return;
      state.courseFilter = pill.dataset.filter;
      document.querySelectorAll(".filter-pill").forEach((p) => {
        const active = p === pill;
        p.classList.toggle("active", active);
        p.setAttribute("aria-selected", String(active));
      });
      renderCourses();
    });

    $("courseSearch").addEventListener("input", (e) => {
      state.courseSearch = e.target.value;
      renderCourses();
    });

    // Course actions (Syllabus modal + Quick Enroll)
    $("coursesGrid").addEventListener("click", (e) => {
      const sylBtn = e.target.closest("[data-syllabus]");
      if (sylBtn) {
        openSyllabusModal(sylBtn.dataset.syllabus);
        return;
      }
      const enrollBtn = e.target.closest("[data-quick-enroll]");
      if (enrollBtn) {
        prefillEnrollmentForCourse(enrollBtn.dataset.quickEnroll);
      }
    });

    $("closeModalBtn").addEventListener("click", closeSyllabusModal);
    $("modalCancelBtn").addEventListener("click", closeSyllabusModal);
    $("syllabusModal").addEventListener("click", (e) => {
      if (e.target === $("syllabusModal")) closeSyllabusModal();
    });
    $("modalEnrollBtn").addEventListener("click", () => {
      const id = activeModalCourseId;
      closeSyllabusModal();
      if (id) prefillEnrollmentForCourse(id);
    });

    // Exam Studio controls
    $("modeQuizBtn").addEventListener("click", () => {
      state.studioMode = "quiz";
      saveState();
      renderExamStudio();
    });

    $("modeStudyBtn").addEventListener("click", () => {
      state.studioMode = "study";
      state.revealedStepsCount = 1;
      saveState();
      renderExamStudio();
    });

    $("questionNavGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-qidx]");
      if (!btn) return;
      state.currentQuestionIdx = Number(btn.dataset.qidx);
      state.revealedStepsCount = 1;
      saveState();
      renderExamStudio();
    });

    $("quizOptionsContainer").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-opt]");
      if (!btn) return;
      const q = DATA.examQuestions[state.currentQuestionIdx];
      state.quizAnswers[q.num] = btn.dataset.opt;
      saveState();
      renderExamStudio();
      renderPortal();
    });

    $("revealNextStepBtn").addEventListener("click", () => {
      const q = DATA.examQuestions[state.currentQuestionIdx];
      if (state.revealedStepsCount < q.steps.length) {
        state.revealedStepsCount += 1;
        renderExamStudio();
      }
    });

    $("revealAllStepsBtn").addEventListener("click", () => {
      const q = DATA.examQuestions[state.currentQuestionIdx];
      state.revealedStepsCount = q.steps.length;
      renderExamStudio();
    });

    $("prevQuestionBtn").addEventListener("click", () => {
      if (state.currentQuestionIdx > 0) {
        state.currentQuestionIdx -= 1;
        state.revealedStepsCount = 1;
        saveState();
        renderExamStudio();
      }
    });

    $("nextQuestionBtn").addEventListener("click", () => {
      if (state.currentQuestionIdx < DATA.examQuestions.length - 1) {
        state.currentQuestionIdx += 1;
        state.revealedStepsCount = 1;
        saveState();
        renderExamStudio();
      }
    });

    $("resetQuizBtn").addEventListener("click", () => {
      state.quizAnswers = {};
      state.currentQuestionIdx = 0;
      state.revealedStepsCount = 1;
      saveState();
      renderExamStudio();
      renderPortal();
      showToast("Section A quiz progress has been reset.");
    });

    // Schedule filters
    document.querySelectorAll("[data-schedule-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.scheduleFilter = btn.dataset.scheduleFilter;
        document.querySelectorAll("[data-schedule-filter]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderTimetable();
      });
    });

    // Enrollment form submission
    $("enrollmentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("studentName").value.trim();
      const grade = $("studentGrade").value;
      const mode = $("studentMode").value;
      const courseId = $("courseSelect").value;
      const phone = $("studentPhone").value.trim();
      const telegram = $("telegramHandle").value.trim();

      if (!name || !phone) {
        showToast("Please enter both student name and phone/Viber number.");
        return;
      }

      const course = DATA.courses.find((c) => c.id === courseId);
      const receiptId = `APT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const entry = {
        id: receiptId,
        studentName: name,
        grade,
        courseTitle: course ? course.title : courseId,
        mode,
        phone,
        telegram: telegram || "N/A",
        date: new Date().toISOString().slice(0, 10)
      };

      state.enrollments.unshift(entry);
      saveState();
      renderPortal();

      const receiptEl = $("enrollReceipt");
      receiptEl.hidden = false;
      receiptEl.innerHTML = `
        <strong>Enrollment Confirmed — Receipt <code>${receiptId}</code></strong><br />
        Student: <strong>${name}</strong> (${grade})<br />
        Course: ${entry.courseTitle}<br />
        Format: ${mode} &bull; Added to your Student Portal below.
      `;

      $("enrollmentForm").reset();
      showToast(`Enrolled in ${entry.courseTitle}!`);
    });

    // Portal Chapter Checklist
    $("chapterChecklist").addEventListener("change", (e) => {
      const cb = e.target.closest("input[type='checkbox']");
      if (!cb) return;
      const ch = cb.dataset.chapter;
      if (cb.checked) {
        if (!state.completedChapters.includes(ch)) state.completedChapters.push(ch);
      } else {
        state.completedChapters = state.completedChapters.filter((item) => item !== ch);
      }
      saveState();
      renderPortal();
    });

    // Reset Demo Portal
    $("resetPortalBtn").addEventListener("click", () => {
      state = structuredClone(defaultState);
      saveState();
      applyLanguage();
      renderCourses();
      renderExamStudio();
      renderTimetable();
      renderPortal();
      $("enrollReceipt").hidden = true;
      showToast("Student Portal demo data reset.");
    });

    // FAQ accordion
    $("faqList").addEventListener("click", (e) => {
      const trigger = e.target.closest(".faq-trigger");
      if (!trigger) return;
      const answer = trigger.nextElementSibling;
      const expanded = trigger.getAttribute("aria-expanded") === "true";
      trigger.setAttribute("aria-expanded", String(!expanded));
      trigger.lastElementChild.textContent = expanded ? "+" : "−";
      answer.hidden = expanded;
    });
  }

  /* =========================================================
     Initialize App
     ========================================================= */
  function init() {
    populateCourseDropdown();
    applyLanguage();
    renderCourses();
    renderExamStudio();
    renderTimetable();
    renderPortal();
    renderFAQs();
    bindEvents();
  }

  init();
})();
