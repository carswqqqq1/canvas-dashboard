// Canvas Dashboard - Main Application

const CANVAS_URL = 'https://ndpsaints.instructure.com';
const ACCESS_TOKEN = '4212~zHL8GmaHMzULPU9BBXtxUa2cRkvv39ZAhYYaXmyWv4LuQueR83w3nhUGzA2GHE9a';

let coursesData = [];
let assignmentsData = [];
let calculatorEntries = {};

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    setupNavigation();
    setupFilters();
    setupCalculator();
    fetchData();
});

// Navigation
function setupNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            const view = this.dataset.view;

            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
            document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));

            this.classList.add('active');
            document.getElementById(view).classList.add('active');
        });
    });
}

// Filters
function setupFilters() {
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            renderKanban(this.dataset.filter);
        });
    });
}

// Calculator Setup
function setupCalculator() {
    // Populate course dropdown
    coursesData.forEach(course => {
        const option = document.createElement('option');
        option.value = course.id;
        option.textContent = course.name;
        document.getElementById('calc-course').appendChild(option);
    });

    // Load saved entries
    loadCalculatorEntries();
}

// Fetch All Data
async function fetchData() {
    try {
        await Promise.all([
            fetchCourses(),
            fetchAssignments()
        ]);

        renderDashboard();
        updateLastUpdated();
    } catch (error) {
        console.error('Error fetching data:', error);
    }
}

// Fetch Courses
async function fetchCourses() {
    const response = await fetch(`${CANVAS_URL}/api/v1/users/self/courses?enrollment_state=active&include[]=total_scores`, {
        headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}` }
    });

    coursesData = await response.json();

    // Update calculator course dropdown
    const calcCourseSelect = document.getElementById('calc-course');
    calcCourseSelect.innerHTML = '<option value="">Select a course...</option>';
    coursesData.forEach(course => {
        const option = document.createElement('option');
        option.value = course.id;
        option.textContent = course.name;
        calcCourseSelect.appendChild(option);
    });

    return coursesData;
}

// Fetch Assignments
async function fetchAssignments() {
    const response = await fetch(`${CANVAS_URL}/api/v1/users/self/upcoming_events`, {
        headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}` }
    });

    const events = await response.json();
    assignmentsData = events
        .filter(e => e.type === 'assignment')
        .map(a => ({
            id: a.assignment.id,
            name: a.assignment.name,
            courseId: a.assignment.course_id,
            courseName: a.context_name,
            dueAt: a.assignment.due_at,
            pointsPossible: a.assignment.points_possible,
            url: a.html_url,
            submitted: a.assignment.has_submitted_submissions,
            graded: a.assignment.graded_submissions_exist || false
        }))
        .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));

    return assignmentsData;
}

// Render Dashboard
function renderDashboard() {
    renderStats();
    renderCourses();
    renderUpcoming();
    renderKanban('pending');
    renderGradesChart();
    renderGradesTable();
    renderCalendar();
}

// Stats
function renderStats() {
    // GPA (average of all current scores)
    const scores = coursesData
        .map(c => c.enrollments?.[0]?.computed_current_score)
        .filter(s => s !== null && s !== undefined);

    const avgScore = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '--';
    document.getElementById('gpa').textContent = avgScore + '%';
    document.getElementById('course-count').textContent = coursesData.length;

    // Pending assignments
    const pending = assignmentsData.filter(a => !a.submitted && !a.graded).length;
    document.getElementById('pending-assignments').textContent = pending;

    // Due this week
    const weekFromNow = new Date();
    weekFromNow.setDate(weekFromNow.getDate() + 7);
    const thisWeek = assignmentsData.filter(a => {
        const due = new Date(a.dueAt);
        return due >= new Date() && due <= weekFromNow && !a.submitted;
    }).length;
    document.getElementById('due-week').textContent = thisWeek;
}

// Courses
function renderCourses() {
    const container = document.getElementById('courses-grid');
    container.innerHTML = coursesData.map(course => {
        const enrollment = course.enrollments?.[0] || {};
        const currentScore = enrollment.computed_current_score;
        const finalScore = enrollment.computed_final_score;
        const letterGrade = enrollment.computed_current_letter_grade;
        const gradeClass = letterGrade?.startsWith('A') ? 'grade-a' :
                          letterGrade?.startsWith('B') ? 'grade-b' :
                          letterGrade?.startsWith('C') ? 'grade-c' : 'grade-low';

        return `
            <div class="course-card">
                <div class="course-header">
                    <span class="course-name">${course.name}</span>
                    <span class="course-grade ${gradeClass}">${letterGrade || '--'}</span>
                </div>
                <div class="course-details">
                    <p>Current: ${currentScore ? currentScore.toFixed(1) + '%' : 'N/A'}</p>
                    <p>Final: ${finalScore ? finalScore.toFixed(1) + '%' : 'N/A'}</p>
                    <p>Code: ${course.course_code}</p>
                </div>
                <div class="course-actions">
                    <a href="${course.uuid ? CANVAS_URL + '/courses/' + course.id : '#'}" target="_blank" class="course-link">View in Canvas →</a>
                </div>
            </div>
        `;
    }).join('');
}

// Upcoming
function renderUpcoming() {
    const container = document.getElementById('upcoming-list');
    const upcoming = assignmentsData
        .filter(a => !a.submitted && !a.graded)
        .slice(0, 8);

    container.innerHTML = upcoming.map(assignment => {
        const due = new Date(assignment.dueAt);
        const now = new Date();
        const hoursLeft = (due - now) / (1000 * 60 * 60);
        const urgent = hoursLeft < 24;
        const soon = hoursLeft < 72;

        return `
            <div class="upcoming-item ${urgent ? 'urgent' : soon ? 'soon' : ''}">
                <div class="upcoming-info">
                    <div class="upcoming-title">${assignment.name}</div>
                    <div class="upcoming-course">${assignment.courseName}</div>
                </div>
                <div class="upcoming-date">${formatDate(due)}</div>
            </div>
        `;
    }).join('');
}

// Kanban Board
function renderKanban(filter) {
    const todo = document.getElementById('todo-column');
    const progress = document.getElementById('progress-column');
    const submitted = document.getElementById('submitted-column');
    const graded = document.getElementById('graded-column');

    let filtered = assignmentsData;
    if (filter === 'pending') filtered = assignmentsData.filter(a => !a.submitted && !a.graded);
    else if (filter === 'submitted') filtered = assignmentsData.filter(a => a.submitted && !a.graded);
    else if (filter === 'graded') filtered = assignmentsData.filter(a => a.graded);

    todo.innerHTML = filtered.filter(a => !a.submitted && !a.graded).map(renderKanbanCard).join('');
    progress.innerHTML = ''; // In progress would need manual tracking
    submitted.innerHTML = filtered.filter(a => a.submitted && !a.graded).map(renderKanbanCard).join('');
    graded.innerHTML = filtered.filter(a => a.graded).map(renderKanbanCard).join('');

    // Update counts
    document.querySelector('.column-header.to-do .count').textContent = todo.children.length;
    document.querySelector('.column-header.submitted .count').textContent = submitted.children.length;
    document.querySelector('.column-header.graded .count').textContent = graded.children.length;
}

function renderKanbanCard(assignment) {
    const due = new Date(assignment.dueAt);
    const daysUntil = Math.ceil((due - new Date()) / (1000 * 60 * 60 * 24));

    return `
        <div class="kanban-card">
            <h4>${assignment.name}</h4>
            <p>${assignment.courseName}</p>
            <p class="points">${assignment.pointsPossible} points</p>
            <p style="color: ${daysUntil < 0 ? '#E7302A' : daysUntil < 3 ? '#FFB300' : '#6B7785'}">
                ${daysUntil < 0 ? 'Overdue!' : daysUntil === 0 ? 'Due today' : `${daysUntil} days left`}
            </p>
        </div>
    `;
}

// Grades Chart
function renderGradesChart() {
    const ctx = document.getElementById('gradesChart');
    if (!ctx) return;

    const labels = coursesData.map(c => c.course_code);
    const currentScores = coursesData.map(c => c.enrollments?.[0]?.computed_current_score || 0);
    const finalScores = coursesData.map(c => c.enrollments?.[0]?.computed_final_score || 0);

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Current Grade',
                    data: currentScores,
                    backgroundColor: '#0378D5',
                    borderRadius: 4
                },
                {
                    label: 'Final Grade',
                    data: finalScores,
                    backgroundColor: '#00AC18',
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: {
                        callback: value => value + '%'
                    }
                }
            },
            plugins: {
                legend: {
                    position: 'top'
                }
            }
        }
    });
}

// Grades Table
function renderGradesTable() {
    const tbody = document.getElementById('grades-table-body');
    if (!tbody) return;

    tbody.innerHTML = coursesData.map(course => {
        const enrollment = course.enrollments?.[0] || {};
        const current = enrollment.computed_current_score;
        const final = enrollment.computed_final_score;

        let trend = 'same';
        if (final > current + 1) trend = 'up';
        else if (final < current - 1) trend = 'down';

        const trendArrow = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '—';

        return `
            <tr>
                <td>${course.name}</td>
                <td>${current ? current.toFixed(1) + '%' : '--'}</td>
                <td>${final ? final.toFixed(1) + '%' : '--'}</td>
                <td>${enrollment.computed_current_letter_grade || '--'}</td>
                <td class="trend-${trend}">${trendArrow}</td>
            </tr>
        `;
    }).join('');
}

// Calendar
let currentCalDate = new Date();

function renderCalendar() {
    const container = document.getElementById('calendar-days');
    const monthYear = document.getElementById('cal-month-year');

    const year = currentCalDate.getFullYear();
    const month = currentCalDate.getMonth();

    monthYear.textContent = new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();

    let html = '';

    // Empty cells before first day
    for (let i = 0; i < firstDay; i++) {
        html += '<div class="cal-day"></div>';
    }

    // Days of month
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

        // Find assignments for this day
        const dayAssignments = assignmentsData.filter(a => {
            const due = new Date(a.dueAt);
            return due.getDate() === day && due.getMonth() === month && due.getFullYear() === year;
        });

        html += `
            <div class="cal-day ${isToday ? 'today' : ''}">
                <div class="day-number">${day}</div>
                ${dayAssignments.slice(0, 3).map(a => `
                    <div class="cal-event due-${getDueStatus(a.dueAt)}">${a.name}</div>
                `).join('')}
                ${dayAssignments.length > 3 ? `<div class="cal-event">+${dayAssignments.length - 3} more</div>` : ''}
            </div>
        `;
    }

    container.innerHTML = html;
}

function changeMonth(delta) {
    currentCalDate.setMonth(currentCalDate.getMonth() + delta);
    renderCalendar();
}

function getDueStatus(dueAt) {
    const due = new Date(dueAt);
    const now = new Date();
    const hoursLeft = (due - now) / (1000 * 60 * 60);

    if (hoursLeft < 0) return 'later';
    if (hoursLeft < 24) return 'today';
    if (hoursLeft < 72) return 'soon';
    return 'later';
}

// Grade Calculator
function addAssignment() {
    const courseId = document.getElementById('calc-course').value;
    const name = document.getElementById('calc-name').value;
    const earned = parseFloat(document.getElementById('calc-earned').value);
    const possible = parseFloat(document.getElementById('calc-possible').value);
    const weight = parseFloat(document.getElementById('calc-weight').value) || 100;

    if (!courseId || !name || isNaN(earned) || isNaN(possible)) {
        alert('Please fill in all required fields');
        return;
    }

    const course = coursesData.find(c => c.id == courseId);
    if (!calculatorEntries[courseId]) {
        calculatorEntries[courseId] = [];
    }

    calculatorEntries[courseId].push({
        name,
        earned,
        possible,
        weight,
        percentage: (earned / possible) * 100
    });

    saveCalculatorEntries();
    renderCalculatorEntries();
    calculateProjection(courseId);

    // Clear form
    document.getElementById('calc-name').value = '';
    document.getElementById('calc-earned').value = '';
    document.getElementById('calc-possible').value = '';
    document.getElementById('calc-weight').value = '';
}

function renderCalculatorEntries() {
    const container = document.getElementById('calculator-entries');
    container.innerHTML = '';

    Object.entries(calculatorEntries).forEach(([courseId, entries]) => {
        const course = coursesData.find(c => c.id == courseId);
        if (!course) return;

        entries.forEach((entry, index) => {
            const div = document.createElement('div');
            div.className = 'calc-entry';
            div.innerHTML = `
                <div class="calc-entry-info">
                    <div class="calc-entry-name">${course.name} - ${entry.name}</div>
                    <div class="calc-entry-score">${entry.earned}/${entry.possible} (${entry.percentage.toFixed(1)}%)</div>
                </div>
                <button class="calc-entry-delete" onclick="deleteEntry(${courseId}, ${index})">×</button>
            `;
            container.appendChild(div);
        });
    });
}

function deleteEntry(courseId, index) {
    calculatorEntries[courseId].splice(index, 1);
    if (calculatorEntries[courseId].length === 0) {
        delete calculatorEntries[courseId];
    }
    saveCalculatorEntries();
    renderCalculatorEntries();
    calculateProjection(courseId);
}

function calculateProjection(courseId) {
    const entries = calculatorEntries[courseId];
    if (!entries || entries.length === 0) {
        document.getElementById('projected-grade').textContent = '--';
        return;
    }

    const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
    if (totalWeight === 0) {
        document.getElementById('projected-grade').textContent = '--';
        return;
    }

    const weightedSum = entries.reduce((sum, e) => {
        return sum + (e.percentage * (e.weight / totalWeight));
    }, 0);

    const letterGrade = getLetterGrade(weightedSum);
    document.getElementById('projected-grade').textContent = weightedSum.toFixed(1) + '% (' + letterGrade + ')';
}

function getLetterGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 87) return 'A-';
    if (score >= 83) return 'B+';
    if (score >= 80) return 'B';
    if (score >= 77) return 'B-';
    if (score >= 73) return 'C+';
    if (score >= 70) return 'C';
    if (score >= 67) return 'C-';
    if (score >= 63) return 'D+';
    if (score >= 60) return 'D';
    return 'F';
}

function saveCalculatorEntries() {
    localStorage.setItem('canvasCalcEntries', JSON.stringify(calculatorEntries));
}

function loadCalculatorEntries() {
    const saved = localStorage.getItem('canvasCalcEntries');
    if (saved) {
        calculatorEntries = JSON.parse(saved);
        renderCalculatorEntries();
    }
}

// Utilities
function formatDate(date) {
    return new Date(date).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function updateLastUpdated() {
    const span = document.querySelector('.last-updated');
    if (span) {
        span.textContent = 'Updated ' + new Date().toLocaleTimeString();
    }
}

// Make functions globally available
window.changeMonth = changeMonth;
window.addAssignment = addAssignment;
window.deleteEntry = deleteEntry;
window.fetchData = fetchData;
window.closeModal = () => {};
