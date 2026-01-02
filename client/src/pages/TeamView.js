import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { translations } from '../translations';
import './TeamView.css';

const TeamView = () => {
  const navigate = useNavigate();
  const { code: urlCode } = useParams();
  const { socket, isConnected } = useSocket();
  const toast = useToast();
  
  const [joined, setJoined] = useState(false);
  const [quizCode, setQuizCode] = useState(urlCode || '');
  const [teamName, setTeamName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [teamId, setTeamId] = useState('');
  const [quizName, setQuizName] = useState('');
  const [language, setLanguage] = useState('sr');
  const [gameState, setGameState] = useState('waiting');
  const [currentRound, setCurrentRound] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [answer, setAnswer] = useState('');
  const [answerSubmitted, setAnswerSubmitted] = useState(false);
  const [questionResult, setQuestionResult] = useState(null);
  const [score, setScore] = useState(0);
  const [finalScoreboard, setFinalScoreboard] = useState(null);

  // Translation helper
  const t = (key) => translations[language]?.[key] || translations['en']?.[key] || key;

  useEffect(() => {
    if (!socket || !joined) return;

    socket.on('round-started', ({ roundName, questionsCount }) => {
      setCurrentRound({ name: roundName, questionsCount });
      setGameState('round-active');
      setCurrentQuestion(null);
      setAnswer('');
      setAnswerSubmitted(false);
    });

    socket.on('question-started', ({ questionIndex, questionText, points, timeLimit, totalQuestions, mediaType, mediaUrl, requiredAnswers, allowPartialScore }) => {
      setCurrentQuestion({ 
        index: questionIndex, 
        text: questionText, 
        points, 
        timeLimit, 
        totalQuestions, 
        mediaType, 
        mediaUrl,
        requiredAnswers: requiredAnswers || 1,
        allowPartialScore: allowPartialScore || false
      });
      setGameState('question-active');
      setTimeRemaining(timeLimit);
      // Initialize answers array based on required answers
      setAnswer(requiredAnswers > 1 ? Array(requiredAnswers).fill('') : '');
      setAnswerSubmitted(false);
      setQuestionResult(null);
    });

    socket.on('timer-update', ({ timeRemaining }) => setTimeRemaining(timeRemaining));

    socket.on('question-ended', ({ correctAnswers, answers, scoreboard }) => {
      setGameState('question-ended');
      const ourAnswer = answers.find(a => a.teamName === teamName);
      setQuestionResult({
        correctAnswers,
        ourAnswer: ourAnswer?.answer || t('noAnswer'),
        isCorrect: ourAnswer?.isCorrect || false,
        isPartial: ourAnswer?.isPartial || false,
        earnedPoints: ourAnswer?.earnedPoints || 0,
        matchedCount: ourAnswer?.matchedCount || 0,
        totalRequired: ourAnswer?.totalRequired || 0
      });
      const ourScore = scoreboard.find(t => t.name === teamName);
      if (ourScore) setScore(ourScore.score);
    });

    socket.on('round-ended', ({ scoreboard }) => {
      setGameState('round-active');
      setCurrentQuestion(null);
      const ourScore = scoreboard.find(t => t.name === teamName);
      if (ourScore) setScore(ourScore.score);
    });

    socket.on('quiz-ended', ({ finalScoreboard, detailedScoreboard, rounds }) => {
      setGameState('quiz-ended');
      // Use detailed scoreboard if available, with round names
      setFinalScoreboard({
        teams: detailedScoreboard || finalScoreboard,
        rounds: rounds || []
      });
    });

    socket.on('language-changed', ({ language: newLang }) => {
      setLanguage(newLang);
    });

    return () => {
      socket.off('round-started');
      socket.off('question-started');
      socket.off('timer-update');
      socket.off('question-ended');
      socket.off('round-ended');
      socket.off('quiz-ended');
      socket.off('language-changed');
    };
  }, [socket, joined, teamName, t]);

  const handleJoin = () => {
    if (!quizCode.trim() || !teamName.trim()) {
      setError(t('fillAllFields'));
      return;
    }

    setLoading(true);
    setError('');

    socket.emit('join-quiz', { quizCode: quizCode.toUpperCase(), teamName }, (response) => {
      setLoading(false);
      if (response.success) {
        setTeamId(response.teamId);
        setQuizName(response.quizName);
        setLanguage(response.language || 'sr');
        setJoined(true);
      } else {
        setError(response.message || t('quizNotActive'));
      }
    });
  };

  const handleSubmitAnswer = (e) => {
    e.preventDefault();
    
    // Check if we have valid answers (works for both string and array)
    const hasValidAnswer = Array.isArray(answer) 
      ? answer.some(a => a.trim()) 
      : answer.trim();
    
    if (!hasValidAnswer || answerSubmitted || timeRemaining <= 0) return;

    // Prepare answer - trim each answer if array, or just trim if string
    const preparedAnswer = Array.isArray(answer) 
      ? answer.map(a => a.trim()) 
      : answer.trim();

    socket.emit('submit-answer', { code: quizCode.toUpperCase(), teamId, answer: preparedAnswer }, (response) => {
      setAnswerSubmitted(true);
      if (response.success) {
        toast.success(t('answerSent'));
      }
    });
  };
  
  // Update a specific answer in the array
  const updateMultiAnswer = (index, value) => {
    const newAnswers = [...answer];
    newAnswers[index] = value;
    setAnswer(newAnswers);
  };

  const getTimerClass = () => {
    if (timeRemaining <= 5) return 'danger';
    if (timeRemaining <= 10) return 'warning';
    return '';
  };

  // Join Screen
  if (!joined) {
    return (
      <div className="team-view">
        <div className="join-screen">
          <button className="back-link" onClick={() => navigate('/')}>← {t('back')}</button>
          
          <div className="join-card fade-in">
            <div className="join-header">
              <span className="join-icon">👥</span>
              <h1>{t('joinQuiz')}</h1>
            </div>

            {!isConnected && (
              <div className="connection-msg">
                <div className="spinner"></div>
                {t('loading')}
              </div>
            )}

            <div className="input-group">
              <label>{t('enterCode')}</label>
              <input
                type="text"
                className="input code-input"
                placeholder="ABC123"
                value={quizCode}
                onChange={(e) => setQuizCode(e.target.value.toUpperCase())}
                maxLength={6}
              />
            </div>

            <div className="input-group">
              <label>{t('teamName')}</label>
              <input
                type="text"
                className="input"
                placeholder="..."
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              />
            </div>

            {error && <div className="error-msg">{error}</div>}

            <button className="btn btn-primary btn-block btn-large" onClick={handleJoin} disabled={loading || !isConnected}>
              {loading ? t('loading') : t('join')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Game Screen
  return (
    <div className="team-view">
      <header className="tv-header">
        <div className="tv-team">
          <span className="tv-team-name">{teamName}</span>
          <span className="tv-quiz-name">{quizName}</span>
        </div>
        <div className="tv-score">
          <span className="score-num">{score}</span>
          <span className="score-label">{t('pointsLabel')}</span>
        </div>
      </header>

      <main className="tv-main">
        {gameState === 'waiting' && (
          <div className="tv-waiting fade-in">
            <div className="waiting-visual">
              <div className="waiting-ring"></div>
              <span className="waiting-emoji">⏳</span>
            </div>
            <h2>{t('waitingStart')}</h2>
            <p>{t('quizStartSoon')}</p>
            <div className="code-reminder">
              <span>{t('quizCode')}:</span>
              <strong>{quizCode}</strong>
            </div>
          </div>
        )}

        {gameState === 'round-active' && !currentQuestion && (
          <div className="tv-round fade-in">
            <span className="round-tag">{t('round')}</span>
            <h2>{currentRound?.name}</h2>
            <p>{currentRound?.questionsCount} {t('questions')}</p>
            <div className="loading-next">
              <div className="spinner"></div>
              <span>{t('nextQuestionWait')}</span>
            </div>
          </div>
        )}

        {gameState === 'question-active' && currentQuestion && (
          <div className="tv-question slide-up">
            <div className="q-meta">
              <span className="q-counter">{currentQuestion.index + 1} / {currentQuestion.totalQuestions}</span>
              <span className="q-points">{currentQuestion.points} {t('pointsLabel')}</span>
            </div>

            <div className={`timer ${getTimerClass()}`}>{timeRemaining}</div>

            {currentQuestion.mediaUrl && (
              <div className="q-media-display">
                {currentQuestion.mediaType === 'image' && <img src={currentQuestion.mediaUrl} alt="" />}
                {currentQuestion.mediaType === 'video' && <video src={currentQuestion.mediaUrl} controls autoPlay />}
                {currentQuestion.mediaType === 'audio' && <audio src={currentQuestion.mediaUrl} controls autoPlay />}
              </div>
            )}

            <div className="q-card"><p>{currentQuestion.text}</p></div>

            {!answerSubmitted ? (
              <form className="answer-box" onSubmit={handleSubmitAnswer}>
                {currentQuestion.requiredAnswers > 1 ? (
                  // Multiple answer inputs
                  <div className="multi-answer-inputs">
                    <div className="multi-answer-hint">
                      {t('enterAnswers', { count: currentQuestion.requiredAnswers })}
                      {currentQuestion.allowPartialScore && <span className="partial-hint"> ({t('partialScoreEnabled')})</span>}
                    </div>
                    {Array.isArray(answer) && answer.map((ans, idx) => (
                      <input
                        key={idx}
                        type="text"
                        className="input answer-input"
                        placeholder={`${t('answer')} ${idx + 1}`}
                        value={ans}
                        onChange={(e) => updateMultiAnswer(idx, e.target.value)}
                        disabled={timeRemaining <= 0}
                        autoFocus={idx === 0}
                      />
                    ))}
                  </div>
                ) : (
                  // Single answer input
                  <input
                    type="text"
                    className="input answer-input"
                    placeholder={t('yourAnswer') + '...'}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    disabled={timeRemaining <= 0}
                    autoFocus
                  />
                )}
                <button 
                  type="submit" 
                  className="btn btn-primary btn-large" 
                  disabled={
                    (Array.isArray(answer) ? !answer.some(a => a.trim()) : !answer.trim()) 
                    || timeRemaining <= 0
                  }
                >
                  {t('send')}
                </button>
              </form>
            ) : (
              <div className="answer-sent">
                <span className="sent-check">✓</span>
                <p>{t('answerSent')}: <strong>"{Array.isArray(answer) ? answer.filter(a => a.trim()).join(', ') : answer}"</strong></p>
              </div>
            )}

            {timeRemaining <= 0 && !answerSubmitted && (
              <div className="time-up">{t('timeUp')}</div>
            )}
          </div>
        )}

        {gameState === 'question-ended' && questionResult && (
          <div className={`tv-result fade-in ${questionResult.isCorrect ? 'correct' : questionResult.isPartial ? 'partial' : 'wrong'}`}>
            <div className="result-emoji">
              {questionResult.isCorrect ? '🎉' : questionResult.isPartial ? '👍' : '😕'}
            </div>
            <h2>
              {questionResult.isCorrect 
                ? t('correct') 
                : questionResult.isPartial 
                  ? t('partiallyCorrect') 
                  : t('incorrect')}
            </h2>
            
            {questionResult.isPartial && (
              <div className="partial-info">
                {questionResult.matchedCount}/{questionResult.totalRequired} {t('answersCorrect')}
                <span className="earned-pts">+{questionResult.earnedPoints}</span>
              </div>
            )}
            
            <div className="result-info">
              <div className="info-row">
                <span className="label">{t('yourAnswerWas')}</span>
                <span className={`value ${questionResult.isCorrect ? 'green' : questionResult.isPartial ? 'yellow' : 'red'}`}>
                  {questionResult.ourAnswer || '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="label">{t('correctWas')}</span>
                <div className="answers-list-display">
                  {questionResult.correctAnswers.map((ans, idx) => (
                    <span key={idx} className="answer-item">{ans}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="current-pts">
              <span>{score}</span>
              {t('pointsLabel')}
            </div>
          </div>
        )}

        {gameState === 'quiz-ended' && finalScoreboard && (
          <div className="tv-final fade-in">
            <div className="final-trophy">🏆</div>
            <h2>{t('quizEnded')}</h2>

            <div className="final-list">
              {(finalScoreboard.teams || finalScoreboard).map((team, index) => (
                <div key={team.id} className={`final-row ${team.name === teamName ? 'me' : ''}`}>
                  <div className="final-row-main">
                    <span className="pos">{index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`}</span>
                    <span className="name">{team.name}</span>
                    <span className="pts">{team.totalScore ?? team.score}</span>
                  </div>
                  {/* Show round breakdown if available */}
                  {team.rounds && team.rounds.length > 0 && (
                    <div className="final-rounds">
                      {team.rounds.map((round, idx) => (
                        <div key={idx} className="final-round-item">
                          <span className="round-name">{round.roundName || `R${idx + 1}`}</span>
                          <span className="round-pts">{round.score}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {((finalScoreboard.teams || finalScoreboard)[0]?.name === teamName) && (
              <div className="winner-msg">🎊 {t('congratsWinner')} 🎊</div>
            )}

            <button className="btn btn-secondary" onClick={() => navigate('/')}>{t('back')}</button>
          </div>
        )}
      </main>
    </div>
  );
};

export default TeamView;
