import { useState, useEffect } from 'react'
import './App.css'

const API_URL = 'http://localhost:5000/api'

function App() {
  const [doctors, setDoctors] = useState([])
  const [schedules, setSchedules] = useState({ weeks: [], weekdayCounts: {}, weekendCounts: {} })
  const [statistics, setStatistics] = useState([])
  const [activeTab, setActiveTab] = useState('dashboard')
  const [weekStartDate, setWeekStartDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ text: '', type: '' })
  const [editingDoctor, setEditingDoctor] = useState(null)
  const [editName, setEditName] = useState('')
  const [newDoctorName, setNewDoctorName] = useState('')
  const [addingDoctor, setAddingDoctor] = useState(false)

  useEffect(() => {
    fetchDoctors()
    fetchSchedules()
    fetchStatistics()
    setDefaultWeekStartDate()
  }, [])

  const setDefaultWeekStartDate = () => {
    const today = new Date()
    const dayOfWeek = today.getDay()
    const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
    const monday = new Date(today)
    monday.setDate(today.getDate() + diff)
    setWeekStartDate(monday.toISOString().split('T')[0])
  }

  const showMessage = (text, type = 'success') => {
    setMessage({ text, type })
    setTimeout(() => setMessage({ text: '', type: '' }), 4000)
  }

  const fetchDoctors = async () => {
    try {
      const res = await fetch(`${API_URL}/doctors`)
      const data = await res.json()
      setDoctors(data)
    } catch (error) {
      showMessage('Erreur de connexion au serveur', 'error')
    }
  }

  const fetchSchedules = async () => {
    try {
      const res = await fetch(`${API_URL}/schedules`)
      const data = await res.json()
      setSchedules(data)
    } catch (error) {
      console.error('Erreur:', error)
    }
  }

  const fetchStatistics = async () => {
    try {
      const res = await fetch(`${API_URL}/statistics`)
      const data = await res.json()
      setStatistics(data)
    } catch (error) {
      console.error('Erreur:', error)
    }
  }

  const toggleAvailability = async (doctorId, currentAvailability) => {
    try {
      await fetch(`${API_URL}/doctors/${doctorId}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: !currentAvailability })
      })
      fetchDoctors()
      fetchStatistics()
      showMessage(`Disponibilité mise à jour`)
    } catch (error) {
      showMessage('Erreur lors de la mise à jour', 'error')
    }
  }

  const updateDoctorName = async (doctorId) => {
    if (!editName.trim()) return
    try {
      await fetch(`${API_URL}/doctors/${doctorId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName })
      })
      setEditingDoctor(null)
      setEditName('')
      fetchDoctors()
      fetchStatistics()
      showMessage('Nom du médecin mis à jour')
    } catch (error) {
      showMessage('Erreur lors de la mise à jour', 'error')
    }
  }

  const createDoctor = async () => {
    if (!newDoctorName.trim()) {
      showMessage('Veuillez entrer un nom', 'error')
      return
    }
    setAddingDoctor(true)
    try {
      const res = await fetch(`${API_URL}/doctors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newDoctorName })
      })
      const data = await res.json()
      if (!res.ok) {
        showMessage(data.error, 'error')
      } else {
        setNewDoctorName('')
        fetchDoctors()
        fetchStatistics()
        showMessage(`${data.name} a été ajouté avec succès`)
      }
    } catch (error) {
      showMessage('Erreur lors de l\'ajout', 'error')
    }
    setAddingDoctor(false)
  }

  const deleteDoctor = async (doctorId, doctorName) => {
    if (!confirm(`Êtes-vous sûr de vouloir supprimer ${doctorName} ?`)) return
    
    try {
      const res = await fetch(`${API_URL}/doctors/${doctorId}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        showMessage(data.error, 'error')
      } else {
        showMessage(`${doctorName} a été supprimé`)
        fetchDoctors()
        fetchStatistics()
      }
    } catch (error) {
      showMessage('Erreur lors de la suppression', 'error')
    }
  }

  const deleteAllSchedules = async () => {
    if (!confirm('⚠️ Êtes-vous sûr de vouloir supprimer TOUT l\'historique ? Cette action est irréversible.')) return
    
    try {
      const res = await fetch(`${API_URL}/schedules`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        showMessage(data.error, 'error')
      } else {
        showMessage('Tout l\'historique a été supprimé')
        fetchSchedules()
        fetchStatistics()
      }
    } catch (error) {
      showMessage('Erreur lors de la suppression de l\'historique', 'error')
    }
  }

  const generateSchedule = async () => {
    if (!weekStartDate) {
      showMessage('Veuillez sélectionner une date', 'error')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/schedules/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStartDate })
      })
      const data = await res.json()
      
      if (!res.ok) {
        showMessage(data.error, 'error')
      } else {
        showMessage('Planning généré avec succès!')
        fetchSchedules()
        fetchStatistics()
      }
    } catch (error) {
      showMessage('Erreur lors de la génération', 'error')
    }
    setLoading(false)
  }

  const deleteWeek = async (weekId) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette semaine?')) return
    
    try {
      await fetch(`${API_URL}/schedules/${weekId}`, { method: 'DELETE' })
      showMessage('Semaine supprimée')
      fetchSchedules()
      fetchStatistics()
    } catch (error) {
      showMessage('Erreur lors de la suppression', 'error')
    }
  }

  const resetData = async () => {
    if (!confirm('⚠️ Cette action réinitialisera toutes les données. Continuer?')) return
    
    try {
      await fetch(`${API_URL}/reset`, { method: 'POST' })
      showMessage('Données réinitialisées')
      fetchDoctors()
      fetchSchedules()
      fetchStatistics()
    } catch (error) {
      showMessage('Erreur lors de la réinitialisation', 'error')
    }
  }

  const getDoctorName = (id) => {
    const doctor = doctors.find(d => d.id === id)
    return doctor ? doctor.name : `Médecin ${id}`
  }

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR', { 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    })
  }

  const availableDoctorsCount = doctors.filter(d => d.available).length

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-content">
          <div className="logo">
            <span className="logo-icon">🏥</span>
            <h1>Gestion des Gardes</h1>
          </div>
          <p className="subtitle">Gestion des gardes d'urgences </p>
        </div>
      </header>

      {/* Message Toast */}
      {message.text && (
        <div className={`toast ${message.type}`}>
          {message.type === 'success' ? '✅' : '❌'} {message.text}
        </div>
      )}

      {/* Navigation */}
      <nav className="nav">
        <button 
          className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          📊 Dashboard
        </button>
        <button 
          className={`nav-btn ${activeTab === 'generate' ? 'active' : ''}`}
          onClick={() => setActiveTab('generate')}
        >
          📅 Générer
        </button>
        <button 
          className={`nav-btn ${activeTab === 'doctors' ? 'active' : ''}`}
          onClick={() => setActiveTab('doctors')}
        >
          👨‍⚕️ Médecins
        </button>
        <button 
          className={`nav-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          📋 Historique
        </button>
        <button 
          className={`nav-btn ${activeTab === 'management' ? 'active' : ''}`}
          onClick={() => setActiveTab('management')}
        >
          ⚙️ Gestion
        </button>
      </nav>

      <main className="main">
        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="dashboard-section">
            <div className="stats-cards">
              <div className="stat-card purple">
                <span className="stat-icon">👨‍⚕️</span>
                <div className="stat-info">
                  <span className="stat-value">{doctors.length}</span>
                  <span className="stat-label">Médecins Inscrits</span>
                </div>
              </div>
              <div className="stat-card green">
                <span className="stat-icon">✅</span>
                <div className="stat-info">
                  <span className="stat-value">{doctors.filter(d => d.available).length}</span>
                  <span className="stat-label">Disponibles</span>
                </div>
              </div>
              <div className="stat-card orange">
                <span className="stat-icon">🚫</span>
                <div className="stat-info">
                  <span className="stat-value">{doctors.filter(d => !d.available).length}</span>
                  <span className="stat-label">Indisponibles</span>
                </div>
              </div>
              <div className="stat-card blue">
                <span className="stat-icon">📅</span>
                <div className="stat-info">
                  <span className="stat-value">{schedules.weeks.length}</span>
                  <span className="stat-label">Plannings Générés</span>
                </div>
              </div>
            </div>

            <div className="section">
              <h2 className="section-title">📈 Statistiques des Gardes par Médecin</h2>
              <div className="stats-table-wrapper">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>Médecin</th>
                      <th>Statut</th>
                      <th>Gardes Semaine</th>
                      <th>Gardes Week-end</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statistics.map(doc => (
                      <tr key={doc.id} className={!doc.available ? 'unavailable' : ''}>
                        <td className="doctor-name">{doc.name}</td>
                        <td>
                          <span className={`status-badge ${doc.available ? 'available' : 'unavailable'}`}>
                            {doc.available ? 'Disponible' : 'Indisponible'}
                          </span>
                        </td>
                        <td className="count">{doc.weekdayShifts}</td>
                        <td className="count">{doc.weekendShifts}</td>
                        <td className="count total">{doc.totalShifts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Generate Schedule Tab */}
        {activeTab === 'generate' && (
          <div className="generate-section">
            <div className="generate-card">
              <h2>🗓️ Générer un Nouveau Planning</h2>
              <p className="info-text">
                Sélectionnez le lundi de la semaine pour laquelle vous souhaitez générer le planning.
              </p>
              
              <div className="availability-warning">
                <span className="warning-icon">ℹ️</span>
                <span>
                  {availableDoctorsCount} médecins disponibles sur {doctors.length}
                  {availableDoctorsCount < 10 && (
                    <span className="warning-text"> - Certains médecins sont indisponibles</span>
                  )}
                </span>
              </div>

              <div className="generate-form">
                <div className="form-group">
                  <label>Date du Lundi</label>
                  <input 
                    type="date" 
                    value={weekStartDate}
                    onChange={(e) => setWeekStartDate(e.target.value)}
                    className="date-input"
                  />
                </div>
                <button 
                  className="generate-btn"
                  onClick={generateSchedule}
                  disabled={loading}
                >
                  {loading ? (
                    <>⏳ Génération...</>
                  ) : (
                    <>✨ Générer le Planning</>
                  )}
                </button>
              </div>

              <div className="rules-info">
                <h3>📋 Règles de planification</h3>
                <ul>
                  <li><strong>Semaine (Lun-Ven):</strong> 2 médecins/jour - Chaque médecin disponible fait 1 garde</li>
                  <li><strong>Week-end:</strong> 4 médecins (2 Sam + 2 Dim) - Rotation équitable</li>
                  <li><strong>Rotation:</strong> Un médecin ne refait pas le week-end avant que tous les autres soient passés</li>
                </ul>
              </div>
            </div>

            {/* Latest Week Preview */}
            {schedules.weeks.length > 0 && (
              <div className="latest-week">
                <h2>📅 Dernier Planning Généré</h2>
                {renderWeekSchedule(schedules.weeks[schedules.weeks.length - 1])}
              </div>
            )}
          </div>
        )}

        {/* Doctors Management Tab */}
        {activeTab === 'doctors' && (
          <div className="doctors-section">
            <div className="section-header">
              <h2>👨‍⚕️ Disponibilité des Médecins</h2>
            </div>

            <p className="info-text">
              Gérez la disponibilité des médecins. Les médecins indisponibles seront exclus des plannings générés. Pour modifier les noms ou ajouter des médecins, allez dans l'onglet <strong>Gestion</strong>.
            </p>

            <div className="doctors-grid">
              {doctors.map(doctor => (
                <div key={doctor.id} className={`doctor-card ${!doctor.available ? 'unavailable' : ''}`}>
                  <div className="doctor-header">
                    <span className="doctor-avatar">
                      {doctor.available ? '👨‍⚕️' : '🚫'}
                    </span>
                    <div className="doctor-name-section">
                      <h3>{doctor.name}</h3>
                    </div>
                  </div>
                  
                  <div className="doctor-stats">
                    {statistics.find(s => s.id === doctor.id) && (
                      <>
                        <div className="mini-stat">
                          <span className="mini-label">Semaine</span>
                          <span className="mini-value">{statistics.find(s => s.id === doctor.id)?.weekdayShifts || 0}</span>
                        </div>
                        <div className="mini-stat">
                          <span className="mini-label">Week-end</span>
                          <span className="mini-value">{statistics.find(s => s.id === doctor.id)?.weekendShifts || 0}</span>
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    className={`availability-btn ${doctor.available ? 'available' : 'unavailable'}`}
                    onClick={() => toggleAvailability(doctor.id, doctor.available)}
                  >
                    {doctor.available ? '✅ Disponible' : '🚫 Indisponible'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="history-section">
            <div className="section-header">
              <h2>📋 Historique des Plannings</h2>
              {schedules.weeks.length > 0 && (
                <button className="delete-all-btn" onClick={deleteAllSchedules}>
                  🗑️ Tout supprimer
                </button>
              )}
            </div>
            
            {schedules.weeks.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">📭</span>
                <p>Aucun planning généré pour le moment</p>
                <button 
                  className="generate-link"
                  onClick={() => setActiveTab('generate')}
                >
                  Générer un planning →
                </button>
              </div>
            ) : (
              <div className="weeks-list">
                {[...schedules.weeks].reverse().map(week => (
                  <div key={week.id} className="week-card">
                    <div className="week-header">
                      <h3>Semaine du {formatDate(week.startDate)}</h3>
                      <button 
                        className="delete-btn"
                        onClick={() => deleteWeek(week.id)}
                      >
                        🗑️ Supprimer
                      </button>
                    </div>
                    {renderWeekSchedule(week)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Management Tab - CRUD Médecins */}
        {activeTab === 'management' && (
          <div className="management-section">
            <div className="section-header">
              <h2>⚙️ Gestion des Médecins</h2>
              <span className="doctor-count">{doctors.length} médecin(s) enregistré(s)</span>
            </div>

            {/* Add New Doctor Form */}
            <div className="add-doctor-card">
              <h3>➕ Ajouter un Nouveau Médecin</h3>
              <div className="add-doctor-form">
                <input
                  type="text"
                  value={newDoctorName}
                  onChange={(e) => setNewDoctorName(e.target.value)}
                  placeholder="Nom du médecin (ex: Dr. Martin)"
                  className="add-doctor-input"
                  onKeyPress={(e) => e.key === 'Enter' && createDoctor()}
                />
                <button 
                  className="add-doctor-btn"
                  onClick={createDoctor}
                  disabled={addingDoctor}
                >
                  {addingDoctor ? '⏳ Ajout...' : '✅ Ajouter'}
                </button>
              </div>
            </div>

            {/* Doctors List */}
            <div className="doctors-management-list">
              <h3>📋 Liste des Médecins</h3>
              <div className="management-table-wrapper">
                <table className="management-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Nom</th>
                      <th>Statut</th>
                      <th>Gardes Semaine</th>
                      <th>Gardes Week-end</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doctors.map(doctor => {
                      const stats = statistics.find(s => s.id === doctor.id) || {}
                      return (
                        <tr key={doctor.id} className={!doctor.available ? 'unavailable-row' : ''}>
                          <td className="id-cell">#{doctor.id}</td>
                          <td className="name-cell">
                            {editingDoctor === doctor.id ? (
                              <div className="inline-edit">
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="inline-edit-input"
                                  onKeyPress={(e) => e.key === 'Enter' && updateDoctorName(doctor.id)}
                                />
                                <button onClick={() => updateDoctorName(doctor.id)} className="inline-save">✓</button>
                                <button onClick={() => setEditingDoctor(null)} className="inline-cancel">✕</button>
                              </div>
                            ) : (
                              <span className="doctor-name-text">{doctor.name}</span>
                            )}
                          </td>
                          <td>
                            <span 
                              className={`status-pill ${doctor.available ? 'available' : 'unavailable'}`}
                              onClick={() => toggleAvailability(doctor.id, doctor.available)}
                            >
                              {doctor.available ? '✅ Disponible' : '🚫 Indisponible'}
                            </span>
                          </td>
                          <td className="count-cell">{stats.weekdayShifts || 0}</td>
                          <td className="count-cell">{stats.weekendShifts || 0}</td>
                          <td className="actions-cell">
                            <button
                              className="action-btn edit"
                              onClick={() => {
                                setEditingDoctor(doctor.id)
                                setEditName(doctor.name)
                              }}
                              title="Modifier le nom"
                            >
                              ✏️
                            </button>
                            <button
                              className="action-btn delete"
                              onClick={() => deleteDoctor(doctor.id, doctor.name)}
                              title="Supprimer le médecin"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {doctors.length === 0 && (
                <div className="empty-management">
                  <span className="empty-icon">👨‍⚕️</span>
                  <p>Aucun médecin enregistré</p>
                  <p className="hint">Utilisez le formulaire ci-dessus pour ajouter des médecins</p>
                </div>
              )}
            </div>


          </div>
        )}
      </main>

      <footer className="footer">
        <p>© 2026 GardeManager - Gestion des gardes médicales</p>
      </footer>
    </div>
  )

  function renderWeekSchedule(week) {
    return (
      <div className="schedule-table-wrapper">
        <table className="schedule-display-table">
          <thead>
            <tr>
              <th>Jour</th>
              <th>Médecin 1</th>
              <th>Médecin 2</th>
            </tr>
          </thead>
          <tbody>
            {week.weekdays.map((day, idx) => (
              <tr key={`weekday-${idx}`}>
                <td className="day-column">{day.day}</td>
                {day.doctors.map(docId => (
                  <td key={docId}>
                    <span className="doctor-chip">{getDoctorName(docId)}</span>
                  </td>
                ))}
              </tr>
            ))}
            {week.weekend.map((day, idx) => (
              <tr key={`weekend-${idx}`} className="weekend-row">
                <td className="day-column">{day.day}</td>
                {day.doctors.map(docId => (
                  <td key={docId}>
                    <span className="doctor-chip weekend-chip">{getDoctorName(docId)}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
}

export default App
