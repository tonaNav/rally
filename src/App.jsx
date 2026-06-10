/**
 * =====================================================
 * RALLY APP — Búsqueda del Tesoro Interactiva
 * =====================================================
 * Stack: React + localStorage (fácil de migrar a Firebase)
 *
 * ESTRUCTURA DE DATOS (equivalente Firestore):
 * Collection: "players"
 *   Document ID: playerName (o uid generado)
 *   Fields:
 *     name: string
 *     team: "rojo" | "azul" | "verde"
 *     currentStation: number (0–10, 0 = preguntas iniciales)
 *     completedAt: timestamp | null
 *     registeredAt: timestamp
 *     warmupAnswers: object { q1: string, q2: string, q3: string }
 *
 * PARA MIGRAR A FIREBASE:
 *   1. npm install firebase
 *   2. Reemplaza las funciones savePlayer/loadPlayers/subscribeToPlayers
 *      con setDoc/getDocs/onSnapshot de Firestore
 *   3. El resto de la lógica React no cambia
 * =====================================================
 */

import { useState, useEffect, useCallback } from "react";

// ─────────────────────────────────────────────────────
// DATOS DEL RALLY — Edita aquí tu contenido
// ─────────────────────────────────────────────────────

const TEAMS = [
  { id: "rojo",  label: "Equipo Rojo",   emoji: "🔴", color: "#D85A30", bg: "#FAECE7", text: "#993C1D" },
  { id: "azul",  label: "Equipo Azul",   emoji: "🔵", color: "#378ADD", bg: "#E6F1FB", text: "#185FA5" },
  { id: "verde", label: "Equipo Verde",  emoji: "🟢", color: "#639922", bg: "#EAF3DE", text: "#3B6D11" },
];

// Preguntas de calentamiento (antes de las estaciones)
const WARMUP_QUESTIONS = [
  { id: "wq1", label: "¿Cuál es tu canción favorita?" },
  { id: "wq2", label: "¿Qué superpoder te gustaría tener?" },
  { id: "wq3", label: "¿Cuál es tu animal favorito?" },
];

// Las 10 estaciones del rally
// Cada estación tiene: código secreto, acertijo/pregunta, pista de ubicación siguiente
const STATIONS = [
  {
    number: 1,
    locationHint: "📍 Ve a la entrada principal del edificio y busca la maceta roja.",
    secretCode: "INICIO2024",
    question: "¿Cuántos planetas tiene nuestro sistema solar?",
    answer: "8",
    nextLocationHint: "📍 Ahora dirígete a la biblioteca, tercer piso.",
  },
  {
    number: 2,
    locationHint: "📍 Tercer piso de la biblioteca, estante de ciencias.",
    secretCode: "LIBRO42",
    question: "¿En qué año llegó el hombre a la Luna por primera vez?",
    answer: "1969",
    nextLocationHint: "📍 Ve a la cafetería, mesa esquinera izquierda.",
  },
  {
    number: 3,
    locationHint: "📍 Cafetería, mesa esquinera izquierda.",
    secretCode: "CAFE123",
    question: "¿Cuánto es la raíz cuadrada de 144?",
    answer: "12",
    nextLocationHint: "📍 Dirígete al jardín central, junto al árbol grande.",
  },
  {
    number: 4,
    locationHint: "📍 Jardín central, base del árbol más grande.",
    secretCode: "ARBOL99",
    question: "¿Cuál es la capital de Australia?",
    answer: "canberra",
    nextLocationHint: "📍 Ve al gimnasio, casillero número 7.",
  },
  {
    number: 5,
    locationHint: "📍 Gimnasio, casillero número 7.",
    secretCode: "GIM007",
    question: "¿Cuántos lados tiene un hexágono?",
    answer: "6",
    nextLocationHint: "📍 Sala de reuniones B, segundo piso.",
  },
  {
    number: 6,
    locationHint: "📍 Sala de reuniones B, segundo piso.",
    secretCode: "MEET456",
    question: "¿Qué elemento químico tiene el símbolo Au?",
    answer: "oro",
    nextLocationHint: "📍 Estacionamiento, columna A3.",
  },
  {
    number: 7,
    locationHint: "📍 Estacionamiento, columna A3.",
    secretCode: "PARK777",
    question: "¿En qué continente está Egipto?",
    answer: "africa",
    nextLocationHint: "📍 Recepción principal, detrás del mostrador.",
  },
  {
    number: 8,
    locationHint: "📍 Recepción principal, detrás del mostrador.",
    secretCode: "RECEP88",
    question: "¿Cuántos colores tiene el arcoíris?",
    answer: "7",
    nextLocationHint: "📍 Azotea del edificio, esquina norte.",
  },
  {
    number: 9,
    locationHint: "📍 Azotea, esquina norte.",
    secretCode: "SKY2024",
    question: "¿Qué planeta es conocido como el planeta rojo?",
    answer: "marte",
    nextLocationHint: "📍 ¡Última estación! Regresa al salón de inicio.",
  },
  {
    number: 10,
    locationHint: "📍 Salón de inicio, sobre la mesa principal.",
    secretCode: "FINAL10",
    question: "¿Cuál es el río más largo del mundo?",
    answer: "nilo",
    nextLocationHint: null, // Fin del rally
  },
];

// Contraseña simple para el dashboard (en producción usar Firebase Auth)
const ADMIN_PASSWORD = "admin2024";

// ─────────────────────────────────────────────────────
// CAPA DE DATOS — Reemplaza con Firebase aquí
// ─────────────────────────────────────────────────────

const DB_KEY = "rally_players";

function loadPlayers() {
  /* FIREBASE EQUIVALENT:
   * const q = collection(db, "players");
   * const snapshot = await getDocs(q);
   * return snapshot.docs.map(d => d.data());
   */
  try {
    return JSON.parse(localStorage.getItem(DB_KEY) || "[]");
  } catch {
    return [];
  }
}

function savePlayer(player) {
  /* FIREBASE EQUIVALENT:
   * await setDoc(doc(db, "players", player.name), player, { merge: true });
   */
  const players = loadPlayers();
  const idx = players.findIndex(p => p.name === player.name);
  if (idx >= 0) {
    players[idx] = player;
  } else {
    players.push(player);
  }
  localStorage.setItem(DB_KEY, JSON.stringify(players));
  // Dispatch custom event so the admin dashboard updates in real-time
  // (Firebase onSnapshot hace esto automáticamente)
  window.dispatchEvent(new CustomEvent("rally_update"));
}

function useRealTimePlayers() {
  /* FIREBASE EQUIVALENT:
   * useEffect(() => {
   *   const unsub = onSnapshot(collection(db, "players"), snap => {
   *     setPlayers(snap.docs.map(d => d.data()));
   *   });
   *   return unsub;
   * }, []);
   */
  const [players, setPlayers] = useState(loadPlayers);

  const refresh = useCallback(() => setPlayers(loadPlayers()), []);

  useEffect(() => {
    window.addEventListener("rally_update", refresh);
    const interval = setInterval(refresh, 3000); // Polling de respaldo
    return () => {
      window.removeEventListener("rally_update", refresh);
      clearInterval(interval);
    };
  }, [refresh]);

  return players;
}

// ─────────────────────────────────────────────────────
// COMPONENTE RAÍZ
// ─────────────────────────────────────────────────────

export default function RallyApp() {
  const [view, setView] = useState("home"); // "home" | "player" | "admin_login" | "admin"

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background-tertiary)", fontFamily: "var(--font-sans)" }}>
      <AppBar view={view} onNavigate={setView} />
      <main style={{ maxWidth: 680, margin: "0 auto", padding: "1.5rem 1rem" }}>
        {view === "home"        && <HomeScreen onNavigate={setView} />}
        {view === "player"      && <PlayerFlow onNavigate={setView} />}
        {view === "admin_login" && <AdminLogin onSuccess={() => setView("admin")} />}
        {view === "admin"       && <AdminDashboard onNavigate={setView} />}
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────
// APP BAR
// ─────────────────────────────────────────────────────

function AppBar({ view, onNavigate }) {
  return (
    <header style={{
      background: "var(--color-background-primary)",
      borderBottom: "0.5px solid var(--color-border-tertiary)",
      padding: "0.75rem 1.5rem",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      position: "sticky",
      top: 0,
      zIndex: 10,
    }}>
      <button
        onClick={() => onNavigate("home")}
        style={{ background: "none", border: "none", cursor: "pointer", fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)", display: "flex", alignItems: "center", gap: 8 }}
      >
        🗺️ Rally App
      </button>
      <button
        onClick={() => onNavigate(view === "admin" || view === "admin_login" ? "home" : "admin_login")}
        style={{ fontSize: 13, color: "var(--color-text-secondary)", background: "none", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", padding: "4px 12px", cursor: "pointer" }}
      >
        {view === "admin" ? "← Salir" : "Admin"}
      </button>
    </header>
  );
}

// ─────────────────────────────────────────────────────
// PANTALLA DE INICIO
// ─────────────────────────────────────────────────────

function HomeScreen({ onNavigate }) {
  return (
    <div style={{ textAlign: "center", padding: "2rem 0" }}>
      <div style={{ fontSize: 64, marginBottom: "1rem" }}>🗺️</div>
      <h1 style={{ fontSize: 28, fontWeight: 500, margin: "0 0 0.5rem", color: "var(--color-text-primary)" }}>
        Rally Búsqueda del Tesoro
      </h1>
      <p style={{ color: "var(--color-text-secondary)", margin: "0 0 2rem", fontSize: 16 }}>
        10 estaciones · Códigos secretos · ¡Compite con tu equipo!
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 320, margin: "0 auto" }}>
        <button
          onClick={() => onNavigate("player")}
          style={{ padding: "14px 24px", fontSize: 16, fontWeight: 500, background: "#378ADD", color: "white", border: "none", borderRadius: "var(--border-radius-lg)", cursor: "pointer" }}
        >
          🚀 Comenzar Rally
        </button>
        <button
          onClick={() => onNavigate("admin_login")}
          style={{ padding: "12px 24px", fontSize: 14, color: "var(--color-text-secondary)", background: "var(--color-background-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-lg)", cursor: "pointer" }}
        >
          ⚙️ Panel de Administración
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────
// FLUJO DEL JUGADOR — máquina de estados
// screens: "register" → "warmup" → "station_hint" → "station_code" → "station_question" → "finish"
// ─────────────────────────────────────────────────────

function PlayerFlow({ onNavigate }) {
  const [screen, setScreen] = useState("register");
  const [player, setPlayer] = useState(null);

  // Persiste el progreso del jugador en cada actualización
  const updatePlayer = useCallback((updates) => {
    setPlayer(prev => {
      const updated = { ...prev, ...updates };
      savePlayer(updated); // Persiste en la BD
      return updated;
    });
  }, []);

  const handleRegistered = (newPlayer) => {
    savePlayer(newPlayer);
    setPlayer(newPlayer);
    setScreen("warmup");
  };

  const handleWarmupDone = (warmupAnswers) => {
    updatePlayer({ warmupAnswers, currentStation: 1 });
    setScreen("station_hint");
  };

  const handleCodeCorrect = () => setScreen("station_question");
  const handleAnswerCorrect = () => {
    const nextStation = player.currentStation + 1;
    if (nextStation > 10) {
      updatePlayer({ completedAt: new Date().toISOString() });
      setScreen("finish");
    } else {
      updatePlayer({ currentStation: nextStation });
      setScreen("station_hint");
    }
  };

  const currentStation = STATIONS[(player?.currentStation ?? 1) - 1];

  return (
    <div>
      {screen === "register" && (
        <RegisterScreen onComplete={handleRegistered} />
      )}
      {screen === "warmup" && (
        <WarmupScreen player={player} onComplete={handleWarmupDone} />
      )}
      {screen === "station_hint" && currentStation && (
        <StationHintScreen station={currentStation} player={player} onReady={() => setScreen("station_code")} />
      )}
      {screen === "station_code" && currentStation && (
        <StationCodeScreen station={currentStation} player={player} onCorrect={handleCodeCorrect} />
      )}
      {screen === "station_question" && currentStation && (
        <StationQuestionScreen station={currentStation} player={player} onCorrect={handleAnswerCorrect} />
      )}
      {screen === "finish" && (
        <FinishScreen player={player} onHome={() => onNavigate("home")} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────
// PANTALLA DE REGISTRO
// ─────────────────────────────────────────────────────

function RegisterScreen({ onComplete }) {
  const [name, setName] = useState("");
  const [team, setTeam] = useState(null);
  const [error, setError] = useState("");

  const handleSubmit = () => {
    if (!name.trim()) return setError("Escribe tu nombre para continuar.");
    if (!team) return setError("Elige un color de equipo.");
    const existingPlayers = loadPlayers();
    if (existingPlayers.some(p => p.name.toLowerCase() === name.trim().toLowerCase())) {
      return setError("Ya existe un jugador con ese nombre. Elige otro.");
    }
    onComplete({
      name: name.trim(),
      team,
      currentStation: 0,
      warmupAnswers: {},
      registeredAt: new Date().toISOString(),
      completedAt: null,
    });
  };

  return (
    <Card>
      <h2 style={styles.cardTitle}>Registro del Jugador</h2>
      <p style={styles.cardSubtitle}>Antes de empezar, cuéntanos quién eres.</p>

      <label style={styles.label}>Tu nombre</label>
      <input
        value={name}
        onChange={e => { setName(e.target.value); setError(""); }}
        placeholder="Ej. María García"
        style={{ width: "100%", marginBottom: "1.5rem", boxSizing: "border-box" }}
        onKeyDown={e => e.key === "Enter" && handleSubmit()}
      />

      <label style={styles.label}>Color de equipo</label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: "1.5rem" }}>
        {TEAMS.map(t => (
          <button
            key={t.id}
            onClick={() => { setTeam(t.id); setError(""); }}
            style={{
              padding: "14px 8px",
              borderRadius: "var(--border-radius-md)",
              border: team === t.id ? `2px solid ${t.color}` : "0.5px solid var(--color-border-tertiary)",
              background: team === t.id ? t.bg : "var(--color-background-primary)",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: team === t.id ? 500 : 400,
              color: team === t.id ? t.text : "var(--color-text-primary)",
              transition: "all 0.15s",
            }}
          >
            {t.emoji}<br />{t.label}
          </button>
        ))}
      </div>

      {error && <p style={styles.error}>{error}</p>}

      <button onClick={handleSubmit} style={styles.primaryBtn}>
        Continuar →
      </button>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// PREGUNTAS DE CALENTAMIENTO
// ─────────────────────────────────────────────────────

function WarmupScreen({ player, onComplete }) {
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState("");
  const teamInfo = TEAMS.find(t => t.id === player.team);

  const handleSubmit = () => {
    const missing = WARMUP_QUESTIONS.find(q => !answers[q.id]?.trim());
    if (missing) return setError("Responde todas las preguntas para continuar.");
    onComplete(answers);
  };

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: "1.5rem" }}>
        <span style={{ fontSize: 24 }}>{teamInfo?.emoji}</span>
        <div>
          <p style={{ margin: 0, fontWeight: 500, color: "var(--color-text-primary)" }}>{player.name}</p>
          <p style={{ margin: 0, fontSize: 13, color: teamInfo?.text }}>{teamInfo?.label}</p>
        </div>
      </div>

      <h2 style={styles.cardTitle}>¡Casi listos! Unas preguntas antes</h2>
      <p style={styles.cardSubtitle}>Responde para que te conozcamos mejor.</p>

      {WARMUP_QUESTIONS.map(q => (
        <div key={q.id} style={{ marginBottom: "1.25rem" }}>
          <label style={styles.label}>{q.label}</label>
          <input
            value={answers[q.id] || ""}
            onChange={e => { setAnswers(p => ({ ...p, [q.id]: e.target.value })); setError(""); }}
            placeholder="Tu respuesta..."
            style={{ width: "100%", boxSizing: "border-box" }}
          />
        </div>
      ))}

      {error && <p style={styles.error}>{error}</p>}
      <button onClick={handleSubmit} style={styles.primaryBtn}>
        ¡Empezar el Rally! 🚀
      </button>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// PISTA DE UBICACIÓN (antes de la estación)
// ─────────────────────────────────────────────────────

function StationHintScreen({ station, player, onReady }) {
  const teamInfo = TEAMS.find(t => t.id === player.team);
  return (
    <Card>
      <ProgressBar current={station.number} total={10} teamColor={teamInfo?.color} />
      <div style={{ textAlign: "center", padding: "1rem 0" }}>
        <span style={{ fontSize: 48 }}>📍</span>
        <h2 style={{ ...styles.cardTitle, marginTop: "0.5rem" }}>Estación {station.number}</h2>
        <div style={{
          background: teamInfo?.bg || "var(--color-background-secondary)",
          border: `0.5px solid ${teamInfo?.color || "var(--color-border-tertiary)"}`,
          borderRadius: "var(--border-radius-lg)",
          padding: "1.25rem",
          margin: "1.5rem 0",
          fontSize: 16,
          color: "var(--color-text-primary)",
          textAlign: "left",
        }}>
          <strong style={{ fontSize: 13, color: "var(--color-text-secondary)", display: "block", marginBottom: 6 }}>
            TU PRÓXIMA UBICACIÓN
          </strong>
          {station.locationHint}
        </div>
        <p style={{ color: "var(--color-text-secondary)", fontSize: 14 }}>
          Ve a la ubicación, encuentra el código secreto y regresa aquí.
        </p>
        <button onClick={onReady} style={styles.primaryBtn}>
          Ya estoy ahí, tengo el código →
        </button>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// INGRESO DEL CÓDIGO SECRETO
// ─────────────────────────────────────────────────────

function StationCodeScreen({ station, player, onCorrect }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const teamInfo = TEAMS.find(t => t.id === player.team);

  const handleSubmit = () => {
    if (code.trim().toUpperCase() === station.secretCode.toUpperCase()) {
      onCorrect();
    } else {
      setAttempts(a => a + 1);
      setError(attempts >= 2
        ? "Código incorrecto. Asegúrate de estar en la ubicación correcta."
        : "Código incorrecto. Revisa bien el código."
      );
      setCode("");
    }
  };

  return (
    <Card>
      <ProgressBar current={station.number} total={10} teamColor={teamInfo?.color} />
      <h2 style={styles.cardTitle}>Código Secreto</h2>
      <p style={styles.cardSubtitle}>Ingresa el código que encontraste en la ubicación.</p>

      <label style={styles.label}>Código secreto</label>
      <input
        value={code}
        onChange={e => { setCode(e.target.value.toUpperCase()); setError(""); }}
        placeholder="XXXXXXX"
        style={{ width: "100%", boxSizing: "border-box", letterSpacing: 2, fontWeight: 500 }}
        onKeyDown={e => e.key === "Enter" && handleSubmit()}
        autoFocus
      />
      {error && <p style={styles.error}>{error}</p>}
      <button onClick={handleSubmit} style={{ ...styles.primaryBtn, marginTop: "1rem" }}>
        Verificar código 🔑
      </button>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// PREGUNTA / ACERTIJO DE LA ESTACIÓN
// ─────────────────────────────────────────────────────

function StationQuestionScreen({ station, player, onCorrect }) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const teamInfo = TEAMS.find(t => t.id === player.team);

  const handleSubmit = () => {
    if (answer.trim().toLowerCase() === station.answer.toLowerCase()) {
      setSuccess(true);
      setTimeout(() => onCorrect(), 1800);
    } else {
      setError("Respuesta incorrecta. ¡Piénsalo bien!");
      setAnswer("");
    }
  };

  if (success) return (
    <Card>
      <div style={{ textAlign: "center", padding: "2rem 0" }}>
        <div style={{ fontSize: 56 }}>✅</div>
        <h2 style={{ ...styles.cardTitle, color: "#639922" }}>¡Correcto!</h2>
        {station.nextLocationHint && (
          <div style={{ background: teamInfo?.bg, borderRadius: "var(--border-radius-lg)", padding: "1rem", margin: "1rem 0", fontSize: 15 }}>
            {station.nextLocationHint}
          </div>
        )}
      </div>
    </Card>
  );

  return (
    <Card>
      <ProgressBar current={station.number} total={10} teamColor={teamInfo?.color} />
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <span style={{ fontSize: 40 }}>🧩</span>
        <h2 style={styles.cardTitle}>Acertijo — Estación {station.number}</h2>
      </div>

      <div style={{
        background: "var(--color-background-secondary)",
        borderRadius: "var(--border-radius-lg)",
        border: "0.5px solid var(--color-border-tertiary)",
        padding: "1.25rem",
        marginBottom: "1.5rem",
        fontSize: 16,
        lineHeight: 1.6,
        color: "var(--color-text-primary)",
      }}>
        {station.question}
      </div>

      <label style={styles.label}>Tu respuesta</label>
      <input
        value={answer}
        onChange={e => { setAnswer(e.target.value); setError(""); }}
        placeholder="Escribe tu respuesta..."
        style={{ width: "100%", boxSizing: "border-box" }}
        onKeyDown={e => e.key === "Enter" && handleSubmit()}
        autoFocus
      />
      {error && <p style={styles.error}>{error}</p>}
      <button onClick={handleSubmit} style={{ ...styles.primaryBtn, marginTop: "1rem" }}>
        Responder →
      </button>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// PANTALLA FINAL
// ─────────────────────────────────────────────────────

function FinishScreen({ player, onHome }) {
  const teamInfo = TEAMS.find(t => t.id === player.team);
  return (
    <Card>
      <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
        <div style={{ fontSize: 64 }}>🏆</div>
        <h1 style={{ fontSize: 26, fontWeight: 500, margin: "1rem 0 0.5rem", color: "var(--color-text-primary)" }}>
          ¡Lo lograste!
        </h1>
        <p style={{ color: "var(--color-text-secondary)", margin: "0 0 1.5rem" }}>
          Completaste todas las 10 estaciones del rally.
        </p>
        <div style={{
          background: teamInfo?.bg,
          border: `2px solid ${teamInfo?.color}`,
          borderRadius: "var(--border-radius-lg)",
          padding: "1.25rem",
          marginBottom: "1.5rem",
          display: "inline-block",
          minWidth: 200,
        }}>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 500, color: teamInfo?.text }}>
            {teamInfo?.emoji} {player.name}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: teamInfo?.text }}>{teamInfo?.label}</p>
        </div>
        <p style={{ color: "var(--color-text-secondary)", fontSize: 14 }}>
          Felicita a tu equipo y espera los resultados finales.
        </p>
        <button onClick={onHome} style={styles.primaryBtn}>
          Volver al inicio
        </button>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// ADMIN — Login
// ─────────────────────────────────────────────────────

function AdminLogin({ onSuccess }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = () => {
    if (password === ADMIN_PASSWORD) {
      onSuccess();
    } else {
      setError("Contraseña incorrecta.");
      setPassword("");
    }
  };

  return (
    <Card style={{ maxWidth: 360, margin: "2rem auto" }}>
      <h2 style={styles.cardTitle}>Panel de Administración</h2>
      <p style={styles.cardSubtitle}>Ingresa la contraseña para ver el progreso en tiempo real.</p>
      <label style={styles.label}>Contraseña</label>
      <input
        type="password"
        value={password}
        onChange={e => { setPassword(e.target.value); setError(""); }}
        placeholder="••••••••"
        style={{ width: "100%", boxSizing: "border-box" }}
        onKeyDown={e => e.key === "Enter" && handleLogin()}
        autoFocus
      />
      {error && <p style={styles.error}>{error}</p>}
      <button onClick={handleLogin} style={{ ...styles.primaryBtn, marginTop: "1rem" }}>
        Entrar →
      </button>
    </Card>
  );
}

// ─────────────────────────────────────────────────────
// ADMIN DASHBOARD — Tiempo real
// ─────────────────────────────────────────────────────

function AdminDashboard({ onNavigate }) {
  const players = useRealTimePlayers();
  const [filterTeam, setFilterTeam] = useState("all");
  const [sortBy, setSortBy] = useState("station_desc"); // station_desc | station_asc | name

  const filtered = players
    .filter(p => filterTeam === "all" || p.team === filterTeam)
    .sort((a, b) => {
      if (sortBy === "station_desc") return (b.currentStation || 0) - (a.currentStation || 0);
      if (sortBy === "station_asc")  return (a.currentStation || 0) - (b.currentStation || 0);
      return a.name.localeCompare(b.name);
    });

  const stats = {
    total: players.length,
    finished: players.filter(p => p.completedAt).length,
    active: players.filter(p => !p.completedAt && p.currentStation > 0).length,
    avgStation: players.length
      ? Math.round(players.reduce((s, p) => s + (p.currentStation || 0), 0) / players.length)
      : 0,
  };

  return (
    <div>
      {/* Stats Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10, marginBottom: "1.5rem" }}>
        {[
          { label: "Jugadores", value: stats.total, icon: "👥" },
          { label: "Activos", value: stats.active, icon: "🏃" },
          { label: "Finalizados", value: stats.finished, icon: "🏆" },
          { label: "Estación promedio", value: stats.avgStation, icon: "📍" },
        ].map(s => (
          <div key={s.label} style={{ background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)", padding: "0.75rem 1rem" }}>
            <p style={{ margin: 0, fontSize: 12, color: "var(--color-text-secondary)" }}>{s.icon} {s.label}</p>
            <p style={{ margin: "4px 0 0", fontSize: 22, fontWeight: 500, color: "var(--color-text-primary)" }}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: "1rem" }}>
        <select value={filterTeam} onChange={e => setFilterTeam(e.target.value)} style={{ fontSize: 13 }}>
          <option value="all">Todos los equipos</option>
          {TEAMS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ fontSize: 13 }}>
          <option value="station_desc">Mayor estación primero</option>
          <option value="station_asc">Menor estación primero</option>
          <option value="name">Por nombre</option>
        </select>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--color-text-secondary)", alignSelf: "center" }}>
          🔄 Actualización automática
        </span>
      </div>

      {/* Players List */}
      {filtered.length === 0 ? (
        <Card>
          <p style={{ textAlign: "center", color: "var(--color-text-secondary)", padding: "2rem 0" }}>
            No hay jugadores registrados aún.
          </p>
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filtered.map(p => <PlayerCard key={p.name} player={p} />)}
        </div>
      )}
    </div>
  );
}

function PlayerCard({ player }) {
  const teamInfo = TEAMS.find(t => t.id === player.team);
  const isFinished = !!player.completedAt;
  const stationDisplay = isFinished ? "✅ Completado" : `Estación ${player.currentStation} / 10`;
  const progress = isFinished ? 100 : Math.round((player.currentStation / 10) * 100);

  return (
    <div style={{
      background: "var(--color-background-primary)",
      border: "0.5px solid var(--color-border-tertiary)",
      borderRadius: "var(--border-radius-lg)",
      padding: "0.875rem 1.25rem",
      display: "flex",
      alignItems: "center",
      gap: 12,
    }}>
      {/* Team badge */}
      <div style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        background: teamInfo?.bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 18,
        flexShrink: 0,
      }}>
        {teamInfo?.emoji}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
          <p style={{ margin: 0, fontWeight: 500, fontSize: 15, color: "var(--color-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {player.name}
          </p>
          <span style={{
            fontSize: 11,
            background: teamInfo?.bg,
            color: teamInfo?.text,
            borderRadius: 4,
            padding: "2px 7px",
            flexShrink: 0,
          }}>
            {teamInfo?.label}
          </span>
        </div>
        {/* Progress bar */}
        <div style={{ height: 4, background: "var(--color-background-tertiary)", borderRadius: 2, overflow: "hidden" }}>
          <div style={{
            height: "100%",
            width: `${progress}%`,
            background: isFinished ? "#639922" : (teamInfo?.color || "#378ADD"),
            borderRadius: 2,
            transition: "width 0.4s ease",
          }} />
        </div>
      </div>

      {/* Station badge */}
      <div style={{
        flexShrink: 0,
        textAlign: "right",
        minWidth: 90,
      }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: isFinished ? "#639922" : "var(--color-text-primary)" }}>
          {stationDisplay}
        </p>
        <p style={{ margin: 0, fontSize: 11, color: "var(--color-text-secondary)" }}>
          {isFinished ? "🎉 ¡Terminó!" : `${progress}%`}
        </p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────
// COMPONENTES UTILITARIOS
// ─────────────────────────────────────────────────────

function Card({ children, style = {} }) {
  return (
    <div style={{
      background: "var(--color-background-primary)",
      border: "0.5px solid var(--color-border-tertiary)",
      borderRadius: "var(--border-radius-lg)",
      padding: "1.5rem 1.25rem",
      marginBottom: "1rem",
      ...style,
    }}>
      {children}
    </div>
  );
}

function ProgressBar({ current, total, teamColor }) {
  const pct = Math.round((current / total) * 100);
  return (
    <div style={{ marginBottom: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>Progreso</span>
        <span style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-primary)" }}>
          {current} de {total} estaciones
        </span>
      </div>
      <div style={{ height: 6, background: "var(--color-background-tertiary)", borderRadius: 3, overflow: "hidden" }}>
        <div style={{
          height: "100%",
          width: `${pct}%`,
          background: teamColor || "#378ADD",
          borderRadius: 3,
          transition: "width 0.3s ease",
        }} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────
// ESTILOS COMPARTIDOS
// ─────────────────────────────────────────────────────

const styles = {
  cardTitle: {
    fontSize: 20,
    fontWeight: 500,
    margin: "0 0 0.25rem",
    color: "var(--color-text-primary)",
  },
  cardSubtitle: {
    fontSize: 14,
    color: "var(--color-text-secondary)",
    margin: "0 0 1.5rem",
  },
  label: {
    display: "block",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--color-text-secondary)",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  error: {
    color: "var(--color-text-danger)",
    fontSize: 13,
    margin: "0.5rem 0 0",
    background: "var(--color-background-danger)",
    padding: "8px 12px",
    borderRadius: "var(--border-radius-md)",
    border: "0.5px solid var(--color-border-danger)",
  },
  primaryBtn: {
    display: "block",
    width: "100%",
    padding: "13px 20px",
    fontSize: 15,
    fontWeight: 500,
    background: "#378ADD",
    color: "white",
    border: "none",
    borderRadius: "var(--border-radius-lg)",
    cursor: "pointer",
    marginTop: "1.5rem",
  },
};
