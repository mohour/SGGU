const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Data file paths
const DATA_DIR = path.join(__dirname, 'data');
const DOCTORS_FILE = path.join(DATA_DIR, 'doctors.json');
const SCHEDULES_FILE = path.join(DATA_DIR, 'schedules.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data directory and files exist
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

// Initialize default data
const defaultDoctors = [
    { id: 1, name: 'Dr. Ahmed', available: true },
    { id: 2, name: 'Dr. Fatima', available: true },
    { id: 3, name: 'Dr. Mohamed', available: true },
    { id: 4, name: 'Dr. Sarah', available: true },
    { id: 5, name: 'Dr. Youssef', available: true },
    { id: 6, name: 'Dr. Amina', available: true },
    { id: 7, name: 'Dr. Omar', available: true },
    { id: 8, name: 'Dr. Leila', available: true },
    { id: 9, name: 'Dr. Karim', available: true },
    { id: 10, name: 'Dr. Nadia', available: true }
];

const defaultSettings = {
    weekendRotationIndex: 0,  // Tracks which doctors are next for weekend duty
    lastGeneratedWeek: null
};

const defaultSchedules = {
    weeks: [],
    weekdayCounts: {},  // { doctorId: numberOfWeekdayShifts }
    weekendCounts: {}   // { doctorId: numberOfWeekendShifts }
};

// Initialize files if they don't exist
if (!fs.existsSync(DOCTORS_FILE)) {
    fs.writeFileSync(DOCTORS_FILE, JSON.stringify(defaultDoctors, null, 2));
}
if (!fs.existsSync(SCHEDULES_FILE)) {
    fs.writeFileSync(SCHEDULES_FILE, JSON.stringify(defaultSchedules, null, 2));
}
if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaultSettings, null, 2));
}

// Helper functions
const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJSON = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

// ===================== DOCTORS ROUTES =====================

// Get all doctors
app.get('/api/doctors', (req, res) => {
    const doctors = readJSON(DOCTORS_FILE);
    res.json(doctors);
});

// Update doctor availability
app.patch('/api/doctors/:id/availability', (req, res) => {
    const { id } = req.params;
    const { available } = req.body;
    
    const doctors = readJSON(DOCTORS_FILE);
    const doctorIndex = doctors.findIndex(d => d.id === parseInt(id));
    
    if (doctorIndex === -1) {
        return res.status(404).json({ error: 'Médecin non trouvé' });
    }
    
    doctors[doctorIndex].available = available;
    writeJSON(DOCTORS_FILE, doctors);
    
    res.json(doctors[doctorIndex]);
});

// Update doctor name
app.patch('/api/doctors/:id', (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    
    const doctors = readJSON(DOCTORS_FILE);
    const doctorIndex = doctors.findIndex(d => d.id === parseInt(id));
    
    if (doctorIndex === -1) {
        return res.status(404).json({ error: 'Médecin non trouvé' });
    }
    
    if (name) doctors[doctorIndex].name = name;
    writeJSON(DOCTORS_FILE, doctors);
    
    res.json(doctors[doctorIndex]);
});

// Create a new doctor
app.post('/api/doctors', (req, res) => {
    const { name } = req.body;
    
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Le nom du médecin est requis' });
    }
    
    const doctors = readJSON(DOCTORS_FILE);
    
    // Generate new ID (max existing ID + 1)
    const maxId = doctors.length > 0 ? Math.max(...doctors.map(d => d.id)) : 0;
    const newDoctor = {
        id: maxId + 1,
        name: name.trim(),
        available: true
    };
    
    doctors.push(newDoctor);
    writeJSON(DOCTORS_FILE, doctors);
    
    // Initialize counts in schedules
    const schedules = readJSON(SCHEDULES_FILE);
    schedules.weekdayCounts[newDoctor.id] = 0;
    schedules.weekendCounts[newDoctor.id] = 0;
    writeJSON(SCHEDULES_FILE, schedules);
    
    res.status(201).json(newDoctor);
});

// Delete a doctor
app.delete('/api/doctors/:id', (req, res) => {
    const { id } = req.params;
    const doctors = readJSON(DOCTORS_FILE);
    const schedules = readJSON(SCHEDULES_FILE);
    
    const doctorIndex = doctors.findIndex(d => d.id === parseInt(id));
    
    if (doctorIndex === -1) {
        return res.status(404).json({ error: 'Médecin non trouvé' });
    }
    
    // Check if doctor is used in any schedule
    const doctorId = parseInt(id);
    let isUsedInSchedule = false;
    
    for (const week of schedules.weeks) {
        for (const day of week.weekdays) {
            if (day.doctors.includes(doctorId)) {
                isUsedInSchedule = true;
                break;
            }
        }
        if (!isUsedInSchedule) {
            for (const day of week.weekend) {
                if (day.doctors.includes(doctorId)) {
                    isUsedInSchedule = true;
                    break;
                }
            }
        }
        if (isUsedInSchedule) break;
    }
    
    if (isUsedInSchedule) {
        return res.status(400).json({ 
            error: 'Ce médecin est assigné à des gardes existantes. Supprimez d\'abord les plannings concernés.' 
        });
    }
    
    // Remove doctor
    const deletedDoctor = doctors[doctorIndex];
    doctors.splice(doctorIndex, 1);
    
    // Clean up counts
    delete schedules.weekdayCounts[doctorId];
    delete schedules.weekendCounts[doctorId];
    
    writeJSON(DOCTORS_FILE, doctors);
    writeJSON(SCHEDULES_FILE, schedules);
    
    res.json({ message: 'Médecin supprimé', doctor: deletedDoctor });
});

// ===================== SCHEDULE GENERATION =====================

// Generate schedule for a week
app.post('/api/schedules/generate', (req, res) => {
    const { weekStartDate } = req.body;
    
    if (!weekStartDate) {
        return res.status(400).json({ error: 'Date de début de semaine requise' });
    }

    const doctors = readJSON(DOCTORS_FILE);
    const schedules = readJSON(SCHEDULES_FILE);
    const settings = readJSON(SETTINGS_FILE);
    
    // Get available doctors
    const availableDoctors = doctors.filter(d => d.available);
    
    if (availableDoctors.length < 2) {
        return res.status(400).json({ error: 'Il faut au moins 2 médecins disponibles' });
    }

    // Check if week already exists
    const existingWeekIndex = schedules.weeks.findIndex(w => w.startDate === weekStartDate);
    if (existingWeekIndex !== -1) {
        return res.status(400).json({ error: 'Cette semaine a déjà été générée. Supprimez-la d\'abord.' });
    }

    // 1. Get previous Sunday doctors to avoid Sunday/Monday back-to-back
    let lastSundayDoctorIds = [];
    if (schedules.weeks.length > 0) {
        const lastWeek = schedules.weeks[schedules.weeks.length - 1];
        lastSundayDoctorIds = lastWeek.weekend[1].doctors;
    }

    // 2. Generate weekday schedule (Monday to Friday)
    const weekdaySchedule = generateWeekdaySchedule(availableDoctors, schedules.weekdayCounts, lastSundayDoctorIds);
    
    // 3. Get Friday doctors to avoid Friday/Saturday back-to-back
    const fridayDoctorIds = weekdaySchedule[4].doctors;

    // 4. Generate weekend schedule
    const weekendSchedule = generateWeekendSchedule(availableDoctors, schedules.weekendCounts, schedules.weeks, fridayDoctorIds);
    
    // Create week object
    const week = {
        id: Date.now(),
        startDate: weekStartDate,
        weekdays: weekdaySchedule,
        weekend: weekendSchedule,
        generatedAt: new Date().toISOString()
    };
    
    // Update counts
    weekdaySchedule.forEach(day => {
        day.doctors.forEach(docId => {
            schedules.weekdayCounts[docId] = (schedules.weekdayCounts[docId] || 0) + 1;
        });
    });
    
    weekendSchedule.forEach(day => {
        day.doctors.forEach(docId => {
            schedules.weekendCounts[docId] = (schedules.weekendCounts[docId] || 0) + 1;
        });
    });
    
    // Add week to schedules
    schedules.weeks.push(week);
    
    settings.lastGeneratedWeek = weekStartDate;
    
    writeJSON(SCHEDULES_FILE, schedules);
    writeJSON(SETTINGS_FILE, settings);
    
    res.json({ week, schedules });
});

/**
 * Génère le planning de la semaine avec repos d'un jour.
 */
function generateWeekdaySchedule(availableDoctors, counts, lastSundayDoctorIds) {
    const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
    const schedule = [];
    
    // Sort doctors by counts
    const sortedDoctors = [...availableDoctors].sort((a, b) => {
        const countA = counts[a.id] || 0;
        const countB = counts[b.id] || 0;
        return countA - countB || Math.random() - 0.5;
    });
    
    let previousDayDoctors = lastSundayDoctorIds;
    let usedInWeek = [];

    for (let i = 0; i < 5; i++) {
        const dayDoctors = [];
        
        // Find doctors for this day who didn't work yesterday
        // and preferably haven't worked this week yet
        const candidates = sortedDoctors.filter(d => !previousDayDoctors.includes(d.id));
        
        // Sort candidates: those not used this week first
        candidates.sort((a, b) => {
            const aUsed = usedInWeek.includes(a.id) ? 1 : 0;
            const bUsed = usedInWeek.includes(b.id) ? 1 : 0;
            return aUsed - bUsed;
        });

        // Pick 2 doctors
        for (let j = 0; j < 2; j++) {
            const doc = candidates[j] || sortedDoctors.find(d => !dayDoctors.includes(d.id));
            if (doc) {
                dayDoctors.push(doc.id);
                usedInWeek.push(doc.id);
            }
        }
        
        schedule.push({ day: days[i], doctors: dayDoctors });
        previousDayDoctors = dayDoctors;
    }
    
    return schedule;
}

/**
 * Génère le planning du week-end avec repos d'un jour (Vendredi -> Dimanche).
 */
function generateWeekendSchedule(availableDoctors, counts, previousWeeks, fridayDoctorIds) {
    let lastWeekendDoctorIds = [];
    if (previousWeeks.length > 0) {
        const lastWeek = previousWeeks[previousWeeks.length - 1];
        lastWeekendDoctorIds = [...lastWeek.weekend[0].doctors, ...lastWeek.weekend[1].doctors];
    }

    // Sort by counts + penalty for last weekend
    const sortedDoctors = [...availableDoctors].sort((a, b) => {
        const penaltyA = lastWeekendDoctorIds.includes(a.id) ? 100 : 0;
        const penaltyB = lastWeekendDoctorIds.includes(b.id) ? 100 : 0;
        return (counts[a.id] || 0) + penaltyA - ((counts[b.id] || 0) + penaltyB) || Math.random() - 0.5;
    });
    
    const selected = sortedDoctors.slice(0, 4);
    const selectedIds = selected.map(d => d.id);

    // Constraint: Friday doctors MUST be on Sunday if selected
    const fridayDocsInWeekend = selectedIds.filter(id => fridayDoctorIds.includes(id));
    const others = selectedIds.filter(id => !fridayDoctorIds.includes(id));

    let samedi = [];
    let dimanche = [...fridayDocsInWeekend];

    // Fill Dimanche first if needed (max 2)
    while (dimanche.length < 2 && others.length > 0) {
        dimanche.push(others.shift());
    }

    // Fill Samedi with remaining (max 2)
    samedi = others.slice(0, 2);

    // Fallback if we have weird counts (should not happen with 4 selected)
    if (samedi.length < 2 && dimanche.length > 2) {
        samedi.push(dimanche.pop());
    }

    return [
        { day: 'Samedi', doctors: samedi },
        { day: 'Dimanche', doctors: dimanche }
    ];
}

// Get all schedules
app.get('/api/schedules', (req, res) => {
    const schedules = readJSON(SCHEDULES_FILE);
    res.json(schedules);
});

// Get statistics
app.get('/api/statistics', (req, res) => {
    const doctors = readJSON(DOCTORS_FILE);
    const schedules = readJSON(SCHEDULES_FILE);
    
    const stats = doctors.map(doc => ({
        ...doc,
        weekdayShifts: schedules.weekdayCounts[doc.id] || 0,
        weekendShifts: schedules.weekendCounts[doc.id] || 0,
        totalShifts: (schedules.weekdayCounts[doc.id] || 0) + (schedules.weekendCounts[doc.id] || 0)
    }));
    
    res.json(stats);
});

// Delete a week
app.delete('/api/schedules/:weekId', (req, res) => {
    const { weekId } = req.params;
    const schedules = readJSON(SCHEDULES_FILE);
    
    const weekIndex = schedules.weeks.findIndex(w => w.id === parseInt(weekId));
    
    if (weekIndex === -1) {
        return res.status(404).json({ error: 'Semaine non trouvée' });
    }
    
    const week = schedules.weeks[weekIndex];
    
    // Subtract counts
    week.weekdays.forEach(day => {
        day.doctors.forEach(docId => {
            if (schedules.weekdayCounts[docId]) {
                schedules.weekdayCounts[docId]--;
            }
        });
    });
    
    week.weekend.forEach(day => {
        day.doctors.forEach(docId => {
            if (schedules.weekendCounts[docId]) {
                schedules.weekendCounts[docId]--;
            }
        });
    });
    
    // Remove week
    schedules.weeks.splice(weekIndex, 1);
    
    writeJSON(SCHEDULES_FILE, schedules);
    
    res.json({ message: 'Semaine supprimée', schedules });
});

// Delete all schedules (History)
app.delete('/api/schedules', (req, res) => {
    const doctors = readJSON(DOCTORS_FILE);
    const newSchedules = {
        weeks: [],
        weekdayCounts: {},
        weekendCounts: {}
    };
    
    // Reset counts for all doctors
    doctors.forEach(doc => {
        newSchedules.weekdayCounts[doc.id] = 0;
        newSchedules.weekendCounts[doc.id] = 0;
    });

    writeJSON(SCHEDULES_FILE, newSchedules);
    
    // Reset last generated week in settings
    const settings = readJSON(SETTINGS_FILE);
    settings.lastGeneratedWeek = null;
    writeJSON(SETTINGS_FILE, settings);

    res.json({ message: 'Tout l\'historique a été supprimé', schedules: newSchedules });
});

// Reset all data
app.post('/api/reset', (req, res) => {
    writeJSON(DOCTORS_FILE, defaultDoctors);
    writeJSON(SCHEDULES_FILE, defaultSchedules);
    writeJSON(SETTINGS_FILE, defaultSettings);
    
    res.json({ message: 'Données réinitialisées' });
});

// Get settings
app.get('/api/settings', (req, res) => {
    const settings = readJSON(SETTINGS_FILE);
    res.json(settings);
});

app.listen(PORT, () => {
    console.log(`🏥 Serveur de gestion des gardes démarré sur le port ${PORT}`);
});
