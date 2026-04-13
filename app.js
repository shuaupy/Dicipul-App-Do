/**
 * Discipul-App: Core Logic
 * Handles state, UI updates, and data persistence.
 */

const app = {
    state: {
        disciples: [],
        sessions: {}, // { "YYYY-MM-DD": [id1, id2, ...] }
        classDays: [], // ["YYYY-MM-DD", ...]
        currentView: 'view-attendance',
        selectedDate: new Date().toISOString().split('T')[0],
        currentMonth: new Date().getMonth(),
        currentYear: new Date().getFullYear(),
        editingId: null
    },

    init() {
        this.loadState();
        this.setupEventListeners();
        this.registerSW();
        
        // Restrict to past/present dates
        const dateInput = document.getElementById('attendance-date');
        const today = new Date().toISOString().split('T')[0];
        dateInput.max = today;
        
        this.renderStats();
        this.showView(this.state.currentView);
        dateInput.value = this.state.selectedDate;
        this.loadAttendanceForDate();
        this.renderSessionHistory();
    },

    // --- State Management ---
    loadState() {
        const saved = localStorage.getItem('discipul_app_data');
        if (saved) {
            const data = JSON.parse(saved);
            this.state = { ...this.state, ...data };
            
            // Migration: If classDays doesn't exist, use sessions keys
            if (!data.classDays && data.sessions) {
                this.state.classDays = Object.keys(data.sessions);
            }
        }
    },

    saveState() {
        localStorage.setItem('discipul_app_data', JSON.stringify({
            disciples: this.state.disciples,
            sessions: this.state.sessions,
            classDays: this.state.classDays
        }));
        this.renderStats();
    },

    // --- Navigation & UI ---
    showView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.getElementById(viewId).classList.add('active');
        
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('onclick').includes(viewId)) {
                btn.classList.add('active');
            }
        });

        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('onclick').includes(viewId)) {
                item.classList.add('active');
            }
        });

        this.state.currentView = viewId;
        if (viewId === 'view-disciples') this.renderDisciples();
        if (viewId === 'view-certificates') this.renderCertificates();
        if (viewId === 'view-calendar') this.renderCalendar();
    },

    openModal(id) {
        document.getElementById(id).style.display = 'flex';
    },

    closeModal(id) {
        document.getElementById(id).style.display = 'none';
        if (id === 'addDiscipleModal') {
            this.state.editingId = null;
            document.getElementById('addDiscipleForm').reset();
            document.getElementById('modal-title').textContent = 'Nuevo Discípulo';
        }
    },

    // --- Disciple Management ---
    handleAddDisciple(e) {
        e.preventDefault();
        const name = document.getElementById('new-name').value;
        const phone = document.getElementById('new-phone').value;

        if (this.state.editingId) {
            const index = this.state.disciples.findIndex(d => d.id === this.state.editingId);
            if (index !== -1) {
                this.state.disciples[index] = {
                    ...this.state.disciples[index],
                    name,
                    phone
                };
            }
            this.state.editingId = null;
        } else {
            const newDisciple = {
                id: Date.now().toString(),
                name,
                phone,
                regDate: new Date().toISOString()
            };
            this.state.disciples.push(newDisciple);
        }

        this.saveState();
        this.closeModal('addDiscipleModal');
        
        if (this.state.currentView === 'view-disciples') this.renderDisciples();
        this.loadAttendanceForDate();
    },

    editDisciple(id) {
        const d = this.state.disciples.find(x => x.id === id);
        if (!d) return;

        this.state.editingId = id;
        document.getElementById('modal-title').textContent = 'Editar Discípulo';
        document.getElementById('new-name').value = d.name;
        document.getElementById('new-phone').value = d.phone;
        this.openModal('addDiscipleModal');
    },

    deleteDisciple(id) {
        if (!confirm('¿Estás seguro de eliminar a este discípulo? Se borrará su historial.')) return;
        this.state.disciples = this.state.disciples.filter(d => d.id !== id);
        // Also remove from sessions
        Object.keys(this.state.sessions).forEach(date => {
            this.state.sessions[date] = this.state.sessions[date].filter(attendeeId => attendeeId !== id);
        });
        this.saveState();
        this.renderDisciples();
        this.loadAttendanceForDate();
    },

    // --- Attendance Logic ---
    loadAttendanceForDate() {
        const dateInput = document.getElementById('attendance-date');
        let date = dateInput.value;
        const today = new Date().toISOString().split('T')[0];

        // Prevent future dates
        if (date > today) {
            alert('No se puede registrar asistencia para fechas futuras.');
            date = today;
            dateInput.value = today;
        }

        this.state.selectedDate = date;
        const attendees = this.state.sessions[date] || [];
        
        const list = document.getElementById('attendance-list');
        list.innerHTML = '';

        this.state.disciples.forEach(d => {
            const isPresent = attendees.includes(d.id);
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${d.name}</td>
                <td>
                    <input type="checkbox" data-id="${d.id}" ${isPresent ? 'checked' : ''} style="width: 24px; height: 24px; cursor: pointer;">
                </td>
            `;
            list.appendChild(row);
        });
    },

    renderSessionHistory() {
        const sessionDates = Object.keys(this.state.sessions).sort().reverse();
        const container = document.getElementById('session-history-container');
        const list = document.getElementById('session-history-list');
        
        if (sessionDates.length === 0) {
            container.style.display = 'none';
            return;
        }

        container.style.display = 'block';
        list.innerHTML = '';

        sessionDates.forEach(date => {
            const badge = document.createElement('span');
            badge.className = `badge ${date === this.state.selectedDate ? 'badge-success' : 'badge-warning'}`;
            badge.style.cursor = 'pointer';
            badge.style.padding = '0.5rem 0.8rem';
            badge.textContent = date;
            badge.onclick = () => {
                document.getElementById('attendance-date').value = date;
                this.loadAttendanceForDate();
                this.renderSessionHistory();
            };
            list.appendChild(badge);
        });
    },

    saveAttendance() {
        const date = this.state.selectedDate;
        const checkboxes = document.querySelectorAll('#attendance-list input[type="checkbox"]');
        const attendees = [];

        checkboxes.forEach(cb => {
            if (cb.checked) attendees.push(cb.dataset.id);
        });

        this.state.sessions[date] = attendees;
        this.saveState();
        this.renderSessionHistory();
        alert('Asistencia guardada correctamente.');
    },

    // --- Metrics ---
    getAttendanceStats(discipleId) {
        const totalSessions = this.state.classDays.length;
        if (totalSessions === 0) return 0;

        let attendedCount = 0;
        // Only count attendance if the day is still in classDays
        this.state.classDays.forEach(date => {
            if (this.state.sessions[date] && this.state.sessions[date].includes(discipleId)) {
                attendedCount++;
            }
        });

        return Math.round((attendedCount / totalSessions) * 100);
    },

    renderStats() {
        document.getElementById('total-disciples').textContent = this.state.disciples.length;
        
        const classDays = [...this.state.classDays].sort();
        const totalSessions = classDays.length;
        
        const totalPossible = this.state.disciples.length * totalSessions;
        let totalAttended = 0;
        // Only count attendance for dates that are in classDays
        this.state.classDays.forEach(date => {
            if (this.state.sessions[date]) totalAttended += this.state.sessions[date].length;
        });
        
        const avg = totalPossible > 0 ? Math.round((totalAttended / totalPossible) * 100) : 0;
        document.getElementById('avg-attendance').textContent = `${avg}%`;

        const readyCount = this.state.disciples.filter(d => this.getAttendanceStats(d.id) >= 80).length;
        document.getElementById('ready-certs').textContent = readyCount;

        // Range info
        const rangeEl = document.getElementById('evaluation-range');
        if (totalSessions > 0) {
            rangeEl.textContent = `${classDays[0]} al ${new Date().toISOString().split('T')[0]}`;
        } else {
            rangeEl.textContent = "Sin clases programadas";
        }
    },

    renderDisciples() {
        const list = document.getElementById('disciples-list');
        list.innerHTML = '';

        this.state.disciples.forEach(d => {
            const percent = this.getAttendanceStats(d.id);
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${d.name}</td>
                <td>${d.phone}</td>
                <td>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div class="progress-container" style="flex: 1;">
                            <div class="progress-bar" style="width: ${percent}%"></div>
                        </div>
                        <span style="font-weight: 600;">${percent}%</span>
                    </div>
                </td>
                <td>
                    <button class="btn btn-secondary" onclick="app.editDisciple('${d.id}')" title="Editar">
                        <i data-lucide="edit-3" style="width: 16px;"></i>
                    </button>
                    <button class="btn btn-secondary" onclick="app.showHistory('${d.id}')" title="Ver Historial">
                        <i data-lucide="history" style="width: 16px;"></i>
                    </button>
                    <button class="btn btn-secondary" onclick="app.deleteDisciple('${d.id}')" style="color: var(--danger);" title="Eliminar">
                        <i data-lucide="trash-2" style="width: 16px;"></i>
                    </button>
                </td>
            `;
            list.appendChild(row);
        });
        lucide.createIcons();
    },

    renderCertificates() {
        const container = document.getElementById('eligible-list');
        container.innerHTML = '';

        const survivors = this.state.disciples.filter(d => this.getAttendanceStats(d.id) >= 80);

        if (survivors.length === 0) {
            container.innerHTML = '<p style="color: var(--text-muted); grid-column: 1/-1; text-align: center; padding: 2rem;">Nadie ha alcanzado el 80% todavía. ¡Sigue adelante!</p>';
            return;
        }

        survivors.forEach(d => {
            const percent = this.getAttendanceStats(d.id);
            const card = document.createElement('div');
            card.className = 'glass glass-card stat-item';
            card.style.textAlign = 'center';
            card.innerHTML = `
                <i data-lucide="award" style="width: 48px; height: 48px; color: var(--secondary); margin: 0 auto 1rem;"></i>
                <h4>${d.name}</h4>
                <p class="badge badge-success" style="margin: 0.5rem 0;">${percent}% Asistencia</p>
                <button class="btn btn-primary" onclick="app.generateCertificate('${d.id}')" style="margin-top: 1rem; width: 100%;">
                    Generar Certificado
                </button>
            `;
            container.appendChild(card);
        });
        lucide.createIcons();
    },

    // --- History & Export ---
    showHistory(id) {
        const d = this.state.disciples.find(x => x.id === id);
        this.state.selectedDiscipleId = id;
        document.getElementById('history-name').textContent = d.name;
        
        const content = document.getElementById('history-content');
        content.innerHTML = '';

        const table = document.createElement('table');
        table.className = 'data-table';
        table.innerHTML = `<thead><tr><th>Fecha</th><th>Estado</th></tr></thead><tbody></tbody>`;
        const tbody = table.querySelector('tbody');

        const sortedDates = Object.keys(this.state.sessions).sort().reverse();
        sortedDates.forEach(date => {
            const isPresent = this.state.sessions[date].includes(id);
            tbody.innerHTML += `
                <tr>
                    <td>${date}</td>
                    <td><span class="badge ${isPresent ? 'badge-success' : 'badge-warning'}">${isPresent ? 'Presente' : 'Ausente'}</span></td>
                </tr>
            `;
        });

        if (sortedDates.length === 0) {
            content.innerHTML = '<p style="padding: 1rem; color: var(--text-muted);">No hay sesiones registradas.</p>';
        } else {
            content.appendChild(table);
        }

        this.openModal('historyModal');
    },

    exportToPDF() {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        const d = this.state.disciples.find(x => x.id === this.state.selectedDiscipleId);
        
        doc.setFontSize(22);
        doc.text(`Historial de Asistencia - DiscipulApp`, 20, 20);
        
        doc.setFontSize(16);
        doc.text(`Nombre: ${d.name}`, 20, 40);
        doc.text(`Teléfono: ${d.phone}`, 20, 50);
        doc.text(`Porcentaje Actual: ${this.getAttendanceStats(d.id)}%`, 20, 60);

        doc.setFontSize(12);
        doc.text('------------------------------------------------------------', 20, 70);
        
        let y = 80;
        const sortedDates = Object.keys(this.state.sessions).sort();
        sortedDates.forEach(date => {
            const isPresent = this.state.sessions[date].includes(d.id);
            doc.text(`${date}: ${isPresent ? 'Presente' : 'Ausente'}`, 20, y);
            y += 10;
            if (y > 280) { doc.addPage(); y = 20; }
        });

        doc.save(`Historial_${d.name.replace(/\s+/g, '_')}.pdf`);
    },

    generateCertificate(id) {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4'
        });
        
        const d = this.state.disciples.find(x => x.id === id);
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        // Border
        doc.setLineWidth(1);
        doc.setDrawColor(251, 191, 36); // #fbbf24
        doc.rect(10, 10, pageWidth - 20, pageHeight - 20);
        doc.setLineWidth(3);
        doc.rect(15, 15, pageWidth - 30, pageHeight - 30);

        // Content
        doc.setFont('times', 'bolditalic');
        doc.setFontSize(40);
        doc.setTextColor(30, 27, 75); // #1e1b4b
        doc.text('CERTIFICADO DE EXCELENCIA', pageWidth/2, 60, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(20);
        doc.text('Este documento certifica que', pageWidth/2, 85, { align: 'center' });

        doc.setFont('times', 'bold');
        doc.setFontSize(35);
        doc.text(d.name.toUpperCase(), pageWidth/2, 110, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(18);
        doc.text('Ha completado satisfactoriamente el discipulado', pageWidth/2, 130, { align: 'center' });
        doc.text(`alcanzando un destacado ${this.getAttendanceStats(d.id)}% de asistencia.`, pageWidth/2, 140, { align: 'center' });

        doc.setFontSize(14);
        doc.text(`Fecha: ${new Date().toLocaleDateString()}`, pageWidth/2, 170, { align: 'center' });

        doc.save(`Certificado_${d.name.replace(/\s+/g, '_')}.pdf`);
    },

    toggleClassDay(date) {
        const index = this.state.classDays.indexOf(date);
        if (index === -1) {
            this.state.classDays.push(date);
        } else {
            if (confirm(`¿Quitar '${date}' como día de clase? Se borrarán las asistencias de este día.`)) {
                this.state.classDays.splice(index, 1);
                delete this.state.sessions[date];
            } else {
                return;
            }
        }
        this.saveState();
        this.renderCalendar();
        this.renderStats();
    },

    changeMonth(dir) {
        this.state.currentMonth += dir;
        if (this.state.currentMonth < 0) {
            this.state.currentMonth = 11;
            this.state.currentYear--;
        } else if (this.state.currentMonth > 11) {
            this.state.currentMonth = 0;
            this.state.currentYear++;
        }
        this.renderCalendar();
    },

    renderCalendar() {
        const grid = document.getElementById('calendar-grid');
        const monthYearLabel = document.getElementById('calendar-month-year');
        
        const months = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
        monthYearLabel.textContent = `${months[this.state.currentMonth]} ${this.state.currentYear}`;

        grid.innerHTML = '';

        const firstDay = new Date(this.state.currentYear, this.state.currentMonth, 1).getDay();
        const daysInMonth = new Date(this.state.currentYear, this.state.currentMonth + 1, 0).getDate();

        // Empty slots for alignment
        for (let i = 0; i < firstDay; i++) {
            grid.innerHTML += `<div class="calendar-day empty"></div>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${this.state.currentYear}-${String(this.state.currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isClassDay = this.state.classDays.includes(dateStr);
            const isToday = dateStr === new Date().toISOString().split('T')[0];

            const dayEl = document.createElement('div');
            dayEl.className = `calendar-day ${isClassDay ? 'is-class' : ''} ${isToday ? 'is-today' : ''}`;
            dayEl.innerHTML = `<span>${day}</span>`;
            dayEl.onclick = () => this.toggleClassDay(dateStr);
            grid.appendChild(dayEl);
        }
        lucide.createIcons();
    },

    // --- PWA & Data Management ---
    registerSW() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('sw.js').catch(err => console.log('SW error:', err));
        }
    },

    exportData() {
        const data = JSON.stringify({
            disciples: this.state.disciples,
            sessions: this.state.sessions,
            classDays: this.state.classDays
        }, null, 2);
        
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `DicipulAppData_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    importData(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (confirm('¿Importar datos? Esto reemplazará tu información actual.')) {
                    this.state.disciples = data.disciples || [];
                    this.state.sessions = data.sessions || {};
                    this.state.classDays = data.classDays || [];
                    this.saveState();
                    location.reload();
                }
            } catch (err) {
                alert('Archivo no válido.');
            }
        };
        reader.readAsText(file);
    },

    setupEventListeners() {
        // Placeholder for future global listeners if needed
    }
};

// Initialize App
window.addEventListener('DOMContentLoaded', () => {
    app.init();
});
