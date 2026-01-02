import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { languageNames } from '../translations';
import './LiveQuiz.css';

const LiveQuiz = () => {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { t } = useLanguage();
  const toast = useToast();
  
  const [session, setSession] = useState(null);
  const [scoreboard, setScoreboard] = useState([]);
  const [currentRoundIndex, setCurrentRoundIndex] = useState(-1);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(-1);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [questionActive, setQuestionActive] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [lastResults, setLastResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quizLanguage, setQuizLanguage] = useState('sr');
  const [showLangMenu, setShowLangMenu] = useState(false);

  useEffect(() => {
    if (!socket) return;

    socket.emit('start-quiz-session', { quizId }, (response) => {
      setLoading(false);
      if (response.success) {
        setSession(response.session);
        setScoreboard(response.session.teams || []);
        setCurrentRoundIndex(response.session.currentRoundIndex);
        setCurrentQuestionIndex(response.session.currentQuestionIndex);
        setQuizLanguage(response.session.quiz?.language || response.session.language || 'sr');
      } else {
        navigate('/dashboard');
      }
    });

    socket.on('team-joined', ({ scoreboard }) => setScoreboard(scoreboard));
    socket.on('timer-update', ({ timeRemaining }) => setTimeRemaining(timeRemaining));
    
    socket.on('question-ended', ({ correctAnswers, answers, scoreboard }) => {
      setQuestionActive(false);
      setShowResults(true);
      setLastResults({ correctAnswers, answers });
      setScoreboard(scoreboard);
    });

    socket.on('round-ended', ({ scoreboard }) => {
      setScoreboard(scoreboard);
      setCurrentQuestionIndex(-1);
    });

    return () => {
      socket.off('team-joined');
      socket.off('timer-update');
      socket.off('question-ended');
      socket.off('round-ended');
    };
  }, [socket, quizId, navigate]);

  const changeLanguage = (lang) => {
    socket.emit('update-quiz-language', { quizId, language: lang }, (response) => {
      if (response.success) {
        setQuizLanguage(lang);
        toast.success(languageNames[lang]);
      }
    });
    setShowLangMenu(false);
  };

  const startRound = (roundIndex) => {
    socket.emit('start-round', { code: session.code, roundIndex }, (response) => {
      if (response.success) {
        setCurrentRoundIndex(roundIndex);
        setCurrentQuestionIndex(-1);
        setShowResults(false);
      }
    });
  };

  const startQuestion = (questionIndex) => {
    setShowResults(false);
    socket.emit('start-question', { code: session.code, questionIndex }, (response) => {
      if (response.success) {
        setCurrentQuestionIndex(questionIndex);
        setQuestionActive(true);
        const q = session.quiz.rounds[currentRoundIndex].questions[questionIndex];
        setTimeRemaining(q.timeLimit);
      }
    });
  };

  const nextQuestion = () => {
    const round = session.quiz.rounds[currentRoundIndex];
    const nextIndex = currentQuestionIndex + 1;
    
    if (nextIndex < round.questions.length) {
      startQuestion(nextIndex);
    } else {
      setCurrentQuestionIndex(-1);
      setShowResults(false);
    }
  };

  const endSession = () => {
    if (window.confirm(t('endQuiz') + '?')) {
      socket.emit('end-quiz-session', { code: session.code }, () => {
        navigate('/dashboard');
      });
    }
  };

  const backToRounds = () => {
    setCurrentRoundIndex(-1);
    setCurrentQuestionIndex(-1);
    setShowResults(false);
  };

  const getCurrentRound = () => session?.quiz?.rounds?.[currentRoundIndex];
  const getCurrentQuestion = () => getCurrentRound()?.questions?.[currentQuestionIndex];

  if (loading) return <div className="live-loading"><div className="spinner"></div></div>;
  if (!session) return null;

  return (
    <div className="live-quiz">
      <header className="live-header">
        <div className="live-info">
          <h1>{session.quiz.name}</h1>
          <div className="live-code">
            <span>{t('quizCode')}:</span>
            <strong>{session.code}</strong>
          </div>
        </div>
        <div className="live-actions">
          {/* Language Selector */}
          <div className="lang-selector">
            <button className="lang-trigger" onClick={() => setShowLangMenu(!showLangMenu)}>
              {quizLanguage === 'sr' && '🇷🇸'}
              {quizLanguage === 'en' && '🇬🇧'}
              {quizLanguage === 'de' && '🇩🇪'}
              <span>▼</span>
            </button>
            {showLangMenu && (
              <div className="lang-dropdown">
                <button onClick={() => changeLanguage('sr')} className={quizLanguage === 'sr' ? 'active' : ''}>
                  🇷🇸 Srpski
                </button>
                <button onClick={() => changeLanguage('en')} className={quizLanguage === 'en' ? 'active' : ''}>
                  🇬🇧 English
                </button>
                <button onClick={() => changeLanguage('de')} className={quizLanguage === 'de' ? 'active' : ''}>
                  🇩🇪 Deutsch
                </button>
              </div>
            )}
          </div>
          <button className="btn btn-secondary btn-sm" onClick={endSession}>
            {t('endQuiz')}
          </button>
        </div>
      </header>

      <div className="live-layout">
        <main className="live-main">
          {currentRoundIndex === -1 ? (
            <div className="rounds-select fade-in">
              <h2>{t('selectRound')}</h2>
              <div className="rounds-grid">
                {session.quiz.rounds?.map((round, index) => (
                  <button key={round.id} className="round-select-btn" onClick={() => startRound(index)}>
                    <span className="rs-num">R{index + 1}</span>
                    <span className="rs-name">{round.name}</span>
                    <span className="rs-count">{round.questions.length} {t('questions')}</span>
                  </button>
                ))}
              </div>
              {(!session.quiz.rounds || session.quiz.rounds.length === 0) && (
                <p className="no-rounds-msg">{t('noRounds')}</p>
              )}
            </div>
          ) : (
            <div className="active-round fade-in">
              <div className="round-top">
                <button className="btn btn-ghost" onClick={backToRounds}>← {t('back')}</button>
                <h2>{getCurrentRound()?.name}</h2>
              </div>

              {questionActive && getCurrentQuestion() && (
                <div className="question-display">
                  <div className="q-header">
                    <span className="q-badge">{t('question')} {currentQuestionIndex + 1}/{getCurrentRound()?.questions.length}</span>
                    <div className={`timer ${timeRemaining <= 10 ? (timeRemaining <= 5 ? 'danger' : 'warning') : ''}`}>
                      {timeRemaining}
                    </div>
                  </div>

                  {getCurrentQuestion().mediaUrl && (
                    <div className="q-media">
                      {getCurrentQuestion().mediaType === 'image' && <img src={getCurrentQuestion().mediaUrl} alt="" />}
                      {getCurrentQuestion().mediaType === 'video' && <video src={getCurrentQuestion().mediaUrl} controls />}
                      {getCurrentQuestion().mediaType === 'audio' && <audio src={getCurrentQuestion().mediaUrl} controls />}
                    </div>
                  )}

                  <div className="q-text">{getCurrentQuestion().text}</div>
                  
                  <div className="q-answer-box">
                    <span>{t('correctAnswer')}:</span>
                    <strong>{getCurrentQuestion().correctAnswers.join(' / ')}</strong>
                  </div>
                </div>
              )}

              {showResults && lastResults && (
                <div className="results-box">
                  <h3>{t('results')}</h3>
                  <div className="correct-ans">
                    {t('correctAnswer')}: <strong>{lastResults.correctAnswers.join(' / ')}</strong>
                  </div>
                  <div className="answers-list">
                    {lastResults.answers.map((a, i) => (
                      <div key={i} className={`ans-row ${a.isCorrect ? 'correct' : a.isPartial ? 'partial' : 'wrong'}`}>
                        <span className="team">{a.teamName}</span>
                        <span className="ans">{a.answer}</span>
                        {a.isPartial && <span className="partial-pts">+{a.earnedPoints}</span>}
                        <span className="status">
                          {a.isCorrect ? '✓' : a.isPartial ? '½' : '✗'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button className="btn btn-primary" onClick={nextQuestion}>
                    {currentQuestionIndex + 1 < getCurrentRound()?.questions.length ? t('nextQuestion') : t('endRound')}
                  </button>
                </div>
              )}

              {!questionActive && !showResults && (
                <div className="q-grid-section">
                  <h4>{t('questions')}</h4>
                  <div className="q-grid">
                    {getCurrentRound()?.questions.map((q, index) => (
                      <button key={index} className="q-grid-btn" onClick={() => startQuestion(index)}>
                        <span className="num">{index + 1}</span>
                        <span className="pts">{q.points}b</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>

        <aside className="live-sidebar">
          <div className="scoreboard card">
            <div className="scoreboard-header">🏆 {t('scoreboard')}</div>
            {scoreboard.length === 0 ? (
              <div className="empty-state">{t('waitingTeams')}</div>
            ) : (
              scoreboard.map((team, index) => (
                <div key={team.id} className="scoreboard-item">
                  <div className="scoreboard-main">
                    <div className={`scoreboard-rank ${index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : ''}`}>
                      {index + 1}
                    </div>
                    <span className="scoreboard-name">{team.name}</span>
                    <span className="scoreboard-score">{team.score}</span>
                  </div>
                  {/* Show round breakdown if there are round scores */}
                  {team.roundScores && Object.keys(team.roundScores).length > 0 && (
                    <div className="round-scores">
                      {session?.quiz?.rounds?.map((round, idx) => (
                        <span key={idx} className="round-score-badge" title={round.name}>
                          R{idx + 1}: {team.roundScores[idx] || 0}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="teams-count card">
            <div className="count">{scoreboard.length}</div>
            <div className="label">{t('teams')}</div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default LiveQuiz;
