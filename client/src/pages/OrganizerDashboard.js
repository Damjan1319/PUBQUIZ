import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import './OrganizerDashboard.css';

const OrganizerDashboard = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { socket } = useSocket();
  
  const [quiz, setQuiz] = useState(location.state?.quiz || null);
  const [quizCode] = useState(location.state?.quizCode || '');
  const [scoreboard, setScoreboard] = useState([]);
  const [currentRoundIndex, setCurrentRoundIndex] = useState(-1);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(-1);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [questionActive, setQuestionActive] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [lastResults, setLastResults] = useState(null);
  
  // Modal states
  const [showRoundModal, setShowRoundModal] = useState(false);
  const [editingRoundIndex, setEditingRoundIndex] = useState(null);
  const [roundName, setRoundName] = useState('');
  const [questions, setQuestions] = useState([
    { text: '', correctAnswer: '', points: 10, timeLimit: 30 }
  ]);

  useEffect(() => {
    if (!quiz || !socket) {
      navigate('/');
      return;
    }

    socket.on('team-joined', ({ scoreboard }) => setScoreboard(scoreboard));
    socket.on('timer-update', ({ timeRemaining }) => setTimeRemaining(timeRemaining));
    socket.on('question-ended', ({ correctAnswer, answers, scoreboard }) => {
      setQuestionActive(false);
      setShowResults(true);
      setLastResults({ correctAnswer, answers });
      setScoreboard(scoreboard);
    });

    return () => {
      socket.off('team-joined');
      socket.off('timer-update');
      socket.off('question-ended');
    };
  }, [quiz, socket, navigate]);

  // Round/Question management
  const openAddRound = () => {
    setEditingRoundIndex(null);
    setRoundName('');
    setQuestions([{ text: '', correctAnswer: '', points: 10, timeLimit: 30 }]);
    setShowRoundModal(true);
  };

  const openEditRound = (index) => {
    const round = quiz.rounds[index];
    setEditingRoundIndex(index);
    setRoundName(round.name);
    setQuestions(round.questions.map(q => ({
      text: q.text,
      correctAnswer: q.correctAnswer,
      points: q.points,
      timeLimit: q.timeLimit
    })));
    setShowRoundModal(true);
  };

  const addQuestion = () => {
    setQuestions([...questions, { text: '', correctAnswer: '', points: 10, timeLimit: 30 }]);
  };

  const updateQuestion = (index, field, value) => {
    const updated = [...questions];
    updated[index][field] = value;
    setQuestions(updated);
  };

  const removeQuestion = (index) => {
    if (questions.length > 1) {
      setQuestions(questions.filter((_, i) => i !== index));
    }
  };

  const handleSaveRound = () => {
    if (!roundName.trim()) {
      alert('Unesite ime runde!');
      return;
    }
    
    const validQuestions = questions.filter(q => q.text.trim() && q.correctAnswer.trim());
    if (validQuestions.length === 0) {
      alert('Dodajte bar jedno pitanje sa tekstom i odgovorom!');
      return;
    }

    if (editingRoundIndex !== null) {
      // Update existing round locally
      setQuiz(prev => {
        const newRounds = [...prev.rounds];
        newRounds[editingRoundIndex] = {
          ...newRounds[editingRoundIndex],
          name: roundName,
          questions: validQuestions,
          questionsCount: validQuestions.length
        };
        return { ...prev, rounds: newRounds };
      });
      setShowRoundModal(false);
    } else {
      // Add new round via socket
      socket.emit('add-round', {
        quizId: quizCode,
        roundName,
        questions: validQuestions
      }, (response) => {
        if (response.success) {
          setQuiz(prev => ({
            ...prev,
            rounds: [...(prev.rounds || []), {
              id: response.round.id,
              name: roundName,
              questionsCount: validQuestions.length,
              questions: validQuestions
            }]
          }));
          setShowRoundModal(false);
        }
      });
    }
  };

  const deleteRound = (index) => {
    if (window.confirm('Obrisati ovu rundu?')) {
      setQuiz(prev => ({
        ...prev,
        rounds: prev.rounds.filter((_, i) => i !== index)
      }));
    }
  };

  const startRound = (roundIndex) => {
    socket.emit('start-round', { quizId: quizCode, roundIndex }, (response) => {
      if (response.success) {
        setCurrentRoundIndex(roundIndex);
        setCurrentQuestionIndex(-1);
        setShowResults(false);
      }
    });
  };

  const startQuestion = (questionIndex) => {
    setShowResults(false);
    socket.emit('start-question', { quizId: quizCode, questionIndex }, (response) => {
      if (response.success) {
        setCurrentQuestionIndex(questionIndex);
        setQuestionActive(true);
        setTimeRemaining(response.question.timeLimit);
      }
    });
  };

  const endQuiz = () => {
    if (window.confirm('Zavrsiti kviz?')) {
      socket.emit('end-quiz', { quizId: quizCode }, () => {});
    }
  };

  const getCurrentRound = () => quiz?.rounds?.[currentRoundIndex] || null;

  if (!quiz) return null;

  return (
    <div className="dashboard">
      {/* Header */}
      <header className="dash-header">
        <div className="header-info">
          <h1>{quiz.name}</h1>
          <div className="quiz-code-box">
            <span className="code-label">KOD</span>
            <span className="code-value">{quizCode}</span>
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={endQuiz}>
          Zavrsi kviz
        </button>
      </header>

      <div className="dash-layout">
        {/* Main Content */}
        <main className="dash-main">
          {currentRoundIndex === -1 ? (
            // Rounds Overview
            <div className="rounds-panel fade-in">
              <div className="panel-header">
                <h2>Runde</h2>
                <button className="btn btn-primary btn-sm" onClick={openAddRound}>
                  + Nova runda
                </button>
              </div>

              {quiz.rounds?.length > 0 ? (
                <div className="rounds-grid">
                  {quiz.rounds.map((round, index) => (
                    <div key={round.id || index} className="round-card">
                      <div className="round-card-header">
                        <span className="round-number">R{index + 1}</span>
                        <div className="round-actions">
                          <button 
                            className="btn btn-ghost btn-sm"
                            onClick={() => openEditRound(index)}
                            title="Izmeni"
                          >
                            ✏️
                          </button>
                          <button 
                            className="btn btn-ghost btn-sm"
                            onClick={() => deleteRound(index)}
                            title="Obrisi"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                      <h3>{round.name}</h3>
                      <p className="round-meta">{round.questionsCount || round.questions?.length} pitanja</p>
                      <button 
                        className="btn btn-success btn-block"
                        onClick={() => startRound(index)}
                      >
                        Pokreni rundu
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-rounds">
                  <p>Nema rundi. Dodaj prvu!</p>
                </div>
              )}
            </div>
          ) : (
            // Active Round
            <div className="active-round fade-in">
              <div className="round-nav">
                <button className="btn btn-ghost" onClick={() => setCurrentRoundIndex(-1)}>
                  ← Sve runde
                </button>
                <h2>{getCurrentRound()?.name}</h2>
              </div>

              {/* Active Question */}
              {questionActive && (
                <div className="question-live">
                  <div className="question-live-header">
                    <span className="q-badge">
                      Pitanje {currentQuestionIndex + 1}/{getCurrentRound()?.questions?.length}
                    </span>
                    <div className={`timer ${timeRemaining <= 10 ? (timeRemaining <= 5 ? 'danger' : 'warning') : ''}`}>
                      {timeRemaining}
                    </div>
                  </div>
                  <div className="question-live-body">
                    <p className="q-text">{getCurrentRound()?.questions?.[currentQuestionIndex]?.text}</p>
                    <div className="q-answer">
                      <span>Odgovor:</span>
                      <strong>{getCurrentRound()?.questions?.[currentQuestionIndex]?.correctAnswer}</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Results */}
              {showResults && lastResults && (
                <div className="results-panel">
                  <h3>Rezultati</h3>
                  <div className="correct-display">
                    Tacan odgovor: <strong>{lastResults.correctAnswer}</strong>
                  </div>
                  <div className="answers-grid">
                    {lastResults.answers.map((a, i) => (
                      <div key={i} className={`answer-row ${a.isCorrect ? 'correct' : 'wrong'}`}>
                        <span className="team">{a.teamName}</span>
                        <span className="ans">{a.answer}</span>
                        <span className="status">{a.isCorrect ? '✓' : '✗'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Question Grid */}
              <div className="questions-nav">
                <h4>Pitanja</h4>
                <div className="q-grid">
                  {getCurrentRound()?.questions?.map((q, index) => (
                    <button
                      key={index}
                      className={`q-btn ${currentQuestionIndex === index ? 'active' : ''}`}
                      onClick={() => startQuestion(index)}
                      disabled={questionActive}
                    >
                      <span className="q-num">{index + 1}</span>
                      <span className="q-pts">{q.points}b</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Sidebar */}
        <aside className="dash-sidebar">
          <div className="scoreboard card">
            <div className="scoreboard-header">🏆 Tabela</div>
            {scoreboard.length === 0 ? (
              <div className="empty-state">Cekamo timove...</div>
            ) : (
              scoreboard.map((team, index) => (
                <div key={team.id} className="scoreboard-item">
                  <div className={`scoreboard-rank ${index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : ''}`}>
                    {index + 1}
                  </div>
                  <span className="scoreboard-name">{team.name}</span>
                  <span className="scoreboard-score">{team.score}</span>
                </div>
              ))
            )}
          </div>

          <div className="teams-stat card">
            <div className="stat-number">{scoreboard.length}</div>
            <div className="stat-label">Timova</div>
          </div>
        </aside>
      </div>

      {/* Round Modal */}
      {showRoundModal && (
        <div className="modal-backdrop" onClick={() => setShowRoundModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{editingRoundIndex !== null ? 'Izmeni rundu' : 'Nova runda'}</h2>
              <button className="close-btn" onClick={() => setShowRoundModal(false)}>×</button>
            </div>
            
            <div className="modal-body">
              <div className="input-group">
                <label>Ime runde</label>
                <input
                  type="text"
                  className="input"
                  placeholder="npr. Opsta kultura"
                  value={roundName}
                  onChange={(e) => setRoundName(e.target.value)}
                />
              </div>

              <div className="questions-editor">
                <div className="editor-header">
                  <h4>Pitanja ({questions.length})</h4>
                  <button className="btn btn-secondary btn-sm" onClick={addQuestion}>
                    + Dodaj pitanje
                  </button>
                </div>

                <div className="questions-list">
                  {questions.map((q, index) => (
                    <div key={index} className="q-edit-item">
                      <div className="q-edit-num">{index + 1}</div>
                      <div className="q-edit-fields">
                        <input
                          type="text"
                          className="input"
                          placeholder="Tekst pitanja"
                          value={q.text}
                          onChange={(e) => updateQuestion(index, 'text', e.target.value)}
                        />
                        <div className="q-edit-row">
                          <input
                            type="text"
                            className="input"
                            placeholder="Tacan odgovor"
                            value={q.correctAnswer}
                            onChange={(e) => updateQuestion(index, 'correctAnswer', e.target.value)}
                          />
                          <input
                            type="number"
                            className="input input-small"
                            placeholder="Bodovi"
                            value={q.points}
                            onChange={(e) => updateQuestion(index, 'points', parseInt(e.target.value) || 10)}
                          />
                          <input
                            type="number"
                            className="input input-small"
                            placeholder="Sek"
                            value={q.timeLimit}
                            onChange={(e) => updateQuestion(index, 'timeLimit', parseInt(e.target.value) || 30)}
                          />
                        </div>
                      </div>
                      {questions.length > 1 && (
                        <button className="q-remove" onClick={() => removeQuestion(index)}>×</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setShowRoundModal(false)}>
                Otkazi
              </button>
              <button className="btn btn-primary" onClick={handleSaveRound}>
                Sacuvaj
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizerDashboard;
